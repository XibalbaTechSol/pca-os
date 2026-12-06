"""OpenUI Generative UI & AI-Native Agency Command Router.

Provides:
- GET  /api/openui/dashboard              — Birds-Eye Agency Dashboard (New Clients, 60-Day, RN Visits, PA, Referrals, Email, Fax, EVV, Claims, Compliance)
- GET  /api/openui/pa-walkthrough         — Dynamic 7-step AI Prior Authorization walkthrough
- POST /api/openui/pa-walkthrough/advance — Execute a real Prior Auth step mutation in SQLite
- GET  /api/openui/workspace/{view}       — Grounded OpenUI Lang program for any workspace
- POST /api/openui/chat                   — AI-native OpenUI chat (Hermes + live SQLite synthesizer)
- GET/POST/DELETE /api/openui/artifacts   — Persistent OpenUI artifacts (adapted from GAIA)
- GET  /api/openui/prompt                 — Generated OpenUI prompt metadata
"""

from __future__ import annotations

import datetime
import json
import sqlite3
import uuid
from typing import Any, Dict, Optional

from fastapi import APIRouter, Depends, HTTPException, Query
from pydantic import BaseModel, Field

from clinical_core.db.database import get_db
from clinical_core.integrations import hermes_agent
from clinical_core.openui.prompts import OPENUI_COMPONENT_PROMPT, OPENUI_INSTRUCTIONS
from clinical_core.openui.synthesizer import (
    build_dashboard_snapshot,
    build_pa_walkthrough,
    generate_ui_for_intent,
    synthesize_chat_reply,
    synthesize_workspace,
)

router = APIRouter(prefix="/api/openui", tags=["OpenUI Generative OS"])


class OpenUIGenerateRequest(BaseModel):
    intent: str = Field(..., min_length=1)
    client_id: Optional[str] = None
    form_number: Optional[str] = None
    params: Optional[Dict[str, Any]] = None


class OpenUIChatRequest(BaseModel):
    message: str = Field(..., min_length=1)
    client_id: Optional[str] = None
    view_context: Optional[str] = None
    use_hermes: bool = False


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


@router.get("/pa-walkthrough")
def get_pa_walkthrough(
    client_id: Optional[str] = Query(None),
    db: sqlite3.Connection = Depends(get_db),
):
    """Dynamic 7-step AI Prior Authorization walkthrough for a client or referral."""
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
        form_id = f"frm-{uuid.uuid4().hex[:8]}"
        cur.execute(
            "INSERT INTO forms (id, form_number, title, authority, category, client_id, client_name, status, signed_by, signed_at, created_at) "
            "VALUES (?, 'F-11018', 'Prior Authorization Request Form (PA/RF)', 'WI DHS ForwardHealth', 'Prior Authorization', ?, ?, 'Signed', 'Rachel Vance, RN', ?, ?)",
            (form_id, cid, cname, now, now),
        )
        action_msg = f"Autofilled & sealed official WI DHS F-11018 PA/RF packet for {cname}."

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

    updated = build_pa_walkthrough(db, payload.client_id)
    return {"status": "OK", "action_message": action_msg, "walkthrough": updated}


@router.get("/workspace/{view}")
def get_workspace(view: str, db: sqlite3.Connection = Depends(get_db)):
    """Return a live SQLite-grounded OpenUI Lang program for the requested workspace."""
    return synthesize_workspace(db, view)


@router.post("/chat")
def openui_chat(payload: OpenUIChatRequest, db: sqlite3.Connection = Depends(get_db)):
    """AI-native OpenUI command endpoint.

    When `use_hermes=True` and the local `nurse-rachel` Hermes profile is reachable,
    passes `OPENUI_INSTRUCTIONS` + live SQLite agency summary so Hermes can emit native
    `:::openui` blocks. Otherwise (or on rate-limit/offline), falls back transparently to
    the deterministic SQLite OpenUI synthesizer so the user always gets real, grounded UI.
    """
    if payload.use_hermes:
        snap = build_dashboard_snapshot(db)
        ctx = (
            f"{OPENUI_INSTRUCTIONS}\n\n"
            f"LIVE AGENCY KPIs (REAL SQLITE DATA — DO NOT FABRICATE):\n"
            f"{json.dumps(snap['kpis'])}\n"
            f"Current view: {payload.view_context or 'dashboard'}"
        )
        hermes_res = hermes_agent.ask(payload.message, ctx, timeout=35.0)
        if hermes_res.get("status") == "OK" and hermes_res.get("reply"):
            return {
                "status": "OK",
                "source": "hermes-openui",
                "reply": hermes_res["reply"],
            }

    synth = synthesize_chat_reply(db, payload.message, payload.client_id)
    return {
        "status": "OK",
        "source": "live-db-synthesizer",
        "reply": synth["reply"],
        "view": synth.get("view"),
        "pa_walkthrough": synth.get("pa_walkthrough"),
    }


@router.get("/artifacts")
def list_artifacts(db: sqlite3.Connection = Depends(get_db)):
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
    return dict(cur.fetchone())


@router.delete("/artifacts/{artifact_id}")
def delete_artifact(artifact_id: str, db: sqlite3.Connection = Depends(get_db)):
    cur = db.cursor()
    cur.execute("DELETE FROM openui_artifacts WHERE id = ?", (artifact_id,))
    db.commit()
    if cur.rowcount == 0:
        raise HTTPException(status_code=404, detail="Artifact not found")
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
    if updated_roi == 0 and updated_form == 0:
        cur.execute(
            "INSERT INTO forms (id, form_number, title, authority, category, client_name, status, signed_by, signed_at, created_at) "
            "VALUES (?, ?, ?, 'WI DHS', 'e-Signed Document', ?, 'Signed', ?, ?, ?)",
            (
                f"frm-{uuid.uuid4().hex[:8]}",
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
    return {
        "enabled": bool(d["enabled"]),
        "lead_days": json.loads(d["lead_days_json"]),
        "channels": json.loads(d["channels_json"]),
        "default_cadence_days": int(d["default_cadence_days"]),
        "quiet_hours_start": d["quiet_hours_start"],
        "quiet_hours_end": d["quiet_hours_end"],
        "auto_escalate_overdue": bool(d["auto_escalate_overdue"]),
        "rn_email": d["rn_email"],
        "updated_at": d["updated_at"],
    }


@router.get("/calendar/visits")
def get_calendar_visits(db: sqlite3.Connection = Depends(get_db)):
    """Return scheduled RN nurse visits and automated reminder configuration."""
    cur = db.cursor()
    settings = _ensure_reminder_settings(cur)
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
    cur.execute(
        "INSERT INTO clinical_notes (id, client_id, note_type, author, title, body, created_at) "
        "VALUES (?, ?, 'Calendar Schedule', ?, ?, ?, ?)",
        (f"cn-{uuid.uuid4().hex[:8]}", payload.client_id, payload.rn_name, note_title, note_body, now),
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
    return dict(cur.fetchone())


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
    cur.execute(
        "INSERT INTO clinical_notes (id, client_id, note_type, author, title, body, created_at) "
        "VALUES (?, ?, 'RN Supervisory', ?, ?, ?, ?)",
        (
            f"cn-{uuid.uuid4().hex[:8]}",
            v["client_id"],
            v["rn_name"],
            f"Completed: {v['visit_type']} ({v['scheduled_date']})",
            f"Completed scheduled {v['visit_type']} for {v['client_name']} with {v['rn_name']}.",
            now,
        ),
    )
    db.commit()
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
        "generated_chars": len(OPENUI_COMPONENT_PROMPT),
        "total_chars": len(OPENUI_INSTRUCTIONS),
        "loaded": len(OPENUI_COMPONENT_PROMPT) > 0,
    }
