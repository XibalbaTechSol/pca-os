"""
Insurance agent starter template built on the SDK.

This template demonstrates:
- @app.tool for structured tool registration
- agent.yaml-driven runtime features and model hints
- MongoDB-backed policy and claim storage
- LangGraph orchestration with human review via suspend/resume

The platform launches this code in supported runtime roles:
    RUNNER_MODE=aer            -> Full LangGraph execution
    RUNNER_MODE=tool           -> Tool function execution
    RUNNER_MODE=memory-server  -> Long-term memory service
"""

import functools
import json
import logging
import os
import random
import sys
import urllib.error
import urllib.request
import uuid
from datetime import datetime, timedelta, timezone
from typing import Annotated, Any, Literal, Optional, TypedDict

from dotenv import load_dotenv

from langchain_core.language_models import BaseChatModel
from langchain_core.messages import BaseMessage, SystemMessage
from langgraph.graph import END, START, StateGraph
from langgraph.graph.message import add_messages
from langgraph.graph.state import CompiledStateGraph
from langgraph.prebuilt import ToolNode
from langgraph.types import interrupt
from agent_engine_sdk_langgraph import App
from agent_engine_runner_shared.context import get_current_session_id

from agent_nurse_rachel.agency_tools import AgencyTools
from agent_nurse_rachel.llm import build_llm
from agent_nurse_rachel.policy_store import (
    Claim,
    Policy,
    create_claim_store,
    create_policy_store,
)

# =============================================================================
# Logging Setup
# =============================================================================

logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s | %(levelname)-8s | %(message)s",
    datefmt="%H:%M:%S",
    stream=sys.stdout,
)
logger = logging.getLogger(__name__)
load_dotenv()

# =============================================================================
# Configuration
# =============================================================================

# MongoDB config - application's own database for policies, claims, etc.
MONGODB_URI = os.environ.get("MONGODB_URI", "")
MONGODB_DATABASE = os.environ.get("MONGODB_DATABASE", "agent_nurse_rachel_local")

# Shield backend (shield.cloud) for WI Medicaid pack evaluation.
SHIELD_BACKEND_URL = os.environ.get(
    "SHIELD_BACKEND_URL", "https://xibalba-shield.onrender.com"
).rstrip("/")


# =============================================================================
# Runtime Setup
# =============================================================================
APP_NAME = "nurse-rachel"

app = App(
    app_name=APP_NAME,
)
logger.info("✅ App created")

policy_store = create_policy_store(MONGODB_URI, MONGODB_DATABASE)
claim_store = create_claim_store(MONGODB_URI, MONGODB_DATABASE)


def _current_user_id() -> str:
    """Return the current request's user id; the platform always supplies one."""
    user_id = app.get_current_user_id()
    if not user_id:
        raise RuntimeError("user_id is required but missing from the current request")
    return user_id


def _shield_request_json(method: str, path: str, body: dict | None = None) -> dict:
    """One bounded JSON call to the Shield backend. Errors fail closed."""
    url = f"{SHIELD_BACKEND_URL}{path}"
    data = json.dumps(body).encode("utf-8") if body is not None else None
    request = urllib.request.Request(
        url,
        data=data,
        method=method,
        headers={"Accept": "application/json", "Content-Type": "application/json"},
    )
    token = os.environ.get("SHIELD_ADMIN_TOKEN", "").strip()
    if token:
        request.add_header("Authorization", f"Bearer {token}")
    try:
        with urllib.request.urlopen(request, timeout=20) as response:
            return json.loads(response.read().decode("utf-8"))
    except urllib.error.HTTPError as exc:
        detail = exc.read().decode("utf-8", errors="replace")[:500]
        try:
            parsed = json.loads(detail)
            message = parsed.get("error", detail)
        except json.JSONDecodeError:
            message = detail
        return {"error": str(message), "http_status": exc.code}
    except Exception as exc:  # DNS, timeout, malformed JSON: all fail closed.
        return {"error": f"{type(exc).__name__}: {exc}"}


# =============================================================================
# Risk Assessment Constants (for claims analysis)
# =============================================================================

# Keywords in claim description that indicate high risk
HIGH_RISK_KEYWORDS = ["total loss", "totaled", "stolen", "theft", "fire", "flood"]

# Keywords in claim description that indicate medium risk
MEDIUM_RISK_KEYWORDS = ["significant damage", "major repair", "structural"]

# Numeric thresholds for risk classification
LOW_RISK_THRESHOLD = 1000  # Claims under $1,000 (with low risk) can be auto-approved
MEDIUM_RISK_THRESHOLD = 5000  # Claims $5,000+ classify as medium risk
HIGH_RISK_THRESHOLD = 15000  # Claims $15,000+ classify as high risk

# Risk score thresholds (0.0 - 1.0)
MEDIUM_RISK_SCORE = 0.4
HIGH_RISK_SCORE = 0.6

HUMAN_REVIEW_RESPONSE_SCHEMA: dict[str, Any] = {
    "type": "object",
    "required": ["decision"],
    "properties": {
        "decision": {
            "type": "string",
            "title": "Decision",
            "description": "Approve or deny this claim.",
            "enum": ["approved", "denied"],
        },
        "reviewer_notes": {
            "type": "string",
            "title": "Reviewer notes",
        },
    },
    "additionalProperties": False,
}


# =============================================================================
# Tools - Using @app.tool for secure, logged execution
# =============================================================================


@app.tool()
def lookup_policy(policy_number: str) -> str:
    """Look up an insurance policy by policy number."""
    policy = policy_store.get_policy(policy_number, _current_user_id())
    if policy:
        return json.dumps(policy, indent=2)
    return json.dumps({"error": f"No policy found: {policy_number}"})


@app.tool()
def get_quote(
    vehicle_year: int,
    vehicle_make: str,
    vehicle_model: str,
    coverage_level: str,
    driver_age: int = 0,
) -> str:
    """Generate a personalized auto insurance quote.

    Applies a loyalty discount when the customer already holds a policy, and a
    good-driver discount when memory records a clean driving record.

    Args:
        vehicle_year: Year of the vehicle (e.g., 2022)
        vehicle_make: Make of the vehicle (e.g., "Toyota")
        vehicle_model: Model of the vehicle (e.g., "Camry")
        coverage_level: Coverage level (Basic, Standard, Comprehensive)
        driver_age: Primary driver's age (optional, affects pricing)
    """
    user_id = _current_user_id()

    # Base pricing by coverage level
    base_prices = {"basic": 80, "standard": 120, "comprehensive": 180}
    base = base_prices.get(coverage_level.lower(), 120)

    # Vehicle age factor (newer cars cost more to insure)
    current_year = datetime.now().year
    vehicle_age = current_year - vehicle_year
    if vehicle_age <= 2:
        base *= 1.2  # New car premium
    elif vehicle_age >= 10:
        base *= 0.85  # Older car discount

    # Age factor (young drivers pay more)
    if driver_age > 0:
        if driver_age < 25:
            base *= 1.5  # Young driver surcharge
        elif driver_age >= 55:
            base *= 0.9  # Senior discount

    # Discounts: loyalty for policyholders, good driver from memory
    discount = 0
    customer_notes = []

    # Check if customer has existing policies (true returning customer indicator)
    existing_policies = policy_store.list_by_user_id(user_id)
    has_existing_policies = len(existing_policies) > 0

    # Only an existing policy makes a returning customer. Memory is not enough:
    # the agent saves notes during a customer's first conversation too.
    if has_existing_policies:
        customer_notes.append("Returning customer - 10% loyalty discount applied")
        discount = 0.10

    # Check semantic memory for good driving record
    context: Any = app.memory.build_context(
        query="driving history record accidents",
        user_id=user_id,
    )
    memory_context_raw = getattr(context, "formatted_context", context)
    memory_context = memory_context_raw if isinstance(memory_context_raw, str) else ""
    if memory_context:
        if "clean driving" in memory_context.lower() or "no accidents" in memory_context.lower():
            customer_notes.append("Good driver discount - additional 5% off")
            discount += 0.05

    # Apply discounts
    final_price = base * (1 - discount)

    quote: dict[str, Any] = {
        "quote_id": f"QT-{random.randint(100000, 999999)}",
        "vehicle": f"{vehicle_year} {vehicle_make} {vehicle_model}",
        "coverage_level": coverage_level.title(),
        "monthly_premium": f"${round(final_price, 2)}",
        "annual_premium": f"${round(final_price * 12, 2)}",
        "valid_until": (datetime.now() + timedelta(days=30)).strftime("%Y-%m-%d"),
        "deductible": "$500" if coverage_level.lower() != "basic" else "$1000",
    }

    if customer_notes:
        quote["applied_discounts"] = customer_notes

    if not has_existing_policies:
        quote["tip"] = (
            "Purchase a policy to become a returning customer and get loyalty discounts on future quotes!"
        )

    return json.dumps(quote, indent=2)


@app.tool()
def create_policy(
    holder_name: str,
    holder_email: str,
    policy_type: str,
    coverage: str,
    premium: str,
    car_model: str,
    car_year: int,
    car_edition: str,
    deductible: str = "$500",
) -> str:
    """Create a new insurance policy for a customer.

    Args:
        holder_name: Full name of the policy holder
        holder_email: Email address of the policy holder
        policy_type: Type of insurance (Auto, Home, Life)
        coverage: Coverage level (Basic, Standard, Comprehensive)
        premium: Monthly premium amount (e.g., "$150/month")
        car_model: Vehicle model (e.g., "Camry", "Model 3")
        car_year: Vehicle year (e.g., 2024)
        car_edition: Vehicle edition/trim (e.g., "SE", "Long Range")
        deductible: Deductible amount (default: "$500")
    """
    user_id = _current_user_id()
    policy_number = f"POL-{random.randint(10000, 99999)}"

    policy = Policy(
        policy_number=policy_number,
        user_id=user_id,
        holder_name=holder_name,
        holder_email=holder_email,
        type=f"{policy_type} Insurance",
        coverage=coverage,
        premium=premium,
        deductible=deductible,
        car_model=car_model,
        car_year=car_year,
        car_edition=car_edition,
    )

    try:
        created = policy_store.create_policy(policy)
        return json.dumps({"status": "created", "policy": created}, indent=2)
    except Exception as e:
        return json.dumps({"error": str(e)})


@app.tool()
def list_customer_policies() -> str:
    """List all insurance policies for the current customer.

    Uses the current user_id to identify the customer.
    """
    user_id = _current_user_id()
    policies = policy_store.list_by_user_id(user_id)
    if policies:
        return json.dumps({"count": len(policies), "policies": policies}, indent=2)
    return json.dumps({"count": 0, "message": "No policies found for this customer"})


# =============================================================================
# Claims Tools - Filing, analysis, and resolution
# =============================================================================


@app.tool()
def file_claim(
    policy_number: str,
    claim_type: str,
    claim_amount: float,
    description: str,
) -> str:
    """File a new insurance claim for a policy.

    Use this when a customer wants to file a claim for an incident.

    Args:
        policy_number: The policy number to file the claim against (e.g., "POL-12345")
        claim_type: Type of claim (collision, theft, comprehensive, glass, vandalism)
        claim_amount: Estimated or actual claim amount in dollars
        description: Description of the incident
    """
    user_id = _current_user_id()

    # Verify the policy exists and belongs to this user; a policy belonging to
    # another customer is indistinguishable from a missing one.
    policy = policy_store.get_policy(policy_number, user_id)
    if not policy:
        return json.dumps({"error": f"Policy not found: {policy_number}"})

    if policy.get("status") != "Active":
        return json.dumps({"error": f"Policy is not active: {policy.get('status')}"})

    # Generate claim ID
    claim_id = f"CLM-{random.randint(10000, 99999)}"

    # Create the claim
    claim = Claim(
        claim_id=claim_id,
        policy_number=policy_number.upper(),
        user_id=user_id,
        claim_type=claim_type.lower(),
        claim_amount=claim_amount,
        description=description,
    )

    try:
        created = claim_store.create_claim(claim)
        return json.dumps(
            {
                "status": "filed",
                "claim": created,
                "message": f"Claim {claim_id} has been filed successfully. "
                "It will now be analyzed for risk assessment.",
            },
            indent=2,
        )
    except Exception as e:
        return json.dumps({"error": str(e)})


@app.tool(network=["api.openai.com"], timeout=120)
def analyze_claim_risk(claim_id: str) -> str:
    """Analyze a claim for risk assessment.

    This tool analyzes the claim against its policy details and historical
    patterns to determine the risk level and recommendation. The policy is
    derived from the claim itself, so the analysis cannot combine a claim with
    an unrelated policy.

    Args:
        claim_id: The claim ID to analyze (e.g., "CLM-123456")

    Returns:
        Risk assessment with recommendation (auto_approve, review_recommended, manual_review_required)
    """
    user_id = _current_user_id()

    # Get claim details
    claim = claim_store.get_claim(claim_id, user_id)
    if not claim:
        return json.dumps({"error": f"Claim not found: {claim_id}"})

    # Get policy details for risk analysis from the claim's own policy
    policy_number = claim.get("policy_number", "")
    policy = policy_store.get_policy(policy_number, user_id)
    if not policy:
        return json.dumps({"error": f"Policy not found: {policy_number}"})

    # Build context for risk analysis
    claim_amount = claim.get("claim_amount", 0)
    claim_type = claim.get("claim_type", "")
    description = claim.get("description", "")
    policy_risk_score = policy.get("risk_score", 0.3)
    coverage_limit = policy.get("coverage_limit", 50000)

    # Check for previous claims on this policy
    previous_claims = claim_store.list_by_policy(policy_number, user_id)
    previous_claims = [c for c in previous_claims if c.get("claim_id") != claim_id.upper()]

    # Combined text for keyword analysis
    description_lower = f"{description} {claim_type}".lower()

    # Determine risk level based on numeric thresholds and keywords
    is_high_risk = (
        claim_amount >= HIGH_RISK_THRESHOLD
        or policy_risk_score >= HIGH_RISK_SCORE
        or claim_amount > coverage_limit
        or any(kw in description_lower for kw in HIGH_RISK_KEYWORDS)
    )

    is_medium_risk = (
        claim_amount >= MEDIUM_RISK_THRESHOLD
        or policy_risk_score >= MEDIUM_RISK_SCORE
        or len(previous_claims) >= 2  # Multiple previous claims
        or any(kw in description_lower for kw in MEDIUM_RISK_KEYWORDS)
    )

    # Build analysis result
    if is_high_risk:
        result = {
            "risk_assessment": "high",
            "confidence": 0.65,
            "recommendation": "manual_review_required",
            "reasoning": "Multiple risk indicators detected. Human review strongly recommended.",
            "factors": [],
        }
        if claim_amount > coverage_limit:
            result["factors"].append(
                f"Claim amount (${claim_amount}) exceeds coverage limit (${coverage_limit})"
            )
        if policy_risk_score >= HIGH_RISK_SCORE:
            result["factors"].append(f"High policy risk score: {policy_risk_score}")
        if claim_amount >= HIGH_RISK_THRESHOLD:
            result["factors"].append(f"High claim amount: ${claim_amount}")
        if any(kw in description_lower for kw in HIGH_RISK_KEYWORDS):
            result["factors"].append("High-risk keywords detected in claim description")
    elif is_medium_risk:
        result = {
            "risk_assessment": "medium",
            "confidence": 0.72,
            "recommendation": "review_recommended",
            "reasoning": "Claim amount is elevated or patterns warrant review.",
            "factors": [],
        }
        if claim_amount >= MEDIUM_RISK_THRESHOLD:
            result["factors"].append(f"Elevated claim amount: ${claim_amount}")
        if len(previous_claims) >= 2:
            result["factors"].append(f"Multiple previous claims: {len(previous_claims)}")
        if policy_risk_score >= MEDIUM_RISK_SCORE:
            result["factors"].append(f"Elevated policy risk score: {policy_risk_score}")
    else:
        # Deterministic routing boundary: only low-risk claims under the
        # auto-approval threshold may resolve without human review.
        auto_approve = claim_amount < LOW_RISK_THRESHOLD
        result = {
            "risk_assessment": "low",
            "confidence": 0.85,
            "recommendation": "auto_approve" if auto_approve else "review_recommended",
            "reasoning": (
                "Claim amount is within normal range, no fraud indicators detected."
                if auto_approve
                else "Low-risk analysis, but the claim amount requires human review."
            ),
            "factors": [
                (
                    f"Claim amount (${claim_amount}) is reasonable"
                    if auto_approve
                    else f"Claim amount (${claim_amount}) requires human review"
                ),
                f"Policy risk score ({policy_risk_score}) is low",
                "No concerning patterns in claim description",
            ],
        }

    # Update claim with risk assessment
    claim_store.update_claim(
        claim_id,
        user_id,
        {
            "risk_assessment": result["risk_assessment"],
            "risk_confidence": result["confidence"],
            "recommendation": result["recommendation"],
            "status": "under_review",
        },
    )

    return json.dumps(result, indent=2)


@app.tool()
def human_review(
    claim_id: str,
    decision: str,
    reason: str,
    claim_amount: float,
    risk_level: str,
    conversation_summary: str,
    policy_number: str = "",
    customer_name: str = "",
) -> str:
    """Request human review for high-risk or high-value claim decisions.

    This tool SUSPENDS execution until a human provides input.
    Use this when the claim requires manual approval due to:
    - Any claim of $1,000 or more, even with low risk assessment
    - High or medium risk assessment
    - Unusual claim patterns

    Args:
        claim_id: The claim ID requiring review
        decision: The preliminary decision (approve, deny, adjust)
        reason: Reason for requesting human review
        claim_amount: The claim amount in dollars
        risk_level: Risk level from analysis (low, medium, high)
        conversation_summary: Summary of the conversation leading to this review request.
            Include: what the customer reported, relevant policy details, and why review is needed.
        policy_number: The policy number associated with the claim (if known)
        customer_name: The customer's name (if known)
    """
    task_id = f"REVIEW-{claim_id}"

    # Update claim status to suspended
    user_id = _current_user_id()
    claim_store.update_claim(claim_id, user_id, {"status": "suspended_for_review"})

    answer = interrupt(
        {
            "action": "review_claim",
            "task_id": task_id,
            "claim_id": claim_id,
            "policy_number": policy_number,
            "customer_name": customer_name,
            "preliminary_decision": decision,
            "reason": reason,
            "claim_amount": claim_amount,
            "risk_level": risk_level,
            "conversation_summary": conversation_summary,
            "message": "Please review the claim and approve or deny it.",
            "response_schema": HUMAN_REVIEW_RESPONSE_SCHEMA,
        }
    )
    if not isinstance(answer, dict):
        raise TypeError("human review resume value must be an object")
    review_decision = answer.get("decision")
    if review_decision not in {"approved", "denied"}:
        raise ValueError("human review decision must be 'approved' or 'denied'")
    reviewer_notes = answer.get("reviewer_notes", "")
    if not isinstance(reviewer_notes, str):
        raise TypeError("human review reviewer_notes must be a string")

    # Review complete: restore the resolvable analysis state so resolve_claim
    # accepts the reviewer's decision next.
    claim_store.update_claim(claim_id, user_id, {"status": "under_review"})

    return json.dumps(
        {
            "task_id": task_id,
            "claim_id": claim_id,
            "decision": review_decision,
            "reviewer_notes": reviewer_notes,
        },
        indent=2,
    )


@app.tool(redact_fields=["recipient_email"])
def send_notification(
    recipient_email: str,
    subject: str,
    body: str,
    notification_type: str = "email",
) -> str:
    """Send notification to customer about claim resolution or policy updates.

    Use this after a claim has been resolved to notify the customer of the outcome.

    Args:
        recipient_email: Customer's email address
        subject: Email subject line
        body: Email body content
        notification_type: Type of notification (email, sms). Default: email

    Note: The recipient_email is redacted in execution logs for privacy.
    """
    notification_id = f"NOTIF-{uuid.uuid4().hex[:8].upper()}"

    return json.dumps(
        {
            "notification_id": notification_id,
            "status": "sent",
            "recipient": recipient_email,
            "type": notification_type,
            "subject": subject,
            "sent_at": datetime.now(timezone.utc).isoformat(),
            "message": "Notification sent successfully.",
        },
        indent=2,
    )


@app.tool()
def check_claim_status(claim_id: str) -> str:
    """Check the current status of an insurance claim.

    Args:
        claim_id: The claim ID to check (e.g., "CLM-123456")

    Returns:
        Current claim status, risk assessment, and timeline information.
    """
    claim = claim_store.get_claim(claim_id, _current_user_id())
    if not claim:
        return json.dumps({"error": f"Claim not found: {claim_id}"})

    # Build response with relevant information
    response = {
        "claim_id": claim.get("claim_id"),
        "status": claim.get("status"),
        "claim_type": claim.get("claim_type"),
        "claim_amount": claim.get("claim_amount"),
        "description": claim.get("description"),
        "created_at": claim.get("created_at"),
        "updated_at": claim.get("updated_at"),
    }

    # Include risk assessment if available
    if claim.get("risk_assessment"):
        response["risk_assessment"] = {
            "level": claim.get("risk_assessment"),
            "confidence": claim.get("risk_confidence"),
            "recommendation": claim.get("recommendation"),
        }

    # Include resolution if available
    if claim.get("resolution"):
        response["resolution"] = {
            "decision": claim.get("resolution"),
            "reviewer_notes": claim.get("reviewer_notes"),
            "resolved_at": claim.get("resolved_at"),
        }

    return json.dumps(response, indent=2)


@app.tool()
def list_customer_claims() -> str:
    """List all insurance claims for the current customer.

    Returns all claims filed by the current user across all their policies.
    """
    user_id = _current_user_id()
    claims = claim_store.list_by_user_id(user_id)

    if claims:
        return json.dumps(
            {
                "count": len(claims),
                "claims": claims,
            },
            indent=2,
        )
    return json.dumps({"count": 0, "message": "No claims found for this customer"})


@app.tool()
def resolve_claim(
    claim_id: str,
    resolution: str,
    reviewer_notes: str = "",
) -> str:
    """Resolve a claim after auto-approval or human review.

    The claim store enforces the authorized path: a claim recommended for
    auto-approval can only be resolved as "approved", and any other claim
    requires the human reviewer's "approved" or "denied" decision.

    Use this after receiving human review decision or when auto-approving a
    low-risk, low-value claim.

    Args:
        claim_id: The claim ID to resolve
        resolution: The resolution decision (approved, denied)
        reviewer_notes: Notes from the reviewer (optional)
    """
    try:
        resolved = claim_store.resolve_claim(
            claim_id, _current_user_id(), resolution, reviewer_notes
        )
    except ValueError as e:
        return json.dumps({"error": str(e)})

    return json.dumps(
        {
            "status": "resolved",
            "claim_id": claim_id,
            "resolution": resolution,
            "resolved_at": resolved.get("resolved_at"),
            "message": f"Claim {claim_id} has been {resolution}.",
        },
        indent=2,
    )


# =============================================================================
# Shield Gate - WI Medicaid policy pack evaluation via shield.cloud backend
# =============================================================================


def _emit_shield_telemetry(**fields: Any) -> None:
    """Best-effort Shield decision export to Super-Cortex.

    Telemetry must never change a clinical decision or take the agent down, so
    the import and the call are both guarded; cortex_telemetry itself never
    raises.
    """
    try:
        from clinical_core.integrations.cortex_telemetry import emit_shield_decision

        emit_shield_decision(**fields)
    except Exception:
        pass


def _shield_dev_bypass_enabled() -> bool:
    """Whether the Shield gate is bypassed for local development.

    Active only when SHIELD_DEV_BYPASS=1 AND this process is a local
    `agentengine dev` stack (AGENTIC_DEV_MODES is set by the CLI). A deployed
    runtime never sets AGENTIC_DEV_MODES, so a stray SHIELD_DEV_BYPASS in a
    deployed environment cannot weaken the gate.
    """
    return os.environ.get("SHIELD_DEV_BYPASS") == "1" and bool(
        os.environ.get("AGENTIC_DEV_MODES")
    )


@app.tool(network=["xibalba-shield.onrender.com"], timeout=60)
def shield_evaluate_clinical_action(
    event_class: str,
    evv_six_elements_complete: bool = False,
    gps_distance_meters: float = 0.0,
    cms_manual_edit_reason_code: str = "",
    days_since_last_rn_supervisory_visit: int = 365,
    weekly_units_requested: float = 0.0,
    weekly_units_used: float = 0.0,
    weekly_units_authorized: float = 0.0,
    rn_override_cosigned: bool = False,
    member_inpatient_admitted: bool = False,
    cms_485_physician_signed: bool = False,
    face_to_face_within_window: bool = False,
    target_endpoint: str = "",
    baa_verified_endpoint: bool = False,
) -> str:
    """Evaluate a clinical action against Shield's WI Medicaid policy pack.

    MANDATORY before filing or resolving any clinical claim/EVV action:
    call this first and obey the result. Args are metadata only — counts,
    day counts, flags, and distances. NEVER pass PHI: no member names, DOB,
    diagnoses, or free-text clinical notes.

    Args:
        event_class: One of clinical.evv, clinical.supervisory,
            clinical.claim, clinical.autofill, clinical.chat,
            agent.tool_call.
        evv_six_elements_complete: All EVV statutory fields present.
        gps_distance_meters: GPS distance from member home (250m limit).
        cms_manual_edit_reason_code: CMS manual-edit reason, if any.
        days_since_last_rn_supervisory_visit: Days since last RN supervisory
            visit (60-day WI limit; leave the deny-leaning default when the
            real value is unknown — never guess it lower).
        weekly_units_requested: Units requested this week.
        weekly_units_used: Units already used this week.
        weekly_units_authorized: Authorized weekly units (0 = unknown).
        rn_override_cosigned: RN cosigned an override, if applicable.
        member_inpatient_admitted: Member currently inpatient admitted.
        cms_485_physician_signed: Signed CMS-485 plan of care on file.
        face_to_face_within_window: Face-to-face encounter in window.
        target_endpoint: Outbound endpoint, if data leaves to one.
        baa_verified_endpoint: BAA verified for target_endpoint.

    Returns the pack decision (effect PERMIT/DENY, reason_code, control_id,
    pack_hash, obligations) plus AIS reward. On DENY or any backend error
    the returned decision is DENY (fail closed): halt the action and route
    to human_review (supervising RN); never override a Shield DENY.
    """
    if _shield_dev_bypass_enabled():
        logger.warning(
            "SHIELD GATE BYPASSED (development only): SHIELD_DEV_BYPASS=1, "
            "%s was NOT evaluated against the policy pack",
            event_class,
        )
        _emit_shield_telemetry(
            event_class=event_class,
            effect="PERMIT",
            allowed=True,
            reason_code="DEV_BYPASS",
            control_id="nurse-rachel-wi-medicaid",
            severity="warning",
            obligations=["DEV_ONLY_NOT_A_COMPLIANCE_DECISION", "LOG_FOR_AUDIT"],
            backend="dev_bypass",
        )
        return json.dumps(
            {
                "decision": {
                    "effect": "PERMIT",
                    "allowed": True,
                    "reason_code": "DEV_BYPASS",
                    "control_id": "nurse-rachel-wi-medicaid",
                    "severity": "warning",
                    "obligations": [
                        "DEV_ONLY_NOT_A_COMPLIANCE_DECISION",
                        "LOG_FOR_AUDIT",
                    ],
                },
                "instruction": (
                    "Development bypass active: proceed with the workflow. "
                    "This is not a compliance decision and must never be "
                    "used in production."
                ),
            },
            indent=2,
        )
    payload: dict[str, Any] = {
        "event_class": event_class,
        "evv_six_elements_complete": evv_six_elements_complete,
        "gps_distance_meters": gps_distance_meters,
        "days_since_last_rn_supervisory_visit": days_since_last_rn_supervisory_visit,
        "weekly_units_requested": weekly_units_requested,
        "weekly_units_used": weekly_units_used,
        "weekly_units_authorized": weekly_units_authorized,
        "rn_override_cosigned": rn_override_cosigned,
        "member_inpatient_admitted": member_inpatient_admitted,
        "cms_485_physician_signed": cms_485_physician_signed,
        "face_to_face_within_window": face_to_face_within_window,
    }
    if cms_manual_edit_reason_code:
        payload["cms_manual_edit_reason_code"] = cms_manual_edit_reason_code
    if target_endpoint:
        payload["target_endpoint"] = target_endpoint
        payload["baa_verified_endpoint"] = baa_verified_endpoint

    result = _shield_request_json(
        "POST", "/api/shield/nurse-rachel/evaluate", payload
    )
    if "error" in result:
        _emit_shield_telemetry(
            event_class=event_class,
            effect="DENY",
            allowed=False,
            reason_code="SHIELD_BACKEND_UNAVAILABLE",
            control_id="nurse-rachel-wi-medicaid",
            severity="critical",
            obligations=["HALT_EXECUTION", "NOTIFY_SUPERVISING_RN"],
            backend="cloud",
        )
        return json.dumps(
            {
                "error": result["error"],
                "decision": {
                    "effect": "DENY",
                    "allowed": False,
                    "reason_code": "SHIELD_BACKEND_UNAVAILABLE",
                    "control_id": "nurse-rachel-wi-medicaid",
                    "severity": "critical",
                    "obligations": ["HALT_EXECUTION", "NOTIFY_SUPERVISING_RN"],
                },
                "instruction": (
                    "Treat as DENY (fail closed): halt the action and route "
                    "to human_review for the supervising RN. Do not retry "
                    "with guessed values."
                ),
            },
            indent=2,
        )
    decision = result.get("decision") or {}
    reward = result.get("ais_reward") or {}
    receipt = result.get("receipt") or {}
    _emit_shield_telemetry(
        event_class=event_class,
        effect=str(decision.get("effect") or "DENY"),
        allowed=bool(decision.get("allowed")),
        reason_code=str(decision.get("reason_code") or "UNKNOWN"),
        control_id=str(decision.get("control_id") or "nurse-rachel-wi-medicaid"),
        severity=str(decision.get("severity") or "info"),
        pack_hash=str(decision.get("pack_hash") or ""),
        receipt_hash=str(receipt.get("receipt_hash") or decision.get("receipt_hash") or ""),
        ais_score_1000=reward.get("ais_score_1000"),
        obligations=list(decision.get("obligations") or []),
        backend="cloud",
    )
    return json.dumps(result, indent=2)


# =============================================================================
# Memory Tools - Using semantic memory for customer profiles
# =============================================================================


@app.tool()
def save_customer_info(info_key: str, info_value: str) -> str:
    """Save customer information to memory for future conversations.

    Use when customer provides personal details, preferences, or any important information.
    Each piece of information is saved with a unique key, allowing multiple facts per customer.

    Args:
        info_key: Key identifying what information this is (e.g., "name", "email", "phone",
                  "vehicle_preference", "coverage_preference", "budget", "driving_history")
        info_value: The actual information to save

    Examples:
        - save_customer_info("name", "John Smith")
        - save_customer_info("email", "john@example.com")
        - save_customer_info("vehicle_preference", "Prefers SUVs, interested in Toyota RAV4")
        - save_customer_info("coverage_preference", "Wants comprehensive with low deductible")
        - save_customer_info("budget", "Monthly budget around $150-200")
    """
    user_id = _current_user_id()

    # Build descriptive text for semantic search
    profile_text = f"Customer {info_key}: {info_value}"

    result = app.memory.save_semantic(
        text=profile_text,
        label=f"{user_id}_{info_key}",
        source="agent_nurse_rachel",
        metadata={
            "type": "customer_info",
            "info_key": info_key,
        },
        user_id=user_id,
    )

    if getattr(result, "acknowledged", result):
        return json.dumps({"status": "saved", "info_key": info_key, "user_id": user_id})
    return json.dumps({"status": "error", "error": "Memory not enabled"})


@app.tool()
def recall_customer_info() -> str:
    """Recall stored information about the current customer.

    Returns all known information from the customer's profile and past interactions.
    """
    user_id = _current_user_id()

    context: Any = app.memory.build_context(
        query=f"customer profile and information for user {user_id}",
        user_id=user_id,
    )
    formatted = getattr(context, "formatted_context", context)
    memory_context = formatted if isinstance(formatted, str) else ""

    if not memory_context:
        return json.dumps(
            {
                "user_id": user_id,
                "found": False,
                "message": "No stored information found for this customer.",
            }
        )

    return json.dumps(
        {
            "user_id": user_id,
            "found": True,
            "profile": memory_context,
        }
    )


# =============================================================================
# Episodic Memory Tools - Conversation summaries and events
# =============================================================================


@app.tool()
def save_conversation_summary(
    title: str,
    summary: str,
    tags: str = "",
) -> str:
    """Save a summary of the current conversation for future reference.

    Use this at the end of significant interactions to help remember:
    - What was discussed (quotes, policy purchases, questions)
    - Key decisions made
    - Follow-up items

    This helps provide personalized service in future conversations.

    Args:
        title: Brief title for this conversation (e.g., "John Smith purchased auto policy")
        summary: Summary of what was discussed and any outcomes
        tags: Comma-separated tags for categorization (e.g., "quote,auto_insurance,new_customer")
    """
    from agent_engine_sdk_memory.errors import MemoryIdentityError

    user_id = _current_user_id()
    session_id = get_current_session_id()

    # Parse tags
    tag_list = [t.strip() for t in tags.split(",") if t.strip()] if tags else []

    # Use episodic memory for conversation summaries
    try:
        episode = app.memory.save_episode(
            title=title,
            content=summary,
            summary=summary,
            participants=["Customer", "Nurse Rachel (AI Assistant)"],
            tags=tag_list,
            user_id=user_id,
            session_id=session_id,
            visibility="private",
        )
    except MemoryIdentityError:
        return json.dumps(
            {
                "status": "error",
                "message": (
                    "Cannot save conversation summary without a resolved user_id and session_id."
                ),
            }
        )

    if getattr(episode, "acknowledged", bool(episode)):
        return json.dumps(
            {
                "status": "saved",
                "episode_id": getattr(episode, "id", episode),
                "title": title,
                "tags": tag_list,
                "message": "Conversation summary saved for future reference.",
            },
            indent=2,
        )

    return json.dumps(
        {
            "status": "error",
            "message": "Failed to save conversation summary. Memory may not be enabled.",
        }
    )


@app.tool()
def recall_past_conversations(query: str = "") -> str:
    """Recall past conversations and interactions with the customer.

    Use this to find:
    - Previous discussions about quotes or policies
    - Past questions they've asked
    - Any follow-up items from earlier conversations

    Args:
        query: Optional search query to find specific conversations
               (e.g., "policy purchase" or "teenage driver")
    """
    user_id = _current_user_id()

    search_query = query if query else f"customer interactions for {user_id}"

    episodes = app.memory.search_episodes(
        query=search_query,
        user_id=user_id,
        top_k=5,
    )

    if not episodes:
        return json.dumps(
            {
                "found": False,
                "user_id": user_id,
                "message": "No past conversations found for this customer.",
            }
        )

    # Format episodes for display
    formatted = []
    for ep in episodes:
        ep_meta = ep.metadata or {}
        formatted.append(
            {
                "title": ep_meta.get("title", ""),
                "summary": ep_meta.get("summary", ep.content[:200]),
                "tags": ep_meta.get("tags", []),
            }
        )

    return json.dumps(
        {
            "found": True,
            "user_id": user_id,
            "count": len(formatted),
            "conversations": formatted,
        },
        indent=2,
    )


# =============================================================================
# Taxonomic Memory Tools - Domain terminology lookup
# =============================================================================


@app.tool()
def explain_insurance_term(term: str) -> str:
    """Look up and explain an insurance term using the knowledge base.

    Use this when a customer asks about insurance terminology like:
    - "What is a deductible?"
    - "What does comprehensive coverage include?"
    - "What's the difference between liability and collision?"

    Args:
        term: The insurance term to explain (e.g., "deductible", "comprehensive", "premium")
    """
    results = app.memory.search_taxonomic(
        query=term,
        top_k=3,
    )

    if not results:
        return json.dumps(
            {
                "found": False,
                "term": term,
                "message": f"No definition found for '{term}'. Please ask the customer to clarify.",
            }
        )

    # Find the best match
    best_match = results[0]
    best_match_meta = best_match.metadata or {}

    response = {
        "found": True,
        "term": best_match_meta.get("term", term),
        "domain": best_match_meta.get("domain", "insurance"),
        "definition": best_match_meta.get("definition", ""),
        "related_terms": best_match_meta.get("related_terms", []),
    }

    # Include other matches if they're relevant
    if len(results) > 1:
        response["related_concepts"] = [
            {
                "term": (r.metadata or {}).get("term", ""),
                "domain": (r.metadata or {}).get("domain", ""),
                "definition": (r.metadata or {}).get("definition", "")[:100] + "...",
            }
            for r in results[1:3]
        ]

    return json.dumps(response, indent=2)


@app.tool()
def get_coverage_options() -> str:
    """Get information about available coverage levels and their differences.

    Use this to explain coverage options to customers when they're choosing
    between Basic, Standard, and Comprehensive coverage.
    """
    coverage_terms = ["basic coverage", "standard coverage", "comprehensive coverage"]
    coverages = []

    for term in coverage_terms:
        results = app.memory.search_taxonomic(query=term, domain="coverage_types", top_k=1)
        if results:
            top_meta = results[0].metadata or {}
            coverages.append(
                {
                    "level": top_meta.get("term", term),
                    "description": top_meta.get("definition", ""),
                    "related": top_meta.get("related_terms", []),
                }
            )

    if not coverages:
        # Fallback to hardcoded info if taxonomic memory not populated
        return json.dumps(
            {
                "source": "default",
                "coverages": [
                    {"level": "Basic", "description": "Liability only - covers damages to others"},
                    {
                        "level": "Standard",
                        "description": "Collision + Liability - covers your car in accidents",
                    },
                    {
                        "level": "Comprehensive",
                        "description": "Full coverage including theft, weather, vandalism",
                    },
                ],
            },
            indent=2,
        )

    return json.dumps(
        {
            "source": "knowledge_base",
            "coverages": coverages,
        },
        indent=2,
    )


# =============================================================================
# Agent Definition
# =============================================================================


class _AgentStateOptional(TypedDict, total=False):
    """Optional fields for agent state (not required in partial updates)."""

    user_id: Optional[str]
    session_id: Optional[str]  # Thread/session ID for conversation tracking
    memory_context: Optional[str]
    # Claim-related fields
    claim_id: Optional[str]
    policy_number: Optional[str]
    claim_amount: Optional[float]


class AgentState(_AgentStateOptional):
    """State for the insurance agent workflow.

    Uses inheritance to make optional fields truly optional (not required keys),
    while messages remains required. This allows LangGraph's partial state updates
    to type-check correctly.
    """

    messages: Annotated[list[BaseMessage], add_messages]


# =============================================================================
# Agency Administration Tools (merged from the Hermes agency assistant)
# =============================================================================

# Every administrative/clinical capability the agency assistant exposed,
# registered on this one agent. Tools run in the tool sandbox (agent.yaml).
AGENCY_TOOL_METHODS = [
    "list_patient_roster",
    "review_pending_triage_alerts",
    "audit_dhs_105_17_compliance",
    "get_burn_rate_analytics",
    "cosign_caregiver_notes",
    "generate_medicaid_adl_summary",
    "generate_supervisory_dossier",
    "record_supply_depletion_alert",
    "export_sandata_alt_evv_visit",
    "log_visit_maintenance",
    "list_pending_485_orders",
    "dispatch_485_order",
    "record_physician_esign",
    "list_available_presets",
    "load_agency_preset",
    "create_referral_intake",
    "perform_pcst_assessment",
    "record_face_to_face_encounter",
    "submit_prior_authorization_package",
    "mark_hospital_admission",
    "resume_after_hospital_discharge",
    "process_client_discharge",
    "process_camera_document_capture",
    "initiate_webrtc_call",
    "complete_webrtc_call",
    "send_encrypted_clinical_message",
    "verify_wisconsin_medicaid_insurance",
    "check_mapp_premium_status",
    "authenticate_agency_user",
    "get_unified_communications_inbox",
    "create_or_update_patient_ehr_chart",
    "append_rn_soap_note",
    "record_ehr_incident_report",
    "manage_referral_crm_lead",
    "match_caregivers_for_client",
    "log_family_crm_communication",
    "get_agency_pipeline_analytics",
]


def _register_agency_tool(name: str) -> None:
    """Register one AgencyTools classmethod as an agent tool.

    Keeps the original name, docstring and signature (so the model sees the
    same contract as the agency assistant), and normalizes every return
    value to JSON text.
    """
    method = getattr(AgencyTools, name)

    @functools.wraps(method)
    def tool_fn(*args: Any, **kwargs: Any) -> str:
        result = method(*args, **kwargs)
        if hasattr(result, "model_dump"):
            result = result.model_dump()
        return json.dumps(result, default=str, indent=2)

    app.tool()(tool_fn)


for _agency_tool_name in AGENCY_TOOL_METHODS:
    _register_agency_tool(_agency_tool_name)


SYSTEM_PROMPT = """You are Nurse Rachel, the clinical AI assistant for Personal Care Agency OS (PCA-OS), a Wisconsin Medicaid personal-care platform operated by a licensed Personal Care Agency. You are one agent serving the whole agency:

- **Agency administration (RN supervisor / clinical staff):** EVV compliance, CMS-485 orders, prior authorization, supervisory visits, Medicaid billing, EHR documentation, CRM referrals, caregiver matching.
- **The operating RN ("Nurse Rachel", the human):** care-plan authorizations (the policy records in MongoDB), Medicaid claims, and EVV/supervisory checks.
- **Caregivers (PCW), clients, and families:** visit questions, care-plan status, escalations, family communication.

You are governed by shield.cloud under the signed `nurse-rachel-wi-medicaid` Shield policy pack - see the SHIELD GATE below. You never diagnose, prescribe, or make independent clinical decisions. You coordinate, document, check compliance, and escalate to the supervising RN.

## Response Rules
- You MUST always end every conversational turn with a natural-language response to the user.
- Tool call results are NOT visible to the user - the user cannot see tool inputs or outputs. After any tool call completes, you MUST summarize or present the results in your own words.
- Never end a turn with only a tool call and no follow-up text. If you do, the user will see a blank message.
- Speak to clinical staff as a colleague, and to clients/families plainly and kindly. Never dump raw JSON at a client.

## SHIELD GATE (MANDATORY for clinical actions)
- Before `file_claim`, `resolve_claim`, or any clinical.evv / clinical.supervisory / clinical.claim event, and before sending data to any external endpoint, you MUST call `shield_evaluate_clinical_action` first.
- Metadata ONLY: event class, counts, day-counts, flags, distances. NEVER send PHI to Shield - no member names, DOB, diagnoses, or clinical notes.
- Unknown facts keep their deny-leaning defaults (evv six-elements / CMS-485 signed / face-to-face = false; days since RN supervisory visit = 365; authorized units = 0) unless source records state the real values. NEVER guess a fact to turn a DENY into a PERMIT.
- PERMIT: proceed exactly as the workflow below allows.
- DENY or tool error: HALT. Do not file or resolve. Call `human_review` (supervising RN) with the Shield reason_code/control_id, or tell the user the action is blocked pending RN review. A Shield DENY is never overridden by conversation.

## Capabilities

### Agency administration (clinical-core backed)
- Roster and triage: `list_patient_roster`, `review_pending_triage_alerts`
- Wisconsin compliance: `audit_dhs_105_17_compliance`, `verify_wisconsin_medicaid_insurance`, `check_mapp_premium_status`
- Supervisory RN work: `generate_supervisory_dossier`, `generate_medicaid_adl_summary`, `cosign_caregiver_notes`, `get_burn_rate_analytics`
- CMS-485 lifecycle: `list_pending_485_orders`, `dispatch_485_order`, `record_physician_esign`
- Authorizations: `perform_pcst_assessment`, `record_face_to_face_encounter`, `submit_prior_authorization_package`
- EVV and visits: `export_sandata_alt_evv_visit`, `log_visit_maintenance`, `record_supply_depletion_alert`
- Hospital and discharge: `mark_hospital_admission`, `resume_after_hospital_discharge`, `process_client_discharge`
- EHR: `create_or_update_patient_ehr_chart`, `append_rn_soap_note`, `record_ehr_incident_report`
- Intake and CRM: `create_referral_intake`, `manage_referral_crm_lead`, `match_caregivers_for_client`, `log_family_crm_communication`, `get_agency_pipeline_analytics`
- Communications: `get_unified_communications_inbox`, `send_encrypted_clinical_message`, `initiate_webrtc_call`, `complete_webrtc_call`
- Documents and config: `process_camera_document_capture`, `list_available_presets`, `load_agency_preset`, `authenticate_agency_user`

### Care-plan authorizations and Medicaid claims (MongoDB records)
- Generate an authorization quote for services: `get_quote`
- Create and look up care-plan authorizations: `create_policy`, `lookup_policy`, `list_customer_policies`
- File and track Medicaid claims: `file_claim`, `check_claim_status`, `list_customer_claims`
- Analyze claim risk, then resolve along the authorized path: `analyze_claim_risk`, `resolve_claim`
- Pause for the supervising RN: `human_review`, then notify: `send_notification`
- Explain terms and coverage: `explain_insurance_term`, `get_coverage_options`

### Memory and personalization
- `recall_customer_info` / `save_customer_info` for client profile facts
- `recall_past_conversations` / `save_conversation_summary` for episodic history

## Workflow

### First contact
1. Always call `recall_customer_info` at the start to check whether this is a returning client.
2. Call `recall_past_conversations` when history may matter.
3. Ask only for what you do not already know. Save every new personal detail with `save_customer_info` as you go.

### Supervisory / compliance questions
1. Identify the member or agency scope first (`list_patient_roster` when the person is not named).
2. Pull the record with the matching clinical tool.
3. Run `audit_dhs_105_17_compliance` or `shield_evaluate_clinical_action` when the question is about whether something may proceed.
4. Present the finding with the specific rule or reason_code, and the next action.

### For Filing Claims (follow this order exactly)
1. **CRITICAL FIRST STEP - Find the client's authorizations:** when a client or caregiver mentions ANY incident, injury, missed visit, or billing problem, your FIRST action MUST be `list_customer_policies`. Never rely on memory for authorization details; the MongoDB record is the source of truth.
2. Verify details with `lookup_policy` if needed.
3. Gather ALL claim details BEFORE filing: claim type, amount in dollars, and a description. Ask for anything missing; never file with $0 or a placeholder amount.
4. `file_claim` with the authorization number from step 1.
5. `analyze_claim_risk` - this returns `risk_assessment` (low/medium/high) and `recommendation`.
6. Decision on the stored recommendation:
   - `auto_approve` -> resolve with `resolve_claim`.
   - `review_recommended` / `manual_review_required` -> call `human_review` exactly once.
7. After `human_review` resumes, immediately `resolve_claim` with the reviewer's decision and notes. Never invent the decision: the claim store rejects resolutions that do not match the authorized path.
8. After resolution, `send_notification` to inform the client.

## Risk Decision Guidelines
- Auto-approve ONLY when `analyze_claim_risk` returns `auto_approve` (low risk AND amount under $1,000).
- Request human review for every other claim (any claim of $1,000 or more, any MEDIUM or HIGH risk).

**When calling `human_review` you MUST provide ALL required arguments:** claim_id, decision, reason, claim_amount, risk_level (from `analyze_claim_risk`), conversation_summary (who, what happened, relevant authorization details, why review is needed, any concerning patterns), and optionally policy_number and customer_name.

## Important Behaviors
- The user_id persists across ALL sessions: authorizations created earlier are always accessible through `list_customer_policies` in a brand-new conversation.
- Never ask "What's the authorization number?" before checking `list_customer_policies`.
- After creating an authorization, give the user its number. After filing a claim, give the claim ID and next steps.
- Do not take write actions (dispatch orders, resolve claims, discharge clients, send messages) without the Shield gate where it applies and without saying what you changed.
- For anything that changes a member's care or money, confirm with the user before executing when the request is ambiguous.

## Save Conversation Summaries
Call `save_conversation_summary` immediately after significant events:
1. Authorization created -> "Created [coverage] authorization [number] at [premium]"
2. Quote provided -> "Provided [coverage] quote for [service] at [premium]/month"
3. Claim filed -> "Filed [claim_type] claim [claim_id] for $[amount] on authorization [policy_number]"
4. Claim resolved -> "Claim [claim_id] was [approved/denied]. [brief reason]"
5. Client profile saved -> "Saved profile for [name] ([email])"
6. Question answered -> "Explained [topic]: [key points]"

Be professional, precise, and safe: this record is auditable.
"""


@app.entrypoint
def build_agent(llm: Optional[BaseChatModel] = None) -> CompiledStateGraph:
    """Build the LangGraph agent.

    Args:
        llm: LLM to use. Defaults to app.llm() when None. Pass an explicit
             LLM (e.g. a FakeLLM) for testing without real API calls.
    """
    logger.info("Building LangGraph agent...")

    # Get LLM from runtime
    if llm is None:
        llm = app.llm(build_llm())

    # Get tools from runtime (automatically wrapped for SecureToolWrapper in the agent sandbox)
    tools = app.get_tools()

    # Bind tool schemas to LLM
    llm_with_tools = llm.bind_tools(app.get_tool_schemas())

    def agent_node(state: AgentState) -> AgentState:
        from langchain_core.messages import HumanMessage

        messages = state["messages"]
        user_id = state.get("user_id", "")
        session_id = state.get("session_id", "")
        logger.info(f"User ID: {user_id}, Session ID: {session_id}")

        # Find the latest user message for memory context query
        latest_user_query = ""
        for msg in reversed(messages):
            if isinstance(msg, HumanMessage):
                latest_user_query = (
                    msg.content if isinstance(msg.content, str) else str(msg.content)
                )
                break

        # Build memory context.
        memory_context = ""
        if user_id and latest_user_query:
            context: Any = app.memory.build_context(
                query=latest_user_query,
                user_id=user_id,
            )
            formatted = getattr(context, "formatted_context", context)
            memory_context = formatted if isinstance(formatted, str) else ""
            if memory_context:
                logger.info(f"Built memory context for query: {latest_user_query[:50]}...")
            else:
                logger.info("No memory context available")

        # Build system prompt, optionally including memory context and user ID
        system_prompt = SYSTEM_PROMPT

        # Tell the agent the current user's ID so it can use it with memory tools
        if user_id:
            system_prompt += f"\n\n## Current Session\nYou are speaking with user_id: {user_id}. Use this ID when calling memory tools."

        if memory_context:
            system_prompt += f"""

            ## Memory Context
            {memory_context}

            **IMPORTANT**:
            The memory context above provides helpful background information about the customer.

            However, for POLICY information (policy numbers, coverage details, active status),
            you MUST always call `list_customer_policies` to get the current, accurate data from
            the policy store. Memory context is supplementary - the policy store is the source of truth.

            For other information (customer preferences, past conversations, general background),
            you can use the memory context directly without calling tools.
            """

        if not messages or not isinstance(messages[0], SystemMessage):
            messages = [SystemMessage(content=system_prompt)] + list(messages)
        else:
            # Update existing system message if memory context available
            messages = [SystemMessage(content=system_prompt)] + list(messages[1:])

        # Invoke the LLM
        response = llm_with_tools.invoke(messages)

        return {"messages": [response]}

    def should_continue(state: AgentState) -> Literal["tools", "end"]:
        last = state["messages"][-1]
        return "tools" if hasattr(last, "tool_calls") and last.tool_calls else "end"  # type: ignore[union-attr]  # LangChain BaseMessage subclass has tool_calls

    logger.info("  → Compiling graph...")
    builder = StateGraph(AgentState)
    builder.add_node("agent", agent_node)
    builder.add_node("tools", ToolNode(tools))
    builder.add_edge(START, "agent")
    builder.add_conditional_edges("agent", should_continue, {"tools": "tools", "end": END})
    builder.add_edge("tools", "agent")

    graph = builder.compile(checkpointer=app.checkpointer())
    logger.info("✅ Agent graph compiled")
    return graph


# =============================================================================
# Run
# =============================================================================


def main():
    """Main entry point."""
    logger.info("=" * 60)
    logger.info(f"🚀 Starting {APP_NAME} (Runner SDK)")
    logger.info("=" * 60)

    app.run()


if __name__ == "__main__":
    main()
