/**
 * Server environment (docs/TECHNICAL_DESIGN.md §6.3). The only place environment
 * variables for secrets and models are read, so a missing value fails with one clear,
 * server-side message that names the variable but never prints its value.
 *
 * No variable uses the NEXT_PUBLIC_ prefix and this file is server-only, so none of
 * these values can reach a browser bundle.
 */
import "server-only";
import { z } from "zod";

export class ConfigError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "ConfigError";
  }
}

const supabaseEnvSchema = z.object({
  SUPABASE_URL: z.url({ protocol: /^https?$/ }),
  SUPABASE_SECRET_KEY: z.string().min(1),
});

const ipHashEnvSchema = z.object({
  // Long enough that hashed IPv4 addresses cannot be reversed by brute force.
  IP_HASH_SALT: z.string().min(16),
});

function read<S extends z.ZodType>(schema: S, keys: string[]): z.infer<S> {
  const result = schema.safeParse(Object.fromEntries(keys.map((k) => [k, process.env[k]])));
  if (!result.success) {
    const names = [...new Set(result.error.issues.map((i) => String(i.path[0])))].join(", ");
    throw new ConfigError(`Missing or invalid server environment variable(s): ${names}. See .env.example.`);
  }
  return result.data;
}

/** Supabase connection settings. Throws ConfigError if they are missing. */
export function getSupabaseEnv() {
  return read(supabaseEnvSchema, ["SUPABASE_URL", "SUPABASE_SECRET_KEY"]);
}

/** Salt for hashing client IPs. Throws ConfigError if it is missing or too short. */
export function getIpHashSalt(): string {
  return read(ipHashEnvSchema, ["IP_HASH_SALT"]).IP_HASH_SALT;
}

const researchKeysSchema = z.object({
  TAVILY_API_KEY: z.string().trim().min(1),
  OPENAI_API_KEY: z.string().trim().min(1),
});

/** Tavily and OpenAI keys for live generation. Throws ConfigError if either is missing. */
export function getResearchKeys() {
  const keys = read(researchKeysSchema, ["TAVILY_API_KEY", "OPENAI_API_KEY"]);
  return { tavilyApiKey: keys.TAVILY_API_KEY, openAiApiKey: keys.OPENAI_API_KEY };
}

/** True when both live-generation keys are present. Never reads or returns their values. */
export function hasResearchKeys(): boolean {
  return researchKeysSchema.safeParse({
    TAVILY_API_KEY: process.env.TAVILY_API_KEY,
    OPENAI_API_KEY: process.env.OPENAI_API_KEY,
  }).success;
}

/** Model id for live generation. The only place OPENAI_MODEL is read. */
export function getOpenAiModel(): string {
  return process.env.OPENAI_MODEL?.trim() || "gpt-5.4-mini";
}
