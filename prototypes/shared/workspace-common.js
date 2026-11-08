/* Shared Workspace Helpers & Avatar (`workspace-common.js`) */
import { APPS } from "./manifest.js";
import { icon } from "./icons.js";

/** Professional Clinical Avatar SVG for Nurse Rachel AI Agent */
export function renderNurseRachelAvatarSVG(size = 80) {
  return `
    <svg width="${size}" height="${size}" viewBox="0 0 120 120" fill="none" xmlns="http://www.w3.org/2000/svg" aria-label="Nurse Rachel Professional Clinical Avatar">
      <circle cx="60" cy="60" r="58" fill="#EEF2FF" stroke="#6366F1" stroke-width="3"/>
      <!-- Clinical Halo Pulse -->
      <circle cx="60" cy="48" r="34" fill="#E0E7FF"/>
      <!-- Shoulders / Clinical Navy Scrubs & White Lab Coat -->
      <path d="M20 112C23 86 39 76 60 76C81 76 97 86 100 112" fill="#1E293B"/>
      <path d="M30 112C33 90 44 80 60 80C76 80 87 90 90 112" fill="#FFFFFF"/>
      <!-- Scrub V-Neck -->
      <path d="M49 80L60 98L71 80" fill="#3B82F6"/>
      <!-- Stethoscope -->
      <path d="M43 82C43 96 50 104 60 104C70 104 77 96 77 82" stroke="#475569" stroke-width="3.2" stroke-linecap="round"/>
      <circle cx="75" cy="98" r="5.5" fill="#94A3B8" stroke="#1E293B" stroke-width="2"/>
      <!-- RN Gold Clinical Badge -->
      <rect x="33" y="92" width="16" height="10" rx="2" fill="#EEF2FF" stroke="#6366F1" stroke-width="1.5"/>
      <text x="41" y="99.5" text-anchor="middle" fill="#3730A3" font-size="6.5" font-family="sans-serif" font-weight="700">RN AI</text>
      <!-- Neck & Face -->
      <rect x="53" y="64" width="14" height="14" rx="6" fill="#F5CBA7"/>
      <ellipse cx="60" cy="47" rx="20" ry="23" fill="#FAD7BD"/>
      <!-- Professional Hair (Warm Espresso Updo) -->
      <path d="M39 46C39 28 48 20 60 20C72 20 81 28 81 46C81 36 74 30 60 30C46 30 39 36 39 46Z" fill="#2C1E18"/>
      <circle cx="60" cy="19" r="9" fill="#2C1E18"/>
      <!-- Warm Reassuring Eyes & Glasses -->
      <rect x="45" y="41" width="12" height="8" rx="3" stroke="#334155" stroke-width="1.6" fill="rgba(255,255,255,0.35)"/>
      <rect x="63" y="41" width="12" height="8" rx="3" stroke="#334155" stroke-width="1.6" fill="rgba(255,255,255,0.35)"/>
      <line x1="57" y1="45" x2="63" y2="45" stroke="#334155" stroke-width="1.6"/>
      <circle cx="51" cy="45" r="2" fill="#1E293B"/>
      <circle cx="69" cy="45" r="2" fill="#1E293B"/>
      <!-- Warm Smile -->
      <path d="M53 57C55.5 60.5 64.5 60.5 67 57" stroke="#B45309" stroke-width="2.2" stroke-linecap="round"/>
    </svg>
  `;
}

/** Render the Screen Switcher Strip for the current Tab (shows all Stitch Mocks & Nord Heroes in this tab) */
export function renderTabScreenGallery(appKey, tabId, onOpenMock) {
  // Each operational domain surfaces exactly ONE module — its Nord workspace.
  // The alternate Stitch-mock designs are preserved on disk but no longer shown
  // as a duplicate per-section gallery. Return nothing.
  return "";
}

export function wireGalleryButtons(container, onOpenMock) {
  container.querySelectorAll("[data-open-screen]").forEach((btn) => {
    btn.onclick = () => {
      const idx = parseInt(btn.getAttribute("data-open-screen"), 10);
      const mode = btn.getAttribute("data-open-mode") || "stitch";
      if (onOpenMock) onOpenMock(idx, mode);
    };
  });
}

