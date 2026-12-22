"""Sandata Alt-EVV v3.4 -- real REST transport, built directly from the WI
DHS Third-Party Alt-EVV Addendum v2.6 PDF (read in full during this session,
not guessed): RESTful JSON over HTTPS, HTTP Basic auth, a required Account
header, separate client/employee/visit endpoints with UAT and Prod base
URLs, and a POST-then-GET-status workflow.

Confirmed from the spec (section 11, Technical Companion and Examples):
- Auth: `Authorization: Basic base64(username:password)` + `Account: <id>`
  (or `EntityGuid` for multi-account vendors) + `Content-Type: application/json`
- Endpoints accept JSON POST; each has a matching GET .../status?uuid=<uuid>
- Visit/Client submissions are arrays (even for one record)

Gated behind SANDATA_USERNAME, SANDATA_PASSWORD, SANDATA_ACCOUNT env vars.
Honest NOT_CONFIGURED until a pilot agency has actually sponsored
certification and issued real UAT credentials -- see the matrix doc for why
that's a business step (landing a pilot agency), not just an engineering one.
SANDATA_ENV=uat (default) or prod selects the base URL.
"""

import base64
import json
import os
import urllib.error
import urllib.request
from typing import Any, Dict, List, Optional

BASE_URLS = {
    "uat": "https://uat-api.sandata.com/interfaces/intake",
    "prod": "https://api.sandata.com/interfaces/intake",
}


def _credentials() -> Optional[Dict[str, str]]:
    username = os.environ.get("SANDATA_USERNAME")
    password = os.environ.get("SANDATA_PASSWORD")
    account = os.environ.get("SANDATA_ACCOUNT")
    if not (username and password and account):
        return None
    return {"username": username, "password": password, "account": account}


def is_configured() -> bool:
    return _credentials() is not None


def environment() -> str:
    return os.environ.get("SANDATA_ENV", "uat").lower()


def _not_configured() -> Dict[str, Any]:
    return {
        "status": "NOT_CONFIGURED",
        "detail": "SANDATA_USERNAME, SANDATA_PASSWORD, and SANDATA_ACCOUNT are not all set. "
                  "A pilot agency must first sponsor Alt-EVV certification with Sandata "
                  "(WiAltEVV@Sandata.com / 855-705-2407) before any credentials exist to set here.",
    }


def _base_url() -> str:
    env = os.environ.get("SANDATA_ENV", "uat").lower()
    return BASE_URLS.get(env, BASE_URLS["uat"])


def _request(method: str, url: str, body: Optional[bytes] = None) -> Dict[str, Any]:
    creds = _credentials()
    if not creds:
        return _not_configured()

    auth = base64.b64encode(f"{creds['username']}:{creds['password']}".encode()).decode()
    headers = {
        "Authorization": f"Basic {auth}",
        "Account": creds["account"],
        "Content-Type": "application/json",
    }
    req = urllib.request.Request(url, data=body, method=method, headers=headers)
    try:
        with urllib.request.urlopen(req, timeout=30) as resp:
            return {"status": "OK", "http_status": resp.status, "body": json.loads(resp.read().decode("utf-8"))}
    except urllib.error.HTTPError as exc:
        try:
            err_body = json.loads(exc.read().decode("utf-8"))
        except Exception:  # noqa: BLE001
            err_body = None
        return {"status": "REJECTED", "http_status": exc.code, "body": err_body, "detail": str(exc)}
    except urllib.error.URLError as exc:
        return {"status": "ERROR", "detail": f"{type(exc).__name__}: {exc}"}
    except Exception as exc:  # noqa: BLE001
        return {"status": "ERROR", "detail": f"{type(exc).__name__}: {exc}"}


def submit_visits(visit_records: List[Dict[str, Any]]) -> Dict[str, Any]:
    """POST one or more Visit JSON records. Per the spec, the response carries
    a UUID to poll for acceptance/rejection -- it is NOT itself a delivery
    confirmation. Call check_status('visits', uuid) afterward."""
    url = f"{_base_url()}/visits/rest/api/v1.1"
    result = _request("POST", url, json.dumps(visit_records).encode("utf-8"))
    return result


def submit_clients(client_records: List[Dict[str, Any]]) -> Dict[str, Any]:
    """POST one or more Client JSON records."""
    url = f"{_base_url()}/clients/rest/api/v1.1"
    return _request("POST", url, json.dumps(client_records).encode("utf-8"))


def check_status(entity: str, uuid: str) -> Dict[str, Any]:
    """GET real processing status for a previously POSTed batch. entity is
    'visits', 'clients', or 'employees'."""
    if entity not in ("visits", "clients", "employees"):
        return {"status": "ERROR", "detail": f"Unknown entity '{entity}' -- must be visits, clients, or employees."}
    url = f"{_base_url()}/{entity}/rest/api/v1.1/status?uuid={uuid}"
    return _request("GET", url)


def build_visit_record(
    *,
    provider_id: str,
    visit_other_id: str,
    sequence_id: int,
    employee_identifier: str,
    client_id: str,
    procedure_code: str,
    visit_time_zone: str,
    payer_id: str,
    payer_program: str,
    call_in_datetime: Optional[str],
    call_out_datetime: Optional[str],
    call_in_lat: Optional[float],
    call_in_lng: Optional[float],
    call_out_lat: Optional[float],
    call_out_lng: Optional[float],
) -> Dict[str, Any]:
    """Build one Visit JSON record matching the spec's required fields.
    Per spec section 3 ("Client Payer Information"/"Client Address"/"Client
    Phone" segments are ONLY required when no prior authorization exists),
    this deliberately omits those segments -- Nurse Rachel's referrals
    already carry a PA number before a visit is ever billed, so the simpler,
    required-fields-only shape applies.
    """
    calls = []
    if call_in_datetime:
        calls.append({
            "CallExternalID": f"{visit_other_id}-IN",
            "CallDateTime": call_in_datetime,
            "CallAssignment": "Time In",
            "CallType": "Other",
            "ProcedureCode": procedure_code,
            "ClientIdentifierOnCall": client_id,
            "CallLatitude": call_in_lat,
            "CallLongitude": call_in_lng,
        })
    if call_out_datetime:
        calls.append({
            "CallExternalID": f"{visit_other_id}-OUT",
            "CallDateTime": call_out_datetime,
            "CallAssignment": "Time Out",
            "CallType": "Other",
            "ProcedureCode": procedure_code,
            "ClientIdentifierOnCall": client_id,
            "CallLatitude": call_out_lat,
            "CallLongitude": call_out_lng,
        })

    return {
        "ProviderIdentification": {"ProviderQualifier": "MedicaidID", "ProviderID": provider_id},
        "VisitOtherID": visit_other_id,
        "SequenceID": sequence_id,
        "EmployeeQualifier": "EmployeeCustomID",
        "EmployeeIdentifier": employee_identifier,
        "ClientIDQualifier": "ClientCustomID",
        "ClientID": client_id,
        "ClientOtherID": client_id,
        "VisitCancelledIndicator": False,
        "PayerID": payer_id,
        "PayerProgram": payer_program,
        "ProcedureCode": procedure_code,
        "VisitTimeZone": visit_time_zone,
        "Calls": calls,
    }
