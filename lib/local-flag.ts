"use client";

import { useSyncExternalStore } from "react";

/**
 * One-time UI flags ("tour seen", "tip dismissed") in localStorage. Storage can be blocked
 * (private modes, strict settings), so every access is wrapped and a failure reads as
 * "not set" and is simply not remembered.
 */
const CHANGE_EVENT = "local-flag-change";

function read(key: string): boolean {
  try {
    return window.localStorage.getItem(key) === "true";
  } catch {
    return false;
  }
}

export function setLocalFlag(key: string): void {
  try {
    window.localStorage.setItem(key, "true");
  } catch {
    // Not remembered; the caller still hides what it needs to for this visit.
  }
  window.dispatchEvent(new Event(CHANGE_EVENT));
}

function subscribe(onChange: () => void): () => void {
  window.addEventListener("storage", onChange);
  window.addEventListener(CHANGE_EVENT, onChange);
  return () => {
    window.removeEventListener("storage", onChange);
    window.removeEventListener(CHANGE_EVENT, onChange);
  };
}

/** The flag's value in the browser; null during server rendering and hydration, so nothing flashes. */
export function useLocalFlag(key: string): boolean | null {
  return useSyncExternalStore(
    subscribe,
    () => read(key),
    () => null,
  );
}
