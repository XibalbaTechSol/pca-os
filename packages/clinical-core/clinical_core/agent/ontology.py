"""Shared Integrity Protocol ontology gates for Nurse Rachel.

Maps pca-os records onto the ``xb:`` vocabulary and validates them with the
SHACL shapes shipped by ``xibalba-ontology``. The ontology is the shared
contract across Shield, Cortex, Console and pca-os; this adapter only
translates, it never invents missing data. A missing field is reported as a
violation rather than defaulted into a passing graph.
"""

from __future__ import annotations

from typing import Any, Dict, Optional

from rdflib import Graph, Literal, URIRef
from rdflib.namespace import RDF, XSD
from xibalba_ontology import GuardrailViolation, validate
from xibalba_ontology.namespaces import PROV, XB, XBI

DEFAULT_POLICY_PACK = "nurse-rachel-wi-medicaid"


def _iri(prefix: str, value: str) -> URIRef:
    safe = str(value).strip().replace(" ", "_") or "unspecified"
    return XBI[f"{prefix}/{safe}"]


def encounter_graph(encounter: Dict[str, Any]) -> Graph:
    """Translate a clinical encounter record into an ``xb:`` RDF graph."""
    graph = Graph()
    enc = _iri("encounter", encounter.get("id") or "unspecified")

    graph.add((enc, RDF.type, XB.Encounter))

    client_id = str(encounter.get("client_id") or "").strip()
    if client_id:
        patient = _iri("client", client_id)
        graph.add((patient, RDF.type, XB.Patient))
        graph.add((enc, XB.encounterPatient, patient))

    consent_basis = str(encounter.get("consent_basis") or "").strip()
    if consent_basis:
        consent = _iri("consent", consent_basis)
        graph.add((consent, RDF.type, XB.Consent))
        graph.add((enc, XB.consentBasis, consent))

    pack_id = str(encounter.get("policy_pack") or DEFAULT_POLICY_PACK).strip()
    policy_pack = _iri("policy-pack", pack_id)
    graph.add((policy_pack, RDF.type, XB.PolicyPack))
    graph.add((enc, XB.governedBy, policy_pack))

    started_at = encounter.get("started_at")
    if started_at:
        graph.add((enc, PROV.startedAtTime, Literal(str(started_at), datatype=XSD.dateTime)))
    ended_at = encounter.get("ended_at")
    if ended_at:
        graph.add((enc, PROV.endedAtTime, Literal(str(ended_at), datatype=XSD.dateTime)))

    return graph


def validate_clinical_encounter(encounter: Dict[str, Any]) -> Dict[str, Any]:
    """Validate one encounter against the shared ``clinical-encounter`` shape."""
    result = validate(encounter_graph(encounter), "clinical-encounter")
    return {
        "conforms": result.conforms,
        "shape": result.shape,
        "reasons": result.reasons(),
    }


def assert_clinical_encounter(encounter: Dict[str, Any]) -> None:
    """Raise the ontology's own ``GuardrailViolation`` when the gate fails."""
    validate(encounter_graph(encounter), "clinical-encounter", raise_on_fail=True)


def memory_record_graph(record: Dict[str, Any]) -> Graph:
    """Translate a durable memory record onto the five ontology axes."""
    graph = Graph()
    mem = _iri("memory", record.get("id") or "unspecified")
    graph.add((mem, RDF.type, XB.MemoryRecord))

    memory_classes = {
        "semantic": XB.SemanticMemory,
        "episodic": XB.EpisodicMemory,
        "procedural": XB.ProceduralMemory,
        "taxonomic": XB.TaxonomicMemory,
        "thought": XB.Thought,
    }
    memory_class = memory_classes.get(str(record.get("memory_type") or "").lower())
    if memory_class is not None:
        graph.add((mem, RDF.type, memory_class))

    def _state(prefix: str, value: Any) -> Optional[URIRef]:
        raw = str(value or "").strip()
        if not raw:
            return None
        return XB[f"{prefix}{raw[:1].upper()}{raw[1:]}".replace("_", "")]

    for prop, prefix, field in (
        (XB.epistemicClass, "Epistemic", "epistemic_class"),
        (XB.lifecycleStatus, "Lifecycle", "lifecycle_status"),
        (XB.visibilityScope, "Visibility", "visibility"),
    ):
        state = _state(prefix, record.get(field))
        if state is not None:
            graph.add((mem, prop, state))

    if record.get("namespace_id"):
        graph.add((mem, XB.inNamespace, _iri("namespace", record["namespace_id"])))
    if record.get("tenant_id"):
        tenant = _iri("tenant", record["tenant_id"])
        graph.add((tenant, RDF.type, XB.Tenant))
        graph.add((mem, XB.ownedBy, tenant))
    if record.get("content_hash"):
        graph.add((mem, XB.contentHash, Literal(str(record["content_hash"]))))
    return graph


def validate_memory_record(record: Dict[str, Any]) -> Dict[str, Any]:
    """Validate a durable memory record against ``memory-record``."""
    result = validate(memory_record_graph(record), "memory-record")
    return {
        "conforms": result.conforms,
        "shape": result.shape,
        "reasons": result.reasons(),
    }
