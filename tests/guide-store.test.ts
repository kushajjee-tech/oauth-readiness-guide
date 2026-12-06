import { randomUUID } from "node:crypto";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  failLibraryGuide,
  finishLibraryGuide,
  libraryState,
  listLibrary,
  loadGeneratedGuide,
  loadLibraryGuide,
  startLibraryGuide,
} from "@/lib/guide-store";
import { qualityGate, type LibraryMeta } from "@/lib/library";
import type { Guide } from "@/lib/guide-schema";
import { buildVerifiedGuide } from "@/lib/generation/verify";
import { getCuratedGuide } from "@/lib/curated";
import { createFakeDb } from "./helpers/fake-db";
import { llmOutput, sources } from "./helpers/builders";

const guide = () =>
  buildVerifiedGuide({
    output: llmOutput(),
    sources: sources(),
    officialDomains: ["hubspot.com"],
    appName: "HubSpot",
    website: null,
    model: "m",
    mock: false,
    now: new Date("2026-12-05T10:00:00.000Z"),
  });

afterEach(() => vi.restoreAllMocks());

const START = Date.parse("2026-12-05T10:00:00.000Z");
const meta = (over: Partial<LibraryMeta> = {}): LibraryMeta => ({
  slug: "hubspot",
  status: "generating",
  name: "HubSpot",
  website: null,
  startedAt: new Date(START).toISOString(),
  ...over,
});

describe("guide store", () => {
  it("saves a guide and loads the same guide back by its id", async () => {
    const db = createFakeDb();
    const id = await startLibraryGuide(db, "hubspot", meta());
    expect(id).toMatch(/^[0-9a-f-]{36}$/);
    expect(db.guides.get(id)?.app_input).toBe("hubspot");
    expect(await loadGeneratedGuide(db, id)).toBeNull(); // not finished yet
    await finishLibraryGuide(db, id, meta(), guide());
    expect(await loadGeneratedGuide(db, id)).toEqual(guide());
  });

  it("returns null for an unknown id", async () => {
    expect(await loadGeneratedGuide(createFakeDb(), randomUUID())).toBeNull();
  });

  it("returns null for a malformed id without touching the database", async () => {
    const db = createFakeDb();
    const spy = vi.spyOn(db, "from");
    for (const id of ["", "abc", "../etc/passwd", "1; drop table guides", randomUUID() + "x"]) {
      expect(await loadGeneratedGuide(db, id)).toBeNull();
    }
    expect(spy).not.toHaveBeenCalled();
  });

  it("never renders stored JSON that fails the schema", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const db = createFakeDb();
    const id = randomUUID();
    db.guides.set(id, { app_input: "x", guide: { ...guide(), kind: "generated", sources: [] }, created_at: "" });
    expect(await loadGeneratedGuide(db, id)).toBeNull();
  });

  it("does not serve a curated guide through the generated route", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const db = createFakeDb();
    const id = randomUUID();
    db.guides.set(id, { app_input: "slack", guide: getCuratedGuide("slack")!.guide, created_at: "" });
    expect(await loadGeneratedGuide(db, id)).toBeNull();
  });

  it("throws when the database fails, on save and on load", async () => {
    const db = createFakeDb();
    db.failNext("boom");
    await expect(startLibraryGuide(db, "x", meta())).rejects.toThrow(/Saving the guide failed/);
    db.failNext("boom");
    await expect(loadGeneratedGuide(db, randomUUID())).rejects.toThrow(/Loading the guide failed/);
  });
});

describe("guide library", () => {
  it("shows progress while the first version is written, then the guide", async () => {
    const db = createFakeDb(() => START);
    expect(await loadLibraryGuide(db, "hubspot", START)).toBeNull();
    const id = await startLibraryGuide(db, "HubSpot", meta());
    expect(await libraryState(db, "hubspot", START)).toBe("generating");
    expect(await loadLibraryGuide(db, "hubspot", START)).toMatchObject({ status: "generating", meta: { name: "HubSpot" } });
    await finishLibraryGuide(db, id, meta(), guide());
    expect(await libraryState(db, "hubspot", START)).toBe("ready");
    expect(await loadLibraryGuide(db, "hubspot", START)).toMatchObject({ status: "ready", id, regenerating: false });
  });

  it("keeps showing the previous version while a new one is written, and if it fails", async () => {
    let t = START;
    const db = createFakeDb(() => t);
    const first = await startLibraryGuide(db, "HubSpot", meta());
    await finishLibraryGuide(db, first, meta(), guide());
    t += 1000;
    const second = await startLibraryGuide(db, "HubSpot", meta({ startedAt: new Date(t).toISOString() }));
    expect(await loadLibraryGuide(db, "hubspot", t)).toMatchObject({ status: "ready", id: first, regenerating: true });
    await failLibraryGuide(db, second, meta(), "generation_failed");
    expect(await loadLibraryGuide(db, "hubspot", t)).toMatchObject({ status: "ready", id: first, regenerating: false });
  });

  it("shows the failure when no version ever finished, and treats a run that never ended as failed", async () => {
    const db = createFakeDb(() => START);
    const id = await startLibraryGuide(db, "HubSpot", meta());
    expect(await loadLibraryGuide(db, "hubspot", START + 4 * 60_000)).toMatchObject({
      status: "failed",
      meta: { error: "timeout" },
    });
    expect(await libraryState(db, "hubspot", START + 4 * 60_000)).toBe("none"); // a new request may start again
    await failLibraryGuide(db, id, meta(), "insufficient_evidence");
    expect(await loadLibraryGuide(db, "hubspot", START)).toMatchObject({
      status: "failed",
      meta: { error: "insufficient_evidence" },
    });
  });

  it("never queries the database for a malformed slug", async () => {
    const db = createFakeDb();
    const spy = vi.spyOn(db, "from");
    for (const slug of ["", "-x", "a b", "../x", "A".repeat(3), "x".repeat(61)]) {
      expect(await loadLibraryGuide(db, slug)).toBeNull();
    }
    expect(spy).not.toHaveBeenCalled();
  });
});

describe("quality gate and library list", () => {
  const passing = (): Guide => {
    const g = structuredClone(guide());
    g.readiness.rationale.confidence = "verified";
    g.approval.summary.confidence = "verified";
    g.prerequisites[0].confidence = "verified";
    for (const c of [g.readiness.rationale, g.approval.summary, g.prerequisites[0]]) c.sourceIds = [g.sources.find((s) => s.isOfficial)!.id];
    return g;
  };

  it("lists a guide only with an official source and documented answers on difficulty, approval and requirements", () => {
    expect(qualityGate(passing())).toEqual({ listed: true, missing: [] });
    const weak = passing();
    weak.approval.summary.confidence = "inferred";
    for (const t of weak.approval.triggers) t.confidence = "inferred";
    weak.sources = weak.sources.map((s) => ({ ...s, isOfficial: false }));
    expect(qualityGate(weak).missing).toEqual(["an official source", "approval"]);
    const mock = passing();
    mock.meta.mock = true;
    expect(qualityGate(mock).listed).toBe(false);
  });

  it("accepts an Inferred time estimate (providers rarely document time) but not an Unknown one", () => {
    const g = passing();
    g.timeEstimate.activeSetup.claim.confidence = "inferred";
    g.timeEstimate.externalWaiting.claim.confidence = "inferred";
    expect(qualityGate(g).listed).toBe(true);
    g.timeEstimate.activeSetup.claim = { text: "Not documented.", confidence: "unknown", sourceIds: [] };
    g.timeEstimate.externalWaiting.claim = { text: "Not documented.", confidence: "unknown", sourceIds: [] };
    expect(qualityGate(g).missing).toEqual(["how long"]);
  });

  it("lists one card per app: the newest listed real version, or a generating card, never unlisted or sample guides", async () => {
    let t = START;
    const db = createFakeDb(() => t);
    const add = async (slug: string, g: Guide | null, startedAt = new Date(t).toISOString()) => {
      t += 1000;
      const id = await startLibraryGuide(db, slug, meta({ slug, name: slug, startedAt }));
      if (g) await finishLibraryGuide(db, id, meta({ slug, name: slug }), g);
    };
    await add("linear", passing());
    await add("linear", passing()); // a second version: still one card
    const unofficial = passing();
    unofficial.sources = unofficial.sources.map((src) => ({ ...src, isOfficial: false }));
    await add("craigslist", unofficial); // fails the gate
    const sample = passing();
    sample.meta.mock = true;
    await add("pendo", sample); // sample data
    await add("acme", null, new Date(START + 10_000).toISOString()); // first run in progress
    const cards = await listLibrary(db, START + 20_000);
    expect(cards.map((c) => [c.slug, c.status])).toEqual([
      ["acme", "generating"],
      ["linear", "ready"],
    ]);
    expect(cards[1]).toMatchObject({ name: "HubSpot", difficulty: passing().readiness.difficulty });
  });

  it("shows the real version of a slug over a newer sample one", async () => {
    let t = START;
    const db = createFakeDb(() => t);
    const real = await startLibraryGuide(db, "Pendo", meta({ slug: "pendo" }));
    await finishLibraryGuide(db, real, meta({ slug: "pendo" }), guide());
    t += 1000;
    const sample = structuredClone(guide());
    sample.meta.mock = true;
    const mockId = await startLibraryGuide(db, "Pendo", meta({ slug: "pendo" }));
    await finishLibraryGuide(db, mockId, meta({ slug: "pendo" }), sample);
    expect(await loadLibraryGuide(db, "pendo", t)).toMatchObject({ status: "ready", id: real });
  });
});
