#!/usr/bin/env python3
"""Download all official Wisconsin ForwardHealth PDF forms and build an AcroForm manifest.

Fetches the complete ForwardHealth Forms directory from:
  https://www.forwardhealth.wi.gov/WIPortal/Subsystem/Publications/ForwardHealthCommunications.aspx?panel=Forms

Saves PDFs into docs/forwardhealth-forms/ (and mirrors to base repo docs/forwardhealth-forms/),
extracts AcroForm field counts and metadata with pypdf, and writes manifest.json.
"""

import concurrent.futures
import hashlib
import html as html_lib
import json
import re
import shutil
import sys
from pathlib import Path
from typing import Dict, List, Optional, Tuple

import httpx
import pypdf

PORTAL_URL = "https://www.forwardhealth.wi.gov/WIPortal/Subsystem/Publications/ForwardHealthCommunications.aspx?panel=Forms"
BASE_HOST = "https://www.forwardhealth.wi.gov"

FORM_TYPE_CATEGORIES: List[Tuple[str, str]] = [
    ("5", "Prior Authorization"),
    ("2", "HealthCheck"),
    ("9", "Hospice"),
    ("3", "Pharmacy"),
    ("4", "Pharmacy Lock-In"),
    ("6", "Rural Health Clinic"),
    ("8", "School-Based Services"),
    ("7", "Specialized Medical Vehicle"),
    ("1", "ForwardHealth General"),
]

WORKTREE_DOCS_DIR = Path("/mnt/storage/xibalba/Projects/worktrees/personal-care-agency-os/openui-gaia/docs/forwardhealth-forms")
BASE_REPO_DOCS_DIR = Path("/home/xibalba/Projects/personal-care-agency-os/docs/forwardhealth-forms")


def _extract_hidden_inputs(page_html: str) -> Dict[str, str]:
    data: Dict[str, str] = {}
    for m in re.finditer(r'<input[^>]+type="hidden"[^>]*>', page_html, re.I):
        tag = m.group(0)
        nm = re.search(r'name="([^"]+)"', tag)
        vl = re.search(r'value="([^"]*)"', tag)
        if nm:
            data[nm.group(1)] = vl.group(1) if vl else ""
    return data


def _parse_form_rows(page_html: str, category: str) -> List[Dict[str, str]]:
    rows: List[Dict[str, str]] = []
    pattern = re.compile(
        r'<tr[^>]*class="communication-form-(?:alt-)?row"[^>]*>\s*'
        r'<td[^>]*>(.*?)</td>\s*'
        r'<td[^>]*>(.*?)</td>\s*'
        r'<td[^>]*>(.*?)</td>',
        re.S | re.I,
    )
    for m in pattern.finditer(page_html):
        form_num = html_lib.unescape(re.sub(r"<[^>]+>", "", m.group(1))).strip()
        title_raw = html_lib.unescape(re.sub(r"<[^>]+>", "", m.group(2))).strip()
        links_html = m.group(3)
        pdf_match = re.search(r'href="([^"]+)"[^>]*>\s*PDF\s*<', links_html, re.I)
        if not pdf_match:
            pdf_match = re.search(r'href="([^"]+pdf[^"]*)"', links_html, re.I)
        if not form_num or not pdf_match:
            continue
        href = html_lib.unescape(pdf_match.group(1))
        if href.startswith("/"):
            href = BASE_HOST + href
        rev_match = re.search(r"\((\d{2}/\d{2,4})\)\s*$", title_raw)
        rev_date = rev_match.group(1) if rev_match else ""
        clean_title = re.sub(r"\s*\(\d{2}/\d{2,4}\)\s*$", "", title_raw).strip()
        rows.append(
            {
                "form_number": form_num,
                "title": clean_title,
                "revision_date": rev_date,
                "category": category,
                "pdf_url": href,
            }
        )
    return rows


def fetch_catalog() -> Dict[str, Dict[str, str]]:
    catalog: Dict[str, Dict[str, str]] = {}
    with httpx.Client(follow_redirects=True, timeout=30.0, headers={"User-Agent": "Mozilla/5.0"}) as client:
        for type_code, category in FORM_TYPE_CATEGORIES:
            r1 = client.get(PORTAL_URL)
            data = _extract_hidden_inputs(r1.text)
            data["ctl00$MainContent$GenericPageCtrl1$ctl02$CriteriaPanel$ctl00$ctl02$FormType$mb_FormType"] = type_code
            data["ctl00$MainContent$GenericPageCtrl1$ctl02$CriteriaPanel$ctl00$ctl03$Keywords$mb_Keywords"] = ""
            data["ctl00$MainContent$GenericPageCtrl1$ctl02$CriteriaPanel$ctl00$ctl04$SearchButton_input"] = "Search"
            r2 = client.post(PORTAL_URL, data=data)
            rows = _parse_form_rows(r2.text, category)
            print(f"  Category {category:28s} (code={type_code}): {len(rows)} PDF rows", flush=True)
            for row in rows:
                fn = row["form_number"]
                if fn not in catalog:
                    catalog[fn] = row
                else:
                    # Keep specific category over generic "ForwardHealth General"
                    if catalog[fn]["category"] == "ForwardHealth General" and category != "ForwardHealth General":
                        catalog[fn]["category"] = category
    return catalog


def _safe_filename(form_number: str) -> str:
    slug = re.sub(r"[^A-Za-z0-9_-]+", "_", form_number.strip()).strip("_").lower()
    return f"{slug}.pdf"


def download_and_inspect(item: Dict[str, str], out_dir: Path) -> Optional[Dict[str, object]]:
    fn = item["form_number"]
    filename = _safe_filename(fn)
    dest = out_dir / filename
    try:
        if not dest.exists() or dest.stat().st_size < 1000:
            with httpx.Client(follow_redirects=True, timeout=35.0, headers={"User-Agent": "Mozilla/5.0"}) as c:
                r = c.get(item["pdf_url"])
                if r.status_code != 200 or not r.content.startswith(b"%PDF"):
                    return None
                dest.write_bytes(r.content)

        raw = dest.read_bytes()
        if not raw.startswith(b"%PDF"):
            dest.unlink(missing_ok=True)
            return None

        pages = 0
        field_names: List[str] = []
        try:
            reader = pypdf.PdfReader(str(dest))
            pages = len(reader.pages)
            fields = reader.get_fields() or {}
            field_names = list(fields.keys())
        except Exception:
            pages = 1
            field_names = []

        sha = "0x" + hashlib.sha256(raw).hexdigest()[:16]
        size_kb = max(1, round(len(raw) / 1024))
        return {
            "id": fn,
            "formNumber": fn,
            "title": item["title"],
            "authority": "Wisconsin DHS / ForwardHealth",
            "category": item["category"],
            "revisionDate": item["revision_date"] or "Current",
            "filename": filename,
            "pages": pages,
            "fieldsCount": len(field_names),
            "isFillable": len(field_names) > 0,
            "keyFields": field_names[:8],
            "size": f"{size_kb} KB" if size_kb < 1024 else f"{size_kb / 1024:.1f} MB",
            "sha256Seal": sha,
            "sourceUrl": item["pdf_url"],
            "source": "forwardhealth_portal",
        }
    except Exception:
        return None


def main() -> int:
    WORKTREE_DOCS_DIR.mkdir(parents=True, exist_ok=True)
    BASE_REPO_DOCS_DIR.mkdir(parents=True, exist_ok=True)

    print("Fetching ForwardHealth forms catalog...", flush=True)
    catalog = fetch_catalog()
    print(f"Total unique ForwardHealth forms with PDF links: {len(catalog)}", flush=True)

    results: List[Dict[str, object]] = []
    with concurrent.futures.ThreadPoolExecutor(max_workers=12) as pool:
        futures = [pool.submit(download_and_inspect, item, WORKTREE_DOCS_DIR) for item in catalog.values()]
        done_count = 0
        for fut in concurrent.futures.as_completed(futures):
            done_count += 1
            res = fut.result()
            if res:
                results.append(res)
            if done_count % 50 == 0 or done_count == len(futures):
                print(f"  Progress: {done_count}/{len(futures)} (valid PDFs: {len(results)})", flush=True)

    results.sort(key=lambda x: str(x["formNumber"]))
    manifest = {
        "source": PORTAL_URL,
        "total_forms": len(results),
        "fillable_forms": sum(1 for r in results if r["isFillable"]),
        "total_acroform_fields": sum(int(r["fieldsCount"]) for r in results),
        "forms": results,
    }
    manifest_json = json.dumps(manifest, indent=2)
    (WORKTREE_DOCS_DIR / "manifest.json").write_text(manifest_json, encoding="utf-8")

    # Mirror PDFs + manifest into base repo docs/forwardhealth-forms/
    for f in WORKTREE_DOCS_DIR.iterdir():
        if f.is_file():
            shutil.copy2(f, BASE_REPO_DOCS_DIR / f.name)

    print(
        f"DONE: {manifest['total_forms']} PDFs saved ({manifest['fillable_forms']} fillable AcroForms, "
        f"{manifest['total_acroform_fields']} total fields) -> {WORKTREE_DOCS_DIR} & {BASE_REPO_DOCS_DIR}",
        flush=True,
    )
    return 0


if __name__ == "__main__":
    sys.exit(main())
