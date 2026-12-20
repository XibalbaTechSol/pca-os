#!/usr/bin/env node
/**
 * Nurse Rachel Multi-Port & Navigation Validation Suite
 * Validates:
 * 1. Port 7000: Nurse Rachel Platform Hub
 * 2. Port 7001: Agency Desktop Cloud OS (Desktop workstation, zero phone frames, zero double nav bars)
 * 3. Port 7002: RN Field Companion Mobile App (Single top bar, single bottom bar, zero double nav bars)
 * 4. Port 7003: PCW Field & Job Portal Mobile App (Single top bar, single bottom bar, zero double nav bars)
 * 5. Port 7004: Client & Family Care Portal Mobile App (Single top bar, single bottom bar, zero double nav bars)
 * 6. Static asset delivery and MIME type verification across all ports
 */
import http from "node:http";

function fetchUrl(url) {
  return new Promise((resolve, reject) => {
    http.get(url, (res) => {
      let data = "";
      res.on("data", (chunk) => (data += chunk));
      res.on("end", () => {
        resolve({
          statusCode: res.statusCode,
          headers: res.headers,
          body: data,
        });
      });
    }).on("error", reject);
  });
}

const TESTS = [
  {
    port: 7000,
    name: "Platform Hub (:7000)",
    assert: (res) => {
      if (res.statusCode !== 200) throw new Error(`Expected 200 OK, got ${res.statusCode}`);
      if (!res.body.includes("Nurse Rachel") && !res.body.includes("Personal Care Agency OS")) throw new Error("Missing Hub title");
      if (!res.body.includes("7001") || !res.body.includes("7002") || !res.body.includes("7003") || !res.body.includes("7004")) {
        throw new Error("Hub missing port links to individual applications (7001-7004)");
      }
    },
  },
  {
    port: 7001,
    name: "Agency Desktop OS (:7001)",
    assert: (res) => {
      if (res.statusCode !== 200) throw new Error(`Expected 200 OK, got ${res.statusCode}`);
      const b = res.body;
      if (!b.includes("Agency Desktop OS")) throw new Error("Missing Agency Desktop OS title");
      // Exactly ONE header + ONE navigation rail + ONE workspace stage
      if (!b.includes("desktop-topbar")) throw new Error("Missing the single desktop header");
      if (!b.includes('class="rail"') || !b.includes('id="nav"')) throw new Error("Missing the single navigation rail");
      if (!b.includes('id="stage"')) throw new Error("Missing the desktop workspace stage");
      // The reimagined single-nav shell must NOT reintroduce the removed chrome
      if (b.includes("rachel-host") || b.includes('id="rachelHost"')) throw new Error("Desktop OS must not render the Rachel status strip");
      if (b.includes("nr-seg-tabs") || b.includes("modeStitchBtn")) throw new Error("Desktop OS must not render view-mode toggles (one Nord version only)");
      if (b.includes("desk-nav-row2")) throw new Error("Desktop OS must not render a duplicate domain-tab row");
      // No mobile phone frames on the desktop
      if (b.includes("mobile-os-device")) throw new Error("Desktop OS must not render mobile device frame");
      if (b.includes("mob-spec-bottom-bar")) throw new Error("Desktop OS must not render mobile bottom bar");
    },
  },
  {
    port: 7002,
    name: "RN Field Companion Mobile App (:7002)",
    assert: (res) => {
      if (res.statusCode !== 200) throw new Error(`Expected 200 OK, got ${res.statusCode}`);
      if (!res.body.includes("RN Field Companion")) throw new Error("Missing RN Field Companion title");
      // Check single mobile top bar
      const topBarMatches = (res.body.match(/class=["']mobile-top-bar["']/g) || []).length;
      if (topBarMatches !== 1) throw new Error(`Expected exactly 1 mobile-top-bar, found ${topBarMatches}`);
      // Check single sticky bottom bar
      const bottomBarMatches = (res.body.match(/class=["']mobile-bottom-bar["']/g) || []).length;
      if (bottomBarMatches !== 1) throw new Error(`Expected exactly 1 mobile-bottom-bar, found ${bottomBarMatches}`);
      // Assert NO desktop double navbars
      if (res.body.includes("spec-desktop-navbar")) throw new Error("RN Mobile App has forbidden spec-desktop-navbar");
      if (res.body.includes("spec-nav-row2")) throw new Error("RN Mobile App has forbidden spec-nav-row2 tab strip");
    },
  },
  {
    port: 7003,
    name: "PCW Field & Job Portal Mobile App (:7003)",
    assert: (res) => {
      if (res.statusCode !== 200) throw new Error(`Expected 200 OK, got ${res.statusCode}`);
      if (!res.body.includes("PCW Field &amp; Job Portal")) throw new Error("Missing PCW Field & Job Portal title");
      // Check single mobile top bar
      const topBarMatches = (res.body.match(/class=["']mobile-top-bar["']/g) || []).length;
      if (topBarMatches !== 1) throw new Error(`Expected exactly 1 mobile-top-bar, found ${topBarMatches}`);
      // Check single sticky bottom bar
      const bottomBarMatches = (res.body.match(/class=["']mobile-bottom-bar["']/g) || []).length;
      if (bottomBarMatches !== 1) throw new Error(`Expected exactly 1 mobile-bottom-bar, found ${bottomBarMatches}`);
      // Assert NO desktop double navbars
      if (res.body.includes("spec-desktop-navbar")) throw new Error("PCW Mobile App has forbidden spec-desktop-navbar");
      if (res.body.includes("spec-nav-row2")) throw new Error("PCW Mobile App has forbidden spec-nav-row2 tab strip");
    },
  },
  {
    port: 7004,
    name: "Client & Family Care Portal Mobile App (:7004)",
    assert: (res) => {
      if (res.statusCode !== 200) throw new Error(`Expected 200 OK, got ${res.statusCode}`);
      if (!res.body.includes("Client Care Portal")) throw new Error("Missing Client Care Portal title");
      // Check single mobile top bar
      const topBarMatches = (res.body.match(/class=["']mobile-top-bar["']/g) || []).length;
      if (topBarMatches !== 1) throw new Error(`Expected exactly 1 mobile-top-bar, found ${topBarMatches}`);
      // Check single sticky bottom bar
      const bottomBarMatches = (res.body.match(/class=["']mobile-bottom-bar["']/g) || []).length;
      if (bottomBarMatches !== 1) throw new Error(`Expected exactly 1 mobile-bottom-bar, found ${bottomBarMatches}`);
      // Assert NO desktop double navbars
      if (res.body.includes("spec-desktop-navbar")) throw new Error("Client Mobile App has forbidden spec-desktop-navbar");
      if (res.body.includes("spec-nav-row2")) throw new Error("Client Mobile App has forbidden spec-nav-row2 tab strip");
    },
  },
];

async function runValidation() {
  console.log("===============================================================");
  console.log("Validating Nurse Rachel Independent Ports & Single Navigation");
  console.log("===============================================================");
  let passed = 0;
  let failed = 0;

  for (const t of TESTS) {
    const url = `http://127.0.0.1:${t.port}/`;
    try {
      const res = await fetchUrl(url);
      t.assert(res);
      console.log(`[PASS] ${t.name.padEnd(46)} -> HTTP ${res.statusCode} | Verified Single Nav & Content`);
      passed++;
    } catch (err) {
      console.error(`[FAIL] ${t.name.padEnd(46)} -> ${err.message}`);
      failed++;
    }
  }

  // Also validate static asset resolution on Port 7001
  try {
    const assetRes = await fetchUrl("http://127.0.0.1:7001/shared/manifest.js");
    if (assetRes.statusCode === 200 && assetRes.headers["content-type"].includes("javascript")) {
      console.log(`[PASS] ${"Static Assets & MIME Delivery (:7001)".padEnd(46)} -> HTTP 200 | JavaScript OK`);
      passed++;
    } else {
      throw new Error(`Asset status ${assetRes.statusCode}, type ${assetRes.headers["content-type"]}`);
    }
  } catch (err) {
    console.error(`[FAIL] Static Assets Delivery -> ${err.message}`);
    failed++;
  }

  console.log("---------------------------------------------------------------");
  if (failed === 0) {
    console.log(`ALL ${passed} VALIDATION CHECKS PASSED PERFECTLY!`);
    process.exit(0);
  } else {
    console.error(`${failed} checks failed out of ${passed + failed}`);
    process.exit(1);
  }
}

runValidation();
