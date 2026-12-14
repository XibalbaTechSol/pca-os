"""PCW Master Shift Scheduler & EVV-Backed Payroll / Timesheet Export Router."""

import csv
import datetime
import io
import sqlite3
import uuid
from typing import Any, Dict, List, Optional

from fastapi import APIRouter, Depends, HTTPException
from fastapi.responses import PlainTextResponse
from pydantic import BaseModel, Field

from clinical_core.db.database import get_db

router = APIRouter(prefix="/api/operations", tags=["Master Shift Scheduling & Payroll"])


def _ensure_schedule_table(cur: sqlite3.Cursor) -> None:
    cur.execute(
        """
        CREATE TABLE IF NOT EXISTS pcw_shifts_schedule (
            id TEXT PRIMARY KEY,
            client_id TEXT NOT NULL,
            client_name TEXT NOT NULL,
            staff_id TEXT,
            staff_name TEXT,
            shift_date TEXT NOT NULL,
            start_time TEXT NOT NULL,
            end_time TEXT NOT NULL,
            service_code TEXT NOT NULL DEFAULT 'T1019',
            recurrence TEXT NOT NULL DEFAULT 'Weekly',
            status TEXT NOT NULL DEFAULT 'SCHEDULED',
            notes TEXT,
            created_at TEXT NOT NULL
        )
        """
    )
    cur.execute("SELECT COUNT(*) FROM pcw_shifts_schedule")
    if cur.fetchone()[0] == 0:
        now = datetime.datetime.now(datetime.timezone.utc).isoformat()
        today = datetime.date.today()
        seeds = [
            ("sch-1", "c-arthur", "Arthur Pendelton", "staff-dana", "Dana Whitfield, PCW", today.isoformat(), "08:00", "12:00", "T1019", "Mon/Wed/Fri", "SCHEDULED", "Morning bathing, dressing, meal prep"),
            ("sch-2", "c-martha", "Martha Washington", "staff-sofia", "Sofia Alvarez, PCW", today.isoformat(), "09:30", "13:30", "T1019", "Daily", "SCHEDULED", "Mobility transfer & medication prompt"),
            ("sch-3", "c-arthur", "Arthur Pendelton", None, "OPEN SHIFT", (today + datetime.timedelta(days=1)).isoformat(), "14:00", "18:00", "T1019", "One-Time", "OPEN", "Needs PCW coverage for afternoon shift"),
            ("sch-4", "c-clara-oswald", "Clara Oswald", "staff-keisha", "Keisha Brooks, PCW", (today + datetime.timedelta(days=1)).isoformat(), "08:30", "11:30", "T1019", "Tue/Thu", "SCHEDULED", "ADLs & safety check"),
        ]
        cur.executemany(
            """
            INSERT INTO pcw_shifts_schedule
            (id, client_id, client_name, staff_id, staff_name, shift_date, start_time, end_time,
             service_code, recurrence, status, notes, created_at)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            [(*s, now) for s in seeds],
        )


class CreateShiftPayload(BaseModel):
    client_id: str
    staff_id: Optional[str] = None
    shift_date: str
    start_time: str = "08:00"
    end_time: str = "12:00"
    service_code: str = "T1019"
    recurrence: str = "Weekly"
    notes: Optional[str] = ""


@router.get("/schedule")
def list_schedule(status: Optional[str] = None, db: sqlite3.Connection = Depends(get_db)):
    cur = db.cursor()
    _ensure_schedule_table(cur)
    db.commit()
    q = "SELECT * FROM pcw_shifts_schedule WHERE 1=1"
    params: List[Any] = []
    if status and status != "ALL":
        q += " AND status = ?"
        params.append(status)
    q += " ORDER BY shift_date ASC, start_time ASC"
    cur.execute(q, tuple(params))
    shifts = [dict(r) for r in cur.fetchall()]
    open_count = sum(1 for s in shifts if s["status"] == "OPEN")
    return {"total": len(shifts), "open_shifts": open_count, "shifts": shifts}


@router.post("/schedule", status_code=201)
def create_scheduled_shift(payload: CreateShiftPayload, db: sqlite3.Connection = Depends(get_db)):
    cur = db.cursor()
    _ensure_schedule_table(cur)
    cur.execute("SELECT name FROM clients WHERE id = ?", (payload.client_id,))
    c_row = cur.fetchone()
    client_name = c_row["name"] if c_row else payload.client_id

    staff_name = "OPEN SHIFT"
    status = "OPEN"
    if payload.staff_id:
        cur.execute("SELECT name FROM staff_roster WHERE id = ?", (payload.staff_id,))
        s_row = cur.fetchone()
        staff_name = s_row["name"] if s_row else payload.staff_id
        status = "SCHEDULED"

    now = datetime.datetime.now(datetime.timezone.utc).isoformat()
    sid = f"sch-{uuid.uuid4().hex[:8]}"
    cur.execute(
        """
        INSERT INTO pcw_shifts_schedule
        (id, client_id, client_name, staff_id, staff_name, shift_date, start_time, end_time,
         service_code, recurrence, status, notes, created_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        """,
        (
            sid, payload.client_id, client_name, payload.staff_id, staff_name,
            payload.shift_date, payload.start_time, payload.end_time,
            payload.service_code, payload.recurrence, status, payload.notes or "", now,
        ),
    )
    db.commit()
    cur.execute("SELECT * FROM pcw_shifts_schedule WHERE id = ?", (sid,))
    return {"status": "CREATED", "shift": dict(cur.fetchone())}


@router.post("/schedule/{shift_id}/broadcast")
def broadcast_open_shift(shift_id: str, db: sqlite3.Connection = Depends(get_db)):
    """Broadcast an open PCW shift to #dispatch-evv interoffice team channel."""
    cur = db.cursor()
    _ensure_schedule_table(cur)
    cur.execute("SELECT * FROM pcw_shifts_schedule WHERE id = ?", (shift_id,))
    row = cur.fetchone()
    if not row:
        raise HTTPException(status_code=404, detail="Scheduled shift not found")
    sh = dict(row)
    now = datetime.datetime.now(datetime.timezone.utc).isoformat()
    try:
        cur.execute(
            """
            INSERT INTO interoffice_messages
            (id, room_type, room_id, sender_id, sender_name, sender_role,
             client_id, client_name, body, is_urgent, is_pinned, created_at)
            VALUES (?, 'channel', 'dispatch-evv', 'admin-elena', 'Elena Rostova, MHA', 'Operations Director',
                    ?, ?, ?, 1, 0, ?)
            """,
            (
                f"io-open-{uuid.uuid4().hex[:8]}",
                sh["client_id"],
                sh["client_name"],
                f"OPEN SHIFT COVERAGE NEEDED: {sh['client_name']} on {sh['shift_date']} ({sh['start_time']}–{sh['end_time']}, {sh['service_code']}). Reply here to claim!",
                now,
            ),
        )
        db.commit()
    except Exception:
        pass
    return {"status": "BROADCASTED", "channel": "dispatch-evv", "shift_id": shift_id}


def _compute_payroll_rows(cur: sqlite3.Cursor) -> List[Dict[str, Any]]:
    cur.execute("SELECT * FROM staff_roster ORDER BY name ASC")
    staff_rows = [dict(r) for r in cur.fetchall()]
    cur.execute("SELECT caregiver_id, caregiver_name, duration_minutes, units, status FROM evv_shifts WHERE status = 'COMPLETED'")
    evv_rows = [dict(r) for r in cur.fetchall()]

    mins_by_staff: Dict[str, float] = {}
    shifts_by_staff: Dict[str, int] = {}
    for e in evv_rows:
        cid = e.get("caregiver_id") or ""
        mins_by_staff[cid] = mins_by_staff.get(cid, 0.0) + float(e.get("duration_minutes") or 60.0)
        shifts_by_staff[cid] = shifts_by_staff.get(cid, 0) + 1

    payroll = []
    for s in staff_rows:
        sid = s["id"]
        total_hours = round(mins_by_staff.get(sid, 0.0) / 60.0, 2)
        reg_hours = min(40.0, total_hours)
        ot_hours = round(max(0.0, total_hours - 40.0), 2)
        role = str(s.get("role") or "")
        rate = 38.0 if "RN" in role else (29.0 if "LPN" in role else 18.50)
        gross = round(reg_hours * rate + ot_hours * rate * 1.5, 2)
        mileage_est = round(shifts_by_staff.get(sid, 0) * 6.5 * 0.67, 2)
        payroll.append({
            "staff_id": sid,
            "employee_number": s.get("employee_number") or sid,
            "name": s["name"],
            "role": role,
            "verified_shifts": shifts_by_staff.get(sid, 0),
            "regular_hours": reg_hours,
            "overtime_hours": ot_hours,
            "hourly_rate": rate,
            "gross_pay": gross,
            "mileage_reimbursement": mileage_est,
            "total_payout": round(gross + mileage_est, 2),
        })
    return payroll


@router.get("/payroll")
def get_payroll_summary(db: sqlite3.Connection = Depends(get_db)):
    cur = db.cursor()
    rows = _compute_payroll_rows(cur)
    return {
        "pay_period": f"{datetime.date.today().strftime('%Y-%m')} Bi-Weekly",
        "total_regular_hours": round(sum(r["regular_hours"] for r in rows), 2),
        "total_overtime_hours": round(sum(r["overtime_hours"] for r in rows), 2),
        "total_gross_payout": round(sum(r["total_payout"] for r in rows), 2),
        "employees": rows,
    }


@router.get("/payroll/export.csv")
def export_payroll_csv(db: sqlite3.Connection = Depends(get_db)):
    cur = db.cursor()
    rows = _compute_payroll_rows(cur)
    buf = io.StringIO()
    writer = csv.DictWriter(
        buf,
        fieldnames=[
            "employee_number", "name", "role", "verified_shifts",
            "regular_hours", "overtime_hours", "hourly_rate",
            "gross_pay", "mileage_reimbursement", "total_payout",
        ],
    )
    writer.writeheader()
    for r in rows:
        writer.writerow({k: r[k] for k in writer.fieldnames})
    return PlainTextResponse(
        content=buf.getvalue(),
        media_type="text/csv",
        headers={"Content-Disposition": "attachment; filename=agency-payroll-adp-gusto.csv"},
    )
