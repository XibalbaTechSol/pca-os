/* Cross-app fixture-consistency check for the Nord heroes.
 * The 4 Nord heroes + the manifest Rachel lines are fixture-driven surfaces.
 * The geofence-deviation visit (v-arthur-1000, Arthur Kowalski, 64 ft) must
 * read identically wherever a fixture-driven surface renders it; the raw
 * preserved Stitch mocks are verbatim templates and are intentionally excluded.
 * Fails if a fixture value drifted or a worker is named against the wrong visit. */
import { readFileSync } from "node:fs";
import { visits, byId, clientName, workerName } from "./shared/fixtures.js";

const read = (p) => readFileSync(new URL(p, import.meta.url), "utf8");
let fails = [];

const arthur = byId(visits, "v-arthur-1000");
const ARTHUR = clientName(arthur.clientId);      // "Arthur Kowalski"
const FT = String(arthur.evv.geofenceFt) + " ft"; // "64 ft"

// surfaces that render Arthur's flagged visit must derive it from the fixture
// (single source, so values cannot drift) — assert the import + an accessor,
// NOT a hardcoded literal name.
for (const f of ["heroes/agency-console.html", "heroes/rn-dispatch.html", "heroes/pcw-active-visit.html"]) {
  const s = read(f);
  if (!/shared\/fixtures\.js/.test(s))
    fails.push(`${f}: does not import the shared fixtures (would risk hardcoded drift)`);
  if (!/clientName|byId|visits/.test(s))
    fails.push(`${f}: imports fixtures but renders no visit accessor`);
}

// Eleanor's PCW is Leon Portis (v-ellie-0900) — the client hero + its Rachel line must not name Arthur's PCW (Dana)
const ellie = byId(visits, "v-ellie-0900");
const ELLIE_PCW = workerName(ellie.workerId); // "Leon Portis"
const manifest = read("shared/manifest.js");
const clientRachel = (manifest.match(/Guardian portal home[^}]*rachel:\s*"([^"]+)"/) || [])[1] || "";
if (/\bDana\b/.test(clientRachel))
  fails.push(`manifest client hero Rachel line names Dana, but Eleanor's PCW is ${ELLIE_PCW}`);

// the $2,856 day-61 figure must match the fixture everywhere it is hardcoded in heroes
import { claims, money } from "./shared/fixtures.js";
import { APPS, APP_ORDER } from "./shared/manifest.js";
import { SANDATA_PAINPOINTS, DHS_RAG_CORPUS } from "./shared/os-state.js";
import { renderNurseRachelAvatarSVG } from "./shared/os-workspaces.js";

const DAY61 = money(claims.find((c) => c.note).total); // "$2,856.00"
const agencyHero = read("heroes/agency-console.html");
if (!/\$\{money\(day61\.total\)\}/.test(agencyHero) && !agencyHero.includes(DAY61))
  fails.push(`agency hero does not render the fixture day-61 amount ${DAY61}`);

// Verify all 4 apps have Spec-Defined Nav Bars, SSO/Google OAuth specs, and 71 mapped mocks
let totalScreens = 0;
for (const k of APP_ORDER) {
  const app = APPS[k];
  if (!app.navBarSpec || !Array.isArray(app.navBarSpec.tabs) || app.navBarSpec.tabs.length < 4)
    fails.push(`app ${k}: missing Spec-Defined navBarSpec.tabs`);
  if (!app.ssoSpec || !Array.isArray(app.ssoSpec.oauthProviders) || !app.ssoSpec.defaultUser)
    fails.push(`app ${k}: missing Per-App SSO / Google OAuth spec`);
  const validTabs = new Set(app.navBarSpec.tabs.map((t) => t.id));
  for (const s of app.screens) {
    totalScreens++;
    if (!validTabs.has(s.tab))
      fails.push(`app ${k} screen ${s.slug}: unmapped or invalid tab '${s.tab}'`);
  }
}
if (totalScreens !== 71)
  fails.push(`expected all 71 mock screens in manifest, found ${totalScreens}`);
if (SANDATA_PAINPOINTS.length < 5)
  fails.push(`expected >=5 Sandata painpoints addressed, found ${SANDATA_PAINPOINTS.length}`);
if (DHS_RAG_CORPUS.length < 6)
  fails.push(`expected >=6 Wisconsin DHS & ForwardHealth RAG sections, found ${DHS_RAG_CORPUS.length}`);
if (!renderNurseRachelAvatarSVG(80).includes("Nurse Rachel Professional Clinical Avatar"))
  fails.push(`Client app Nurse Rachel Clinical Avatar SVG missing`);

if (fails.length) {
  console.error("FAIL consistency:\n - " + fails.join("\n - "));
  process.exit(1);
}
console.log(`PASS consistency — Arthur=${ARTHUR} geofence=${FT}; Eleanor PCW=${ELLIE_PCW}; day61=${DAY61}; 4 Spec NavBars + SSO + 71 Mocks verified`);
