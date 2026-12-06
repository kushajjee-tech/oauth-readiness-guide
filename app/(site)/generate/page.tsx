import type { Metadata } from "next";
import { GenerateForm } from "@/components/GenerateForm";

export const metadata: Metadata = { title: "Generate a guide" };

export default async function GeneratePage({ searchParams }: PageProps<"/generate">) {
  const { q, name, focus } = await searchParams;
  const first = (value: string | string[] | undefined) => (Array.isArray(value) ? value[0] : value);
  const initial = (first(q) ?? first(name))?.slice(0, 200) ?? "";

  return (
    <div className="mx-auto flex max-w-2xl flex-col gap-6 py-6 sm:py-10">
      <header className="flex flex-col gap-2">
        <h1 className="text-3xl font-semibold tracking-tight sm:text-4xl">Generate a guide</h1>
        <p className="text-muted">
          For apps outside the library. We research its public documentation and label every answer Verified, Inferred
          or Unknown.
        </p>
      </header>
      <GenerateForm initialQuery={initial} focusWebsite={(Array.isArray(focus) ? focus[0] : focus) === "website"} />
    </div>
  );
}
