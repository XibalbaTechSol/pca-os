"""Regulatory Retrieval-Augmented Generation (RAG) Engine for Nurse Rachel.

Embeds statutory knowledge from:
1. 21st Century Cures Act § 12006 (Electronic Visit Verification Mandates)
2. Wisconsin Administrative Code DHS 105.17 (Personal Care Agency Standards)
3. 42 CFR § 440.70 & ACA § 6407 (Home Health & Face-to-Face Encounters)
4. Wisconsin ForwardHealth Provider Handbook (Personal Care & Medicaid Purchase Plan - MAPP)
"""

import math
from dataclasses import dataclass
from typing import Any, Dict, List, Optional
from pydantic import BaseModel, Field


class RegulatoryCitation(BaseModel):
    statute_or_code: str
    section: str
    title: str
    relevance_score: float
    snippet: str
    effective_guidance: str


class RegulatoryCorpusEntry(BaseModel):
    id: str
    statute: str
    section: str
    title: str
    keywords: List[str]
    content: str
    compliance_rule: str


REGULATORY_KNOWLEDGE_BASE: List[RegulatoryCorpusEntry] = [
    RegulatoryCorpusEntry(
        id="CURES_ACT_12006",
        statute="21st Century Cures Act (Pub. L. 114-255)",
        section="Section 12006(a)",
        title="Electronic Visit Verification (EVV) Six Statutory Data Requirements",
        keywords=["cures act", "evv", "six parameters", "gps", "location", "timestamp", "service type", "caregiver", "client"],
        content=(
            "Section 12006(a) of the 21st Century Cures Act mandates that states require Personal Care Services (PCS) "
            "and Home Health Care Services (HHCS) providers to utilize an Electronic Visit Verification (EVV) system. "
            "The EVV system must electronically verify: (1) The type of service performed (e.g. HCPCS T1019); "
            "(2) The individual receiving the service; (3) The date of the service; (4) The location of service delivery "
            "(GPS geofence coordinates); (5) The individual providing the service; and (6) The time the service begins and ends."
        ),
        compliance_rule=(
            "Zero Medicaid reimbursement is permitted for unverified shifts. All claims submitted via EDI 837P "
            "must match a verified Sandata Alt-EVV visit transaction containing all 6 statutory parameters."
        ),
    ),
    RegulatoryCorpusEntry(
        id="DHS_105_17_SUPERVISORY",
        statute="Wisconsin Administrative Code",
        section="DHS 105.17(2)(b)",
        title="Supervising Registered Nurse 60-Day In-Person Review Requirement",
        keywords=["dhs 105.17", "supervisory", "60 day", "rn", "clock", "in person", "co visit", "nursing assessment"],
        content=(
            "Under Wisconsin DHS 105.17(2)(b), an agency supervising registered nurse must conduct an on-site supervisory visit "
            "to evaluate the personal care worker's performance and reassess the client's condition at least once every 60 days. "
            "The visit must evaluate whether the personal care plan continues to meet the client's health and safety needs, "
            "observe the caregiver performing assigned ADLs, and review all active physician orders."
        ),
        compliance_rule=(
            "If the 60-day supervisory clock expires without a completed or documented visit, personal care billing for that client "
            "becomes non-compliant under Wisconsin Medicaid, triggering automatic recoupment."
        ),
    ),
    RegulatoryCorpusEntry(
        id="ACA_6407_F2F",
        statute="Patient Protection and Affordable Care Act (ACA) / 42 CFR § 440.70",
        section="ACA § 6407 & 42 CFR § 440.70(f)",
        title="Mandatory 30-Day Face-to-Face (F2F) Physician Encounter",
        keywords=["face to face", "f2f", "physician order", "485", "cms-485", "encounter", "30 days", "start of care"],
        content=(
            "Pursuant to ACA § 6407 and 42 CFR § 440.70, an attending physician or qualified non-physician practitioner (NP, CNS, PA) "
            "must document a Face-to-Face encounter with the Medicaid beneficiary related to the primary reason for personal care services. "
            "The encounter must occur within 90 days prior to the Start of Care (SOC) or within 30 days after the SOC. "
            "The encounter documentation must explicitly explain how the client's clinical condition necessitates in-home personal care."
        ),
        compliance_rule=(
            "Orders submitted without documented F2F encounters within the statutory window result in immediate PA rejection "
            "by Wisconsin ForwardHealth and retroactive claim clawbacks."
        ),
    ),
    RegulatoryCorpusEntry(
        id="FORWARDHEALTH_PCST_F11133",
        statute="Wisconsin ForwardHealth Medicaid Provider Handbook",
        section="Topic #2483 / Form F-11133",
        title="Personal Care Screening Tool (PCST) & T1019 Allocation Formula",
        keywords=["pcst", "f-11133", "f11133", "t1019", "units", "allocation", "adl", "iadl", "screening tool", "forwardhealth"],
        content=(
            "Wisconsin ForwardHealth requires Form F-11133 (Personal Care Screening Tool) for all Title XIX fee-for-service personal care authorizations. "
            "The PCST computes authorized weekly hours based on scoring of 5 primary ADLs: Bathing (0-4), Dressing (0-4), Grooming/Hygiene (0-4), "
            "Toileting (0-4), and Transferring (0-4), plus medically-oriented tasks (MOTs). Services are billed in 15-minute increments under HCPCS T1019. "
            "Units round according to the federal 8-minute rule (e.g. 8 to 22 minutes = 1 unit; 23 to 37 minutes = 2 units)."
        ),
        compliance_rule=(
            "Total weekly hours delivered by personal care workers must not exceed the ForwardHealth authorized limit specified on the approved PA/RF."
        ),
    ),
    RegulatoryCorpusEntry(
        id="FORWARDHEALTH_MAPP_DHS_103",
        statute="Wisconsin DHS 103 & Medicaid Purchase Plan Policy",
        section="Wisconsin Medicaid Eligibility Handbook Ch. 26",
        title="MAPP (Medicaid Purchase Plan) Premium Rules & T1019 Billability",
        keywords=["mapp", "medicaid purchase plan", "premium", "work requirement", "t19", "spenddown", "ineligibility"],
        content=(
            "The Medicaid Purchase Plan (MAPP) allows individuals with disabilities who are employed or self-employed to receive Title XIX Medicaid. "
            "Participants may be assessed a monthly premium based on their gross countable income. If a participant fails to pay their monthly premium, "
            "coverage is terminated after a statutory grace period. Providers must verify monthly that the participant's premium is current."
        ),
        compliance_rule=(
            "Agencies cannot lawfully bill Medicaid for personal care services (T1019) during months where the MAPP member has delinquent premiums."
        ),
    ),
    RegulatoryCorpusEntry(
        id="FORWARDHEALTH_INPATIENT_EXCLUSION",
        statute="Wisconsin Administrative Code",
        section="DHS 107.112(4)",
        title="Statutory Non-Covered Service Exclusion During Inpatient Hospital Stays",
        keywords=["hospital stay", "inpatient", "hold", "fraud", "false claims", "dhs 107.112", "non covered"],
        content=(
            "Under Wisconsin DHS 107.112(4), personal care services delivered while a recipient is an inpatient of a hospital, skilled nursing facility, "
            "or intermediate care facility are non-covered. Any claim submitted for personal care services during inpatient dates is considered "
            "a violation of the federal False Claims Act (31 U.S.C. § 3729)."
        ),
        compliance_rule=(
            "Agencies must maintain real-time hospital hold procedures that immediately freeze frontline EVV shifts upon admission notification."
        ),
    ),
]


class RegulatoryRAGEngine:
    """Retrieval-Augmented Generation (RAG) engine for nurse compliance and regulatory grounding."""

    def __init__(self, corpus: Optional[List[RegulatoryCorpusEntry]] = None):
        self.corpus = corpus or REGULATORY_KNOWLEDGE_BASE

    def retrieve_guidance(self, query: str, top_k: int = 3) -> List[RegulatoryCitation]:
        """Perform keyword and semantic token similarity retrieval against statutory corpus."""
        tokens = set(query.lower().replace(",", " ").replace(".", " ").replace("?", " ").split())
        scored: List[tuple[float, RegulatoryCorpusEntry]] = []

        for entry in self.corpus:
            # Score based on keyword overlap + content terms
            keyword_matches = sum(1 for kw in entry.keywords if any(token in kw or kw in token for token in tokens))
            content_matches = sum(1 for token in tokens if token in entry.content.lower())

            # Compute TF-IDF heuristic score
            score = (keyword_matches * 3.0) + (content_matches * 1.0)
            if score > 0:
                normalized_score = min(0.99, score / 12.0)
                scored.append((normalized_score, entry))

        scored.sort(key=lambda x: x[0], reverse=True)
        results = []

        for score, entry in scored[:top_k]:
            results.append(
                RegulatoryCitation(
                    statute_or_code=entry.statute,
                    section=entry.section,
                    title=entry.title,
                    relevance_score=round(score, 3),
                    snippet=entry.content[:240] + "...",
                    effective_guidance=entry.compliance_rule,
                )
            )

        return results

    def ground_prompt_with_regulation(self, user_inquiry: str) -> Dict[str, Any]:
        """Retrieve citations and construct clinical RAG context for Nurse Rachel."""
        citations = self.retrieve_guidance(user_inquiry, top_k=2)
        citation_context = "\n\n".join(
            [f"[{c.statute_or_code} § {c.section}] {c.title}:\n{c.snippet}\nMandate: {c.effective_guidance}" for c in citations]
        )

        return {
            "user_inquiry": user_inquiry,
            "citations_found": len(citations),
            "citations": [c.model_dump() for c in citations],
            "rag_context_block": citation_context if citations else "No explicit statutory regulation matched.",
        }
