"use client";

import { useRouter } from "next/navigation";
import { useEffect, useId, useRef, useState } from "react";
import { requestGuide } from "@/lib/generate-client";
import { parseAppInput } from "@/lib/utils";
import { AlertIcon, ArrowRightIcon } from "./icons";

/**
 * The header's "Generate a guide" button and its dialog: a small box of its own, so the button does what it
 * says instead of sending you somewhere to find a search field. The request is the same one the
 * home page makes; on success it opens the guide's permanent page, where progress shows.
 */
export function GenerateDialog() {
  const router = useRouter();
  const dialog = useRef<HTMLDialogElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const cancelled = useRef(false);
  const inputId = useId();
  const errorId = useId();
  const [value, setValue] = useState("");
  const [starting, setStarting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  function open() {
    cancelled.current = false;
    setValue("");
    setError(null);
    setStarting(false);
    dialog.current?.showModal();
  }

  function close() {
    cancelled.current = true; // a request still in flight is ignored, not followed
    dialog.current?.close();
  }

  // The dialog can also close itself (Esc), so state follows the element rather than the other way round.
  useEffect(() => {
    const el = dialog.current;
    const onClose = () => {
      cancelled.current = true;
      setStarting(false);
    };
    el?.addEventListener("close", onClose);
    return () => el?.removeEventListener("close", onClose);
  }, []);

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    if (starting) return;
    const parsed = parseAppInput(value);
    if (!parsed.ok) {
      setError(parsed.message);
      input.current?.focus();
      return;
    }
    setError(null);
    setStarting(true);
    cancelled.current = false;
    const outcome = await requestGuide(value.trim(), false);
    if (cancelled.current) return;
    if (outcome.type === "error") {
      setStarting(false);
      setError(outcome.message);
      return;
    }
    dialog.current?.close();
    router.push(outcome.type === "curated" ? `/guides/${outcome.slug}` : `/guides/${outcome.slug}?new=1`);
  }

  return (
    <>
      <button
        type="button"
        onClick={open}
        className="whitespace-nowrap rounded-lg border border-line-strong bg-surface px-3 py-1.5 text-sm font-medium hover:bg-surface-muted"
      >
        Generate a guide
      </button>
      <dialog
        ref={dialog}
        aria-labelledby={`${inputId}-title`}
        onClick={(event) => {
          // A click on the dimmed backdrop lands on the dialog element itself.
          if (event.target === dialog.current) close();
        }}
        className="m-auto w-[calc(100%-2rem)] max-w-md rounded-xl border border-line-strong bg-surface p-0 text-foreground shadow-lg backdrop:bg-black/50"
      >
        <form onSubmit={submit} className="flex flex-col gap-4 p-5 sm:p-6">
          <div>
            <h2 id={`${inputId}-title`} className="text-lg font-semibold">
              Generate a guide
            </h2>
            <p className="mt-1 text-sm text-muted">
              We research an app&apos;s public documentation and write its OAuth guide, usually in under a minute. It&apos;s saved at a
              link anyone can open.
            </p>
          </div>

          <div className="flex flex-col gap-2">
            <label htmlFor={inputId} className="text-sm font-medium">
              App name or website
            </label>
            <input
              id={inputId}
              ref={input}
              type="text"
              value={value}
              onChange={(event) => {
                setValue(event.target.value);
                if (error) setError(null);
              }}
              autoFocus
              autoComplete="off"
              spellCheck={false}
              readOnly={starting}
              placeholder="e.g. Calendly or calendly.com"
              aria-invalid={error ? true : undefined}
              aria-describedby={error ? errorId : undefined}
              className="h-11 w-full rounded-lg border border-line-strong bg-background px-3 text-base placeholder:text-subtle focus-visible:border-accent"
            />
            <p className="text-xs text-muted">A website like calendly.com finds better sources than a name alone.</p>
          </div>

          {error && (
            <p id={errorId} role="alert" className="flex items-start gap-2 rounded-lg border border-danger-line bg-danger-soft p-3 text-sm text-danger">
              <AlertIcon className="mt-0.5 shrink-0" />
              <span>{error}</span>
            </p>
          )}

          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={close}
              className="inline-flex h-10 items-center rounded-lg border border-line-strong px-4 text-sm font-medium hover:bg-surface-muted"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={starting}
              className="inline-flex h-10 items-center gap-2 rounded-lg bg-accent px-4 text-sm font-medium text-background hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-60"
            >
              {starting ? "Starting…" : "Generate guide"} {!starting && <ArrowRightIcon />}
            </button>
          </div>
        </form>
      </dialog>
    </>
  );
}
