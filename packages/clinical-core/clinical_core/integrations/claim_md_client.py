"""Claim.MD clearinghouse -- real transport for X12 270/271 eligibility and
837 claims, replacing the fabricated 271 response in forwardhealth_edi.py.

Endpoint, auth, and payload shape below were pulled from Claim.MD's own
published sample code (github.com/Claim-MD/RestAPISamples/Python), since
their prose docs (docs.claim.md) don't actually document the request/
response format -- only the GitHub samples do. Confirmed from that code:

- POST https://www.claim.md/services/elig/   -- X12 270 in, XML-wrapped
  X12 271 text out (`<eligibility data="...">`)
- POST https://www.claim.md/services/upload/ -- X12 837 in, structured XML
  claim/error acknowledgment out
- Auth: a single `AccountKey` form field, not OAuth/API-key-header
- Body: multipart/form-data with `AccountKey` and `File` fields
- Response format: XML, despite Claim.MD marketing this as a "REST API"

Whether Claim.MD is an approved trading partner for Wisconsin ForwardHealth
specifically was NOT confirmed anywhere in this research (see
docs/superpowers/specs/2026-11-09-external-api-access-matrix.md) -- Claim.MD
is payer-agnostic plumbing: it forwards whatever X12 you give it to whichever
payer that X12 names. Getting a real 271 back here confirms the plumbing
works; it does not by itself confirm ForwardHealth-specific approval -- that
still needs a direct question to Claim.MD support once an account exists.
"""

import os
import re
import uuid
import xml.etree.ElementTree as ET
from typing import Any, Dict, List, Optional

CLAIM_MD_HOST = "www.claim.md"
ELIGIBILITY_PATH = "/services/elig/"
CLAIMS_UPLOAD_PATH = "/services/upload/"


def _account_key() -> Optional[str]:
    return os.environ.get("CLAIM_MD_ACCOUNT_KEY")


def _not_configured() -> Dict[str, Any]:
    return {
        "status": "NOT_CONFIGURED",
        "detail": "CLAIM_MD_ACCOUNT_KEY is not set. Sign up at claim.md, confirm Wisconsin "
                  "ForwardHealth trading-partner approval with their support team, then set "
                  "this env var to the Account Key from your Claim.MD account settings.",
    }


def _multipart_post(path: str, filename: str, file_text: str) -> Dict[str, Any]:
    import http.client

    account_key = _account_key()
    if not account_key:
        return _not_configured()

    boundary = f"----NurseRachel{uuid.uuid4().hex}"

    def field(name: str, value: str) -> str:
        return f"--{boundary}\r\nContent-Disposition: form-data; name=\"{name}\"\r\n\r\n{value}\r\n"

    body = field("AccountKey", account_key)
    body += (
        f"--{boundary}\r\n"
        f"Content-Disposition: form-data; name=\"File\"; filename={filename}\r\n\r\n"
        f"{file_text}\r\n"
    )
    body += f"--{boundary}--"

    try:
        conn = http.client.HTTPSConnection(CLAIM_MD_HOST, timeout=30)
        conn.request(
            "POST", path, body,
            {"Content-Type": f"multipart/form-data; boundary={boundary}"},
        )
        resp = conn.getresponse()
        raw = resp.read().decode("utf-8", errors="replace")
        conn.close()
    except Exception as exc:  # noqa: BLE001
        return {"status": "ERROR", "detail": f"{type(exc).__name__}: {exc}"}

    try:
        root = ET.fromstring(raw)
    except ET.ParseError as exc:
        return {"status": "ERROR", "detail": f"Non-XML response from Claim.MD: {exc}", "raw_body": raw}

    return {"status": "OK", "root": root, "raw_body": raw}


def _parse_x12_271_summary(x12_271_text: str) -> Dict[str, Any]:
    """Best-effort extraction of the most decision-relevant fields from a raw
    X12 271 response: EB (Eligibility or Benefit Information) segments.

    This is NOT a full X12 271 parser -- real 271s can carry many EB loops
    for different service types, subscriber vs. dependent levels, and payer-
    specific quirks that weren't tested against a live Claim.MD response
    (no account existed during implementation). It extracts what it can and
    always returns the raw text alongside the parsed summary, so nothing is
    silently lost if the parse misses something real.
    """
    # EB01 code meanings per X12 005010X279A1: 1=Active Coverage, 6=Inactive,
    # I=Non-Covered, and several more specific codes. Only the two most
    # decision-critical ones are mapped by name; everything else is passed
    # through as its raw code rather than guessed at.
    eb_code_meaning = {"1": "ACTIVE_COVERAGE", "6": "INACTIVE_COVERAGE", "I": "NON_COVERED"}

    eb_segments = re.findall(r"EB\*([^~]+)~", x12_271_text)
    parsed_segments = []
    for seg in eb_segments:
        parts = seg.split("*")
        code = parts[0] if parts else ""
        parsed_segments.append({
            "eb01_code": code,
            "meaning": eb_code_meaning.get(code, f"UNMAPPED_CODE_{code}"),
            "raw_segment": f"EB*{seg}~",
        })

    has_active = any(s["meaning"] == "ACTIVE_COVERAGE" for s in parsed_segments)
    has_inactive_only = parsed_segments and not has_active

    aaa_errors = re.findall(r"AAA\*([^~]+)~", x12_271_text)  # request rejection/error segments

    return {
        "eb_segments": parsed_segments,
        "is_active_coverage": has_active if parsed_segments else None,
        "has_rejection": bool(aaa_errors),
        "rejection_segments": aaa_errors,
        "parse_note": "Best-effort EB-segment extraction, not a full 271 parser. "
                      "is_active_coverage=null means no EB segments were found at all "
                      "(check raw_x12_271 and rejection_segments for why).",
    }


def check_eligibility_x12_270(x12_270_text: str) -> Dict[str, Any]:
    """Submit a real X12 270 to Claim.MD and return the real X12 271 response,
    parsed best-effort. Replaces EDI271EligibilityResponse.parse_mock_response(),
    which hardcoded is_active_coverage=True for every member regardless of input."""
    result = _multipart_post(ELIGIBILITY_PATH, "inquiry.270", x12_270_text)
    if result["status"] != "OK":
        return result

    root = result["root"]
    data_attr = None
    for child in root:
        if child.tag == "eligibility":
            data_attr = child.attrib.get("data")
            break

    if data_attr is None:
        return {"status": "ERROR", "detail": "No <eligibility> element in Claim.MD response.",
                "raw_body": result["raw_body"]}

    summary = _parse_x12_271_summary(data_attr)
    return {"status": "RECEIVED_271", "raw_x12_271": data_attr, **summary}


def submit_x12_837(x12_837_text: str) -> Dict[str, Any]:
    """Submit a real X12 837 claims batch to Claim.MD for transmission."""
    result = _multipart_post(CLAIMS_UPLOAD_PATH, "claims.837", x12_837_text)
    if result["status"] != "OK":
        return result

    root = result["root"]
    claims: List[Dict[str, Any]] = []
    errors: List[Dict[str, Any]] = []
    for child in root:
        if child.tag == "claim":
            claim = dict(child.attrib)
            claim["messages"] = [dict(m.attrib) for m in child if m.tag == "messages"]
            claims.append(claim)
        elif child.tag == "error":
            errors.append(dict(child.attrib))

    return {"status": "SUBMITTED", "claims": claims, "errors": errors,
            "accepted_count": len(claims), "error_count": len(errors)}
