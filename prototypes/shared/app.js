/* Shared behavior for all screens. ES module. */
import { icon } from "./icons.js";
import { mountStandaloneHeroNav } from "./navbars.js";

/** Build the "Rachel just did X" strip. Returns an HTMLElement. */
export function rachelStrip({ did, action, evidenceHref = "#evidence" }) {
  const el = document.createElement("div");
  el.className = "rachel-strip";
  el.innerHTML =
    `<span class="badge-ai">${icon("spark")} Rachel</span>` +
    `<span class="rachel-action">${did ? `<strong>${did}</strong> — ` : ""}${action}</span>` +
    `<a href="${evidenceHref}" title="Signed Behavioral Commitment Chain receipt">View evidence ${icon("shield")}</a>`;
  return el;
}

/** Mount a Rachel strip into [data-rachel] on the page, reading its attributes. */
export function mountShell() {
  mountStandaloneHeroNav();
  document.querySelectorAll("[data-rachel]").forEach((host) => {
    host.replaceChildren(
      rachelStrip({
        did: host.getAttribute("data-rachel-did") || "",
        action: host.getAttribute("data-rachel") || "",
        evidenceHref: host.getAttribute("data-rachel-evidence") || "#evidence",
      })
    );
  });
  // inline-SVG icon slots: <span data-icon="route"></span>
  document.querySelectorAll("[data-icon]").forEach((s) => {
    s.innerHTML = icon(s.getAttribute("data-icon"));
  });
  // mark active tab/nav by current filename
  const here = location.pathname.split("/").pop();
  document.querySelectorAll("[data-nav]").forEach((a) => {
    if (a.getAttribute("href") && a.getAttribute("href").endsWith(here)) {
      a.setAttribute("aria-current", "page");
    }
  });
}

/** Light/dark theme swap by repointing the Nord theme stylesheet. */
export function applyTheme(name) {
  const link = document.getElementById("nord-theme");
  if (!link || !window.__nordThemeBase) return;
  const file = name === "dark" ? "nord-dark.css" : "nord.css";
  link.href = window.__nordThemeBase.path("themes", "10.0.6", file);
  try { localStorage.setItem("nr-theme", name); } catch (e) {}
  document.documentElement.setAttribute("data-nr-theme", name);
}

/** Restore theme: ?theme=dark wins, else saved, else light. */
export function restoreTheme() {
  let saved = "light";
  try { saved = localStorage.getItem("nr-theme") || "light"; } catch (e) {}
  const q = new URLSearchParams(location.search).get("theme");
  if (q === "dark" || q === "light") saved = q;
  if (saved === "dark") applyTheme("dark");
}

/** Countdown/compliance clock. hoursLeft drives the color state. */
export function startClock(el, hoursLeft) {
  const state = hoursLeft < 12 ? "crit" : hoursLeft < 48 ? "warn" : "ok";
  el.classList.add("compliance-clock");
  el.setAttribute("data-state", state);
  const render = (h) => {
    const d = Math.floor(h / 24);
    const r = Math.floor(h % 24);
    el.textContent = d > 0 ? `${d}d ${r}h` : `${Math.max(0, Math.floor(h))}h`;
  };
  render(hoursLeft);
  return state;
}

/** Seconds countdown (e.g. 45s emergency CAD). Calls onZero once. */
export function startCountdown(el, seconds, onZero) {
  let s = seconds;
  el.classList.add("tnum");
  const tick = () => {
    el.textContent = `0:${String(Math.max(0, s)).padStart(2, "0")}`;
    if (s <= 0) { if (onZero) onZero(); return; }
    s -= 1; setTimeout(tick, 1000);
  };
  tick();
}

/** Open/close a <nord-modal id=...> (or any element toggled by [hidden]). */
export function openModal(id) {
  const m = document.getElementById(id);
  if (!m) return;
  if ("open" in m) m.open = true; else m.hidden = false;
}
export function closeModal(id) {
  const m = document.getElementById(id);
  if (!m) return;
  if ("open" in m) m.open = false; else m.hidden = true;
}

// auto-run on DOM ready
if (document.readyState !== "loading") { mountShell(); restoreTheme(); }
else document.addEventListener("DOMContentLoaded", () => { mountShell(); restoreTheme(); });
