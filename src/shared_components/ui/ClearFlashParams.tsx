"use client";

import { useEffect } from "react";

/**
 * Plain `<form action>` server actions report back through `?ok=` / `?e=` (see
 * finishForm). Once the banner has rendered, drop those params from the address
 * bar so a reload or a shared link does not show the message again (C-30).
 * replaceState does not navigate, so the banner stays until the next navigation.
 */
export function ClearFlashParams() {
  useEffect(() => {
    const url = new URL(window.location.href);
    if (!url.searchParams.has("ok") && !url.searchParams.has("e")) return;
    url.searchParams.delete("ok");
    url.searchParams.delete("e");
    window.history.replaceState(
      window.history.state,
      "",
      `${url.pathname}${url.search}${url.hash}`,
    );
  }, []);
  return null;
}
