#!/usr/bin/env python3
"""Local Playwright companion for the Wisconsin Human Services System Gateway.

Security model (see docs/pcst-gateway-automation-security.md):
- Runs ONLY on the screener's workstation, headed. Never on the PCA OS server.
- The screener signs in to WAMS manually in the opened browser. This script
  never asks for, reads, stores, or transmits credentials, cookies, or
  Playwright storage_state. The persistent profile stays on this machine.
- It navigates to the official gateway and pauses. Form filling happens only
  for fields the operator confirms one by one in the terminal, using label
  matching against the live page (no brittle hard-coded state selectors are
  trusted blindly).
- It NEVER clicks submit / release / finalize. The screener reviews every
  value in FSIA and performs the final action themselves.

Usage:
  pip install playwright && playwright install chromium
  python3 tools/pcst_gateway_assist.py --plan pcst-plan.json
  python3 tools/pcst_gateway_assist.py --plan pcst-plan.json --profile ~/.pca-pcst-profile

The plan JSON is downloaded from PCA OS > PCST > Automation Assist. It
contains prepared screen values (PHI) - treat the file like a chart document:
keep it on an encrypted disk and delete it after release.
"""

from __future__ import annotations

import argparse
import json
import sys
from pathlib import Path

GATEWAY_URL = "https://hssgateway.dhs.wisconsin.gov/"
ALLOWED_HOSTS = {
    "hssgateway.dhs.wisconsin.gov",
    "fsia.wisconsin.gov",
    "www.dhs.wisconsin.gov",
}
# Words that must never be auto-clicked, even if a label matches a plan field.
FORBIDDEN_ACTIONS = ("submit", "release", "finalize", "certify", "sign", "delete")


def load_plan(path: Path) -> dict:
    plan = json.loads(path.read_text())
    if plan.get("contains_credentials") or plan.get("auto_submit"):
        raise SystemExit("Refusing plan: it claims credentials or auto-submit.")
    if plan.get("gateway_url") != GATEWAY_URL:
        raise SystemExit(f"Refusing plan: unexpected gateway_url {plan.get('gateway_url')!r}")
    return plan


def confirm(prompt: str) -> bool:
    return input(f"{prompt} [y/N] ").strip().lower() in {"y", "yes"}


def main() -> int:
    ap = argparse.ArgumentParser(description=__doc__)
    ap.add_argument("--plan", required=True, help="Automation plan JSON from PCA OS")
    ap.add_argument("--profile", default=str(Path.home() / ".pca-pcst-profile"),
                    help="Local persistent browser profile dir (stays on this machine)")
    args = ap.parse_args()
    plan = load_plan(Path(args.plan))

    try:
        from playwright.sync_api import sync_playwright
    except ImportError:
        print("Playwright not installed. Run: pip install playwright && playwright install chromium",
              file=sys.stderr)
        return 2

    print("Opening the official Wisconsin Human Services System Gateway.")
    print("Sign in to WAMS yourself in the browser window. This script never sees your password.")
    with sync_playwright() as pw:
        ctx = pw.chromium.launch_persistent_context(args.profile, headless=False)
        page = ctx.pages[0] if ctx.pages else ctx.new_page()
        page.goto(GATEWAY_URL, wait_until="domcontentloaded")
        input("After WAMS sign-in, open FSIA > PCST for the client, then press Enter here... ")

        host = page.url.split("/")[2] if "://" in page.url else ""
        if host not in ALLOWED_HOSTS and not host.endswith(".wisconsin.gov"):
            print(f"Stopping: current host {host!r} is not a Wisconsin state host.")
            ctx.close()
            return 3

        for field in plan.get("fields", []):
            label, value = field.get("label", ""), field.get("value")
            if value in (None, ""):
                continue
            if any(word in label.lower() for word in FORBIDDEN_ACTIONS):
                print(f"Skipping forbidden-action field: {label}")
                continue
            if not confirm(f"Fill '{label}' = {value!r} ?"):
                continue
            try:
                page.get_by_label(label, exact=False).first.fill(str(value), timeout=3000)
                print(f"  filled {label}")
            except Exception:
                print(f"  no unique field matched '{label}' - enter it manually in FSIA.")

        print("\nDone assisting. Review EVERY value in FSIA against the chart.")
        print("This script will not submit or release the screen - that click is yours.")
        input("Press Enter to close the browser when finished... ")
        ctx.close()
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
