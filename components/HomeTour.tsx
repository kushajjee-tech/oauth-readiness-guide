"use client";

import { HOME_TOUR_EVENT } from "@/lib/tour";
import { Tour, type TourStep } from "./Tour";

/**
 * A three-step tour of the home page that also teaches how to read a guide, generated ones above all.
 * It starts on a visitor's first visit; "Take a 1-minute tour" replays it.
 */
const STEPS: TourStep[] = [
  {
    target: '[data-tour="search"]',
    title: "Find an app, or ask for one",
    text: "Type a name or a website. If we already have a guide it appears below. If not, “Generate a guide” researches the provider's public docs and writes one in about a minute.",
  },
  {
    target: '[data-tour="trust"]',
    title: "Curated or Generated",
    text: "Curated guides were written and reviewed by hand from official docs. Generated guides are researched and written by AI, so every claim in them carries a label: a tick means Documented, with the source linked; Inferred means reasoned from the docs; Unknown means the docs didn't say. Check the sources before you build.",
  },
  {
    target: "#guides ul > li",
    title: "Reading a guide",
    text: "The top answers four questions: how hard it is, your hands-on time, any wait for the provider, and whether they must approve your app. Below that, pick your path (own account, a few customers, or a public listing), then follow the steps, each marked Agent, You or Provider. Open a card to try it.",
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
