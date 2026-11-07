"""Hospital Inpatient Admission & Discharge Sentinel (HL7 v2 ADT / FHIR).

Monitors hospital admission events to prevent illegal ForwardHealth personal care billing:
- Processes ADT^A01 (Admit) and ADT^A03 (Discharge) events
- Automatically toggles patient inpatient hold to freeze frontline EVV shifts
- Prompts supervising RN for mandatory post-discharge reassessment
"""

from datetime import datetime, timezone
from typing import Any, Dict, Optional
from pydantic import BaseModel, Field


class HL7ADTPayload(BaseModel):
    message_type: str = Field(..., description="ADT^A01 (Admit), ADT^A03 (Discharge)")
    patient_medicaid_id: str
    patient_name: str
    hospital_name: str
    admission_timestamp: Optional[str] = None
    discharge_timestamp: Optional[str] = None
    attending_physician: Optional[str] = None
    primary_admit_diagnosis: Optional[str] = None


class ADTSentinelProcessor:
    """Processes real-time hospital feeds to enforce ForwardHealth non-covered service exclusions."""

    @staticmethod
    def process_adt_event(event: HL7ADTPayload) -> Dict[str, Any]:
        """Evaluate incoming hospital ADT message and trigger clinical holds or resumptions."""
        now_iso = datetime.now(timezone.utc).isoformat()

        if event.message_type == "ADT^A01":
            return {
                "patient_id": event.patient_medicaid_id,
                "action": "INPATIENT_HOLD_ACTIVATED",
                "evv_shifts_frozen": True,
                "hospital": event.hospital_name,
                "reason": f"Client admitted to {event.hospital_name}. Personal care services statutory non-covered during inpatient stays.",
                "triggered_at": now_iso,
            }
        elif event.message_type == "ADT^A03":
            return {
                "patient_id": event.patient_medicaid_id,
                "action": "HOSPITAL_DISCHARGE_LOGGED",
                "evv_shifts_frozen": False,
                "reassessment_required": True,
                "prompt_rn": "Supervising RN visit required prior to resuming full-schedule personal care services.",
                "triggered_at": now_iso,
            }
        else:
            return {"patient_id": event.patient_medicaid_id, "action": "NOOP", "status": "IGNORED"}
