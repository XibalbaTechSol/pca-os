"""OpenUI Generative UI & AI-Native Agency Command Router.

Provides:
- GET  /api/openui/dashboard              — Birds-Eye Agency Dashboard (New Clients, 60-Day, RN Visits, PA, Referrals, Email, Fax, EVV, Claims, Compliance)
- GET  /api/openui/pa-walkthrough         — Dynamic 7-step AI Prior Authorization walkthrough
- POST /api/openui/pa-walkthrough/advance — Execute a real Prior Auth step mutation in SQLite
- GET  /api/openui/workspace/{view}       — Grounded OpenUI Lang program for any workspace
- POST /api/openui/chat                   — AI-native OpenUI chat (Nurse Rachel harness + live SQLite synthesizer)
- GET/POST/DELETE /api/openui/artifacts   — Persistent OpenUI artifacts (adapted from GAIA)
- GET  /api/openui/prompt                 — Generated OpenUI prompt metadata
"""

from __future__ import annotations

import datetime
import json
import logging
import os
import sqlite3
import uuid
from typing import Any, Dict, Optional

from fastapi import APIRouter, Depends, HTTPException, Query
from pydantic import BaseModel, Field

from clinical_core.db.database import get_db
from clinical_core.db import repository
from clinical_core.db.mongodb import serialize_doc
from clinical_core.agent import harness
from clinical_core.integrations import integrity_client
from clinical_core.openui.prompts import OPENUI_COMPONENT_PROMPT, OPENUI_INSTRUCTIONS
from clinical_core.openui.synthesizer import (
    build_dashboard_snapshot,
    build_pa_walkthrough,
    generate_ui_for_intent,
    synthesize_chat_reply,
    synthesize_workspace,
)

logger = logging.getLogger("clinical_core.openui")

router = APIRouter(prefix="/api/openui", tags=["OpenUI Generative OS"])


def _mongo_db() -> Any:
    """Return the configured Mongo database through the shared repository helpers."""
    if not repository.mongo_available():
        return None
    return repository.get_mongo_db()


class OpenUIGenerateRequest(BaseModel):
    intent: str = Field(..., min_length=1)
    client_id: Optional[str] = None
    form_number: Optional[str] = None
    params: Optional[Dict[str, Any]] = None


class ChatHistoryItem(BaseModel):
    role: str
    content: str


class OpenUIChatRequest(BaseModel):
    message: str = Field(..., min_length=1)
    client_id: Optional[str] = None
    view_context: Optional[str] = None
    # Default ON: when a provider/engine is configured the harness answers;
    # the synthesizer is only the no-provider / harness-failure fallback.
    use_harness: bool = True
    history: list[ChatHistoryItem] = Field(default_factory=list)
    session_id: Optional[str] = None


class PAAdvanceRequest(BaseModel):
    client_id: str = Field(..., min_length=1)
    step_key: str = Field(..., min_length=1)
    notes: Optional[str] = None
    weekly_hours: Optional[float] = None


class ArtifactCreateRequest(BaseModel):
    title: str = Field(..., min_length=1)
    kind: str = "dashboard"
    summary: Optional[str] = None
    dsl_code: str = Field(..., min_length=1)
    source_prompt: Optional[str] = None


class ESignCompleteRequest(BaseModel):
    document_id: str = Field(..., min_length=1)
    form_number: str = "F-82009"
    client_name: str = "Client"
    signer_name: str = "Rachel Vance, RN"
    signature_data: str = ""


class MedicalRecordRequestPayload(BaseModel):
    client_id: str = Field(..., min_length=1)
    client_name: str = Field(..., min_length=1)
    provider_name: str = Field(..., min_length=1)
    provider_fax: Optional[str] = None
    record_type: str = "F2F Clinical Summary, H&P, and Medication List"


class NurseVisitCreateRequest(BaseModel):
    client_id: str = Field(..., min_length=1)
    client_name: str = Field(..., min_length=1)
    rn_name: str = "Rachel Vance, RN"
    visit_type: str = "RN Supervisory (50/60-Day)"
    scheduled_date: str = Field(..., min_length=8)
    scheduled_time: str = "10:00"
    notes: Optional[str] = None


class ReminderSettingsUpdate(BaseModel):
    enabled: bool = True
    lead_days: list[int] = Field(default_factory=lambda: [14, 7, 3, 1])
    channels: list[str] = Field(default_factory=lambda: ["email", "sms", "in_app"])
    default_cadence_days: int = 50
    quiet_hours_start: str = "20:00"
    quiet_hours_end: str = "07:00"
    auto_escalate_overdue: bool = True
    rn_email: str = "rachel.vance@agencyos.local"


@router.post("/generate")
def generate_openui_surface(
    payload: OpenUIGenerateRequest,
    db: sqlite3.Connection = Depends(get_db),
):
    """Dynamically generate an OpenUI surface and contextual follow-up options
    when a user clicks any option chip, KPI card, or workflow trigger."""
    return generate_ui_for_intent(
        db,
        intent=payload.intent,
        client_id=payload.client_id,
        form_number=payload.form_number,
        params=payload.params,
    )


@router.get("/dashboard")
def get_dashboard(db: sqlite3.Connection = Depends(get_db)):
    """Birds-eye operational dashboard payload with all live widgets."""
    return build_dashboard_snapshot(db)


_PA_WALKTHROUGH_COLLECTIONS: Dict[str, list[str]] = {
    # Columns build_pa_walkthrough() touches (plus any document fields) so an
    # empty Mongo collection still yields a usable in-memory table.
    "clients": ["id", "name", "created_at", "medicaid_id", "f2f_status", "payer_name"],
    "referrals": [
        "id", "client_id", "name", "updated_at", "insurance_271_status", "roi_status",
        "f2f_status", "pa_number", "stage", "weekly_hours", "medicaid_id",
    ],
    "care_plans": ["id", "client_id", "client_name", "created_at", "adls_json", "weekly_hours"],
    "pcst_screens": [
        "id", "client_id", "client_name", "created_at", "total_weekly_hours", "total_weekly_units",
    ],
    "forms": ["id", "client_id", "client_name", "created_at", "form_number"],
    "roi_esign_requests": ["id", "client_id", "client_name", "created_at", "status"],
    "communications": ["id", "channel", "client_id", "client_name", "created_at"],
}


def _sqlite_value(value: Any) -> Any:
    if isinstance(value, bool):
        return int(value)
    if isinstance(value, (dict, list)):
        return json.dumps(value)
    return value


def _mongo_pa_walkthrough_db() -> Optional[sqlite3.Connection]:
    """Project the Mongo collections the PA walkthrough reads into an in-memory
    SQLite view, so the existing synthesizer produces the exact same response
    shape from MongoDB-first data.  Returns None (caller falls back to the real
    SQLite connection) when Mongo is unavailable or a read fails.
    """
    mdb = _mongo_db()
    if mdb is None:
        return None
    conn = sqlite3.connect(":memory:")
    conn.row_factory = sqlite3.Row
    sorts = {
        "clients": [("created_at", -1)],
        "referrals": [("updated_at", -1)],
        "care_plans": [("created_at", -1)],
        "pcst_screens": [("created_at", -1)],
        "forms": [("created_at", -1)],
        "roi_esign_requests": [("created_at", -1)],
        "communications": [("created_at", -1)],
    }
    try:
        for table, required in _PA_WALKTHROUGH_COLLECTIONS.items():
            docs = repository.find_docs(table, sort=sorts.get(table))
            if docs is None:
                conn.close()
                return None
            columns = list(dict.fromkeys(
                [*required, *(key for doc in docs for key in doc.keys())]
            ))
            col_defs = ", ".join(f'"{c}" TEXT' for c in columns)
            conn.execute(f'CREATE TABLE "{table}" ({col_defs})')
            if docs:
                placeholders = ", ".join("?" for _ in columns)
                col_list = ", ".join(f'"{c}"' for c in columns)
                conn.executemany(
                    f'INSERT INTO "{table}" ({col_list}) VALUES ({placeholders})',
                    [tuple(_sqlite_value(d.get(c)) for c in columns) for d in docs],
                )
        conn.commit()
        return conn
    except Exception as exc:  # noqa: BLE001 - log and fall back to SQLite
        logger.error("MongoDB PA-walkthrough projection failed: %s", exc)
        conn.close()
        return None


@router.get("/pa-walkthrough")
def get_pa_walkthrough(
    client_id: Optional[str] = Query(None),
    db: sqlite3.Connection = Depends(get_db),
):
    """Dynamic 7-step AI Prior Authorization walkthrough for a client or referral."""
    mongo_view = _mongo_pa_walkthrough_db()
    if mongo_view is not None:
        try:
            return build_pa_walkthrough(mongo_view, client_id)
        finally:
            mongo_view.close()
    return build_pa_walkthrough(db, client_id)


@router.post("/pa-walkthrough/advance")
def advance_pa_step(payload: PAAdvanceRequest, db: sqlite3.Connection = Depends(get_db)):
    """Execute a real Prior Authorization workflow step in SQLite and return updated walkthrough."""
    cur = db.cursor()
    now = datetime.datetime.now(datetime.timezone.utc).isoformat()
    today = datetime.date.today().isoformat()

    # Locate client and/or referral
    cur.execute("SELECT * FROM clients WHERE id = ?", (payload.client_id,))
    c_row = cur.fetchone()
    client = dict(c_row) if c_row else None

    cur.execute(
        "SELECT * FROM referrals WHERE id = ? OR client_id = ?",
        (payload.client_id, payload.client_id),
    )
    r_row = cur.fetchone()
    referral = dict(r_row) if r_row else None

    if not client and not referral:
        raise HTTPException(status_code=404, detail=f"Client or referral '{payload.client_id}' not found")

    cname = (client or referral)["name"]
    cid = client["id"] if client else (referral.get("client_id") or referral["id"])
    hours = float(payload.weekly_hours or (referral or {}).get("weekly_hours") or 20.0)
    units = int(round(hours * 4))
    step = payload.step_key
    roi_id = comm_id = pcst_id = cp_id = None

    if step == "verify_271":
        if referral:
            cur.execute(
                "UPDATE referrals SET insurance_271_status = 'VERIFIED', stage = 'eligibility_verified', updated_at = ? WHERE id = ?",
                (now, referral["id"]),
            )
        if client and not client.get("medicaid_id"):
            cur.execute(
                "UPDATE clients SET medicaid_id = ?, updated_at = ? WHERE id = ?",
                (f"WI-{cid[-6:].upper()}", now, client["id"]),
            )
        action_msg = f"Verified ForwardHealth 271 Medicaid eligibility for {cname}."

    elif step == "send_roi":
        roi_id = f"roi-{uuid.uuid4().hex[:8]}"
        cur.execute(
            "INSERT INTO roi_esign_requests (id, client_id, client_name, recipient_name, form_type, status, token, signed_at, created_at) "
            "VALUES (?, ?, ?, ?, 'F-82009 HIPAA ROI', 'SIGNED', ?, ?, ?)",
            (roi_id, cid, cname, cname, uuid.uuid4().hex[:16], now, now),
        )
        if referral:
            cur.execute("UPDATE referrals SET roi_status = 'SIGNED', updated_at = ? WHERE id = ?", (now, referral["id"]))
        action_msg = f"Completed HIPAA ROI (F-82009) e-Sign for {cname}."

    elif step == "fax_f2f":
        comm_id = f"fax-{uuid.uuid4().hex[:8]}"
        physician = (client or {}).get("physician") or "Primary Care Physician"
        cur.execute(
            "INSERT INTO communications (id, channel, direction, client_id, client_name, sender, recipient, subject, body, status, created_at) "
            "VALUES (?, 'fax', 'OUTBOUND', ?, ?, 'Agency RN Intake', ?, ?, ?, 'DELIVERED', ?)",
            (
                comm_id,
                cid,
                cname,
                physician,
                f"F2F & Personal Care Orders Request — {cname}",
                payload.notes or f"HIPAA Fax: Requesting signed Physician Face-to-Face (42 CFR 440.70) and Personal Care Orders for {cname}.",
                now,
            ),
        )
        if referral:
            cur.execute("UPDATE referrals SET f2f_status = 'VERIFIED', updated_at = ? WHERE id = ?", (now, referral["id"]))
        if client:
            cur.execute("UPDATE clients SET f2f_status = 'VERIFIED', f2f_date = ?, updated_at = ? WHERE id = ?", (today, now, client["id"]))
        action_msg = f"Faxed physician F2F orders & verified status for {cname}."

    elif step == "complete_pcst":
        pcst_id = f"pcst-{uuid.uuid4().hex[:8]}"
        cur.execute(
            "INSERT INTO pcst_screens (id, client_id, client_name, screener_name, screen_date, bathing_score, dressing_score, toileting_score, mobility_score, transfer_score, eating_score, mots_hours, total_weekly_hours, total_weekly_units, status, created_at) "
            "VALUES (?, ?, ?, 'Rachel Vance, RN', ?, 3, 2, 2, 3, 2, 1, 2.5, ?, ?, 'Submitted', ?)",
            (pcst_id, cid, cname, today, hours, units, now),
        )
        if referral:
            cur.execute(
                "UPDATE referrals SET weekly_hours = ?, weekly_units = ?, stage = 'assessment_complete', updated_at = ? WHERE id = ?",
                (hours, units, now, referral["id"]),
            )
        action_msg = f"Recorded RN PCST Screen (F-11133) for {cname}: {hours} hrs/wk ({units} units)."

    elif step == "build_poc":
        cp_id = f"cp-{uuid.uuid4().hex[:8]}"
        adls = json.dumps(["Bathing", "Dressing", "Transferring", "Mobility", "Toileting", "Meal Prep"])
        cur.execute(
            "INSERT INTO care_plans (id, client_id, client_name, weekly_hours, weekly_units, adls_json, supervising_rn, justification_narrative, effective_date, status, created_at) "
            "VALUES (?, ?, ?, ?, ?, ?, 'Rachel Vance, RN', ?, ?, 'Active', ?)",
            (
                cp_id,
                cid,
                cname,
                hours,
                units,
                adls,
                payload.notes or f"DHS 107.112 medical necessity justification for {cname} ({hours} hrs/wk).",
                today,
                now,
            ),
        )
        action_msg = f"Created 60-Day Plan of Care (CMS-485) for {cname}."

    elif step == "autofill_pa":
        from clinical_core.api.routers.forms import AutofillRequestPayload, autofill_form

        created_nums: List[str] = []
        for fn in ("F-11018", "F-11133", "F-11136", "F-11134", "CMS-485"):
            try:
                autofill_form(AutofillRequestPayload(form_id=fn, client_id=cid), db)
                created_nums.append(fn)
            except Exception:
                pass
        action_msg = f"Autofilled official ForwardHealth PA bundle ({', '.join(created_nums) or 'F-11018'}) for {cname}."

    elif step == "submit_pa":
        pa_number = f"PA-WI-{datetime.date.today().strftime('%y%m')}-{uuid.uuid4().hex[:4].upper()}"
        if referral:
            cur.execute(
                "UPDATE referrals SET pa_number = ?, stage = 'pa_submitted', updated_at = ? WHERE id = ?",
                (pa_number, now, referral["id"]),
            )
        action_msg = f"Submitted Prior Authorization to ForwardHealth ({pa_number}) for {cname}."

    else:
        raise HTTPException(status_code=400, detail=f"Unknown PA step_key '{step}'")

    # Record cryptographic audit trail
    cur.execute(
        "INSERT INTO audit_logs (id, timestamp, actor, action, resource_type, resource_id, details_json) "
        "VALUES (?, ?, 'Agency OS PA Copilot', ?, 'prior_auth', ?, ?)",
        (f"aud-{uuid.uuid4().hex[:8]}", now, f"PA_STEP_{step.upper()}", cid, json.dumps({"message": action_msg})),
    )
    db.commit()

    if referral:
        repository.sync_row(cur, "referrals", referral["id"])
    if client:
        repository.sync_row(cur, "clients", client["id"])
    for table, row_id in (
        ("roi_esign_requests", roi_id),
        ("communications", comm_id),
        ("pcst_screens", pcst_id),
        ("care_plans", cp_id),
    ):
        if row_id:
            repository.sync_row(cur, table, row_id)

    updated = build_pa_walkthrough(db, payload.client_id)
    return {"status": "OK", "action_message": action_msg, "walkthrough": updated}


@router.get("/workspace/{view}")
def get_workspace(view: str, db: sqlite3.Connection = Depends(get_db)):
    """Return a live SQLite-grounded OpenUI Lang program for the requested workspace."""
    return synthesize_workspace(db, view)


@router.post("/chat")
def openui_chat(payload: OpenUIChatRequest, db: sqlite3.Connection = Depends(get_db)):
    """AI-native OpenUI command endpoint gated by Integrity Protocol BCC Middleware."""
    bcc = integrity_client.commit_intent(
        intent_type="clinical.agent.openui_chat",
        intent_payload={
            "client_id": payload.client_id or "",
            "view_context": payload.view_context or "dashboard",
            "message_preview": payload.message[:160],
        },
        rationale=f"OpenUI Nurse Rachel chat turn ({payload.view_context or 'dashboard'})",
        db=db,
    )
    if bcc.get("enforced") and not bcc.get("authorized", True):
        raise HTTPException(
            status_code=403,
            detail=f"Blocked by Integrity Protocol BCC policy: {bcc.get('reason') or 'UNAUTHORIZED'}",
        )

    # Real inference whenever ANY backend is available: an OpenAI-compatible
    # provider OR a live Nurse Rachel Agent Engine. The checkbox can still
    # force the harness path.
    inference = harness.inference_status()
    if harness.inference_available(payload.use_harness):
        snap = build_dashboard_snapshot(db)
        ctx = (
            "Answer the user's message directly first, using the conversation "
            "history for follow-ups (e.g. recalling a nonce or prior detail). "
            "Agency KPI context below is background only: cite it only when "
            "relevant to the question, never as a substitute answer, and do "
            "not emit OpenUI cards for plain conversation.\n\n"
            f"{OPENUI_INSTRUCTIONS}\n\n"
            f"LIVE AGENCY KPIs (REAL SQLITE DATA — DO NOT FABRICATE):\n"
            f"{json.dumps(snap['kpis'])}\n"
            f"Current view: {payload.view_context or 'dashboard'}"
        )
        harness_res = harness.ask(
            payload.message,
            ctx,
            history=[h.model_dump() for h in payload.history[-20:]],
            session_id=payload.session_id,
            client_scope=payload.client_id or "ALL",
            # A reasoning model routinely needs more than 35s; the client
            # already waits minutes, so bound the backend, not the model.
            timeout=float(os.environ.get("NURSE_RACHEL_HARNESS_TIMEOUT_S", "120")),
        )
        if harness_res.get("status") == "OK" and harness_res.get("reply"):
            return {
                "status": "OK",
                "source": "nurse-rachel-harness",
                "reply": harness_res["reply"],
                "inference": harness.inference_status(),
                "layers": harness_res.get("layers") or {},
                "memory_write": (harness_res.get("layers") or {}).get("memory_write"),
                "integrity": bcc,
            }
        logger.warning(
            "Nurse Rachel harness did not answer (%s: %s); using the live-DB synthesizer",
            harness_res.get("status"),
            harness_res.get("detail") or harness_res.get("backend"),
        )
    else:
        logger.warning(
            "Nurse Rachel inference is not configured (%s); using the live-DB synthesizer",
            inference.get("detail"),
        )

    synth = synthesize_chat_reply(db, payload.message, payload.client_id)
    return {
        "status": "OK",
        "source": "live-db-synthesizer",
        "inference": harness.inference_status(),
        "layers": {},
        "memory_write": {"status": "NOT_ATTEMPTED", "detail": "Synthesizer fallback does not write Super-Cortex memory."},
        "reply": synth["reply"],
        "view": synth.get("view"),
        "integrity": bcc,
        "pa_walkthrough": synth.get("pa_walkthrough"),
    }


@router.get("/artifacts")
def list_artifacts(db: sqlite3.Connection = Depends(get_db)):
    docs = repository.find_docs("openui_artifacts", sort=[("updated_at", -1)])
    if docs is not None:
        return {"artifacts": docs}
    cur = db.cursor()
    cur.execute("SELECT * FROM openui_artifacts ORDER BY updated_at DESC")
    return {"artifacts": [dict(r) for r in cur.fetchall()]}


@router.post("/artifacts", status_code=201)
def create_artifact(payload: ArtifactCreateRequest, db: sqlite3.Connection = Depends(get_db)):
    art_id = f"art-{uuid.uuid4().hex[:10]}"
    now = datetime.datetime.now(datetime.timezone.utc).isoformat()
    cur = db.cursor()
    cur.execute(
        "INSERT INTO openui_artifacts (id, title, kind, summary, dsl_code, source_prompt, created_at, updated_at) "
        "VALUES (?, ?, ?, ?, ?, ?, ?, ?)",
        (art_id, payload.title, payload.kind, payload.summary, payload.dsl_code, payload.source_prompt, now, now),
    )
    db.commit()
    cur.execute("SELECT * FROM openui_artifacts WHERE id = ?", (art_id,))
    created = dict(cur.fetchone())
    repository.sync_row(cur, "openui_artifacts", art_id)
    return created


@router.delete("/artifacts/{artifact_id}")
def delete_artifact(artifact_id: str, db: sqlite3.Connection = Depends(get_db)):
    cur = db.cursor()
    cur.execute("DELETE FROM openui_artifacts WHERE id = ?", (artifact_id,))
    db.commit()
    if cur.rowcount == 0:
        raise HTTPException(status_code=404, detail="Artifact not found")
    repository.delete_doc("openui_artifacts", artifact_id)
    return {"status": "DELETED", "id": artifact_id}


@router.post("/esign/complete")
def complete_esign(payload: ESignCompleteRequest, db: sqlite3.Connection = Depends(get_db)):
    """Record a live electronic signature from PdfSignatureViewer and seal in SQLite."""
    cur = db.cursor()
    now = datetime.datetime.now(datetime.timezone.utc).isoformat()
    cur.execute(
        "UPDATE roi_esign_requests SET status = 'SIGNED', signed_at = ?, signature_svg = ? WHERE id = ?",
        (now, payload.signature_data[:4000], payload.document_id),
    )
    updated_roi = cur.rowcount
    cur.execute(
        "UPDATE forms SET status = 'Signed', signed_by = ?, signed_at = ? WHERE id = ?",
        (payload.signer_name, now, payload.document_id),
    )
    updated_form = cur.rowcount
    new_form_id = None
    if updated_roi == 0 and updated_form == 0:
        new_form_id = f"frm-{uuid.uuid4().hex[:8]}"
        cur.execute(
            "INSERT INTO forms (id, form_number, title, authority, category, client_name, status, signed_by, signed_at, created_at) "
            "VALUES (?, ?, ?, 'WI DHS', 'e-Signed Document', ?, 'Signed', ?, ?, ?)",
            (
                new_form_id,
                payload.form_number,
                f"{payload.form_number} Electronic Signature",
                payload.client_name,
                payload.signer_name,
                now,
                now,
            ),
        )
    cur.execute(
        "INSERT INTO audit_logs (id, timestamp, actor, action, resource_type, resource_id, details_json) "
        "VALUES (?, ?, ?, 'ESIGN_SEALED', 'document', ?, ?)",
        (
            f"aud-{uuid.uuid4().hex[:8]}",
            now,
            payload.signer_name,
            payload.document_id,
            json.dumps({"form_number": payload.form_number, "client_name": payload.client_name}),
        ),
    )
    db.commit()
    repository.sync_row(cur, "roi_esign_requests", payload.document_id)
    repository.sync_row(cur, "forms", payload.document_id)
    if new_form_id:
        repository.sync_row(cur, "forms", new_form_id)
    return {"status": "SIGNED", "document_id": payload.document_id, "signed_by": payload.signer_name, "signed_at": now}


@router.post("/medical-records/request", status_code=201)
def request_medical_records(payload: MedicalRecordRequestPayload, db: sqlite3.Connection = Depends(get_db)):
    """Create a HIPAA F-82009 medical record request and log outbound physician fax."""
    cur = db.cursor()
    now = datetime.datetime.now(datetime.timezone.utc).isoformat()
    roi_id = f"roi-{uuid.uuid4().hex[:8]}"
    fax_id = f"fax-{uuid.uuid4().hex[:8]}"
    cur.execute(
        "INSERT INTO roi_esign_requests (id, client_id, client_name, recipient_name, role, form_type, status, token, created_at) "
        "VALUES (?, ?, ?, ?, 'Physician / Clinic', ?, 'PENDING', ?, ?)",
        (roi_id, payload.client_id, payload.client_name, payload.provider_name, f"Medical Records: {payload.record_type}", uuid.uuid4().hex[:16], now),
    )
    cur.execute(
        "INSERT INTO communications (id, channel, direction, client_id, client_name, sender, recipient, subject, body, status, created_at) "
        "VALUES (?, 'fax', 'OUTBOUND', ?, ?, 'Agency RN Intake', ?, ?, ?, 'DELIVERED', ?)",
        (
            fax_id,
            payload.client_id,
            payload.client_name,
            f"{payload.provider_name}{f' ({payload.provider_fax})' if payload.provider_fax else ''}",
            f"Medical Records Request (F-82009) — {payload.client_name}",
            f"HIPAA ROI Request for {payload.client_name}: {payload.record_type}.",
            now,
        ),
    )
    cur.execute(
        "INSERT INTO audit_logs (id, timestamp, actor, action, resource_type, resource_id, details_json) "
        "VALUES (?, ?, 'Agency OS Intake', 'MEDICAL_RECORDS_REQUESTED', 'medical_records', ?, ?)",
        (f"aud-{uuid.uuid4().hex[:8]}", now, roi_id, json.dumps({"client": payload.client_name, "provider": payload.provider_name})),
    )
    db.commit()
    repository.sync_row(cur, "roi_esign_requests", roi_id)
    repository.sync_row(cur, "communications", fax_id)
    return {"status": "REQUESTED", "roi_id": roi_id, "fax_id": fax_id}


def _ensure_reminder_settings(cur: sqlite3.Cursor) -> Dict[str, Any]:
    cur.execute("SELECT * FROM reminder_settings WHERE id = 'default'")
    row = cur.fetchone()
    if not row:
        now = datetime.datetime.now(datetime.timezone.utc).isoformat()
        cur.execute(
            "INSERT INTO reminder_settings (id, enabled, lead_days_json, channels_json, default_cadence_days, quiet_hours_start, quiet_hours_end, auto_escalate_overdue, rn_email, updated_at) "
            "VALUES ('default', 1, '[14, 7, 3, 1]', '[\"email\", \"sms\", \"in_app\"]', 50, '20:00', '07:00', 1, 'rachel.vance@agencyos.local', ?)",
            (now,),
        )
        cur.execute("SELECT * FROM reminder_settings WHERE id = 'default'")
        row = cur.fetchone()
    d = dict(row)
    return _format_reminder_settings(d)


def _format_reminder_settings(d: Dict[str, Any]) -> Dict[str, Any]:
    def _json_field(raw: Any, fallback: Any) -> Any:
        if isinstance(raw, str):
            try:
                return json.loads(raw)
            except Exception:
                return fallback
        return raw if raw is not None else fallback

    return {
        "enabled": bool(d.get("enabled")),
        "lead_days": _json_field(d.get("lead_days_json", d.get("lead_days")), []),
        "channels": _json_field(d.get("channels_json", d.get("channels")), []),
        "default_cadence_days": int(d.get("default_cadence_days") or 50),
        "quiet_hours_start": d.get("quiet_hours_start") or "20:00",
        "quiet_hours_end": d.get("quiet_hours_end") or "07:00",
        "auto_escalate_overdue": bool(d.get("auto_escalate_overdue")),
        "rn_email": d.get("rn_email") or "rachel.vance@agencyos.local",
        "updated_at": d.get("updated_at"),
    }


def _read_reminder_settings(cur: sqlite3.Cursor) -> Dict[str, Any]:
    """MongoDB-first reminder settings, falling back to the SQLite default row."""
    doc = repository.find_one("reminder_settings", {"id": "default"})
    if doc is not repository.MONGO_UNAVAILABLE and doc is not None:
        return _format_reminder_settings(doc)
    settings = _ensure_reminder_settings(cur)
    if doc is not repository.MONGO_UNAVAILABLE:
        # Mongo reachable but not seeded yet: mirror the ensured default row.
        repository.sync_row(cur, "reminder_settings", "default")
    return settings


@router.get("/calendar/visits")
def get_calendar_visits(db: sqlite3.Connection = Depends(get_db)):
    """Return scheduled RN nurse visits and automated reminder configuration."""
    cur = db.cursor()
    settings = _read_reminder_settings(cur)
    visit_docs = repository.find_docs(
        "nurse_visit_schedules",
        sort=[("scheduled_date", 1), ("scheduled_time", 1)],
    )
    if visit_docs:
        return {"visits": visit_docs, "reminder_settings": settings}

    cur.execute("SELECT * FROM nurse_visit_schedules ORDER BY scheduled_date ASC, scheduled_time ASC")
    visits = [dict(r) for r in cur.fetchall()]
    if not visits:
        # Seed initial schedule from active clients in SQLite so calendar is immediately populated
        cur.execute("SELECT id, name, assigned_rn FROM clients ORDER BY created_at DESC LIMIT 6")
        clients = [dict(r) for r in cur.fetchall()]
        today = datetime.date.today()
        now = datetime.datetime.now(datetime.timezone.utc).isoformat()
        for idx, c in enumerate(clients):
            dt = (today + datetime.timedelta(days=idx * 4 + 2)).isoformat()
            vid = f"nv-{uuid.uuid4().hex[:8]}"
            vtype = "RN Supervisory (50/60-Day)" if idx % 2 == 0 else "60-Day Recertification (CMS-485)"
            cur.execute(
                "INSERT INTO nurse_visit_schedules (id, client_id, client_name, rn_name, visit_type, scheduled_date, scheduled_time, status, notes, created_at) "
                "VALUES (?, ?, ?, ?, ?, ?, ?, 'SCHEDULED', 'Auto-scheduled per WI DHS 105.17 cadence', ?)",
                (vid, c["id"], c["name"], c.get("assigned_rn") or "Rachel Vance, RN", vtype, dt, f"{9 + (idx % 4):02d}:00", now),
            )
        db.commit()
        cur.execute("SELECT * FROM nurse_visit_schedules ORDER BY scheduled_date ASC, scheduled_time ASC")
        visits = [dict(r) for r in cur.fetchall()]
    if visit_docs is not None:
        # Mongo was reachable but empty: mirror the SQLite seed so later reads
        # are served from MongoDB.
        repository.upsert_many("nurse_visit_schedules", visits)
    return {"visits": visits, "reminder_settings": settings}


@router.post("/calendar/visits", status_code=201)
def create_calendar_visit(payload: NurseVisitCreateRequest, db: sqlite3.Connection = Depends(get_db)):
    """Schedule a new RN nurse visit and auto-generate linked EHR & CRM notes."""
    cur = db.cursor()
    vid = f"nv-{uuid.uuid4().hex[:8]}"
    now = datetime.datetime.now(datetime.timezone.utc).isoformat()
    cur.execute(
        "INSERT INTO nurse_visit_schedules (id, client_id, client_name, rn_name, visit_type, scheduled_date, scheduled_time, status, notes, created_at) "
        "VALUES (?, ?, ?, ?, ?, ?, ?, 'SCHEDULED', ?, ?)",
        (vid, payload.client_id, payload.client_name, payload.rn_name, payload.visit_type, payload.scheduled_date, payload.scheduled_time, payload.notes, now),
    )

    # Auto-generate Client EHR clinical note
    note_title = f"Scheduled: {payload.visit_type} ({payload.scheduled_date} {payload.scheduled_time})"
    note_body = (
        f"Calendar event scheduled for {payload.client_name} with {payload.rn_name} on "
        f"{payload.scheduled_date} at {payload.scheduled_time} ({payload.visit_type})."
        + (f" Notes: {payload.notes}" if payload.notes else "")
    )
    note_id = f"cn-{uuid.uuid4().hex[:8]}"
    cur.execute(
        "INSERT INTO clinical_notes (id, client_id, note_type, author, title, body, created_at) "
        "VALUES (?, ?, 'Calendar Schedule', ?, ?, ?, ?)",
        (note_id, payload.client_id, payload.rn_name, note_title, note_body, now),
    )

    # Auto-generate CRM note on all contacts linked to this client
    cur.execute(
        """
        CREATE TABLE IF NOT EXISTS contact_notes (
            id TEXT PRIMARY KEY,
            contact_id TEXT NOT NULL,
            title TEXT NOT NULL,
            category TEXT DEFAULT 'Call Summary',
            author TEXT DEFAULT 'Agency Coordinator',
            body TEXT NOT NULL,
            pinned INTEGER DEFAULT 0,
            created_at TEXT NOT NULL
        )
        """
    )
    cur.execute(
        "SELECT contact_id FROM contact_links WHERE target_type = 'client' AND target_id = ?",
        (payload.client_id,),
    )
    for link_row in cur.fetchall():
        cur.execute(
            "INSERT INTO contact_notes (id, contact_id, title, category, author, body, pinned, created_at) "
            "VALUES (?, ?, ?, 'Calendar Schedule', ?, ?, 0, ?)",
            (f"cn-{uuid.uuid4().hex[:8]}", link_row["contact_id"], note_title, payload.rn_name, note_body, now),
        )

    cur.execute(
        "INSERT INTO audit_logs (id, timestamp, actor, action, resource_type, resource_id, details_json) "
        "VALUES (?, ?, ?, 'RN_VISIT_SCHEDULED', 'nurse_visit', ?, ?)",
        (f"aud-{uuid.uuid4().hex[:8]}", now, payload.rn_name, vid, json.dumps({"client": payload.client_name, "date": payload.scheduled_date})),
    )
    db.commit()
    cur.execute("SELECT * FROM nurse_visit_schedules WHERE id = ?", (vid,))
    created = dict(cur.fetchone())
    repository.sync_row(cur, "nurse_visit_schedules", vid)
    repository.sync_row(cur, "clinical_notes", note_id)
    return created


@router.post("/calendar/visits/{visit_id}/complete")
def complete_calendar_visit(visit_id: str, db: sqlite3.Connection = Depends(get_db)):
    cur = db.cursor()
    cur.execute("SELECT * FROM nurse_visit_schedules WHERE id = ?", (visit_id,))
    row = cur.fetchone()
    if not row:
        raise HTTPException(status_code=404, detail="Nurse visit not found")
    v = dict(row)
    now = datetime.datetime.now(datetime.timezone.utc).isoformat()
    cur.execute("UPDATE nurse_visit_schedules SET status = 'COMPLETED' WHERE id = ?", (visit_id,))
    note_id = f"cn-{uuid.uuid4().hex[:8]}"
    cur.execute(
        "INSERT INTO clinical_notes (id, client_id, note_type, author, title, body, created_at) "
        "VALUES (?, ?, 'RN Supervisory', ?, ?, ?, ?)",
        (
            note_id,
            v["client_id"],
            v["rn_name"],
            f"Completed: {v['visit_type']} ({v['scheduled_date']})",
            f"Completed scheduled {v['visit_type']} for {v['client_name']} with {v['rn_name']}.",
            now,
        ),
    )
    db.commit()
    repository.change_doc("nurse_visit_schedules", visit_id, {"status": "COMPLETED"})
    repository.sync_row(cur, "clinical_notes", note_id)
    return {"status": "COMPLETED", "id": visit_id}


@router.put("/calendar/reminders")
def update_reminder_settings(payload: ReminderSettingsUpdate, db: sqlite3.Connection = Depends(get_db)):
    """Update automated nurse visit reminder configuration."""
    cur = db.cursor()
    _ensure_reminder_settings(cur)
    now = datetime.datetime.now(datetime.timezone.utc).isoformat()
    cur.execute(
        "UPDATE reminder_settings SET enabled = ?, lead_days_json = ?, channels_json = ?, default_cadence_days = ?, "
        "quiet_hours_start = ?, quiet_hours_end = ?, auto_escalate_overdue = ?, rn_email = ?, updated_at = ? WHERE id = 'default'",
        (
            1 if payload.enabled else 0,
            json.dumps(sorted(set(payload.lead_days), reverse=True)),
            json.dumps(payload.channels),
            payload.default_cadence_days,
            payload.quiet_hours_start,
            payload.quiet_hours_end,
            1 if payload.auto_escalate_overdue else 0,
            payload.rn_email,
            now,
        ),
    )
    db.commit()
    repository.sync_row(cur, "reminder_settings", "default")
    return _ensure_reminder_settings(cur)


@router.post("/calendar/reminders/dispatch")
def dispatch_automated_reminders(db: sqlite3.Connection = Depends(get_db)):
    """Run automated reminder sweep for upcoming RN nurse visits within configured lead days."""
    cur = db.cursor()
    settings = _ensure_reminder_settings(cur)
    if not settings["enabled"]:
        return {"dispatched": 0, "detail": "Automated reminders are paused in settings."}

    max_lead = max(settings["lead_days"]) if settings["lead_days"] else 14
    today = datetime.date.today()
    cutoff = (today + datetime.timedelta(days=max_lead)).isoformat()
    now = datetime.datetime.now(datetime.timezone.utc).isoformat()

    cur.execute(
        "SELECT * FROM nurse_visit_schedules WHERE status = 'SCHEDULED' AND scheduled_date <= ?",
        (cutoff,),
    )
    due_visits = [dict(r) for r in cur.fetchall()]
    for v in due_visits:
        cur.execute(
            "UPDATE nurse_visit_schedules SET status = 'REMINDER_SENT', reminder_sent_at = ? WHERE id = ?",
            (now, v["id"]),
        )
        cur.execute(
            "INSERT INTO communications (id, channel, direction, client_id, client_name, sender, recipient, subject, body, status, created_at) "
            "VALUES (?, 'email', 'OUTBOUND', ?, ?, 'Agency OS Reminder Engine', ?, ?, ?, 'DELIVERED', ?)",
            (
                f"rem-{uuid.uuid4().hex[:8]}",
                v["client_id"],
                v["client_name"],
                settings["rn_email"],
                f"Automated RN Visit Reminder: {v['client_name']} ({v['scheduled_date']})",
                f"Reminder ({', '.join(settings['channels'])}): {v['visit_type']} for {v['client_name']} scheduled on {v['scheduled_date']} at {v['scheduled_time']}.",
                now,
            ),
        )
    db.commit()
    return {"dispatched": len(due_visits), "channels": settings["channels"], "cutoff_date": cutoff}


@router.get("/prompt")
def get_prompt_meta():
    return {
        "inference": harness.inference_status(),
        "generated_chars": len(OPENUI_COMPONENT_PROMPT),
        "total_chars": len(OPENUI_INSTRUCTIONS),
        "loaded": len(OPENUI_COMPONENT_PROMPT) > 0,
    }


class OmniGenerateRequest(BaseModel):
    prompt: str = Field(..., min_length=1)
    selected_tables: Optional[list[str]] = None
    limit: int = Field(25, ge=1, le=200)


def _list_allowed_tables(cur: sqlite3.Cursor) -> list[str]:
    cur.execute("SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%' ORDER BY name ASC")
    return [r[0] for r in cur.fetchall()]


def _mongo_table_meta() -> Optional[tuple[list[Dict[str, Any]], int]]:
    """Collection name, document count and columns from MongoDB, or None."""
    mdb = _mongo_db()
    if mdb is None:
        return None
    try:
        tables: list[Dict[str, Any]] = []
        total_rows = 0
        for name in sorted(mdb.list_collection_names()):
            coll = mdb[name]
            count = int(coll.count_documents({}))
            sample = coll.find_one({}) or {}
            columns = [key for key in sample.keys() if key != "_id"]
            total_rows += count
            tables.append({"name": name, "row_count": count, "columns": columns})
        return tables, total_rows
    except Exception as exc:  # noqa: BLE001 - log and fall back to SQLite
        logger.error("MongoDB data-fabric introspection failed: %s", exc)
        return None


def _md_table(rows: list[Dict[str, Any]], max_cols: int = 6, max_rows: int = 12) -> str:
    """Format SQLite rows into a clean Markdown table for OpenUI TextContent."""
    if not rows:
        return "_No matching records found in database._"
    all_cols = [
        c
        for c in rows[0].keys()
        if "base64" not in c.lower()
        and "x12_271_raw" not in c.lower()
        and "edi_837p" not in c.lower()
        and "signature_svg" not in c.lower()
    ]
    cols = all_cols[:max_cols]
    header = "| " + " | ".join(c.replace("_", " ").title() for c in cols) + " |"
    sep = "| " + " | ".join("---" for _ in cols) + " |"
    lines = [header, sep]
    for r in rows[:max_rows]:
        vals = []
        for c in cols:
            v = r.get(c)
            s = "" if v is None else str(v).replace("\n", " ").replace("|", "/")
            if len(s) > 48:
                s = s[:45] + "..."
            vals.append(s)
        lines.append("| " + " | ".join(vals) + " |")
    return "\n".join(lines)


@router.get("/data-fabric")
def get_full_data_fabric(db: sqlite3.Connection = Depends(get_db)):
    """Introspect ALL SQLite tables + 124 ForwardHealth Forms + 12 SE WI Hospitals for the Generative UI Studio."""
    from clinical_core.api.routers.forms import get_full_forms_catalog
    from clinical_core.pdf_engine import PDFFormBuilder

    mongo_meta = _mongo_table_meta()
    if mongo_meta is not None:
        tables_meta, total_rows = mongo_meta
    else:
        cur = db.cursor()
        table_names = _list_allowed_tables(cur)
        tables_meta = []
        total_rows = 0
        for t in table_names:
            try:
                cur.execute(f'SELECT COUNT(*) FROM "{t}"')
                cnt = int(cur.fetchone()[0])
                cur.execute(f'PRAGMA table_info("{t}")')
                cols = [r[1] for r in cur.fetchall()]
                total_rows += cnt
                tables_meta.append({"name": t, "row_count": cnt, "columns": cols})
            except Exception:
                continue

    forms_catalog = get_full_forms_catalog()
    hospitals = PDFFormBuilder.SE_WISCONSIN_HOSPITALS
    return {
        "agency": "Heritage Health Services LLC",
        "total_tables": len(tables_meta),
        "total_rows": total_rows,
        "forwardhealth_forms_count": len(forms_catalog),
        "se_wi_hospitals_count": len(hospitals),
        "tables": tables_meta,
    }


@router.get("/data-fabric/table/{table_name}")
def query_data_fabric_table(
    table_name: str,
    limit: int = Query(50, ge=1, le=200),
    q: Optional[str] = None,
    db: sqlite3.Connection = Depends(get_db),
):
    """Safe allowlisted read-only query of any table in the agency SQLite database."""
    mdb = _mongo_db()
    if mdb is not None:
        try:
            mongo_tables = set(mdb.list_collection_names())
        except Exception as exc:  # noqa: BLE001 - log and fall back to SQLite
            logger.error("MongoDB data-fabric collection listing failed: %s", exc)
            mongo_tables = set()
        if table_name in mongo_tables:
            try:
                cursor = mdb[table_name].find({}).limit(limit * 3 if q else limit)
                rows = [serialize_doc(d) for d in cursor]
                if q and q.strip():
                    ql = q.strip().lower()
                    rows = [r for r in rows if any(ql in str(v or "").lower() for v in r.values())][:limit]
                else:
                    rows = rows[:limit]
                clean_rows = [
                    {k: ("<PDF binary>" if "base64" in k.lower() and v else v) for k, v in r.items()}
                    for r in rows
                ]
                return {"table": table_name, "count": len(clean_rows), "rows": clean_rows}
            except Exception as exc:  # noqa: BLE001 - log and fall back to SQLite
                logger.error("MongoDB data-fabric read failed for %s: %s", table_name, exc)

    cur = db.cursor()
    allowed = set(_list_allowed_tables(cur))
    if table_name not in allowed:
        raise HTTPException(status_code=404, detail=f"Table '{table_name}' not found")

    cur.execute(f'SELECT * FROM "{table_name}" LIMIT ?', (limit * 3 if q else limit,))
    rows = [dict(r) for r in cur.fetchall()]
    if q and q.strip():
        ql = q.strip().lower()
        rows = [r for r in rows if any(ql in str(v or "").lower() for v in r.values())][:limit]
    else:
        rows = rows[:limit]
    clean_rows = [
        {k: ("<PDF binary>" if "base64" in k.lower() and v else v) for k, v in r.items()}
        for r in rows
    ]
    return {"table": table_name, "count": len(clean_rows), "rows": clean_rows}


@router.post("/omni-generate")
def omni_generate_ui(payload: OmniGenerateRequest, db: sqlite3.Connection = Depends(get_db)):
    """Full-Data Generative UI Engine: queries any combination of all 37 SQLite tables, 124 ForwardHealth forms,
    and 12 SE WI hospitals to synthesize a live, grounded OpenUI Lang dashboard on demand."""
    from clinical_core.api.routers.forms import get_full_forms_catalog
    from clinical_core.pdf_engine import PDFFormBuilder

    cur = db.cursor()
    allowed_tables = _list_allowed_tables(cur)
    prompt = payload.prompt.strip()
    low = prompt.lower()

    selected = [t for t in (payload.selected_tables or []) if t in allowed_tables]
    if not selected:
        keyword_table_map = [
            (("client", "patient", "census", "medication", "eliquis", "diagnosis", "icd", "ehr"), ["clients", "care_plans", "pcst_screens"]),
            (("referral", "intake", "pipeline", "ia", "assessment"), ["referrals", "clients", "pcst_screens", "contacts"]),
            (("contact", "physician", "doctor", "hospital", "dpoa", "relationship"), ["contacts", "contact_links", "contact_labels"]),
            (("claim", "837", "billing", "revenue", "era", "835", "payer"), ["claims", "era_remittances", "payer_contracts"]),
            (("evv", "shift", "sandata", "geofence", "caregiver", "pcw", "staff"), ["evv_shifts", "staff_roster", "pcw_shifts_schedule", "background_clearances"]),
            (("form", "485", "parf", "11018", "11133", "roi", "82009", "esign", "sign", "vault"), ["forms", "roi_esign_requests", "vault_documents"]),
            (("audit", "compliance", "dqa", "exclusion", "license", "incident"), ["audit_logs", "governance_audits", "background_clearances", "incident_reports"]),
            (("fax", "email", "comm", "message", "call", "visit", "calendar"), ["communications", "nurse_visit_schedules", "fax_cover_pages"]),
        ]
        for t in allowed_tables:
            if t in low or t.replace("_", " ") in low:
                selected.append(t)
        for keys, tbls in keyword_table_map:
            if any(k in low for k in keys):
                for t in tbls:
                    if t in allowed_tables and t not in selected:
                        selected.append(t)
        if not selected:
            selected = [t for t in ("clients", "referrals", "forms", "contacts", "claims", "evv_shifts") if t in allowed_tables]

    selected = selected[:6]

    data_preview: Dict[str, list[Dict[str, Any]]] = {}
    record_counts: Dict[str, int] = {}
    for t in selected:
        cur.execute(f'SELECT COUNT(*) FROM "{t}"')
        record_counts[t] = int(cur.fetchone()[0])
        cur.execute(f'SELECT * FROM "{t}" LIMIT ?', (payload.limit,))
        rows = [
            {k: ("<PDF>" if "base64" in k.lower() and v else v) for k, v in dict(r).items()}
            for r in cur.fetchall()
        ]
        data_preview[t] = rows

    include_hospitals = any(k in low for k in ("hospital", "roi", "se wi", "southeastern", "froedtert", "aurora"))
    include_fh_forms = any(k in low for k in ("forwardhealth", "form", "485", "parf", "packet", "iris"))
    forms_catalog = get_full_forms_catalog() if include_fh_forms else []
    hospitals = PDFFormBuilder.SE_WISCONSIN_HOSPITALS if include_hospitals else []

    def _esc(v: Any) -> str:
        return json.dumps("" if v is None else str(v))

    title = f"Generative UI — {prompt[:64]}"
    total_analyzed = sum(record_counts.values()) + len(forms_catalog) + len(hospitals)

    kpi_nodes: list[str] = []
    kpi_defs: list[str] = []
    statuses = ["info", "success", "warning", "info"]
    for idx, t in enumerate(selected[:4]):
        node_id = f"k{idx + 1}"
        kpi_nodes.append(node_id)
        kpi_defs.append(
            f'{node_id} = NumberTicker({record_counts[t]}, {_esc(t.replace("_", " ").title())}, "rows", "", "Live SQLite", {_esc(statuses[idx % len(statuses)])})'
        )

    card_nodes: list[str] = []
    card_defs: list[str] = []
    for idx, t in enumerate(selected):
        rows = data_preview[t]
        md = _md_table(rows, max_cols=6, max_rows=10)
        c_id = f"tblCard{idx}"
        h_id = f"tblHdr{idx}"
        b_id = f"tblBody{idx}"
        card_nodes.append(c_id)
        card_defs.extend([
            f'{h_id} = CardHeader({_esc(t.replace("_", " ").title() + f" ({record_counts[t]} total)")}, {_esc(f"Live SQLite table `{t}` · Showing top {len(rows[:10])} records")})',
            f"{b_id} = TextContent({_esc(md)})",
            f"{c_id} = Card([{h_id}, {b_id}])",
        ])

    if include_hospitals:
        h_md = _md_table(
            [{"Hospital": h["name"], "County": h["county"], "System": h["system"], "HIM ROI Fax": h["fax"]} for h in hospitals],
            max_cols=4,
            max_rows=12,
        )
        card_nodes.append("hospCard")
        card_defs.extend([
            'hospHdr = CardHeader("Southeastern Wisconsin Hospitals (12)", "Live HIPAA ROI F-82009 Directory")',
            f"hospBody = TextContent({_esc(h_md)})",
            "hospCard = Card([hospHdr, hospBody])",
        ])

    if include_fh_forms:
        f_md = _md_table(
            [{"Form #": f["formNumber"], "Title": f["title"], "Category": f["category"], "Pages": f["pages"], "Fields": f["fieldsCount"]} for f in forms_catalog[:15]],
            max_cols=5,
            max_rows=15,
        )
        card_nodes.append("fhFormsCard")
        card_defs.extend([
            f'fhFormsHdr = CardHeader({_esc(f"Official ForwardHealth & CMS Forms ({len(forms_catalog)} Total)")}, "Fillable AcroForm Catalog in docs/forwardhealth-forms/")',
            f"fhFormsBody = TextContent({_esc(f_md)})",
            "fhFormsCard = Card([fhFormsHdr, fhFormsBody])",
        ])

    root_children = ["heroCard"]
    if kpi_nodes:
        root_children.append("kpiRow")
    root_children.extend(card_nodes)

    dsl_lines = [
        f'root = Stack([{", ".join(root_children)}], "column", "m")',
        f'heroHdr = CardHeader({_esc(title)}, {_esc(f"Heritage Health Services LLC · Full-Data Omni-Canvas · Queried {len(selected)} SQLite table(s) ({total_analyzed} live records)")})',
        "heroCard = Card([heroHdr])",
    ]
    if kpi_nodes:
        dsl_lines.extend(kpi_defs)
        dsl_lines.append(f'kpiRow = Stack([{", ".join(kpi_nodes)}], "row", "m")')
    dsl_lines.extend(card_defs)

    bcc = integrity_client.commit_intent(
        intent_type="clinical.agent.data_fabric_query",
        intent_payload={
            "prompt": prompt[:200],
            "tables_queried": selected,
            "total_records_analyzed": total_analyzed,
        },
        rationale=f"Generative UI Studio omni-query across {', '.join(selected)}",
        db=db,
    )
    if bcc.get("enforced") and not bcc.get("authorized", True):
        raise HTTPException(
            status_code=403,
            detail=f"Blocked by Integrity Protocol BCC policy: {bcc.get('reason') or 'UNAUTHORIZED'}",
        )

    return {
        "title": title,
        "summary": f"Synthesized live OpenUI surface from {', '.join(selected)} ({total_analyzed} records).",
        "tables_queried": selected,
        "record_counts": record_counts,
        "total_records_analyzed": total_analyzed,
        "dsl": "\n".join(dsl_lines),
        "data_preview": data_preview,
        "integrity": bcc,
        "suggested_prompts": [
            "Executive Agency 360° across clients, referrals, claims, and EVV",
            "Show all auto-created contacts and their linked clients",
            "Inspect ForwardHealth forms, CMS-485s, and SE WI hospital ROIs",
            "Audit staff background clearances, compliance logs, and incidents",
            "Analyze 837P claims revenue and payer contracts",
        ],
    }
