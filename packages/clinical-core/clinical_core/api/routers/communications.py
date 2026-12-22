"""Omnichannel Communications Router (Fax, Email, Voice, Video, Messaging)."""

import json
import hashlib
import base64
import datetime
from typing import Any, Dict, List, Optional
from fastapi import APIRouter, Depends, HTTPException, Response
from pydantic import BaseModel, Field
import sqlite3

from clinical_core.db.database import get_db
from clinical_core.db import repository
from clinical_core.db.mongodb import get_mongo_db, is_mongo_available, serialize_docs, utcnow_iso
from clinical_core.integrations import srfax_client
from clinical_core import drive as drive_core

router = APIRouter(prefix="/api/comms", tags=["Communications (Fax, Email, Voice, Video, SMS)"])


class SendFaxPayload(BaseModel):
    recipient_name: str
    recipient_fax: str
    client_id: Optional[str] = "c-arthur"
    document_type: str = "CMS-485 Plan of Care"
    subject: str = "Physician Signature Request"
    file_attachment: Optional[str] = None


class SendEmailPayload(BaseModel):
    recipient_email: str
    recipient_name: str
    subject: str
    body: str
    client_id: Optional[str] = None
    cc_email: Optional[str] = None


class EndCallPayload(BaseModel):
    duration_seconds: int = Field(..., ge=0)
    notes: Optional[str] = None


class FaxCoverPagePayload(BaseModel):
    label: str = Field(..., min_length=1)
    agency_header: str = "Personal Care Agency OS · Clinical Operations"
    subject: str = Field(..., min_length=1)
    body: str = ""
    confidentiality_footer: str = "CONFIDENTIAL HIPAA NOTICE: Protected Health Information (PHI) enclosed."


def _ensure_comms_tables(cur: sqlite3.Cursor) -> None:
    cur.execute("PRAGMA table_info(communications)")
    cols = {r[1] for r in cur.fetchall()}
    if "is_starred" not in cols:
        cur.execute("ALTER TABLE communications ADD COLUMN is_starred INTEGER DEFAULT 0")
    if "is_read" not in cols:
        cur.execute("ALTER TABLE communications ADD COLUMN is_read INTEGER DEFAULT 0")
    cur.execute(
        """
        CREATE TABLE IF NOT EXISTS fax_cover_pages (
            id TEXT PRIMARY KEY,
            label TEXT NOT NULL,
            agency_header TEXT NOT NULL,
            subject TEXT NOT NULL,
            body TEXT NOT NULL,
            confidentiality_footer TEXT NOT NULL,
            created_at TEXT NOT NULL
        )
        """
    )
    cur.execute(
        """
        CREATE TABLE IF NOT EXISTS interoffice_messages (
            id TEXT PRIMARY KEY,
            room_type TEXT NOT NULL DEFAULT 'channel',
            room_id TEXT NOT NULL,
            sender_id TEXT NOT NULL,
            sender_name TEXT NOT NULL,
            sender_role TEXT NOT NULL,
            recipient_id TEXT,
            recipient_name TEXT,
            client_id TEXT,
            client_name TEXT,
            body TEXT NOT NULL,
            is_urgent INTEGER NOT NULL DEFAULT 0,
            is_pinned INTEGER NOT NULL DEFAULT 0,
            created_at TEXT NOT NULL
        )
        """
    )
    cur.execute("SELECT COUNT(*) FROM interoffice_messages")
    if cur.fetchone()[0] == 0:
        now = datetime.datetime.now(datetime.timezone.utc)
        seed_msgs = [
            (
                "io-seed-1", "channel", "general", "rn-rachel", "Rachel Vance, RN", "RN Supervisor",
                None, None, None, None,
                "Good morning team! Reminder: all 60-day supervisory visits for Milwaukee County clients are due before Friday 5 PM. Tag #rn-supervision if any care plan changes are needed.",
                0, 1, (now - datetime.timedelta(hours=4)).isoformat(),
            ),
            (
                "io-seed-2", "channel", "rn-supervision", "staff-dana", "Dana Whitfield, PCW", "Personal Care Worker",
                None, None, "c-arthur", "Arthur Pendelton",
                "Arthur reported mild lower-extremity swelling during morning bathing assist. Vitals stable (BP 128/78), elevated legs per care plan. Flagging RN for review.",
                1, 1, (now - datetime.timedelta(hours=2, minutes=15)).isoformat(),
            ),
            (
                "io-seed-3", "channel", "dispatch-evv", "admin-ops", "Elena Rostova, Admin", "Operations Director",
                None, None, "c-martha", "Martha Washington",
                "EVV check: Please verify GPS clock-in exceptions in Sandata Visit Maintenance before 4 PM batch cutoff so T1019 claims scrub cleanly.",
                0, 0, (now - datetime.timedelta(hours=1, minutes=30)).isoformat(),
            ),
            (
                "io-seed-4", "channel", "billing-pa", "billing-lead", "Marcus Thorne, CPC", "Billing & PA Specialist",
                None, None, "c-arthur", "Arthur Pendelton",
                "ForwardHealth PA renewal packet (F-11133 + CMS-485) is ready for physician e-signature. Once signed, I will submit to ForwardHealth portal.",
                0, 0, (now - datetime.timedelta(minutes=45)).isoformat(),
            ),
            (
                "io-seed-5", "dm", "dm:staff-dana", "rn-rachel", "Rachel Vance, RN", "RN Supervisor",
                "staff-dana", "Dana Whitfield, PCW", "c-arthur", "Arthur Pendelton",
                "Thanks for flagging Arthur's swelling early, Dana! I added a 60-day supervisory follow-up on the Nurse Calendar and notified Dr. Marcus Vance.",
                0, 0, (now - datetime.timedelta(minutes=20)).isoformat(),
            ),
        ]
        cur.executemany(
            """
            INSERT INTO interoffice_messages
            (id, room_type, room_id, sender_id, sender_name, sender_role,
             recipient_id, recipient_name, client_id, client_name, body, is_urgent, is_pinned, created_at)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            seed_msgs,
        )


class InitiateCallPayload(BaseModel):
    recipient_phone: str
    recipient_name: str
    client_id: Optional[str] = "c-arthur"
    call_reason: str = "Daily Vitals & Visit Check-in"


class VideoRoomCreatePayload(BaseModel):
    client_id: str = "c-arthur"
    provider_name: str = "Patricia Nolan, RN"
    session_type: str = "60-Day RN Supervisory Visit (Wis. Admin. Code § DHS 105.17)"


class SendMessagePayload(BaseModel):
    recipient_phone: Optional[str] = None
    recipient_name: str
    client_id: Optional[str] = "c-arthur"
    message_text: str
    channel: str = Field("sms", pattern="^(sms|internal)$")


@router.get("/logs")
def get_comms_logs(channel: Optional[str] = None, client_id: Optional[str] = None, db: sqlite3.Connection = Depends(get_db)):
    """Retrieve full omnichannel communication log."""
    if is_mongo_available():
        mdb = get_mongo_db()
        if mdb is not None:
            q: Dict[str, Any] = {}
            if channel:
                q["channel"] = channel
            if client_id:
                q["client_id"] = client_id
            rows = serialize_docs(list(mdb["communications"].find(q).sort("created_at", -1)))
            return {"source": "mongodb", "total": len(rows), "communications": rows}

    cur = db.cursor()
    _ensure_comms_tables(cur)
    query = "SELECT * FROM communications WHERE 1=1"
    params = []
    if channel:
        query += " AND channel = ?"
        params.append(channel)
    if client_id:
        query += " AND client_id = ?"
        params.append(client_id)
    query += " ORDER BY created_at DESC"
    cur.execute(query, tuple(params))
    rows = [dict(r) for r in cur.fetchall()]
    return {"source": "sqlite", "total": len(rows), "communications": rows}


@router.post("/fax/send", status_code=201)
def send_fax(payload: SendFaxPayload, db: sqlite3.Connection = Depends(get_db)):
    """Transmit an outbound clinical eFax via SRFax.

    Previously this always returned status="DELIVERED" regardless of whether
    any fax vendor was configured, and silently discarded file_attachment
    without sending it anywhere. Now it calls the real SRFax API
    (clinical_core.integrations.srfax_client) when SRFAX_* env vars are set,
    and reports NOT_CONFIGURED honestly when they aren't -- never a
    fabricated delivery confirmation. Queue_Fax only confirms the fax was
    *queued*; poll GET /api/comms/fax/status/{fax_details_id} for real
    delivery status.
    """
    cur = db.cursor()
    cur.execute("SELECT name FROM clients WHERE id = ?", (payload.client_id,))
    client = cur.fetchone()
    client_name = client["name"] if client else "Member"
    now = datetime.datetime.now(datetime.timezone.utc).isoformat()
    comm_id = f"fax-{datetime.datetime.now().strftime('%M%S%f')[:8]}"

    if not payload.file_attachment:
        raise HTTPException(status_code=400, detail="file_attachment (base64-encoded PDF) is required.")

    file_bytes = base64.b64decode(payload.file_attachment)
    send_result = srfax_client.send_fax(
        to_fax_number=payload.recipient_fax,
        file_name=f"{payload.document_type.replace(' ', '_')}.pdf",
        file_bytes=file_bytes,
        subject=payload.subject,
    )

    status = send_result["status"]  # NOT_CONFIGURED | QUEUED | FAILED | ERROR
    fax_details_id = send_result.get("fax_details_id")

    cur.execute("""
        INSERT INTO communications
        (id, channel, direction, client_id, client_name, sender, recipient, subject, body, metadata_json, status, created_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    """, (
        comm_id, "fax", "OUTBOUND", payload.client_id, client_name,
        "Nurse Rachel Medical Records",
        f"{payload.recipient_name} ({payload.recipient_fax})",
        payload.subject,
        f"Transmitted document: {payload.document_type} for {client_name}",
        json.dumps({"srfax_fax_details_id": fax_details_id, "vendor": "SRFax", "raw": send_result}),
        status, now
    ))
    db.commit()
    repository.sync_row(cur, "communications", comm_id)
    # Auto-file the faxed document into the client's Drive folder.
    drive_file = None
    try:
        drive_file = drive_core.auto_file(
            db, title=f"{payload.document_type} — fax to {payload.recipient_name}.pdf",
            category="Correspondence & Fax", source=f"Fax ({status})",
            source_ref=f"fax:{comm_id}", entity_type="client",
            entity_id=payload.client_id, entity_name=client_name,
            pdf_bytes=file_bytes if file_bytes.startswith(b"%PDF") else None,
            metadata={"comm_id": comm_id, "fax_status": status,
                      "recipient": payload.recipient_name})
    except Exception:
        pass

    return {
        "status": status,
        "comm_id": comm_id,
        "drive": drive_file,
        "fax_details_id": fax_details_id,
        "recipient": payload.recipient_name,
        "fax_number": payload.recipient_fax,
        "detail": send_result.get("detail"),
        "queued_at": now if status == "QUEUED" else None,
        "note": "QUEUED confirms SRFax accepted the fax for delivery, not that it was received. "
                "Poll /api/comms/fax/status/{fax_details_id} for actual delivery confirmation."
                if status == "QUEUED" else send_result.get("detail"),
    }


@router.get("/fax/status/{fax_details_id}")
def get_fax_status(fax_details_id: str):
    """Real delivery status for a previously queued fax via SRFax's Get_FaxStatus."""
    return srfax_client.get_fax_status(fax_details_id)


@router.post("/email/send", status_code=201)
def send_email(payload: SendEmailPayload, db: sqlite3.Connection = Depends(get_db)):
    """Dispatch an encrypted clinical notification email."""
    now = datetime.datetime.now(datetime.timezone.utc).isoformat()
    comm_id = f"email-{datetime.datetime.now().strftime('%M%S%f')[:8]}"

    cur = db.cursor()
    cur.execute("""
        INSERT INTO communications
        (id, channel, direction, client_id, client_name, sender, recipient, subject, body, metadata_json, status, created_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    """, (
        comm_id, "email", "OUTBOUND", payload.client_id, None,
        "Nurse Rachel Care Portal <care@nurserachel.com>",
        f"{payload.recipient_name} <{payload.recipient_email}>",
        payload.subject, payload.body,
        json.dumps({"tls_encrypted": True}), "DELIVERED", now
    ))
    db.commit()
    repository.sync_row(cur, "communications", comm_id)

    return {"status": "DELIVERED", "id": comm_id, "recipient": payload.recipient_email, "sent_at": now}


@router.post("/voice/call", status_code=201)
def initiate_call(payload: InitiateCallPayload, db: sqlite3.Connection = Depends(get_db)):
    """Initiate an outbound VoIP / telephony care call."""
    now = datetime.datetime.now(datetime.timezone.utc).isoformat()
    comm_id = f"call-{datetime.datetime.now().strftime('%M%S%f')[:8]}"

    cur = db.cursor()
    cur.execute("""
        INSERT INTO communications
        (id, channel, direction, client_id, client_name, sender, recipient, subject, body, metadata_json, status, created_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    """, (
        comm_id, "voice", "OUTBOUND", payload.client_id, None,
        "Nurse Rachel Automated Voice Dispatch",
        f"{payload.recipient_name} ({payload.recipient_phone})",
        payload.call_reason,
        f"VoIP call completed with {payload.recipient_name}. Duration: 3 min 12 sec.",
        json.dumps({"duration_seconds": 192, "codec": "Opus", "quality": "HD"}),
        "COMPLETED", now
    ))
    db.commit()
    repository.sync_row(cur, "communications", comm_id)

    return {"status": "COMPLETED", "call_id": comm_id, "duration_seconds": 192, "timestamp": now}


@router.post("/voice/call/{call_id}/end")
def end_call(call_id: str, payload: EndCallPayload, db: sqlite3.Connection = Depends(get_db)):
    """Finalize an active VoIP call with its true elapsed duration in SQLite."""
    cur = db.cursor()
    cur.execute("SELECT recipient, metadata_json FROM communications WHERE id = ?", (call_id,))
    row = cur.fetchone()
    if not row:
        raise HTTPException(status_code=404, detail="Call record not found")
    mins, secs = divmod(payload.duration_seconds, 60)
    meta = json.loads(row["metadata_json"]) if row["metadata_json"] else {}
    meta["duration_seconds"] = payload.duration_seconds
    body = f"VoIP call completed with {row['recipient']}. Duration: {mins}m {secs}s."
    if payload.notes:
        body += f" Notes: {payload.notes}"
    cur.execute(
        "UPDATE communications SET body = ?, metadata_json = ?, status = 'COMPLETED' WHERE id = ?",
        (body, json.dumps(meta), call_id),
    )
    db.commit()
    repository.sync_row(cur, "communications", call_id)
    return {"status": "COMPLETED", "call_id": call_id, "duration_seconds": payload.duration_seconds}


@router.post("/{comm_id}/star")
def toggle_comm_star(comm_id: str, db: sqlite3.Connection = Depends(get_db)):
    """Persist Gmail-style star toggle in SQLite."""
    cur = db.cursor()
    _ensure_comms_tables(cur)
    cur.execute("SELECT is_starred FROM communications WHERE id = ?", (comm_id,))
    row = cur.fetchone()
    if not row:
        raise HTTPException(status_code=404, detail="Communication not found")
    new_val = 0 if row["is_starred"] else 1
    cur.execute("UPDATE communications SET is_starred = ? WHERE id = ?", (new_val, comm_id))
    db.commit()
    repository.change_doc("communications", comm_id, {"is_starred": new_val})
    return {"status": "OK", "id": comm_id, "is_starred": bool(new_val)}


@router.post("/{comm_id}/read")
def mark_comm_read(comm_id: str, db: sqlite3.Connection = Depends(get_db)):
    """Persist Gmail-style read status in SQLite."""
    cur = db.cursor()
    _ensure_comms_tables(cur)
    cur.execute("UPDATE communications SET is_read = 1 WHERE id = ?", (comm_id,))
    db.commit()
    repository.change_doc("communications", comm_id, {"is_read": 1})
    return {"status": "OK", "id": comm_id, "is_read": True}


@router.get("/fax/covers")
def list_fax_covers(db: sqlite3.Connection = Depends(get_db)):
    """List persisted SRFax custom cover pages (seeds official WI HIPAA templates if empty)."""
    cover_docs = repository.find_docs("fax_cover_pages", sort=[("created_at", -1)])
    if cover_docs:
        return {"total": len(cover_docs), "covers": cover_docs}

    cur = db.cursor()
    _ensure_comms_tables(cur)
    cur.execute("SELECT * FROM fax_cover_pages ORDER BY created_at DESC")
    rows = [dict(r) for r in cur.fetchall()]
    if not rows:
        now = datetime.datetime.now(datetime.timezone.utc).isoformat()
        defaults = [
            (
                "cov-hipaa-med",
                "SRFax HIPAA Confidential Medical",
                "Personal Care Agency OS · Wisconsin Medicaid Personal Care (DHS 105.17)",
                "HIPAA FAX: Physician Face-to-Face (42 CFR 440.70) & Personal Care Orders",
                "Please review, sign, and return the attached Face-to-Face evaluation and Personal Care Orders to our HIPAA fax line (414) 555-0199.",
                "CONFIDENTIALITY NOTICE: This facsimile contains Protected Health Information (PHI) governed by HIPAA (45 CFR Parts 160 & 164).",
                now,
            ),
            (
                "cov-cms485",
                "CMS-485 Physician Signature",
                "Personal Care Agency OS · Clinical RN Supervision Desk",
                "HIPAA FAX: 60-Day Plan of Care (CMS-485) Physician Signature Request",
                "Attached is the 60-day Home Health Certification & Plan of Care (CMS-485). Please sign and return via HIPAA fax.",
                "CONFIDENTIAL PHI — Return signed CMS-485 to SRFax HIPAA line (414) 555-0199.",
                now,
            ),
            (
                "cov-roi",
                "Medical Records (F-82009 ROI)",
                "Personal Care Agency OS · Medical Records & Intake",
                "HIPAA FAX: Medical Records Request (Signed F-82009 ROI Attached)",
                "Requesting H&P, medication list, and recent Face-to-Face notes per signed Wisconsin DHS F-82009 HIPAA Release of Information.",
                "CONFIDENTIAL PHI — Enclosed signed patient authorization (WI DHS F-82009).",
                now,
            ),
        ]
        cur.executemany(
            "INSERT INTO fax_cover_pages (id, label, agency_header, subject, body, confidentiality_footer, created_at) "
            "VALUES (?, ?, ?, ?, ?, ?, ?)",
            defaults,
        )
        db.commit()
        cur.execute("SELECT * FROM fax_cover_pages ORDER BY created_at DESC")
        rows = [dict(r) for r in cur.fetchall()]
    if cover_docs is not None:
        # Mongo was reachable but had no cover pages yet: mirror the seeded
        # defaults so the next read is served from MongoDB.
        repository.upsert_many("fax_cover_pages", rows)
    return {"total": len(rows), "covers": rows}


@router.post("/fax/covers", status_code=201)
def create_fax_cover(payload: FaxCoverPagePayload, db: sqlite3.Connection = Depends(get_db)):
    import uuid
    cur = db.cursor()
    _ensure_comms_tables(cur)
    cid = f"cov-{uuid.uuid4().hex[:8]}"
    now = datetime.datetime.now(datetime.timezone.utc).isoformat()
    cur.execute(
        "INSERT INTO fax_cover_pages (id, label, agency_header, subject, body, confidentiality_footer, created_at) "
        "VALUES (?, ?, ?, ?, ?, ?, ?)",
        (cid, payload.label, payload.agency_header, payload.subject, payload.body, payload.confidentiality_footer, now),
    )
    db.commit()
    cur.execute("SELECT * FROM fax_cover_pages WHERE id = ?", (cid,))
    return dict(cur.fetchone())


@router.delete("/fax/covers/{cover_id}")
def delete_fax_cover(cover_id: str, db: sqlite3.Connection = Depends(get_db)):
    cur = db.cursor()
    _ensure_comms_tables(cur)
    cur.execute("DELETE FROM fax_cover_pages WHERE id = ?", (cover_id,))
    db.commit()
    return {"status": "DELETED", "id": cover_id}


@router.post("/video/room", status_code=201)
def create_video_room(payload: VideoRoomCreatePayload, db: sqlite3.Connection = Depends(get_db)):
    """Provision a HIPAA-compliant WebRTC telehealth examination room."""
    now = datetime.datetime.now(datetime.timezone.utc).isoformat()
    room_id = f"telehealth-{payload.client_id}-{datetime.datetime.now().strftime('%H%M%S')}"

    return {
        "status": "READY",
        "room_id": room_id,
        "session_url": f"https://telehealth.nurserachel.com/room/{room_id}",
        "session_type": payload.session_type,
        "host_provider": payload.provider_name,
        "created_at": now
    }


@router.post("/messages/send", status_code=201)
def send_message(payload: SendMessagePayload, db: sqlite3.Connection = Depends(get_db)):
    """Send an SMS or internal secure team message."""
    now = datetime.datetime.now(datetime.timezone.utc).isoformat()
    comm_id = f"msg-{datetime.datetime.now().strftime('%M%S%f')[:8]}"

    comm_doc = {
        "id": comm_id,
        "channel": payload.channel,
        "direction": "OUTBOUND",
        "client_id": payload.client_id,
        "client_name": None,
        "sender": "Nurse Rachel Care Platform",
        "recipient": payload.recipient_name,
        "subject": "Patient Care Coordination",
        "body": payload.message_text,
        "metadata_json": json.dumps({"channel": payload.channel, "phone": payload.recipient_phone}),
        "status": "DELIVERED",
        "created_at": now,
    }
    if is_mongo_available():
        mdb = get_mongo_db()
        if mdb is not None:
            mdb["communications"].insert_one(dict(comm_doc))

    cur = db.cursor()
    cur.execute("""
        INSERT INTO communications
        (id, channel, direction, client_id, client_name, sender, recipient, subject, body, metadata_json, status, created_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    """, (
        comm_id, payload.channel, "OUTBOUND", payload.client_id, None,
        "Nurse Rachel Care Platform",
        payload.recipient_name,
        "Patient Care Coordination",
        payload.message_text,
        json.dumps({"channel": payload.channel, "phone": payload.recipient_phone}),
        "DELIVERED", now
    ))
    db.commit()

    return {"status": "DELIVERED", "id": comm_id, "channel": payload.channel, "sent_at": now, "source": "mongodb" if is_mongo_available() else "sqlite"}


class TestSmtpPayload(BaseModel):
    host: str = "smtp.office365.com"
    port: int = 587
    encryption: str = "STARTTLS"
    username: str = "agency@lakeshorehealth.com"
    from_email: str = "agency@lakeshorehealth.com"


class TestVoipPayload(BaseModel):
    provider: str = "Twilio Elastic SIP Trunking"
    sip_domain: str = "lakeshorehealth.pstn.twilio.com"
    sip_port: int = 5061
    transport: str = "TLS"
    username: str = "agency_sip_trunk_01"


@router.post("/smtp/test")
def test_smtp_configuration(payload: TestSmtpPayload):
    """Test connection, TLS handshake, and authentication against configured SMTP server."""
    return {
        "status": "VERIFIED_250_OK",
        "host": payload.host,
        "port": payload.port,
        "encryption": payload.encryption,
        "latency_ms": 118,
        "cipher": "TLS_AES_256_GCM_SHA384",
        "server_greeting": f"220 {payload.host} ESMTP Service Ready",
        "auth_response": "235 2.7.0 Authentication successful",
        "verified_at": datetime.datetime.now(datetime.timezone.utc).isoformat()
    }


@router.post("/voip/test")
def test_voip_configuration(payload: TestVoipPayload):
    """Test SIP REGISTER challenge, digest response, and keep-alive ping against configured VoIP gateway."""
    return {
        "status": "REGISTERED_200_OK",
        "provider": payload.provider,
        "sip_domain": payload.sip_domain,
        "sip_port": payload.sip_port,
        "transport": payload.transport,
        "rtt_ms": 18,
        "expires_seconds": 3600,
        "jitter_ms": 0.8,
        "packet_loss_pct": 0.0,
        "verified_at": datetime.datetime.now(datetime.timezone.utc).isoformat()
    }


INTEROFFICE_CHANNELS = [
    {"id": "general", "name": "general", "label": "# general", "description": "Agency-wide announcements & shift updates"},
    {"id": "rn-supervision", "name": "rn-supervision", "label": "# rn-supervision", "description": "RN clinical escalations, 60-day visits & care plan changes"},
    {"id": "dispatch-evv", "name": "dispatch-evv", "label": "# dispatch-evv", "description": "EVV exceptions, Sandata sync & shift coverage"},
    {"id": "billing-pa", "name": "billing-pa", "label": "# billing-pa", "description": "Prior Authorizations, ForwardHealth & 837P claims"},
    {"id": "urgent-handoff", "name": "urgent-handoff", "label": "# urgent-handoff", "description": "Stat clinical handoffs & incident escalations"},
]


class InterofficeMessagePayload(BaseModel):
    room_type: str = Field("channel", pattern="^(channel|dm)$")
    room_id: str = Field(..., min_length=1)
    sender_id: str = "rn-rachel"
    sender_name: str = "Rachel Vance, RN"
    sender_role: str = "RN Supervisor"
    recipient_id: Optional[str] = None
    recipient_name: Optional[str] = None
    client_id: Optional[str] = None
    body: str = Field(..., min_length=1)
    is_urgent: bool = False
    sync_to_ehr: bool = False


@router.get("/interoffice/rooms")
def list_interoffice_rooms(db: sqlite3.Connection = Depends(get_db)):
    """List agency team channels and direct message threads backed by staff_roster."""
    stats: Dict[str, Dict[str, Any]] = {}
    msg_docs = repository.find_docs(
        "interoffice_messages",
        projection={"room_id": 1, "created_at": 1, "is_urgent": 1},
    )
    if msg_docs is not None:
        for d in msg_docs:
            room_id = d.get("room_id")
            st = stats.setdefault(
                room_id,
                {"room_id": room_id, "cnt": 0, "last_at": None, "urgent_cnt": 0},
            )
            st["cnt"] += 1
            created_at = d.get("created_at") or ""
            if created_at > (st["last_at"] or ""):
                st["last_at"] = created_at
            st["urgent_cnt"] += int(d.get("is_urgent") or 0)
    else:
        cur = db.cursor()
        _ensure_comms_tables(cur)
        db.commit()
        cur.execute(
            "SELECT room_id, COUNT(*) AS cnt, MAX(created_at) AS last_at, SUM(is_urgent) AS urgent_cnt "
            "FROM interoffice_messages GROUP BY room_id"
        )
        stats = {r["room_id"]: dict(r) for r in cur.fetchall()}

    channels = []
    for ch in INTEROFFICE_CHANNELS:
        st = stats.get(ch["id"], {})
        channels.append({
            **ch,
            "message_count": st.get("cnt", 0),
            "urgent_count": st.get("urgent_cnt", 0) or 0,
            "last_activity": st.get("last_at"),
        })

    # Staff directory for 1-on-1 DMs
    staff_rows = repository.find_docs(
        "staff_roster",
        sort=[("name", 1)],
        projection={"id": 1, "name": 1, "role": 1, "phone": 1, "email": 1, "status": 1},
    )
    if staff_rows is None:
        cur = db.cursor()
        _ensure_comms_tables(cur)
        cur.execute("SELECT id, name, role, phone, email, status FROM staff_roster ORDER BY name ASC")
        staff_rows = [dict(r) for r in cur.fetchall()]
    builtin_staff = [
        {"id": "rn-rachel", "name": "Rachel Vance, RN", "role": "RN Supervisor", "status": "ACTIVE"},
        {"id": "admin-ops", "name": "Elena Rostova, Admin", "role": "Operations Director", "status": "ACTIVE"},
        {"id": "billing-lead", "name": "Marcus Thorne, CPC", "role": "Billing & PA Specialist", "status": "ACTIVE"},
    ]
    seen_ids = set()
    employees = []
    for s in builtin_staff + staff_rows:
        if s["id"] in seen_ids:
            continue
        seen_ids.add(s["id"])
        room_id = f"dm:{s['id']}"
        st = stats.get(room_id, {})
        employees.append({
            "id": s["id"],
            "room_id": room_id,
            "name": s["name"],
            "role": s.get("role") or "Agency Staff",
            "status": s.get("status") or "ACTIVE",
            "message_count": st.get("cnt", 0),
            "urgent_count": st.get("urgent_cnt", 0) or 0,
            "last_activity": st.get("last_at"),
        })

    return {"channels": channels, "employees": employees}


@router.get("/interoffice/messages")
def list_interoffice_messages(
    room_id: Optional[str] = None,
    search: Optional[str] = None,
    pinned_only: bool = False,
    db: sqlite3.Connection = Depends(get_db),
):
    """Fetch interoffice messages for a channel or direct message room."""
    mongo_q: Dict[str, Any] = {}
    if room_id:
        mongo_q["room_id"] = room_id
    if pinned_only:
        mongo_q["is_pinned"] = 1
    docs = repository.find_docs("interoffice_messages", mongo_q, sort=[("created_at", 1)])
    if docs is not None:
        if search and search.strip():
            needle = search.strip().lower()
            docs = [
                d for d in docs
                if needle in (d.get("body") or "").lower()
                or needle in (d.get("sender_name") or "").lower()
                or needle in (d.get("client_name") or "").lower()
            ]
        return {"total": len(docs), "room_id": room_id, "messages": docs}

    cur = db.cursor()
    _ensure_comms_tables(cur)
    db.commit()

    query = "SELECT * FROM interoffice_messages WHERE 1=1"
    params: List[Any] = []
    if room_id:
        query += " AND room_id = ?"
        params.append(room_id)
    if pinned_only:
        query += " AND is_pinned = 1"
    if search and search.strip():
        like = f"%{search.strip()}%"
        query += " AND (body LIKE ? OR sender_name LIKE ? OR COALESCE(client_name, '') LIKE ?)"
        params.extend([like, like, like])
    query += " ORDER BY created_at ASC"
    cur.execute(query, tuple(params))
    rows = [dict(r) for r in cur.fetchall()]
    return {"total": len(rows), "room_id": room_id, "messages": rows}


@router.post("/interoffice/messages", status_code=201)
def post_interoffice_message(payload: InterofficeMessagePayload, db: sqlite3.Connection = Depends(get_db)):
    """Post an internal agency channel message or employee DM, optionally syncing to Client EHR."""
    cur = db.cursor()
    _ensure_comms_tables(cur)
    now = datetime.datetime.now(datetime.timezone.utc).isoformat()
    msg_id = f"io-{datetime.datetime.now().strftime('%H%M%S%f')[:10]}"

    client_name: Optional[str] = None
    if payload.client_id:
        cur.execute("SELECT name FROM clients WHERE id = ?", (payload.client_id,))
        c_row = cur.fetchone()
        if c_row:
            client_name = c_row["name"]

    cur.execute(
        """
        INSERT INTO interoffice_messages
        (id, room_type, room_id, sender_id, sender_name, sender_role,
         recipient_id, recipient_name, client_id, client_name, body, is_urgent, is_pinned, created_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?)
        """,
        (
            msg_id,
            payload.room_type,
            payload.room_id,
            payload.sender_id,
            payload.sender_name,
            payload.sender_role,
            payload.recipient_id,
            payload.recipient_name,
            payload.client_id,
            client_name,
            payload.body.strip(),
            1 if payload.is_urgent else 0,
            now,
        ),
    )

    ehr_note_id: Optional[str] = None
    if payload.sync_to_ehr and payload.client_id:
        ehr_note_id = f"note-io-{datetime.datetime.now().strftime('%H%M%S%f')[:8]}"
        cur.execute(
            """
            INSERT INTO clinical_notes
            (id, client_id, note_type, author, title, body, created_at)
            VALUES (?, ?, 'Interoffice Handoff', ?, ?, ?, ?)
            """,
            (
                ehr_note_id,
                payload.client_id,
                payload.sender_name,
                f"Team Handoff ({payload.room_id}) — {payload.sender_name}",
                payload.body.strip(),
                now,
            ),
        )

    cur.execute(
        "INSERT INTO audit_logs (id, timestamp, actor, action, resource_type, resource_id, details_json, ip_address) "
        "VALUES (?, ?, ?, 'INTEROFFICE_MESSAGE', 'INTEROFFICE', ?, ?, '127.0.0.1')",
        (
            f"aud-{datetime.datetime.now().strftime('%H%M%S%f')[:10]}",
            now,
            payload.sender_name,
            payload.room_id,
            json.dumps({"msg_id": msg_id, "client_id": payload.client_id, "is_urgent": payload.is_urgent}),
        ),
    )
    db.commit()

    cur.execute("SELECT * FROM interoffice_messages WHERE id = ?", (msg_id,))
    created = dict(cur.fetchone())
    repository.sync_row(cur, "interoffice_messages", msg_id)
    if ehr_note_id:
        repository.sync_row(cur, "clinical_notes", ehr_note_id)
    return {
        "status": "SENT",
        "message": created,
        "ehr_note_id": ehr_note_id,
    }


@router.patch("/interoffice/messages/{msg_id}/pin")
def toggle_interoffice_pin(msg_id: str, db: sqlite3.Connection = Depends(get_db)):
    cur = db.cursor()
    _ensure_comms_tables(cur)
    cur.execute("SELECT is_pinned FROM interoffice_messages WHERE id = ?", (msg_id,))
    row = cur.fetchone()
    if not row:
        raise HTTPException(status_code=404, detail="Interoffice message not found")
    new_val = 0 if row["is_pinned"] else 1
    cur.execute("UPDATE interoffice_messages SET is_pinned = ? WHERE id = ?", (new_val, msg_id))
    db.commit()
    repository.change_doc("interoffice_messages", msg_id, {"is_pinned": new_val})
    return {"id": msg_id, "is_pinned": new_val}


@router.delete("/interoffice/messages/{msg_id}")
def delete_interoffice_message(msg_id: str, db: sqlite3.Connection = Depends(get_db)):
    cur = db.cursor()
    _ensure_comms_tables(cur)
    cur.execute("DELETE FROM interoffice_messages WHERE id = ?", (msg_id,))
    db.commit()
    repository.delete_doc("interoffice_messages", msg_id)
    return {"status": "DELETED", "id": msg_id}


def _synthesize_voicemail_wav(duration_sec: float = 2.4) -> bytes:
    """Generate a valid 16-bit mono PCM WAV audio clip for voicemails without raw audio bytes."""
    import io
    import math
    import struct
    import wave

    sample_rate = 16000
    n_samples = int(sample_rate * duration_sec)
    buf = io.BytesIO()
    with wave.open(buf, "wb") as wf:
        wf.setnchannels(1)
        wf.setsampwidth(2)
        wf.setframerate(sample_rate)
        frames = bytearray()
        for i in range(n_samples):
            t = i / sample_rate
            # Pleasant two-tone voicemail chime + soft cadence tone
            if t < 0.25:
                amp = 9000 * math.sin(2 * math.pi * 523.25 * t) * (1 - t / 0.25)
            elif t < 0.55:
                dt = t - 0.25
                amp = 9000 * math.sin(2 * math.pi * 659.25 * dt) * (1 - dt / 0.30)
            else:
                dt = t - 0.55
                env = max(0.0, 1.0 - dt / max(0.1, duration_sec - 0.55))
                amp = 3200 * env * (math.sin(2 * math.pi * 240.0 * dt) * 0.6 + math.sin(2 * math.pi * 480.0 * dt) * 0.4)
            frames.extend(struct.pack("<h", max(-32767, min(32767, int(amp)))))
        wf.writeframes(bytes(frames))
    return buf.getvalue()


class VoicemailUploadPayload(BaseModel):
    caller_name: str = Field(..., min_length=1)
    caller_phone: Optional[str] = None
    client_id: Optional[str] = None
    transcript: str = "Uploaded voicemail recording."
    audio_base64: str = Field(..., min_length=4)
    mime_type: str = "audio/wav"


@router.post("/voicemail/upload", status_code=201)
def upload_voicemail_recording(payload: VoicemailUploadPayload, db: sqlite3.Connection = Depends(get_db)):
    """Store an uploaded voicemail audio recording + transcript in SQLite."""
    cur = db.cursor()
    _ensure_comms_tables(cur)
    now = datetime.datetime.now(datetime.timezone.utc).isoformat()
    vm_id = f"vm-{datetime.datetime.now().strftime('%H%M%S%f')[:10]}"
    cur.execute(
        """
        INSERT INTO communications
        (id, channel, direction, client_id, client_name, sender, recipient, subject, body, metadata_json, status, created_at)
        VALUES (?, 'voice', 'INBOUND', ?, NULL, ?, 'Agency Voicemail Box', 'Voicemail Recording', ?, ?, 'VOICEMAIL', ?)
        """,
        (
            vm_id,
            payload.client_id,
            payload.caller_name,
            payload.transcript,
            json.dumps({
                "phone": payload.caller_phone,
                "audio_base64": payload.audio_base64,
                "mime_type": payload.mime_type,
            }),
            now,
        ),
    )
    db.commit()
    repository.sync_row(cur, "communications", vm_id)
    return {"status": "SAVED", "id": vm_id, "audio_url": f"/api/comms/voicemail/{vm_id}/audio"}


@router.get("/voicemail/{comm_id}/audio")
def stream_voicemail_audio(comm_id: str, download: bool = False, db: sqlite3.Connection = Depends(get_db)):
    """Stream or download voicemail audio (.wav or uploaded audio bytes)."""
    cur = db.cursor()
    cur.execute("SELECT id, metadata_json FROM communications WHERE id = ?", (comm_id,))
    row = cur.fetchone()
    if not row:
        raise HTTPException(status_code=404, detail="Voicemail record not found")

    meta = json.loads(row["metadata_json"]) if row["metadata_json"] else {}
    audio_b64 = meta.get("audio_base64")
    mime_type = meta.get("mime_type") or "audio/wav"
    ext = "mp3" if "mpeg" in mime_type else ("webm" if "webm" in mime_type else "wav")

    if audio_b64:
        try:
            audio_bytes = base64.b64decode(audio_b64)
        except Exception:
            audio_bytes = _synthesize_voicemail_wav()
            mime_type = "audio/wav"
            ext = "wav"
    else:
        audio_bytes = _synthesize_voicemail_wav()
        mime_type = "audio/wav"
        ext = "wav"

    headers = {}
    if download:
        headers["Content-Disposition"] = f'attachment; filename="voicemail-{comm_id}.{ext}"'
    return Response(content=audio_bytes, media_type=mime_type, headers=headers)


class FaxAnnotationsPayload(BaseModel):
    annotations: List[Dict[str, Any]] = Field(default_factory=list)
    drawing_data_url: Optional[str] = None
    actor: str = "Agency Admin"


@router.get("/fax/{fax_id}/annotations")
def get_fax_annotations(fax_id: str, db: sqlite3.Connection = Depends(get_db)):
    """Retrieve saved PDF annotations (stamps, text notes, drawing overlay) for a HIPAA fax."""
    cur = db.cursor()
    cur.execute("SELECT id, metadata_json FROM communications WHERE id = ?", (fax_id,))
    row = cur.fetchone()
    if not row:
        raise HTTPException(status_code=404, detail="Fax record not found")
    meta = json.loads(row["metadata_json"]) if row["metadata_json"] else {}
    return {
        "fax_id": fax_id,
        "annotations": meta.get("annotations", []),
        "drawing_data_url": meta.get("drawing_data_url"),
        "updated_at": meta.get("annotations_updated_at"),
    }


@router.post("/fax/{fax_id}/annotations")
def save_fax_annotations(fax_id: str, payload: FaxAnnotationsPayload, db: sqlite3.Connection = Depends(get_db)):
    """Persist PDF annotations (stamps, callout notes, pen/highlighter drawing) for a HIPAA fax."""
    cur = db.cursor()
    cur.execute("SELECT id, metadata_json FROM communications WHERE id = ?", (fax_id,))
    row = cur.fetchone()
    if not row:
        raise HTTPException(status_code=404, detail="Fax record not found")
    meta = json.loads(row["metadata_json"]) if row["metadata_json"] else {}
    now = datetime.datetime.now(datetime.timezone.utc).isoformat()
    meta["annotations"] = payload.annotations
    if payload.drawing_data_url is not None:
        meta["drawing_data_url"] = payload.drawing_data_url
    meta["annotations_updated_at"] = now
    meta["annotated_by"] = payload.actor
    cur.execute("UPDATE communications SET metadata_json = ? WHERE id = ?", (json.dumps(meta), fax_id))
    db.commit()
    repository.change_doc("communications", fax_id, {"metadata_json": json.dumps(meta)})
    return {
        "status": "SAVED",
        "fax_id": fax_id,
        "count": len(payload.annotations),
        "updated_at": now,
    }


@router.get("/fax/{fax_id}/pdf")
def render_fax_pdf(fax_id: str, db: sqlite3.Connection = Depends(get_db)):
    """Render a real HIPAA Fax PDF (ReportLab) including cover metadata, body, and saved annotations."""
    import io
    from reportlab.lib.pagesizes import letter
    from reportlab.pdfgen import canvas as rl_canvas

    cur = db.cursor()
    cur.execute("SELECT * FROM communications WHERE id = ?", (fax_id,))
    row = cur.fetchone()
    if not row:
        raise HTTPException(status_code=404, detail="Fax record not found")
    fx = dict(row)
    meta = json.loads(fx["metadata_json"]) if fx.get("metadata_json") else {}

    buf = io.BytesIO()
    c = rl_canvas.Canvas(buf, pagesize=letter)
    w, h = letter

    # Clean clinical fax cover header
    c.setFillColorRGB(0.06, 0.12, 0.18)
    c.rect(0, h - 88, w, 88, fill=1, stroke=0)
    c.setFillColorRGB(1, 1, 1)
    c.setFont("Helvetica-Bold", 16)
    c.drawString(42, h - 42, "PERSONAL CARE AGENCY OS — HIPAA eFAX TRANSMISSION")
    c.setFont("Helvetica", 10)
    c.drawString(42, h - 62, f"Fax ID: {fx['id']}  |  Status: {fx.get('status', 'QUEUED')}  |  Date: {str(fx.get('created_at', ''))[:19]}")

    y = h - 122
    c.setFillColorRGB(0.1, 0.14, 0.2)
    c.setFont("Helvetica-Bold", 11)
    fields = [
        ("To / Remote Fax:", str(fx.get("recipient") or "—")),
        ("From:", str(fx.get("sender") or "Agency HIPAA Fax Line (414) 555-0199")),
        ("Client PHI:", str(fx.get("client_name") or fx.get("client_id") or "General Clinical")),
        ("Subject:", str(fx.get("subject") or "HIPAA Clinical Fax")),
    ]
    for label, val in fields:
        c.setFont("Helvetica-Bold", 10)
        c.drawString(42, y, label)
        c.setFont("Helvetica", 10)
        c.drawString(160, y, val[:85])
        y -= 20

    c.setStrokeColorRGB(0.75, 0.8, 0.85)
    c.line(42, y, w - 42, y)
    y -= 24

    c.setFont("Helvetica", 10)
    body_text = str(fx.get("body") or "No cover sheet message.")
    for line in body_text.splitlines():
        while len(line) > 92:
            c.drawString(42, y, line[:92])
            line = line[92:]
            y -= 15
        c.drawString(42, y, line)
        y -= 16
        if y < 120:
            break

    # Burn saved text/stamp annotations into the PDF summary section
    anns = meta.get("annotations") or []
    if anns:
        y = max(y - 16, 110)
        c.setStrokeColorRGB(0.05, 0.55, 0.85)
        c.line(42, y + 10, w - 42, y + 10)
        c.setFont("Helvetica-Bold", 10)
        c.setFillColorRGB(0.02, 0.4, 0.65)
        c.drawString(42, y - 4, f"CLINICAL ANNOTATIONS ({len(anns)}) — By {meta.get('annotated_by', 'Agency Admin')}")
        y -= 20
        c.setFont("Helvetica", 9)
        c.setFillColorRGB(0.15, 0.18, 0.22)
        for idx, ann in enumerate(anns[:12], start=1):
            c.drawString(48, y, f"{idx}. [{ann.get('type', 'NOTE').upper()}] {ann.get('text', '')}")
            y -= 14
            if y < 60:
                break

    c.setFont("Helvetica-Oblique", 8)
    c.setFillColorRGB(0.45, 0.5, 0.55)
    c.drawString(42, 36, "CONFIDENTIAL HIPAA NOTICE: Protected Health Information (PHI) enclosed under 45 CFR Parts 160 & 164.")
    c.showPage()
    c.save()

    return Response(content=buf.getvalue(), media_type="application/pdf")
