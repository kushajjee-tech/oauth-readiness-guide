/** A letter tile used as the app icon (no logo fetching). The hue is derived from the name, so it is stable. */
export function Monogram({ name, size = "md" }: { name: string; size?: "md" | "lg" }) {
  let hash = 0;
  for (const ch of name) hash = (hash * 31 + ch.charCodeAt(0)) % 360;
  const letter = name.trim().charAt(0).toUpperCase() || "?";
  const dimensions = size === "lg" ? "size-11 rounded-lg text-xl sm:size-14 sm:rounded-xl sm:text-2xl" : "size-10 rounded-lg text-lg";
  return (
    <span
      aria-hidden="true"
      className={`inline-flex shrink-0 items-center justify-center border font-semibold ${dimensions}`}
      style={{
        background: `color-mix(in oklab, hsl(${hash} 65% 50%) 14%, var(--surface))`,
        borderColor: `color-mix(in oklab, hsl(${hash} 65% 50%) 35%, var(--surface))`,
        color: `color-mix(in oklab, hsl(${hash} 70% 42%) 80%, var(--foreground))`,
      }}
    >
      {letter}
    </span>
  );
}
