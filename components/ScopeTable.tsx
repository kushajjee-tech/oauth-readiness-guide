"use client";

import { useId, useState } from "react";
import type { Guide } from "@/lib/guide-schema";
import { SCOPES_SHOWN, splitLead } from "@/lib/guide-view";
import { ClaimMeta } from "./ClaimItem";

/**
 * Scopes as a table: the scope, what it allows (with its evidence), and what requesting it adds to review. The first few rows show;
 * the rest are in the page, hidden until "Show all". Under 640px each row stacks.
 */
export function ScopeTable({ scopes, sources, caption }: { scopes: Guide["scopes"]; sources: Guide["sources"]; caption?: string }) {
  const [expanded, setExpanded] = useState(false);
  const tableId = useId();
  const extra = scopes.length > SCOPES_SHOWN;

  return (
    <div className="flex flex-col gap-3">
      {caption && <p className="text-sm text-muted">{caption}</p>}
      <table id={tableId} className="w-full border-collapse text-left text-sm max-sm:block">
        <thead className="max-sm:hidden">
          <tr className="border-b border-line text-xs uppercase tracking-wide text-subtle">
            <th scope="col" className="w-[30%] py-2 pr-4 font-medium">
              Scope
            </th>
            <th scope="col" className="py-2 pr-4 font-medium">
              What it allows
            </th>
            <th scope="col" className="py-2 font-medium">
              Review impact
            </th>
          </tr>
        </thead>
        <tbody className="max-sm:block">
          {scopes.map((item, i) => {
            const { lead, rest } = splitLead(item.purpose.text);
            return (
              <tr
                key={item.scope}
                hidden={extra && !expanded && i >= SCOPES_SHOWN}
                className="border-b border-line align-top last:border-b-0 max-sm:block max-sm:py-3"
              >
                <td className="py-3 pr-4 max-sm:block max-sm:py-0.5">
                  <code className="font-mono text-[13px] [overflow-wrap:anywhere]">{item.scope}</code>
                </td>
                <td className="py-3 pr-4 leading-relaxed max-sm:block max-sm:py-0.5">
                  <span className="[overflow-wrap:anywhere]">{lead}</span>
                  {rest && <span className="mt-1 block text-muted [overflow-wrap:anywhere]">{rest}</span>}
                  <ClaimMeta claim={item.purpose} sources={sources} className="mt-1" />
                </td>
                <td className="py-3 max-sm:block max-sm:py-0.5">
                  <span className="text-xs text-subtle sm:hidden">Review impact: </span>
                  {item.reviewImpact ?? <span className="text-muted">Not stated</span>}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
      {extra && (
        <button
          type="button"
          aria-expanded={expanded}
          aria-controls={tableId}
          onClick={() => setExpanded((v) => !v)}
          className="w-full rounded-lg border border-line py-2 text-sm font-medium text-accent hover:bg-surface-muted"
        >
          {expanded ? "Show fewer" : `Show all ${scopes.length} scopes`}
        </button>
      )}
    </div>
  );
}
