"""DocuSign-parity envelope e-sign: prepare, send, track, sign, seal.

Honest scope: ESIGN/UETA-style intent + consent capture with a hash-chained
audit trail and a tamper-evident seal (SHA-256 over document reference,
field values and the audit chain). This is NOT DocuSign and carries no
third-party PKI certificate unless one is configured elsewhere. Email
delivery is not configured here: sending returns signer links for the
sender to deliver (email/companion app) and says so.
"""

import datetime
import hashlib
import io
import json
import secrets
import sqlite3
import uuid
from typing import Any, Dict, List, Optional

from fastapi import APIRouter, Depends, HTTPException, Request
from fastapi.responses import Response
from pydantic import BaseModel, Field

from clinical_core.db.database import get_db
from clinical_core import drive as drive_core

router = APIRouter(prefix="/api/envelopes", tags=["E-Sign Envelopes"])

FIELD_TYPES = {"signature", "initials", "date", "text", "checkbox", "name", "email"}
ANNOTATION_TYPES = {"highlight", "comment", "pen", "stamp"}


def _now() -> str:
    return datetime.datetime.now(datetime.timezone.utc).isoformat()


def ensure_tables(db: sqlite3.Connection) -> None:
    db.executescript(
        """
        CREATE TABLE IF NOT EXISTS esign_envelopes (
            id TEXT PRIMARY KEY, title TEXT NOT NULL, doc_title TEXT, doc_url TEXT,
            client_name TEXT, status TEXT DEFAULT 'DRAFT', sender TEXT,
            seal_hash TEXT, created_at TEXT NOT NULL, sent_at TEXT,
            completed_at TEXT, void_reason TEXT
        );
        CREATE TABLE IF NOT EXISTS esign_recipients (
            id TEXT PRIMARY KEY, envelope_id TEXT NOT NULL, name TEXT NOT NULL,
            email TEXT, role TEXT DEFAULT 'Signer', sign_order INTEGER DEFAULT 1,
            status TEXT DEFAULT 'PENDING', token TEXT UNIQUE, consent_at TEXT,
            signed_at TEXT, ip_address TEXT, decline_reason TEXT, reminded_at TEXT
        );
        CREATE TABLE IF NOT EXISTS esign_fields (
            id TEXT PRIMARY KEY, envelope_id TEXT NOT NULL, recipient_id TEXT,
            field_type TEXT NOT NULL, page INTEGER DEFAULT 1,
            x REAL DEFAULT 0.1, y REAL DEFAULT 0.1, w REAL DEFAULT 0.22, h REAL DEFAULT 0.05,
            label TEXT, required INTEGER DEFAULT 1, value TEXT
        );
        CREATE TABLE IF NOT EXISTS esign_annotations (
            id TEXT PRIMARY KEY, envelope_id TEXT NOT NULL, author TEXT,
            annotation_type TEXT NOT NULL, page INTEGER DEFAULT 1,
            x REAL DEFAULT 0.1, y REAL DEFAULT 0.1, w REAL DEFAULT 0.2, h REAL DEFAULT 0.04,
            text TEXT, color TEXT DEFAULT '#e3c27e', points_json TEXT, created_at TEXT NOT NULL
        );
        CREATE TABLE IF NOT EXISTS esign_audit (
            id TEXT PRIMARY KEY, envelope_id TEXT NOT NULL, event TEXT NOT NULL,
            actor TEXT, detail TEXT, ip_address TEXT, created_at TEXT NOT NULL,
            prev_hash TEXT, entry_hash TEXT
        );
        """
    )
    db.commit()


def _audit(db, envelope_id, event, actor=None, detail=None, ip=None):
    row = db.execute(
        "SELECT entry_hash FROM esign_audit WHERE envelope_id=? ORDER BY created_at DESC, rowid DESC LIMIT 1",
        (envelope_id,),
    ).fetchone()
    prev = row[0] if row else "GENESIS"
    ts = _now()
    entry_hash = hashlib.sha256(
        f"{prev}|{envelope_id}|{event}|{actor}|{detail}|{ts}".encode()
    ).hexdigest()
    db.execute(
        "INSERT INTO esign_audit (id,envelope_id,event,actor,detail,ip_address,created_at,prev_hash,entry_hash)"
        " VALUES (?,?,?,?,?,?,?,?,?)",
        (f"aud-{uuid.uuid4().hex[:12]}", envelope_id, event, actor, detail, ip, ts, prev, entry_hash),
    )
    return entry_hash


def _detail(db, envelope_id):
    env = db.execute("SELECT * FROM esign_envelopes WHERE id=?", (envelope_id,)).fetchone()
    if not env:
        raise HTTPException(404, "Envelope not found")
    def q(sql):
        return [dict(r) for r in db.execute(sql, (envelope_id,)).fetchall()]
    return {
        **dict(env),
        "recipients": q("SELECT * FROM esign_recipients WHERE envelope_id=? ORDER BY sign_order"),
        "fields": q("SELECT * FROM esign_fields WHERE envelope_id=? ORDER BY page, y, x"),
        "annotations": q("SELECT * FROM esign_annotations WHERE envelope_id=? ORDER BY created_at"),
        "audit": q("SELECT * FROM esign_audit WHERE envelope_id=? ORDER BY created_at, rowid"),
        "legal_notice": (
            "Electronic signature under ESIGN/UETA intent-and-consent model. "
            "Tamper-evident SHA-256 seal + hash-chained audit; no third-party PKI certificate."
        ),
    }


class RecipientIn(BaseModel):
    id: Optional[str] = None
    name: str = Field(..., min_length=1)
    email: Optional[str] = None
    role: str = "Signer"
    sign_order: int = 1


class FieldIn(BaseModel):
    id: Optional[str] = None
    recipient_id: Optional[str] = None
    field_type: str
    page: int = 1
    x: float = 0.1
    y: float = 0.1
    w: float = 0.22
    h: float = 0.05
    label: Optional[str] = None
    required: bool = True
    value: Optional[str] = None


class AnnotationIn(BaseModel):
    id: Optional[str] = None
    author: Optional[str] = None
    annotation_type: str
    page: int = 1
    x: float = 0.1
    y: float = 0.1
    w: float = 0.2
    h: float = 0.04
    text: Optional[str] = None
    color: str = "#e3c27e"
    points_json: Optional[str] = None


class EnvelopeIn(BaseModel):
    title: str = Field(..., min_length=1)
    doc_title: Optional[str] = None
    doc_url: Optional[str] = None
    client_name: Optional[str] = None
    sender: Optional[str] = None


class PrepareIn(BaseModel):
    recipients: List[RecipientIn] = []
    fields: List[FieldIn] = []
    annotations: List[AnnotationIn] = []


class SignIn(BaseModel):
    consent: bool = False
    signer_name: str = Field(..., min_length=1)
    field_values: Dict[str, str] = {}
    signature_data: Optional[str] = None


@router.post("", status_code=201)
def create_envelope(payload: EnvelopeIn, db: sqlite3.Connection = Depends(get_db)):
    ensure_tables(db)
    env_id = f"env-{uuid.uuid4().hex[:10]}"
    db.execute(
        "INSERT INTO esign_envelopes (id,title,doc_title,doc_url,client_name,status,sender,created_at)"
        " VALUES (?,?,?,?,?,'DRAFT',?,?)",
        (env_id, payload.title, payload.doc_title, payload.doc_url,
         payload.client_name, payload.sender, _now()),
    )
    _audit(db, env_id, "CREATED", payload.sender, payload.title)
    db.commit()
    return _detail(db, env_id)


@router.get("")
def list_envelopes(db: sqlite3.Connection = Depends(get_db)):
    ensure_tables(db)
    rows = [dict(r) for r in db.execute(
        "SELECT e.*, (SELECT COUNT(*) FROM esign_recipients r WHERE r.envelope_id=e.id) AS recipient_count,"
        " (SELECT COUNT(*) FROM esign_recipients r WHERE r.envelope_id=e.id AND r.status='SIGNED') AS signed_count"
        " FROM esign_envelopes e ORDER BY e.created_at DESC").fetchall()]
    return {"total": len(rows), "envelopes": rows}


@router.get("/{envelope_id}")
def get_envelope(envelope_id: str, db: sqlite3.Connection = Depends(get_db)):
    ensure_tables(db)
    return _detail(db, envelope_id)


@router.put("/{envelope_id}/prepare")
def prepare(envelope_id: str, payload: PrepareIn, db: sqlite3.Connection = Depends(get_db)):
    ensure_tables(db)
    env = _detail(db, envelope_id)
    if env["status"] not in ("DRAFT",):
        raise HTTPException(409, f"Envelope is {env['status']}; fields can only change in DRAFT")
    db.execute("DELETE FROM esign_recipients WHERE envelope_id=?", (envelope_id,))
    db.execute("DELETE FROM esign_fields WHERE envelope_id=?", (envelope_id,))
    db.execute("DELETE FROM esign_annotations WHERE envelope_id=?", (envelope_id,))
    id_map: Dict[str, str] = {}
    for r in payload.recipients:
        rid = r.id or f"rcp-{uuid.uuid4().hex[:8]}"
        id_map[r.id or rid] = rid
        db.execute(
            "INSERT INTO esign_recipients (id,envelope_id,name,email,role,sign_order,status)"
            " VALUES (?,?,?,?,?,?,'PENDING')",
            (rid, envelope_id, r.name, r.email, r.role, r.sign_order),
        )
    for f in payload.fields:
        if f.field_type not in FIELD_TYPES:
            raise HTTPException(422, f"Unknown field type {f.field_type}")
        db.execute(
            "INSERT INTO esign_fields (id,envelope_id,recipient_id,field_type,page,x,y,w,h,label,required,value)"
            " VALUES (?,?,?,?,?,?,?,?,?,?,?,?)",
            (f.id or f"fld-{uuid.uuid4().hex[:8]}", envelope_id,
             id_map.get(f.recipient_id or "", f.recipient_id), f.field_type, f.page,
             f.x, f.y, f.w, f.h, f.label, 1 if f.required else 0, f.value),
        )
    for a in payload.annotations:
        if a.annotation_type not in ANNOTATION_TYPES:
            raise HTTPException(422, f"Unknown annotation type {a.annotation_type}")
        db.execute(
            "INSERT INTO esign_annotations (id,envelope_id,author,annotation_type,page,x,y,w,h,text,color,points_json,created_at)"
            " VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)",
            (a.id or f"ann-{uuid.uuid4().hex[:8]}", envelope_id, a.author, a.annotation_type,
             a.page, a.x, a.y, a.w, a.h, a.text, a.color, a.points_json, _now()),
        )
    _audit(db, envelope_id, "PREPARED", env.get("sender"),
           f"{len(payload.recipients)} recipients, {len(payload.fields)} fields, {len(payload.annotations)} annotations")
    db.commit()
    return _detail(db, envelope_id)


@router.post("/{envelope_id}/send")
def send(envelope_id: str, db: sqlite3.Connection = Depends(get_db)):
    ensure_tables(db)
    env = _detail(db, envelope_id)
    if env["status"] not in ("DRAFT", "SENT"):
        raise HTTPException(409, f"Envelope is {env['status']}")
    if not env["recipients"]:
        raise HTTPException(422, "Add at least one recipient before sending")
    links = []
    for r in env["recipients"]:
        token = r.get("token") or f"tok_{secrets.token_urlsafe(24)}"
        db.execute("UPDATE esign_recipients SET token=?, status='SENT' WHERE id=? AND status!='SIGNED'",
                   (token, r["id"]))
        links.append({"recipient_id": r["id"], "name": r["name"], "email": r.get("email"),
                      "sign_url": f"/#sign/{token}"})
    db.execute("UPDATE esign_envelopes SET status='SENT', sent_at=? WHERE id=?", (_now(), envelope_id))
    _audit(db, envelope_id, "SENT", env.get("sender"), f"{len(links)} signer link(s) issued")
    db.commit()
    return {**_detail(db, envelope_id), "signer_links": links,
            "delivery": "NOT_CONFIGURED — copy each signer link to email/companion app; nothing was emailed by the server."}


@router.post("/{envelope_id}/remind")
def remind(envelope_id: str, db: sqlite3.Connection = Depends(get_db)):
    ensure_tables(db)
    env = _detail(db, envelope_id)
    pending = [r for r in env["recipients"] if r["status"] != "SIGNED"]
    for r in pending:
        db.execute("UPDATE esign_recipients SET reminded_at=? WHERE id=?", (_now(), r["id"]))
    _audit(db, envelope_id, "REMINDED", env.get("sender"), f"{len(pending)} pending recipient(s)")
    db.commit()
    return {"reminded": len(pending),
            "delivery": "NOT_CONFIGURED — reminder logged; deliver signer links manually."}


@router.post("/{envelope_id}/void")
def void(envelope_id: str, payload: Dict[str, Any] = {}, db: sqlite3.Connection = Depends(get_db)):
    ensure_tables(db)
    env = _detail(db, envelope_id)
    if env["status"] == "COMPLETED":
        raise HTTPException(409, "Completed envelopes cannot be voided")
    reason = str(payload.get("reason") or "Voided by sender")
    db.execute("UPDATE esign_envelopes SET status='VOIDED', void_reason=? WHERE id=?", (reason, envelope_id))
    _audit(db, envelope_id, "VOIDED", env.get("sender"), reason)
    db.commit()
    return _detail(db, envelope_id)


def _by_token(db, token):
    r = db.execute("SELECT * FROM esign_recipients WHERE token=?", (token,)).fetchone()
    if not r:
        raise HTTPException(404, "Invalid or expired signer link")
    return dict(r)


@router.get("/sign/{token}")
def signer_view(token: str, request: Request, db: sqlite3.Connection = Depends(get_db)):
    ensure_tables(db)
    r = _by_token(db, token)
    env = _detail(db, r["envelope_id"])
    if env["status"] in ("VOIDED",):
        raise HTTPException(410, "This envelope was voided")
    _audit(db, env["id"], "VIEWED", r["name"], None, request.client.host if request.client else None)
    db.commit()
    return {"envelope": {k: env[k] for k in
                         ("id", "title", "doc_title", "doc_url", "client_name", "status", "legal_notice")},
            "recipient": {k: r.get(k) for k in ("id", "name", "email", "role", "status", "sign_order")},
            "fields": [f for f in env["fields"] if f.get("recipient_id") in (r["id"], None)],
            "annotations": env["annotations"]}


@router.post("/sign/{token}")
def sign(token: str, payload: SignIn, request: Request, db: sqlite3.Connection = Depends(get_db)):
    ensure_tables(db)
    if not payload.consent:
        raise HTTPException(422, "Consent to electronic records/signatures is required")
    r = _by_token(db, token)
    env = _detail(db, r["envelope_id"])
    if env["status"] in ("VOIDED", "COMPLETED"):
        raise HTTPException(409, f"Envelope is {env['status']}")
    if r["status"] == "SIGNED":
        return {"status": "ALREADY_SIGNED", "signed_at": r.get("signed_at")}
    # Signing order: earlier unsigned recipients block later ones.
    blockers = [x for x in env["recipients"]
                if x["sign_order"] < r["sign_order"] and x["status"] != "SIGNED"]
    if blockers:
        raise HTTPException(409, f"Waiting on {blockers[0]['name']} to sign first")
    my_fields = [f for f in env["fields"] if f.get("recipient_id") in (r["id"], None)]
    for f in my_fields:
        value = payload.field_values.get(f["id"], f.get("value"))
        if f["field_type"] == "signature" and not value:
            value = payload.signature_data
        if f["field_type"] == "date" and not value:
            value = _now()[:10]
        if f["field_type"] == "name" and not value:
            value = payload.signer_name
        if f["required"] and not value and f["field_type"] != "checkbox":
            raise HTTPException(422, f"Required field not completed: {f.get('label') or f['field_type']}")
        if value is not None:
            db.execute("UPDATE esign_fields SET value=? WHERE id=?", (str(value), f["id"]))
    ip = request.client.host if request.client else None
    now = _now()
    db.execute(
        "UPDATE esign_recipients SET status='SIGNED', signed_at=?, consent_at=?, ip_address=? WHERE id=?",
        (now, now, ip, r["id"]))
    _audit(db, env["id"], "SIGNED", payload.signer_name, f"role={r.get('role')}", ip)
    remaining = db.execute(
        "SELECT COUNT(*) FROM esign_recipients WHERE envelope_id=? AND status!='SIGNED'",
        (env["id"],)).fetchone()[0]
    if remaining == 0:
        detail = _detail(db, env["id"])
        seal_src = json.dumps({
            "doc_url": env.get("doc_url"), "title": env["title"],
            "fields": [(f["id"], f.get("value")) for f in detail["fields"]],
            "audit": [a["entry_hash"] for a in detail["audit"]],
        }, sort_keys=True, default=str)
        seal = hashlib.sha256(seal_src.encode()).hexdigest()
        db.execute("UPDATE esign_envelopes SET status='COMPLETED', completed_at=?, seal_hash=? WHERE id=?",
                   (now, seal, env["id"]))
        _audit(db, env["id"], "COMPLETED_SEALED", "system", f"seal sha256:{seal[:16]}…")
        # Auto-file the signed envelope + certificate reference into Drive.
        try:
            drive_core.auto_file(
                db, title=f"{env.get('doc_title') or env['title']} (signed envelope)",
                category="Signed Documents", source="E-Sign Envelopes",
                source_ref=f"envelope:{env['id']}:completed",
                entity_name=env.get("client_name"),
                metadata={"envelope_id": env["id"], "seal_hash": seal,
                          "doc_url": env.get("doc_url"),
                          "certificate_url": f"/api/envelopes/{env['id']}/certificate.pdf"})
        except Exception:
            pass
    else:
        db.execute("UPDATE esign_envelopes SET status='IN_PROGRESS' WHERE id=?", (env["id"],))
    db.commit()
    return _detail(db, env["id"])


@router.post("/sign/{token}/decline")
def decline(token: str, payload: Dict[str, Any] = {}, db: sqlite3.Connection = Depends(get_db)):
    ensure_tables(db)
    r = _by_token(db, token)
    reason = str(payload.get("reason") or "Declined by signer")
    db.execute("UPDATE esign_recipients SET status='DECLINED', decline_reason=? WHERE id=?", (reason, r["id"]))
    db.execute("UPDATE esign_envelopes SET status='DECLINED' WHERE id=?", (r["envelope_id"],))
    _audit(db, r["envelope_id"], "DECLINED", r["name"], reason)
    db.commit()
    return {"status": "DECLINED", "reason": reason}


@router.get("/{envelope_id}/audit/verify")
def verify_audit(envelope_id: str, db: sqlite3.Connection = Depends(get_db)):
    ensure_tables(db)
    env = _detail(db, envelope_id)
    prev, ok = "GENESIS", True
    for a in env["audit"]:
        expect = hashlib.sha256(
            f"{prev}|{envelope_id}|{a['event']}|{a.get('actor')}|{a.get('detail')}|{a['created_at']}".encode()
        ).hexdigest()
        if a.get("prev_hash") != prev or a.get("entry_hash") != expect:
            ok = False
            break
        prev = a["entry_hash"]
    return {"envelope_id": envelope_id, "chain_valid": ok,
            "entries": len(env["audit"]), "seal_hash": env.get("seal_hash")}


@router.get("/{envelope_id}/certificate.pdf")
def certificate(envelope_id: str, db: sqlite3.Connection = Depends(get_db)):
    ensure_tables(db)
    env = _detail(db, envelope_id)
    from reportlab.lib.pagesizes import letter
    from reportlab.lib.units import inch
    from reportlab.pdfgen import canvas

    buf = io.BytesIO()
    c = canvas.Canvas(buf, pagesize=letter)
    y = 10.4 * inch
    def line(text, dy=16, size=10, bold=False):
        nonlocal y
        c.setFont("Helvetica-Bold" if bold else "Helvetica", size)
        c.drawString(0.75 * inch, y, str(text)[:110])
        y -= dy
        if y < inch:
            c.showPage()
            y = 10.4 * inch
    line("Certificate of Completion — Personal Care Agency OS", 24, 15, True)
    line(f"Envelope: {env['id']}  ·  {env['title']}", 18, 11, True)
    line(f"Document: {env.get('doc_title') or env.get('doc_url') or '—'}")
    line(f"Client: {env.get('client_name') or '—'}   Status: {env['status']}")
    line(f"Created: {env['created_at']}   Sent: {env.get('sent_at') or '—'}   Completed: {env.get('completed_at') or '—'}")
    line(f"Tamper-evident seal (SHA-256): {env.get('seal_hash') or 'not sealed yet'}", 22, 8)
    line("Recipients", 18, 12, True)
    for r in env["recipients"]:
        line(f"• {r['name']} ({r.get('role')}) — {r['status']}"
             f"{' signed ' + r['signed_at'] if r.get('signed_at') else ''}"
             f"{' IP ' + r['ip_address'] if r.get('ip_address') else ''}"
             f"{' consent ' + r['consent_at'] if r.get('consent_at') else ''}")
    line("Fields", 18, 12, True)
    for f in env["fields"]:
        v = (f.get("value") or "")[:60]
        line(f"• p.{f['page']} {f['field_type']} {f.get('label') or ''}: {v or '(blank)'}")
    line("Audit trail (hash-chained)", 18, 12, True)
    for a in env["audit"]:
        line(f"{a['created_at']}  {a['event']}  {a.get('actor') or ''}  {a.get('detail') or ''}", 13, 8)
        line(f"    hash {(a.get('entry_hash') or '')[:32]}…", 13, 7)
    line("ESIGN/UETA intent-and-consent model; no third-party PKI certificate. "
         "Verify chain via /api/envelopes/{id}/audit/verify.", 16, 8)
    c.showPage()
    c.save()
    return Response(buf.getvalue(), media_type="application/pdf",
                    headers={"Content-Disposition": f'attachment; filename="certificate-{envelope_id}.pdf"'})
