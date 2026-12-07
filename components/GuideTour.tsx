"use client";

import { GUIDE_TOUR_EVENT } from "@/lib/tour";
import { Tour, type TourStep } from "./Tour";

/**
 * How to read a guide. It starts on the first guide a visitor opens; a generated guide gets one
 * more step first, saying what "Generated" means.
 */
const GENERATED_STEP: TourStep = {
  target: '[data-tour="trust"]',
  title: "Written by AI",
  text: "This guide was generated from the provider's public docs. Every claim is labelled, so you can see what's documented and what isn't. Check the linked sources before you build.",
};

const STEPS: TourStep[] = [
  {
    target: '[data-tour="verdict"]',
    title: "The answer, up top",
    text: "How hard it is, your hands-on time, any wait on the provider, and whether they must approve your app.",
  },
  {
    target: "#paths",
    title: "Choose your path",
    text: "Pick the row that fits what you're building. Its Steps column says which steps you need.",
  },
  {
    target: '[data-tour="step"]',
    title: "Read each step",
    text: "Each step shows who does it (Agent, You or Provider) and how we know: a tick is Documented, with its source. Inferred and Unknown mean the docs didn't say outright.",
  },
  {
    target: '[data-tour="share"]',
    title: "Share or save it",
    text: "Copy link gives a permanent URL anyone can open, and the download button saves the whole guide as a PDF. Replay this tour from “How to read this guide”.",
  },
];

/** Replays the tour; the link sits in the guide header. */
export function TourReplayButton() {
  return (
    <button
      type="button"
      onClick={() => window.dispatchEvent(new Event(GUIDE_TOUR_EVENT))}
      className="underline-offset-2 hover:text-foreground hover:underline"
    >
      How to read this guide
    </button>
  );
}

const GENERATED_STEPS = [GENERATED_STEP, ...STEPS];

export function GuideTour({ generated = false }: { generated?: boolean }) {
  return <Tour steps={generated ? GENERATED_STEPS : STEPS} seenKey="tourSeen" startEvent={GUIDE_TOUR_EVENT} />;
}
