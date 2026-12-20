"""Clinical Assessments & Reassessments Studio Router.

Manages comprehensive clinical assessments, Wisconsin DHS 60-day reassessment countdowns,
and standardized Goal Banks with Short Term Objectives (STOs).
"""

from typing import Any, Dict, List, Optional
import datetime
from fastapi import APIRouter, HTTPException, Query
from pydantic import BaseModel, Field

router = APIRouter(prefix="/api/assessments", tags=["Assessments & Goal Banks"])

ASSESSMENTS_DB = [
    {
        "id": "asm-001",
        "client_id": "c-arthur",
        "client_name": "Arthur Kowalski",
        "type": "Comprehensive Clinical Reassessment (60-Day)",
        "assessor_name": "Patricia Nolan, RN",
        "date_conducted": "2026-11-05",
        "next_due_date": "2027-01-04",
        "days_remaining": 55,
        "is_overdue": False,
        "status": "APPROVED",
        "goals": [
            {
                "id": "g-101",
                "domain": "Mobility & Fall Prevention",
                "objective": "Client will perform sit-to-stand transfers using front-wheeled walker with 1-person contact guard assist on 4 of 5 attempts.",
                "baseline_pct": 20,
                "current_pct": 65,
                "target_pct": 80,
                "status": "IN_PROGRESS"
            },
            {
                "id": "g-102",
                "domain": "ADL - Upper Body Dressing",
                "objective": "Client will don button-front shirt using adaptive button hook with minimal verbal cueing on 3 consecutive days.",
                "baseline_pct": 0,
                "current_pct": 80,
                "target_pct": 80,
                "status": "MASTERED"
            }
        ]
    },
    {
        "id": "asm-002",
        "client_id": "c-ellie",
        "client_name": "Eleanor Jenkins",
        "type": "Wisconsin Title XIX Initial Bedside PCST (F-11133)",
        "assessor_name": "Patricia Nolan, RN",
        "date_conducted": "2026-10-12",
        "next_due_date": "2026-12-11",
        "days_remaining": 31,
        "is_overdue": False,
        "status": "ACTIVE",
        "goals": [
            {
                "id": "g-201",
                "domain": "Cognitive Orientation & Routine",
                "objective": "Client will follow 3-step morning hygiene routine using pictorial task board with no more than 2 redirections.",
                "baseline_pct": 30,
                "current_pct": 50,
                "target_pct": 75,
                "status": "IN_PROGRESS"
            }
        ]
    }
]

GOAL_BANKS_DEFAULT = [
    {
        "id": "gb-adl-01",
        "category": "Activities of Daily Living (ADLs)",
        "title": "Independent Transfer Assist",
        "description": "Safe transfer from bed/chair to mobility device using proper biomechanics and locking mechanisms.",
        "suggested_mastery_pct": 85,
    },
    {
        "id": "gb-adl-02",
        "category": "Activities of Daily Living (ADLs)",
        "title": "Adaptive Feeding & Hydration",
        "description": "Utilizes weighted utensils and non-spill cups to maintain nutritional intake independently.",
        "suggested_mastery_pct": 90,
    },
    {
        "id": "gb-cog-01",
        "category": "Cognitive & Safety Orientation",
        "title": "Emergency Help Button Activation",
        "description": "Demonstrates comprehension and physical ability to depress personal emergency response pendant.",
        "suggested_mastery_pct": 100,
    },
    {
        "id": "gb-med-01",
        "category": "Medication Management",
        "title": "Medication Reminder Compliance",
        "description": "Acknowledges caregiver medication prompt and ingests prescribed oral dose without refusal.",
        "suggested_mastery_pct": 95,
    }
]


class AssessmentCreatePayload(BaseModel):
    client_id: str
    client_name: str
    assessment_type: str = "Comprehensive Clinical Reassessment (60-Day)"
    assessor_name: str = "Patricia Nolan, RN"
    date_conducted: str
    goals: List[Dict[str, Any]] = Field(default_factory=list)


@router.get("")
def list_assessments(client_id: Optional[str] = Query(None)):
    """Retrieve all clinical evaluations and 60-day reassessments."""
    res = ASSESSMENTS_DB
    if client_id and client_id != "all":
        res = [a for a in res if a["client_id"] == client_id]
    return {
        "status": "SUCCESS",
        "count": len(res),
        "assessments": res
    }


@router.post("")
def create_assessment(payload: AssessmentCreatePayload):
    """File a new clinical evaluation or reassessment record."""
    new_id = f"asm-{len(ASSESSMENTS_DB) + 1:03d}"
    today = datetime.date.fromisoformat(payload.date_conducted)
    next_due = today + datetime.timedelta(days=60)

    new_asm = {
        "id": new_id,
        "client_id": payload.client_id,
        "client_name": payload.client_name,
        "type": payload.assessment_type,
        "assessor_name": payload.assessor_name,
        "date_conducted": payload.date_conducted,
        "next_due_date": next_due.isoformat(),
        "days_remaining": 60,
        "is_overdue": False,
        "status": "ACTIVE",
        "goals": payload.goals,
    }
    ASSESSMENTS_DB.append(new_asm)
    return {
        "status": "CREATED",
        "assessment": new_asm,
        "message": f"Assessment {new_id} recorded. 60-day review deadline set to {next_due.isoformat()}."
    }


@router.get("/goal-banks")
def get_goal_banks(category: Optional[str] = Query(None)):
    """Retrieve standardized goal bank protocols and Short Term Objectives (STOs)."""
    res = GOAL_BANKS_DEFAULT
    if category:
        res = [g for g in res if g["category"] == category]
    return {
        "status": "SUCCESS",
        "count": len(res),
        "goal_banks": res
    }
