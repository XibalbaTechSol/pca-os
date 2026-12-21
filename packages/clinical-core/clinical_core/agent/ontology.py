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


# ---------------------------------------------------------------------------
# v0.5 fleet / control projection
# ---------------------------------------------------------------------------

SUBJECT_DID_PREFIX = "did:integrity:agent:"


def classify_did(did: str) -> str:
    """Return the honest DID class: ``DidClassSubject`` or ``DidClassKey``.

    A key-derived ``did:integrity:<64 hex>`` never survives rotation, so it is
    never promoted to a durable subject.
    """
    return "DidClassSubject" if str(did).startswith(SUBJECT_DID_PREFIX) else "DidClassKey"


def fleet_membership_graph(
    *,
    agent_did: str,
    tenant_id: str,
    operator_id: str,
    subject_id: str = "pca-os-agent",
    agent_name: str = "Nurse Rachel",
    host_name: str = "pca-os",
    deployment_scope: str = "SharedCloud",
    observed_on: str = "local",
    asserted_by: str = "local-control-plane",
    registration_state: str = "Registered",
    liveness_state: str = "Active",
    harness: str = "Custom",
    agent_role: str = "DomainAgent",
    synthetic: bool = False,
) -> Graph:
    """Project one pca-os agent into the v0.6 subject/identity/principal model.

    One deployed harness instance is one agent: ``harness`` names the shared
    software, while the subject, credential, principal, host and deployment
    scope belong to this instance. Two instances of the same harness are two
    agents.
    """
    graph = Graph()
    agent = _iri("agent", subject_id)
    subject = _iri("subject", subject_id)
    identity = _iri("identity", agent_did)
    principal = _iri("principal", operator_id)
    tenant = _iri("tenant", tenant_id)
    host = _iri("host", host_name)
    instance = _iri("instance", f"{subject_id}-{host_name}")
    membership = _iri("membership", f"{subject_id}-{tenant_id}")

    # Who is the durable actor?
    graph.add((agent, RDF.type, XB.Agent))
    graph.add((agent, XB.hasSubject, subject))
    graph.add((agent, XB.activeIdentity, identity))
    graph.add((agent, XB.currentDid, Literal(str(agent_did))))
    graph.add((agent, XB.displayName, Literal(agent_name)))
    graph.add((agent, XB.harness, XB[f"{harness}Harness"]))
    graph.add((agent, XB.agentRole, XB[f"{agent_role}Role"]))
    graph.add((agent, XB.synthetic, Literal(bool(synthetic))))
    graph.add((subject, RDF.type, XB.Subject))

    # What proves it right now? A credential, not an identity.
    graph.add((identity, RDF.type, XB.Identity))
    graph.add((identity, XB.hasSubject, subject))
    graph.add((identity, XB.identityDid, Literal(str(agent_did))))
    graph.add((identity, XB.didClass, XB[classify_did(agent_did)]))

    # Under whose authority?
    graph.add((principal, RDF.type, XB.Principal))
    graph.add((agent, XB.controlledBy, principal))

    # What is running? Placement belongs to the instance, not the agent.
    graph.add((host, RDF.type, XB.Host))
    graph.add((host, XB.hostName, Literal(host_name)))
    graph.add((instance, RDF.type, XB.AgentInstance))
    graph.add((instance, XB.instanceOf, agent))
    graph.add((instance, XB.runsOn, host))
    graph.add((instance, XB.deploymentScope, XB[deployment_scope]))

    # Where does it serve? Membership is the only agent<->tenant relation.
    graph.add((tenant, RDF.type, XB.Tenant))
    graph.add((membership, RDF.type, XB.FleetMembership))
    graph.add((membership, XB.memberAgent, agent))
    graph.add((membership, XB.memberOf, tenant))
    graph.add((membership, XB.registrationState, XB[registration_state]))
    graph.add((membership, XB.observedOn, Literal(observed_on)))
    graph.add((membership, XB.assertedBy, Literal(asserted_by)))
    if liveness_state:
        graph.add((membership, XB.livenessState, XB[f"Liveness{liveness_state}"]))
    return graph


def validate_fleet_projection(graph: Graph) -> Dict[str, Any]:
    """Validate a fleet projection against the fleet and subject/identity gates."""
    fleet = validate(graph, "fleet-projection")
    identity = validate(graph, "subject-identity")
    reasons = fleet.reasons() + identity.reasons()
    return {
        "conforms": fleet.conforms and identity.conforms,
        "shape": "fleet-projection+subject-identity",
        "reasons": reasons,
        "shapes": {
            "fleet-projection": {"conforms": fleet.conforms, "reasons": fleet.reasons()},
            "subject-identity": {"conforms": identity.conforms, "reasons": identity.reasons()},
        },
    }
