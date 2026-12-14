export function logUserAction(
  action: string,
  resourceType: string,
  resourceId: string,
  details: Record<string, unknown> = {},
) {
  const payload = JSON.stringify({
    actor: "Agency Admin",
    action,
    resource_type: resourceType,
    resource_id: resourceId,
    details,
  });
  try {
    if (typeof navigator !== "undefined" && navigator.sendBeacon) {
      const blob = new Blob([payload], { type: "application/json" });
      navigator.sendBeacon("/api/system/audit-logs/client-event", blob);
      return;
    }
    void fetch("/api/system/audit-logs/client-event", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: payload,
      keepalive: true,
    });
  } catch {
    // Telemetry must never break UI interactions
  }
}

let clickListenerInstalled = false;

export function installGlobalUiAuditLogger() {
  if (clickListenerInstalled || typeof document === "undefined") return;
  clickListenerInstalled = true;

  document.addEventListener(
    "click",
    (e) => {
      const target = e.target as HTMLElement | null;
      const btn = target?.closest("button, a") as HTMLElement | null;
      if (!btn) return;
      const label = (
        btn.getAttribute("aria-label") ||
        btn.getAttribute("title") ||
        btn.textContent ||
        ""
      )
        .trim()
        .replace(/\s+/g, " ")
        .slice(0, 80);
      if (!label) return;
      logUserAction("UI_CLICK", "INTERACTION", label, {
        tag: btn.tagName.toLowerCase(),
        path: window.location.pathname,
      });
    },
    true,
  );
}
