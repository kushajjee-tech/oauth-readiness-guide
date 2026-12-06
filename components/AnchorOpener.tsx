"use client";

import { useEffect } from "react";

/** Opens any collapsed <details> that contains (or is) the element a #link points to, then scrolls to it. */
function reveal(hash: string) {
  if (hash.length < 2) return;
  let id = hash.slice(1);
  try {
    id = decodeURIComponent(id);
  } catch {
    return;
  }
  const target = document.getElementById(id);
  if (!target) return;
  for (let node: Element | null = target; node; node = node.parentElement) {
    if (node instanceof HTMLDetailsElement) node.open = true;
  }
  target.querySelector<HTMLDetailsElement>(":scope > details")?.setAttribute("open", "");
  target.scrollIntoView?.({ block: "start" });
  // Items linked from "Watch out" flash briefly so the eye finds them. CSS skips this for reduced motion.
  if (target.hasAttribute("data-flash")) {
    target.classList.remove("flash");
    void target.offsetWidth; // restart the animation if it is clicked twice
    target.classList.add("flash");
    window.setTimeout(() => target.classList.remove("flash"), 1500);
  }
}

/** Renders nothing. Makes in-page links (contents list, summary links) work with collapsed sections. */
export function AnchorOpener() {
  useEffect(() => {
    reveal(window.location.hash);
    const onHash = () => reveal(window.location.hash);
    const onClick = (event: MouseEvent) => {
      const link = (event.target as Element | null)?.closest?.('a[href^="#"]');
      const href = link?.getAttribute("href");
      // The hash may not change when the same link is clicked twice, so open the target now.
      if (href) reveal(href);
    };
    window.addEventListener("hashchange", onHash);
    document.addEventListener("click", onClick);
    return () => {
      window.removeEventListener("hashchange", onHash);
      document.removeEventListener("click", onClick);
    };
  }, []);
  return null;
}
