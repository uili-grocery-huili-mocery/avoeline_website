"use client";

import { useState } from "react";
import { DateField } from "./DateField";
import { fieldClass } from "@/src/lib/ui";

/**
 * Date + time in one value ("YYYY-MM-DDTHH:mm", like a datetime-local input),
 * but the date part is the DD/MM/YYYY DateField so it reads the same on every
 * machine (a native datetime-local shows mm/dd/yyyy on US-locale browsers, QA
 * C-18). An empty time with a date means "that day" (the reader picks start or
 * end of day).
 */
export function DateTimeLocalField({
  id,
  name,
  value,
  defaultValue,
  onChange,
  className = "",
  defaultTime = "",
}: {
  id?: string;
  /** Submits the combined value through a hidden input. */
  name?: string;
  value?: string;
  defaultValue?: string;
  onChange?: (value: string) => void;
  className?: string;
  /** Time used when only a date is picked (e.g. "23:59" for a close). */
  defaultTime?: string;
}) {
  const controlled = value !== undefined;
  const [own, setOwn] = useState(defaultValue ?? "");
  const current = controlled ? value! : own;
  const [datePart, timePart = ""] = String(current || "").split("T");

  const set = (date: string, time: string) => {
    const next = date ? (time ? `${date}T${time.slice(0, 5)}` : date) : "";
    if (!controlled) setOwn(next);
    onChange?.(next);
  };

  return (
    // Wraps: date and time side by side when there is room, the time below it in a
    // narrow column (a fixed 1fr/auto grid pushed the page sideways on tablets).
    <div className={`flex flex-wrap gap-2 ${className}`}>
      <div className="min-w-[9.5rem] flex-1">
        <DateField
          id={id}
          value={datePart || ""}
          onChange={(e) => set(e.target.value, timePart || (e.target.value ? defaultTime : ""))}
        />
      </div>
      <input
        type="time"
        aria-label="Time"
        value={timePart.slice(0, 5)}
        disabled={!datePart}
        onChange={(e) => set(datePart || "", e.target.value)}
        className={`${fieldClass} w-auto flex-none disabled:opacity-50`}
      />
      {name ? <input type="hidden" name={name} value={current || ""} /> : null}
    </div>
  );
}
