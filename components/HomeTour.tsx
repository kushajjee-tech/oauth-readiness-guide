"use client";

import { HOME_TOUR_EVENT } from "@/lib/tour";
import { Tour, type TourStep } from "./Tour";

/** Two steps: how to find a guide, and what kind it is. Reading one is taught on the guide itself. */
const STEPS: TourStep[] = [
  {
    target: '[data-tour="search"]',
    title: "Find any app",
    text: "Search by name or website. No guide yet? Generate one in about a minute.",
  },
  {
    target: '[data-tour="trust"]',
    title: "Curated or Generated",
    text: "Curated guides are reviewed by hand. Generated ones are written by AI from public docs. Open any guide for a quick tour of how to read it.",
  },
];

/** The "Take the tour" link under the home page's heading. */
export function HomeTourButton() {
  return (
    <button
      type="button"
      onClick={() => window.dispatchEvent(new Event(HOME_TOUR_EVENT))}
      className="font-medium text-accent underline underline-offset-4 hover:opacity-80"
    >
      Take the quick tour
    </button>
  );
}

export function HomeTour() {
  return <Tour steps={STEPS} seenKey="homeTourSeen" startEvent={HOME_TOUR_EVENT} />;
}
