"use client";

import type { ReactNode } from "react";
import { tableCell, tableHead, tableRow } from "@/src/lib/ui";
import type { Column } from "./DataTable";

/**
 * Client variant of DataTable for interactive row clicks.
 * Safe only when the parent is already a Client Component (functions never
 * cross the RSC boundary). Server pages must keep using `DataTable`.
 */
export function ClientDataTable<T>({
  rows,
  columns,
  getKey,
  empty,
  caption,
  onRowClick,
}: {
  rows: T[];
  columns: Column<T>[];
  getKey: (row: T, index: number) => string;
  empty?: ReactNode;
  caption?: string;
  onRowClick?: (row: T) => void;
}) {
  if (rows.length === 0) return <>{empty ?? null}</>;

  return (
    // relative: sr-only labels inside cells are absolutely positioned; without a
    // positioned scroller they escape it and widen the whole page.
    <div className="relative overflow-x-auto">
      {/* Same floor as DataTable: scroll inside the card on small screens. */}
      <table
        className="w-full min-w-full border-collapse text-left"
        style={{ minWidth: `${Math.max(20, columns.length * 6)}rem` }}
      >
        {caption ? <caption className="sr-only">{caption}</caption> : null}
        <thead>
          <tr>
            {columns.map((c, i) => (
              <th
                key={c.key}
                scope="col"
                className={`${tableHead} whitespace-nowrap pt-4 ${c.width ?? ""} ${
                  c.align === "right" ? "text-right" : ""
                } ${i === 0 ? "pl-5" : ""} ${i === columns.length - 1 ? "pr-5" : ""}`}
              >
                {c.header}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row, rowIndex) => (
            <tr
              key={getKey(row, rowIndex)}
              className={`${tableRow}${onRowClick ? " cursor-pointer" : ""}`}
              onClick={
                onRowClick
                  ? (e) => {
                      const el = e.target as HTMLElement;
                      if (el.closest("a, button, input, select, textarea, label")) return;
                      onRowClick(row);
                    }
                  : undefined
              }
            >
              {columns.map((c, i) => (
                <td
                  key={c.key}
                  className={`${tableCell} ${c.width ?? ""} ${
                    c.align === "right" ? "text-right tabular-nums" : ""
                  } ${
                    c.nowrap ? "whitespace-nowrap" : ""
                  } ${i === 0 ? "pl-5" : ""} ${i === columns.length - 1 ? "pr-5" : ""}`}
                >
                  {c.cell(row)}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
