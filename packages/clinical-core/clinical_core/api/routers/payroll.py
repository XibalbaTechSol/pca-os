"""Agency Payroll & Timesheet Engine Router.

Calculates worker gross pay from verified EVV visits, split pay rates (Direct Care, Driving Time,
IRS Standard Mileage Reimbursement at $0.67/mi), and overtime logic (1.5x over 40 hrs/wk).
"""

from typing import Any, Dict, List, Optional
import datetime
from fastapi import APIRouter, HTTPException, Query
from pydantic import BaseModel, Field

router = APIRouter(prefix="/api/payroll", tags=["Payroll & Timesheets"])

# In-memory payroll state
TIMESHEETS_DB = [
    {
        "id": "ts-001",
        "worker_id": "w-dana",
        "worker_name": "Dana Whitfield",
        "role": "PCW",
        "period": "Nov 1 - Nov 15, 2026",
        "direct_care_hours": 68.0,
        "direct_rate": 20.00,
        "driving_hours": 4.5,
        "driving_rate": 15.00,
        "mileage_miles": 128.4,
        "mileage_rate": 0.67,
        "overtime_hours": 0.0,
        "is_locked": False,
        "approved_by": None,
    },
    {
        "id": "ts-002",
        "worker_id": "w-leon",
        "worker_name": "Leon Portis",
        "role": "PCW",
        "period": "Nov 1 - Nov 15, 2026",
        "direct_care_hours": 74.0,
        "direct_rate": 20.00,
        "driving_hours": 6.2,
        "driving_rate": 15.00,
        "mileage_miles": 184.0,
        "mileage_rate": 0.67,
        "overtime_hours": 0.0,
        "is_locked": False,
        "approved_by": None,
    },
    {
        "id": "ts-003",
        "worker_id": "w-patricia",
        "worker_name": "Patricia Nolan",
        "role": "RN / Clinical Director",
        "period": "Nov 1 - Nov 15, 2026",
        "direct_care_hours": 42.0,
        "direct_rate": 45.00,
        "driving_hours": 3.0,
        "driving_rate": 25.00,
        "mileage_miles": 92.0,
        "mileage_rate": 0.67,
        "overtime_hours": 0.0,
        "is_locked": False,
        "approved_by": None,
    }
]


def compute_gross(ts: Dict[str, Any]) -> Dict[str, float]:
    direct_pay = round(ts["direct_care_hours"] * ts["direct_rate"], 2)
    drive_pay = round(ts["driving_hours"] * ts["driving_rate"], 2)
    mileage_pay = round(ts["mileage_miles"] * ts["mileage_rate"], 2)
    ot_pay = round(ts["overtime_hours"] * ts["direct_rate"] * 1.5, 2)
    gross = round(direct_pay + drive_pay + mileage_pay + ot_pay, 2)
    return {
        "direct_pay": direct_pay,
        "drive_pay": drive_pay,
        "mileage_reimbursement": mileage_pay,
        "overtime_pay": ot_pay,
        "total_gross_pay": gross,
    }


class TimesheetApprovePayload(BaseModel):
    timesheet_ids: List[str]
    approver_name: str = "Administrator"


@router.get("/timesheets")
def list_timesheets(period: Optional[str] = Query(None)):
    """Retrieve payroll timesheets with calculated split-rate pay breakdowns."""
    results = []
    for ts in TIMESHEETS_DB:
        calc = compute_gross(ts)
        results.append({**ts, **calc})

    total_gross = sum(r["total_gross_pay"] for r in results)
    total_hours = sum(r["direct_care_hours"] + r["driving_hours"] for r in results)

    return {
        "status": "SUCCESS",
        "period": period or "Nov 1 - Nov 15, 2026",
        "summary": {
            "total_workers": len(results),
            "total_combined_hours": round(total_hours, 1),
            "total_gross_payroll": round(total_gross, 2),
        },
        "timesheets": results
    }


@router.post("/approve")
def approve_timesheets(payload: TimesheetApprovePayload):
    """Batch lock and approve timesheets for direct deposit export."""
    approved = []
    for ts in TIMESHEETS_DB:
        if ts["id"] in payload.timesheet_ids:
            ts["is_locked"] = True
            ts["approved_by"] = payload.approver_name
            ts["approved_at"] = datetime.datetime.now(datetime.timezone.utc).isoformat()
            approved.append(ts["id"])

    return {
        "status": "SUCCESS",
        "approved_count": len(approved),
        "approved_ids": approved,
        "message": f"{len(approved)} timesheets locked and approved for payroll export."
    }
