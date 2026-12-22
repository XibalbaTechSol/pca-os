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


def ontology_version() -> str:
    """Return the installed ``xibalba-ontology`` version (e.g. ``0.7.0``)."""
    from xibalba_ontology.namespaces import ONTOLOGY_VERSION

    return ONTOLOGY_VERSION


_BINDING_STATE_MAP: Dict[str, str] = {
    "verified": "BindingVerified",
    "bindingverified": "BindingVerified",
    "pending": "BindingPending",
    "stale": "BindingPending",
    "bindingpending": "BindingPending",
    "revoked": "BindingRevoked",
    "transfer_conflict": "BindingRevoked",
    "transferconflict": "BindingRevoked",
    "bindingrevoked": "BindingRevoked",
}


def normalize_erc8004_credential(raw: Optional[Dict[str, Any]], *, source: str = "oracle") -> Optional[Dict[str, Any]]:
    """Normalize an ERC-8004 passport credential without dropping non-verified states."""
    if not isinstance(raw, dict):
        return None
    registry = str(
        raw.get("registry")
        or raw.get("identity_registry_address")
        or raw.get("registry_address")
        or ""
    ).strip()
    chain_id_raw = raw.get("chain_id")
    token_id_raw = raw.get("token_id")
    if token_id_raw is None:
        token_id_raw = raw.get("agent_token_id")
    if not registry or chain_id_raw is None or token_id_raw is None:
        return None
    try:
        chain_id = int(chain_id_raw)
    except (TypeError, ValueError):
        return None
    token_id = str(token_id_raw).strip()
    if not token_id:
        return None
    raw_state = str(raw.get("binding_state") or raw.get("binding_status") or "").strip().lower()
    binding_state = _BINDING_STATE_MAP.get(raw_state.rsplit("#", 1)[-1].rsplit("/", 1)[-1], "BindingPending")
    return {
        "registry": registry,
        "chain_id": chain_id,
        "token_id": token_id,
        "binding_state": binding_state,
        "binding_status": str(raw.get("binding_status") or "").strip() or None,
        "verified_at": (str(raw.get("verified_at")).strip() if raw.get("verified_at") else None),
        "last_checked_at": (str(raw.get("last_checked_at")).strip() if raw.get("last_checked_at") else None),
        "nft_owner": (str(raw.get("nft_owner") or raw.get("nft_owner_address") or "").strip() or None),
        "agent_wallet": (str(raw.get("agent_wallet") or raw.get("agent_wallet_address") or "").strip() or None),
        "registration_uri": (str(raw.get("registration_uri") or "").strip() or None),
        "registration_sha256": (str(raw.get("registration_sha256") or "").strip() or None),
        "source": str(raw.get("source") or source),
    }


def erc8004_binding_graph(binding: Dict[str, Any], *, subject_did: str) -> Graph:
    """Project an ERC-8004 passport credential onto the v0.7 ``erc8004-binding`` graph."""
    import hashlib

    graph = Graph()
    subj_key = hashlib.sha256(str(subject_did).strip().encode("utf-8")).hexdigest()[:16]
    subject_node = XBI[f"subject/{subj_key}"]
    graph.add((subject_node, RDF.type, XB.Subject))

    registry = str(
        binding.get("registry")
        or binding.get("identity_registry_address")
        or binding.get("registry_address")
        or ""
    ).strip()
    chain_id = binding.get("chain_id")
    token_id = binding.get("token_id")
    if token_id is None:
        token_id = binding.get("agent_token_id")

    ident_key = hashlib.sha256(f"{registry.lower()}:{chain_id}:{token_id}:{subject_did}".encode("utf-8")).hexdigest()[:16]
    ident_node = XBI[f"erc8004/{ident_key}"]
    graph.add((ident_node, RDF.type, XB.Erc8004Identity))
    graph.add((ident_node, XB.hasSubject, subject_node))
    if registry:
        graph.add((ident_node, XB.erc8004Registry, Literal(registry, datatype=XSD.string)))
    if chain_id is not None and str(chain_id).strip() != "":
        try:
            graph.add((ident_node, XB.chainId, Literal(int(chain_id), datatype=XSD.nonNegativeInteger)))
        except (TypeError, ValueError):
            graph.add((ident_node, XB.chainId, Literal(str(chain_id), datatype=XSD.string)))
    if token_id is not None and str(token_id).strip() != "":
        try:
            graph.add((ident_node, XB.erc8004TokenId, Literal(int(token_id), datatype=XSD.nonNegativeInteger)))
        except (TypeError, ValueError):
            graph.add((ident_node, XB.erc8004TokenId, Literal(str(token_id), datatype=XSD.string)))

    raw_state = str(binding.get("binding_state") or binding.get("binding_status") or "").strip().lower()
    state_name = _BINDING_STATE_MAP.get(raw_state)
    if state_name:
        state_node = XB[state_name]
        graph.add((state_node, RDF.type, XB.BindingState))
        graph.add((ident_node, XB.bindingState, state_node))
    if binding.get("verified_at"):
        graph.add((ident_node, XB.verifiedAt, Literal(str(binding["verified_at"]).strip(), datatype=XSD.dateTime)))
    nft_owner = binding.get("nft_owner") or binding.get("nft_owner_address")
    if nft_owner:
        graph.add((ident_node, XB.nftOwner, Literal(str(nft_owner).strip(), datatype=XSD.string)))
    agent_wallet = binding.get("agent_wallet") or binding.get("agent_wallet_address")
    if agent_wallet:
        graph.add((ident_node, XB.agentWallet, Literal(str(agent_wallet).strip(), datatype=XSD.string)))
    if binding.get("registration_uri"):
        graph.add((ident_node, XB.registrationUri, Literal(str(binding["registration_uri"]).strip(), datatype=XSD.string)))
    if binding.get("registration_sha256"):
        graph.add((ident_node, XB.registrationSha256, Literal(str(binding["registration_sha256"]).strip(), datatype=XSD.string)))
    return graph


def validate_erc8004_binding(binding: Dict[str, Any], *, subject_did: str) -> Dict[str, Any]:
    """Validate one ERC-8004 binding against the v0.7 ``erc8004-binding`` shape."""
    result = validate(erc8004_binding_graph(binding, subject_did=subject_did), "erc8004-binding", inference="none")
    return {
        "conforms": result.conforms,
        "shape": result.shape,
        "ontology_version": ontology_version(),
        "reasons": result.reasons(),
    }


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
    identity = validate(graph, "scope-identity")
    reasons = fleet.reasons() + identity.reasons()
    return {
        "conforms": fleet.conforms and identity.conforms,
        "shape": "fleet-projection+scope-identity",
        "reasons": reasons,
        "shapes": {
            "fleet-projection": {"conforms": fleet.conforms, "reasons": fleet.reasons()},
            "scope-identity": {"conforms": identity.conforms, "reasons": identity.reasons()},
        },
    }
