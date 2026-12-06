/**
 * The browser's side of POST /api/generate: send the request and turn every possible
 * outcome (success, curated match, API error, network failure, timeout, a garbled
 * reply) into one value the form can show. No React here, so it is easy to test.
 */
import { ERROR_INFO, type ErrorCode } from "@/lib/api-errors";

export type GenerateOutcome =
  | { type: "generated"; slug: string; status: "generating" | "ready" }
  | { type: "curated"; slug: string }
  | { type: "error"; code: ErrorCode; message: string; retryable: boolean };

/** The server answers once the guide has a URL (seconds), but the limit stays above its 90s cap. */
export const CLIENT_TIMEOUT_MS = 100_000;

function failure(code: ErrorCode, message?: string): GenerateOutcome {
  const info = ERROR_INFO[code];
  return { type: "error", code, message: message ?? info.message, retryable: info.retryable };
}

const isCode = (value: unknown): value is ErrorCode =>
  typeof value === "string" && Object.hasOwn(ERROR_INFO, value);

export async function requestGuide(
  input: string | { name: string; website: string | null },
  force: boolean,
  fetchImpl: typeof fetch = fetch,
  timeoutMs = CLIENT_TIMEOUT_MS,
): Promise<GenerateOutcome> {
  let response: Response;
  try {
    response = await fetchImpl("/api/generate", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(
        typeof input === "string" ? { input, force } : { input: input.name, ...(input.website ? { website: input.website } : {}), force },
      ),
      signal: AbortSignal.timeout(timeoutMs),
    });
  } catch (error) {
    const timedOut = error instanceof DOMException && error.name === "TimeoutError";
    return failure(timedOut ? "timeout" : "service_unavailable");
  }

  let body: unknown;
  try {
    body = await response.json();
  } catch {
    return failure("service_unavailable");
  }
  if (typeof body !== "object" || body === null) return failure("service_unavailable");
  const data = body as Record<string, unknown>;

  if (
    response.ok &&
    data.type === "generated" &&
    typeof data.slug === "string" &&
    (data.status === "generating" || data.status === "ready")
  ) {
    return { type: "generated", slug: data.slug, status: data.status };
  }
  if (response.ok && data.type === "curated" && typeof data.slug === "string") {
    return { type: "curated", slug: data.slug };
  }
  const error = data.error as { code?: unknown; message?: unknown } | undefined;
  if (error && isCode(error.code)) {
    // Messages are fixed strings chosen by the server; fall back to ours if one is missing.
    return failure(error.code, typeof error.message === "string" ? error.message : undefined);
  }
  return failure("service_unavailable");
}
