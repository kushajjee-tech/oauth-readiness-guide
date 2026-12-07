"use client";

import { useCallback, useEffect, useRef, useState, type KeyboardEvent } from "react";
import { setLocalFlag, useLocalFlag } from "@/lib/local-flag";
import { CloseIcon } from "./icons";

/**
 * A short guided tour: each step outlines a part of the page that is already there, and a step
 * whose part is missing is skipped. It starts once (when `seenKey` is not yet set) and again
 * whenever `startEvent` fires. No tour library: a handful of steps does not need one.
 */
export type TourStep = { target: string; title: string; text: string };

const GAP = 12;
const PAD = 6;

export function Tour({ steps: allSteps, seenKey, startEvent }: { steps: TourStep[]; seenKey: string; startEvent: string }) {
  const seen = useLocalFlag(seenKey);
  const [steps, setSteps] = useState<TourStep[]>([]);
  const [index, setIndex] = useState<number | null>(null);
  const [layout, setLayout] = useState<{ rect: DOMRect; popHeight: number; vw: number; vh: number } | null>(null);
  const popover = useRef<HTMLDivElement>(null);
  const nextButton = useRef<HTMLButtonElement>(null);
  const returnFocus = useRef<HTMLElement | null>(null);

  const open = useCallback(() => {
    const available = allSteps.filter((s) => document.querySelector(s.target));
    if (available.length === 0) return;
    returnFocus.current = document.activeElement as HTMLElement | null;
    setSteps(available);
    setIndex(0);
    // Starting counts as seen, so leaving mid-tour (through the header, say) never brings it back.
    setLocalFlag(seenKey);
  }, [allSteps, seenKey]);

  const close = useCallback(() => {
    setIndex(null);
    setLayout(null);
    setLocalFlag(seenKey);
    returnFocus.current?.focus?.({ preventScroll: true });
  }, [seenKey]);

  // Move focus to Next once the popover for this step is on screen.
  const shown = index !== null && layout !== null;
  useEffect(() => {
    if (shown) nextButton.current?.focus({ preventScroll: true });
  }, [shown, index]);

  // First visit: start once the page has settled.
  useEffect(() => {
    if (seen !== false) return;
    const timer = setTimeout(open, 600);
    return () => clearTimeout(timer);
  }, [seen, open]);

  // A "take the tour" button elsewhere on the page.
  useEffect(() => {
    window.addEventListener(startEvent, open);
    return () => window.removeEventListener(startEvent, open);
  }, [open, startEvent]);

  // Bring the current target into view and follow it while the page scrolls or resizes.
  useEffect(() => {
    if (index === null) return;
    const el = document.querySelector(steps[index].target);
    if (!el) return;
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    el.scrollIntoView({ block: "center", behavior: reduced ? "instant" : "smooth" });
    let frame = 0;
    const measure = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() =>
        setLayout({
          rect: el.getBoundingClientRect(),
          popHeight: popover.current?.offsetHeight ?? 200,
          vw: window.innerWidth,
          vh: window.innerHeight,
        }),
      );
    };
    measure();
    // Once more after the popover has rendered, so its real height decides where it goes.
    const remeasure = setTimeout(measure, 60);
    window.addEventListener("scroll", measure, { passive: true });
    window.addEventListener("resize", measure);
    return () => {
      cancelAnimationFrame(frame);
      clearTimeout(remeasure);
      window.removeEventListener("scroll", measure);
      window.removeEventListener("resize", measure);
    };
  }, [index, steps]);

  if (index === null || !layout) return null;
  const { rect, popHeight: height, vw, vh } = layout;
  const step = steps[index];
  const last = index === steps.length - 1;

  // Outline the target, clipped to the viewport when the target is taller than the screen.
  const top = Math.max(rect.top - PAD, 4);
  const bottom = Math.min(rect.bottom + PAD, vh - 4);
  const left = Math.max(rect.left - PAD, 4);
  const right = Math.min(rect.right + PAD, vw - 4);

  // Popover below the outline if it fits, else above, else pinned to the bottom of the screen.
  const width = Math.min(340, vw - 2 * GAP);
  // The sticky header (56px, above the tour) stays usable, so the popover never goes under it.
  const minTop = 56 + GAP;
  const popTop = Math.max(
    minTop,
    bottom + GAP + height <= vh ? bottom + GAP : top - GAP - height >= minTop ? top - GAP - height : vh - height - GAP,
  );
  const popLeft = Math.min(Math.max(left, GAP), vw - width - GAP);

  function onKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    if (event.key === "Escape") {
      event.preventDefault();
      close();
      return;
    }
    if (event.key !== "Tab" || !popover.current) return;
    // Keep Tab inside the popover while the tour is open.
    const items = [...popover.current.querySelectorAll<HTMLElement>("button:not([disabled])")];
    const first = items[0];
    const end = items[items.length - 1];
    if (event.shiftKey && document.activeElement === first) {
      event.preventDefault();
      end.focus();
    } else if (!event.shiftKey && document.activeElement === end) {
      event.preventDefault();
      first.focus();
    }
  }

  return (
    <div className="fixed inset-0 z-20 print:hidden" onKeyDown={onKeyDown}>
      {/* Clicking anywhere outside the popover ends the tour. */}
      <div className="absolute inset-0" onClick={close} aria-hidden="true" />
      <div
        aria-hidden="true"
        className="pointer-events-none fixed rounded-xl ring-2 ring-accent"
        style={{ top, left, width: right - left, height: bottom - top, boxShadow: "0 0 0 9999px rgb(0 0 0 / 0.45)" }}
      />
      <div
        ref={popover}
        role="dialog"
        aria-modal="true"
        aria-labelledby="tour-title"
        aria-describedby="tour-text"
        className="fixed flex flex-col gap-3 rounded-xl border border-line-strong bg-surface p-4 shadow-lg"
        style={{ top: popTop, left: popLeft, width }}
      >
        <div className="flex items-start justify-between gap-3">
          <div className="flex flex-col gap-0.5">
            <p className="text-xs text-subtle">
              {index + 1} of {steps.length}
            </p>
            <h2 id="tour-title" className="font-semibold">
              {step.title}
            </h2>
          </div>
          <button
            type="button"
            onClick={close}
            aria-label="Close the tour"
            className="-mr-1 -mt-1 rounded-md p-1 text-muted hover:bg-surface-muted hover:text-foreground"
          >
            <CloseIcon />
          </button>
        </div>
        <p id="tour-text" className="text-sm leading-relaxed text-muted">
          {step.text}
        </p>
        <div className="flex items-center justify-end gap-2">
          {index > 0 && (
            <button
              type="button"
              onClick={() => setIndex(index - 1)}
              className="inline-flex h-9 items-center rounded-lg border border-line-strong px-3 text-sm font-medium hover:bg-surface-muted"
            >
              Back
            </button>
          )}
          <button
            ref={nextButton}
            type="button"
            onClick={() => (last ? close() : setIndex(index + 1))}
            className="inline-flex h-9 items-center rounded-lg bg-accent px-3 text-sm font-medium text-background hover:opacity-90"
          >
            {last ? "Done" : "Next"}
          </button>
        </div>
      </div>
    </div>
  );
}
