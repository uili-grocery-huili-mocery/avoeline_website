"use client";

import { useState } from "react";
import { Download } from "lucide-react";
import { buttonClass } from "@/src/lib/ui";

/**
 * F4: download an "I'm attending" picture for social posts. The first name is drawn
 * only when the person ticks the box; the picture is made on request, never stored.
 */
export function ShareCardLinks({ basePath, fileStem }: { basePath: string; fileStem: string }) {
  const [withName, setWithName] = useState(false);
  const href = (format: "square" | "story") =>
    `${basePath}?format=${format}${withName ? "&name=1" : ""}`;
  return (
    <div className="mt-3 flex flex-col gap-3">
      <label className="flex items-center gap-2 text-sm text-ink">
        <input
          type="checkbox"
          checked={withName}
          onChange={(e) => setWithName(e.target.checked)}
          className="h-4 w-4 accent-current"
        />
        Show my first name on the picture
      </label>
      <div className="flex flex-wrap gap-2">
        <a
          href={href("square")}
          download={`${fileStem}-square.png`}
          className={buttonClass("secondary", "sm")}
        >
          <Download className="h-4 w-4" aria-hidden="true" />
          Square (1080 × 1080)
        </a>
        <a
          href={href("story")}
          download={`${fileStem}-story.png`}
          className={buttonClass("secondary", "sm")}
        >
          <Download className="h-4 w-4" aria-hidden="true" />
          Story (1080 × 1920)
        </a>
      </div>
    </div>
  );
}
