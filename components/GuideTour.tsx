"use client";

import { GUIDE_TOUR_EVENT } from "@/lib/tour";
import { Tour, type TourStep } from "./Tour";

/** A four-step tour of how to read a guide. It starts on the first guide a visitor opens. */
const STEPS: TourStep[] = [
  {
    target: '[data-tour="verdict"]',
    title: "Start here",
    text: "This answers how hard it is, your hands-on time, any wait for the provider, and whether the provider must approve your app.",
  },
  {
    target: "#paths",
    title: "Choose your path",
    text: "Pick the row that matches what you're building: just your own account, a few customers, or a public listing. Its Steps line says which steps you need.",
  },
  {
    target: '[data-tour="step"]',
    title: "Read each step",
    text: "Each step says who does it (Agent, You or Provider) and how we know it: a tick means Documented, with the source linked. Other labels say Tested, Inferred or Unknown.",
  },
  {
    target: '[data-tour="share"]',
    title: "Share it",
    text: "Copy link gives a permanent URL that anyone can open without signing in. Replay this tour any time from “How to read this guide” or the Tour button in the header.",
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

export function GuideTour() {
  return <Tour steps={STEPS} seenKey="tourSeen" startEvent={GUIDE_TOUR_EVENT} />;
}
