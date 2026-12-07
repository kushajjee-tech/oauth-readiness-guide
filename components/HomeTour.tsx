"use client";

import { HOME_TOUR_EVENT } from "@/lib/tour";
import { Tour, type TourStep } from "./Tour";

/** A four-step tour of the home page. It starts on a visitor's first visit; "Take the tour" replays it. */
const STEPS: TourStep[] = [
  {
    target: '[data-tour="search"]',
    title: "Find an app, or ask for one",
    text: "Type a name or a website. If we already have a guide it appears below. If not, “Generate a guide” researches the provider's docs and writes one in about a minute.",
  },
  {
    target: '[data-tour="categories"]',
    title: "Browse by category",
    text: "Every guide is sorted into a category automatically. Pick one to see only those apps; the number is how many guides it holds.",
  },
  {
    target: '[data-tour="filters"]',
    title: "Filter and sort",
    text: "Narrow by Curated or Generated, setup difficulty, or whether the provider must approve your app. Sort A–Z, newest, easiest first, or grouped by category. The address updates, so you can share a filtered view.",
  },
  {
    target: "#guides ul > li",
    title: "Open a guide",
    text: "Each card shows setup effort and your hands-on time. Click one for the full guide: what to do first, who does each step, and what could block you.",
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
      Take a 1-minute tour
    </button>
  );
}

export function HomeTour() {
  return <Tour steps={STEPS} seenKey="homeTourSeen" startEvent={HOME_TOUR_EVENT} />;
}
