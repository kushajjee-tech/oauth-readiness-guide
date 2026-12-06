import Link from "next/link";
import { ArrowLeftIcon } from "@/components/icons";

export default function NotFound() {
  return (
    <div className="mx-auto flex max-w-xl flex-col items-start gap-4 py-12">
      <p className="font-mono text-sm text-subtle">404</p>
      <h1 className="text-3xl font-semibold tracking-tight">We couldn&apos;t find that page</h1>
      <p className="text-muted">
        The guide you followed doesn&apos;t exist or the link is wrong. Curated guides are listed in the directory.
      </p>
      <Link
        href="/"
        className="inline-flex h-10 items-center gap-2 rounded-lg bg-accent px-4 text-sm font-medium text-background hover:opacity-90"
      >
        <ArrowLeftIcon /> Back to all guides
      </Link>
    </div>
  );
}
