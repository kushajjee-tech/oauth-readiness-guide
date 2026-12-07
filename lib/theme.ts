/**
 * Light and dark themes. With nothing chosen the page follows the system; the header toggle
 * stores an explicit choice, and a tiny script in <head> applies it before first paint so a
 * returning visitor never sees the wrong theme flash.
 */
export const THEME_KEY = "theme";
export type Theme = "light" | "dark";

export const themeInitScript = `try{var t=localStorage.getItem("${THEME_KEY}");if(t==="light"||t==="dark")document.documentElement.dataset.theme=t}catch(e){}`;

/** The theme on screen now: the explicit choice if any, else the system's. */
export function currentTheme(): Theme {
  const chosen = document.documentElement.dataset.theme;
  if (chosen === "light" || chosen === "dark") return chosen;
  return window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
}

export function applyTheme(theme: Theme): void {
  document.documentElement.dataset.theme = theme;
  try {
    window.localStorage.setItem(THEME_KEY, theme);
  } catch {
    // Not remembered beyond this visit.
  }
  window.dispatchEvent(new Event("theme-change"));
}
