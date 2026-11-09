"""SRFax cloud fax -- real API client, honestly gated behind real credentials.

Endpoint, parameter names, and response fields below were pulled directly
from SRFax's own developer docs (srfax.com/api-page/queue_fax/ and
.../get_faxstatus/) during implementation -- not guessed. SRFax's docs do
not publish literal example JSON responses; only the field names (Status,
Result) and their meaning are documented, so the exact example payloads in
this module's docstrings are reconstructions from that spec, not copied
samples.

Requires a real SRFax account. Reads credentials from environment variables
(SRFAX_ACCESS_ID, SRFAX_ACCESS_PWD, SRFAX_CALLER_ID, SRFAX_SENDER_EMAIL).
When unset, every function returns NOT_CONFIGURED -- never a fabricated
"delivered" result. The fax-send endpoint in communications.py previously
always returned status="DELIVERED" regardless of whether any fax vendor was
configured at all; this module replaces that with an honest result.
"""

import base64
import json
import os
import urllib.error
import urllib.parse
import urllib.request
from typing import Any, Dict, List, Optional

SRFAX_ENDPOINT = "https://secure.srfax.com/SRF_SecWebSvc.php"


def _credentials() -> Optional[Dict[str, str]]:
    access_id = os.environ.get("SRFAX_ACCESS_ID")
    access_pwd = os.environ.get("SRFAX_ACCESS_PWD")
    caller_id = os.environ.get("SRFAX_CALLER_ID")
    sender_email = os.environ.get("SRFAX_SENDER_EMAIL")
    if not (access_id and access_pwd and caller_id and sender_email):
        return None
    return {
        "access_id": access_id,
        "access_pwd": access_pwd,
        "caller_id": caller_id,
        "sender_email": sender_email,
    }


def _not_configured() -> Dict[str, Any]:
    return {
        "status": "NOT_CONFIGURED",
        "detail": "SRFAX_ACCESS_ID, SRFAX_ACCESS_PWD, SRFAX_CALLER_ID, and SRFAX_SENDER_EMAIL "
                  "must all be set. Sign up for an SRFax account and confirm which plan tier "
                  "includes the API + BAA before setting these.",
    }


def _post(params: Dict[str, Any]) -> Dict[str, Any]:
    data = urllib.parse.urlencode(params).encode("utf-8")
    req = urllib.request.Request(SRFAX_ENDPOINT, data=data, method="POST",
                                  headers={"User-Agent": "NurseRachel-SRFax/1.0"})
    try:
        with urllib.request.urlopen(req, timeout=30) as resp:
            body = json.loads(resp.read().decode("utf-8"))
    except urllib.error.URLError as exc:
        return {"status": "ERROR", "detail": f"{type(exc).__name__}: {exc}"}
    except json.JSONDecodeError as exc:
        return {"status": "ERROR", "detail": f"Non-JSON response from SRFax: {exc}"}
    except Exception as exc:  # noqa: BLE001
        return {"status": "ERROR", "detail": f"{type(exc).__name__}: {exc}"}

    # SRFax's own Status/Result convention: "Success" or "Failed"
    if body.get("Status") == "Success":
        return {"status": "OK", "result": body.get("Result")}
    return {"status": "FAILED", "detail": body.get("Result"), "raw": body}


def send_fax(
    to_fax_number: str,
    file_name: str,
    file_bytes: bytes,
    cover_page: Optional[str] = None,
    subject: Optional[str] = None,
) -> Dict[str, Any]:
    """Queue a fax for delivery via SRFax's Queue_Fax action. Returns the real
    SRFax FaxDetailsID on success -- use that with get_fax_status() to confirm
    actual delivery, since Queue_Fax only confirms the fax was *queued*."""
    creds = _credentials()
    if not creds:
        return _not_configured()

    params = {
        "action": "Queue_Fax",
        "access_id": creds["access_id"],
        "access_pwd": creds["access_pwd"],
        "sCallerID": creds["caller_id"],
        "sSenderEmail": creds["sender_email"],
        "sFaxType": "SINGLE",
        "sToFaxNumber": to_fax_number,
        "sFileName_1": file_name,
        "sFileContent_1": base64.b64encode(file_bytes).decode("ascii"),
        "sResponseFormat": "JSON",
    }
    if cover_page:
        params["sCoverPage"] = cover_page
    if subject:
        params["sCPSubject"] = subject

    result = _post(params)
    if result["status"] == "OK":
        return {"status": "QUEUED", "fax_details_id": result["result"]}
    return result


def get_fax_status(fax_details_id: str) -> Dict[str, Any]:
    """Check real delivery status for a previously queued fax via Get_FaxStatus."""
    creds = _credentials()
    if not creds:
        return _not_configured()

    params = {
        "action": "Get_FaxStatus",
        "access_id": creds["access_id"],
        "access_pwd": creds["access_pwd"],
        "sFaxDetailsID": fax_details_id,
        "sResponseFormat": "JSON",
    }
    result = _post(params)
    if result["status"] == "OK":
        r = result["result"] or {}
        return {
            "status": "OK",
            "sent_status": r.get("SentStatus"),  # In Progress | Sent | Failed | Sending Email
            "date_queued": r.get("DateQueued"),
            "date_sent": r.get("DateSent"),
            "to_fax_number": r.get("ToFaxNumber"),
            "pages": r.get("Pages"),
            "error_code": r.get("ErrorCode"),
            "raw": r,
        }
    return result
