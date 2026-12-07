"use client";

import { useSyncExternalStore } from "react";
import { applyTheme, currentTheme, type Theme } from "@/lib/theme";
import { MoonIcon, SunIcon } from "./icons";

function subscribe(onChange: () => void): () => void {
  const media = window.matchMedia("(prefers-color-scheme: dark)");
  window.addEventListener("theme-change", onChange);
  media.addEventListener("change", onChange);
  return () => {
    window.removeEventListener("theme-change", onChange);
    media.removeEventListener("change", onChange);
  };
}

/** Switches between light and dark. Before the browser knows the theme it renders an empty button of the same size. */
export function ThemeToggle() {
  const theme = useSyncExternalStore<Theme | null>(subscribe, currentTheme, () => null);
  const next: Theme = theme === "dark" ? "light" : "dark";
  return (
    <button
      type="button"
      onClick={() => theme && applyTheme(next)}
      aria-label={theme ? `Switch to ${next} mode` : "Switch colour mode"}
      title={theme ? `Switch to ${next} mode` : undefined}
      className="inline-flex size-9 items-center justify-center rounded-lg text-muted hover:bg-surface-muted hover:text-foreground"
    >
      {theme === "dark" ? <SunIcon width="16" height="16" /> : theme === "light" ? <MoonIcon width="16" height="16" /> : null}
    </button>
  );
}
