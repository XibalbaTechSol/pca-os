#!/usr/bin/env python3
"""Seed the Stitch Clinical Dark UI catalog into MongoDB `ui_screens`.

The manifest (`prototypes/stitch-clinical-dark/manifest.json`) is the source of
truth for every screen and state variant. Each document also carries the
MongoDB collection / FastAPI endpoint that the on-screen runtime bridge binds to
for that screen, parsed from `runtime/mongo-bridge.js` so the two never drift.

Usage:
    MONGODB_URI=... python scripts/seed_ui_screens.py [--dry-run] [--prune]

Idempotent: upserts by `slug`. `--prune` removes catalog documents this script
owns that are no longer present in the manifest.
"""
from __future__ import annotations

import argparse
import json
import pathlib
import re
import sys

ROOT = pathlib.Path(__file__).resolve().parents[1]
MANIFEST = ROOT / "prototypes" / "stitch-clinical-dark" / "manifest.json"
BRIDGE = ROOT / "prototypes" / "stitch-clinical-dark" / "runtime" / "mongo-bridge.js"
OWNER = "stitch-manifest"

ENTRY_RE = re.compile(
    r'"([^"]+)":\s*\{\s*title:\s*"([^"]*)",\s*moduleId:\s*"([^"]*)",\s*'
    r'collection:\s*"([^"]*)",\s*endpoint:\s*"([^"]*)",\s*listKey:\s*(null|"[^"]*")'
)


def parse_bindings() -> dict[str, dict]:
    """Base-slug -> collection/endpoint binding, parsed from the runtime bridge."""
    text = BRIDGE.read_text(encoding="utf-8")
    bindings: dict[str, dict] = {}
    for match in ENTRY_RE.finditer(text):
        slug, title, module_id, collection, endpoint, list_key = match.groups()
        bindings[slug] = {
            "title": title,
            "moduleId": module_id,
            "collection": collection,
            "endpoint": endpoint,
            "listKey": None if list_key == "null" else list_key.strip('"'),
        }
    return bindings


def build_docs() -> list[dict]:
    manifest = json.loads(MANIFEST.read_text(encoding="utf-8"))
    bindings = parse_bindings()
    docs = []
    for order, screen in enumerate(manifest["screens"]):
        base = screen.get("baseSlug") or screen["slug"]
        binding = bindings.get(base, {})
        state = screen.get("state")
        docs.append({
            "slug": screen["slug"],
            "order": order,
            "title": screen["title"],
            "moduleId": screen.get("moduleId") or binding.get("moduleId"),
            "category": screen.get("category"),
            "kind": screen.get("kind", "nav"),
            "baseSlug": base,
            "state": state,
            "isStateVariant": state is not None,
            "subtitle": screen.get("subtitle"),
            "badge": screen.get("badge"),
            "screenId": screen.get("screenId"),
            "htmlFile": screen.get("htmlFile"),
            "screenshotFile": screen.get("screenshotFile"),
            "width": screen.get("width"),
            "height": screen.get("height"),
            "collection": binding.get("collection"),
            "endpoint": binding.get("endpoint"),
            "listKey": binding.get("listKey"),
            "managedBy": OWNER,
        })
    return docs


def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("--dry-run", action="store_true")
    parser.add_argument("--prune", action="store_true")
    parser.add_argument("--env-file", help="Load MONGODB_URI and friends from this .env before connecting")
    args = parser.parse_args()

    if args.env_file:
        from dotenv import load_dotenv

        load_dotenv(args.env_file, override=False)

    docs = build_docs()
    missing = [d["slug"] for d in docs if not d.get("collection")]
    print(f"catalog: {len(docs)} screens ({sum(1 for d in docs if d['isStateVariant'])} state variants)")
    if missing:
        print(f"WARNING: {len(missing)} screens have no bridge binding: {missing[:8]}", file=sys.stderr)
    if args.dry_run:
        print(json.dumps(docs[:3], indent=2))
        return 0

    from clinical_core.db.mongodb import get_mongo_db, is_mongo_available

    if not is_mongo_available(force_check=True):
        print("MongoDB unavailable (MONGODB_URI not set or unreachable)", file=sys.stderr)
        return 2
    db = get_mongo_db()
    if db is None:
        print("MongoDB database handle unavailable", file=sys.stderr)
        return 2

    coll = db["ui_screens"]
    for doc in docs:
        coll.update_one({"slug": doc["slug"]}, {"$set": doc}, upsert=True)
    if args.prune:
        pruned = coll.delete_many({"managedBy": OWNER, "slug": {"$nin": [d["slug"] for d in docs]}})
        print(f"pruned: {pruned.deleted_count}")
    print(f"upserted: {len(docs)} -> {db.name}.ui_screens (total now {coll.count_documents({})})")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
