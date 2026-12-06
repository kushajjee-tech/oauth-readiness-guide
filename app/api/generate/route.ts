/**
 * POST /api/generate: the only API endpoint (docs/TECHNICAL_DESIGN.md §3.1).
 * Body: { input: string, website?: string, force?: boolean }. See lib/api-errors.ts for the responses.
 */
import "server-only";
import { after } from "next/server";
import { ERROR_INFO, type ErrorCode, type GenerateResponse } from "@/lib/api-errors";
import { getIpHashSalt } from "@/lib/env";
import { failLibraryGuide, finishLibraryGuide, libraryState, startLibraryGuide } from "@/lib/guide-store";
import { createLiveResearcher } from "@/lib/generation/live";
import { createMockResearcher, isMockMode, warnIfMockFlagIgnored } from "@/lib/generation/mock";
import { startGeneration, type PipelineDeps } from "@/lib/generation/pipeline";
import { getClientIp, hashIp, isRateLimitDisabled, tryRecordAttempt } from "@/lib/rate-limit";
import { getDb } from "@/lib/services/supabase";

// Research (<=20s) + generation (<=60s) + database calls, within Vercel's plan limit.
// Work scheduled with after() runs inside the same limit.
export const maxDuration = 90;
export const dynamic = "force-dynamic";

// A valid body is a few dozen bytes ({"input": up to 100 characters, "force": bool}).
const MAX_BODY_BYTES = 2_048;

function json(status: number, body: GenerateResponse) {
  return Response.json(body, { status, headers: { "Cache-Control": "no-store" } });
}

function error(code: ErrorCode) {
  const { status, message } = ERROR_INFO[code];
  return json(status, { error: { code, message } });
}

export async function POST(request: Request) {
  // Browsers must send application/json, which cross-site pages cannot do without a CORS preflight.
  if (!request.headers.get("content-type")?.toLowerCase().startsWith("application/json")) {
    return error("invalid_input");
  }
  const declared = Number(request.headers.get("content-length") ?? 0);
  if (declared > MAX_BODY_BYTES) return error("invalid_input");
  let body: unknown;
  try {
    const text = await request.text();
    if (text.length > MAX_BODY_BYTES) return error("invalid_input");
    body = JSON.parse(text);
  } catch {
    return error("invalid_input");
  }

  warnIfMockFlagIgnored();
  // Server logs only: never the raw IP, request body or secrets.
  const log = (message: string, detail?: unknown) =>
    console.error(`[generate] ${message}`, detail instanceof Error ? detail.message : (detail ?? ""));
  const deps: PipelineDeps = {
    // Mock mode (next dev only) replaces both paid steps. Otherwise the live researcher is
    // used, or null ("not configured") when the Tavily or OpenAI key is missing.
    researcher: isMockMode() ? createMockResearcher() : createLiveResearcher(log),
    recordAttempt: async () => {
      if (isRateLimitDisabled()) return "ok"; // development only; see lib/rate-limit.ts
      const ipHash = hashIp(getClientIp(request.headers), getIpHashSalt());
      return tryRecordAttempt(getDb(), ipHash);
    },
    library: {
      state: (slug) => libraryState(getDb(), slug),
      start: (appInput, meta) => startLibraryGuide(getDb(), appInput, meta),
      finish: (id, meta, guide) => finishLibraryGuide(getDb(), id, meta, guide),
      fail: (id, meta, code) => failLibraryGuide(getDb(), id, meta, code),
    },
    now: () => new Date(),
    log,
  };

  // The browser gets the guide's URL at once; research and writing run after the response,
  // so the person can close the tab. The outcome is stored on the guide's row.
  const { result, work } = await startGeneration(body, deps);
  if (work) after(async () => void (await work()));
  return json(result.status, result.body);
}
