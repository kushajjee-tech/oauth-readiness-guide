/**
 * The error codes of POST /api/generate with their fixed, user-facing messages
 * (docs/TECHNICAL_DESIGN.md §3.1). Raw upstream errors, stack traces and request details
 * are only ever logged on the server; the browser only ever sees these strings.
 *
 * No server-only imports: the browser uses this file to decide how to show an error.
 */

export type ErrorCode =
  | "invalid_input"
  | "insufficient_evidence"
  | "ip_rate_limited"
  | "daily_cap_reached"
  | "research_failed"
  | "generation_failed"
  | "timeout"
  | "not_configured"
  | "service_unavailable";

export const ERROR_INFO: Record<ErrorCode, { status: number; message: string; retryable: boolean }> = {
  invalid_input: {
    status: 400,
    message: "That input could not be used. Enter an app name or a website.",
    retryable: false,
  },
  insufficient_evidence: {
    status: 422,
    message:
      "We could not find enough documentation for this app to write a guide. Try the app's official website instead, for example example.com.",
    retryable: false,
  },
  ip_rate_limited: {
    status: 429,
    message: "You have reached the limit of 10 guide generations per hour. Please try again later.",
    retryable: false,
  },
  daily_cap_reached: {
    status: 429,
    message: "The daily limit for new guides has been reached. Please try again tomorrow, or read a curated guide.",
    retryable: false,
  },
  research_failed: {
    status: 502,
    message: "We could not research this app right now. Please try again.",
    retryable: true,
  },
  generation_failed: {
    status: 502,
    message: "We could not write the guide this time. Please try again.",
    retryable: true,
  },
  timeout: {
    status: 504,
    message: "Generating the guide took too long. Please try again.",
    retryable: true,
  },
  not_configured: {
    status: 503,
    message: "Guide generation is not available on this server yet.",
    retryable: false,
  },
  service_unavailable: {
    status: 503,
    message: "The service is temporarily unavailable. Please try again in a moment.",
    retryable: true,
  },
};

/** Success and error bodies of POST /api/generate. */
export type GenerateResponse =
  | { type: "generated"; slug: string; status: "generating" | "ready" }
  | { type: "curated"; slug: string }
  | { error: { code: ErrorCode; message: string } };
