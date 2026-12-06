import { AlertIcon } from "./icons";

/** Shown on guides produced in mock mode so sample data can never be mistaken for research. */
export function MockBanner() {
  return (
    <div
      role="note"
      className="flex items-start gap-2 rounded-lg border border-warn-line bg-warn-soft px-4 py-3 text-sm text-warn"
    >
      <AlertIcon className="mt-0.5 shrink-0" />
      <p>
        <strong className="font-semibold">Sample data, mock mode.</strong> This guide was not researched from real
        documentation.
      </p>
    </div>
  );
}
