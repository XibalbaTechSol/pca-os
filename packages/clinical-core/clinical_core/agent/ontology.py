"""Shared Integrity Protocol ontology gates for Nurse Rachel.

Maps pca-os records onto the ``xb:`` vocabulary and validates them with the
SHACL shapes shipped by ``xibalba-ontology`` v0.8. The ontology is the shared
contract across Shield, Cortex, Console and pca-os; this module keeps the
pca-os record shapes and the ``validate_*`` wrappers, and delegates the RDF
projection to the canonical ``xibalba_ontology.adapters`` (the one place the
projection lives in v0.8). It never invents missing data: a missing field is
reported as a violation rather than defaulted into a passing graph.
"""

from __future__ import annotations

from typing import Any, Dict, Optional

from rdflib import Graph, Literal, URIRef
from rdflib.namespace import RDF, XSD
from xibalba_ontology import GuardrailViolation, validate
from xibalba_ontology.adapters import (
    did_class_for_did,
    encounter_to_graph,
    erc8004_to_graph,
    membership_to_graph,
    memory_to_graph,
    tenant_uri,
)
from xibalba_ontology.namespaces import XB, XBI

DEFAULT_POLICY_PACK = "nurse-rachel-wi-medicaid"


def _iri(prefix: str, value: str) -> URIRef:
    safe = str(value).strip().replace(" ", "_") or "unspecified"
    return XBI[f"{prefix}/{safe}"]


def _present(value) -> bool:
    return value is not None and str(value).strip() != ""


def encounter_graph(encounter: dict) -> Graph:
    """Translate a clinical encounter record into an ``xb:`` RDF graph.

    Delegates to the canonical ``encounter_to_graph`` adapter, mapping the
    pca-os field names (``client_id`` / ``consent_basis``) onto the adapter's
    (``patient_id`` / ``consent_id``). The default policy pack is pca-os
    policy, kept here: an encounter without an explicit pack is governed by
    ``nurse-rachel-wi-medicaid``.
    """
    payload: dict = {"id": encounter.get("id") or "unspecified"}

    patient = (
        encounter.get("client_id")
        or encounter.get("patient_id")
        or encounter.get("patient")
    )
    if _present(patient):
        payload["patient_id"] = patient

    consent = (
        encounter.get("consent_basis")
        or encounter.get("consent_id")
        or encounter.get("consent")
    )
    if _present(consent):
        payload["consent_id"] = consent

    pack = encounter.get("policy_pack") or encounter.get("pack")
    payload["policy_pack"] = pack if _present(pack) else DEFAULT_POLICY_PACK

    if encounter.get("started_at"):
        payload["started_at"] = encounter["started_at"]
    if encounter.get("ended_at"):
        payload["ended_at"] = encounter["ended_at"]
    if encounter.get("practitioner"):
        payload["practitioner"] = encounter["practitioner"]
    if encounter.get("encounter_type"):
        payload["encounter_type"] = encounter["encounter_type"]

    return encounter_to_graph(payload)


def validate_clinical_encounter(encounter: dict) -> dict:
    """Validate one encounter against the shared ``clinical-encounter`` shape."""
    result = validate(encounter_graph(encounter), "clinical-encounter")
    return {
        "conforms": result.conforms,
        "shape": result.shape,
        "reasons": result.reasons(),
    }


def assert_clinical_encounter(encounter: dict) -> None:
    """Raise the ontology's own ``GuardrailViolation`` when the gate fails."""
    validate(encounter_graph(encounter), "clinical-encounter", raise_on_fail=True)


# Values the canonical memory adapter recognises for each axis / type. The
# adapter substitutes a default individual for a missing or unrecognised
# value; the pca-os gate must not invent data, so a defaulted axis is
# stripped back off below and the shape reports it missing instead.
_MEMORY_TYPES = {"semantic", "episodic", "procedural", "taxonomic", "thought"}
_EPISTEMIC = {
    "fact", "inference", "assumption", "belief", "preference", "goal",
    "observation", "event", "rule", "decision",
}
_LIFECYCLE = {"active", "superseded", "contradicted", "quarantined", "forgotten"}
_VISIBILITY = {"private", "namespace", "tenant", "shared", "public"}


def _axis_key(value) -> str:
    return str(value or "").strip().lower().replace("-", "_")


def memory_record_graph(record: dict) -> Graph:
    """Translate a durable memory record onto the five ontology axes."""
    payload = dict(record)
    if not _present(payload.get("id")):
        payload["id"] = "unspecified"

    graph = memory_to_graph(payload)
    node = next(graph.subjects(RDF.type, XB.MemoryRecord), None)
    if node is not None:
        if _axis_key(record.get("memory_type") or record.get("memoryType")) not in _MEMORY_TYPES:
            graph.remove((node, RDF.type, XB.SemanticMemory))
        epistemic = (
            record.get("epistemic_class")
            or record.get("epistemicClass")
            or record.get("kind")
        )
        if _axis_key(epistemic) not in _EPISTEMIC:
            graph.remove((node, XB.epistemicClass, None))
        lifecycle = record.get("lifecycle_status") or record.get("lifecycleStatus")
        if _axis_key(lifecycle) not in _LIFECYCLE:
            graph.remove((node, XB.lifecycleStatus, None))
        visibility = (
            record.get("visibility")
            or record.get("visibility_scope")
            or record.get("visibilityScope")
        )
        if _axis_key(visibility) not in _VISIBILITY:
            graph.remove((node, XB.visibilityScope, None))
    return graph


def validate_memory_record(record: dict) -> Dict[str, Any]:
    """Validate a durable memory record against ``memory-record``."""
    result = validate(memory_record_graph(record), "memory-record")
    return {
        "conforms": result.conforms,
        "shape": result.shape,
        "reasons": result.reasons(),
    }


# ---------------------------------------------------------------------------
# v0.8 fleet / control projection
# ---------------------------------------------------------------------------

SUBJECT_DID_PREFIX = "did:integrity:agent:"


def classify_did(did: str) -> str:
    """Return the honest DID class: ``DidClassSubject`` or ``DidClassKey``.

    Delegates to the canonical ``did_class_for_did`` and returns the local
    name (the public pca-os contract callers serialise). A key-derived
    ``did:integrity:<64 hex>`` never survives rotation, so it is never
    promoted to a durable subject.
    """
    return str(did_class_for_did(did)).rsplit("#", 1)[-1]


def ontology_version() -> str:
    """Return the installed ``xibalba-ontology`` version (e.g. ``0.8.0``)."""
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


def _as_int(value) -> Optional[int]:
    try:
        return int(value)
    except (TypeError, ValueError):
        return None


def erc8004_binding_graph(binding: Dict[str, Any], *, subject_did: str) -> Graph:
    """Project an ERC-8004 passport credential onto the v0.8 ``erc8004-binding`` graph.

    Delegates to the canonical ``erc8004_to_graph`` adapter. pca-os keeps its
    field aliases (``registry_address`` / ``agent_token_id`` / ``*_address``)
    and its binding-state vocabulary (``stale`` / ``transfer_conflict``),
    normalised here before the adapter sees them. An agent IS its subject in
    v0.8, so the adapter's subject node is the DID agent; explicit
    ``xb:Subject`` / ``xb:BindingState`` typing is added because this gate
    validates with ``inference="none"``.
    """
    payload: Dict[str, Any] = {}

    registry = str(
        binding.get("registry")
        or binding.get("erc8004_registry")
        or binding.get("identity_registry_address")
        or binding.get("registry_address")
        or ""
    ).strip()
    if registry:
        payload["registry"] = registry

    chain_id = binding.get("chain_id")
    chain_int = _as_int(chain_id) if _present(chain_id) else None
    if chain_int is not None:
        payload["chain_id"] = chain_int

    token_id = binding.get("token_id")
    if token_id is None:
        token_id = binding.get("agent_token_id")
    if token_id is None:
        token_id = binding.get("erc8004_token_id")
    token_int = _as_int(token_id) if _present(token_id) else None
    if token_int is not None:
        payload["token_id"] = token_int

    raw_state = str(binding.get("binding_state") or binding.get("binding_status") or "").strip().lower()
    state_name = _BINDING_STATE_MAP.get(raw_state.rsplit("#", 1)[-1].rsplit("/", 1)[-1])
    if state_name:
        payload["binding_state"] = state_name

    if _present(binding.get("verified_at")):
        payload["verified_at"] = str(binding["verified_at"]).strip()
    nft_owner = binding.get("nft_owner") or binding.get("nft_owner_address")
    if _present(nft_owner):
        payload["nft_owner"] = str(nft_owner).strip()
    agent_wallet = binding.get("agent_wallet") or binding.get("agent_wallet_address")
    if _present(agent_wallet):
        payload["agent_wallet"] = str(agent_wallet).strip()
    if _present(binding.get("registration_uri")):
        payload["registration_uri"] = str(binding["registration_uri"]).strip()
    if _present(binding.get("registration_sha256")):
        payload["registration_sha256"] = str(binding["registration_sha256"]).strip()

    graph = erc8004_to_graph(payload, subject_did=subject_did)

    ident = next(graph.subjects(RDF.type, XB.Erc8004Identity), None)
    if ident is not None:
        for subj in graph.objects(ident, XB.hasSubject):
            graph.add((subj, RDF.type, XB.Subject))
        if state_name:
            for state in graph.objects(ident, XB.bindingState):
                graph.add((state, RDF.type, XB.BindingState))
        else:
            # The adapter defaults a missing state to pending; the gate must
            # report a missing state instead of inventing one.
            graph.remove((ident, XB.bindingState, None))
        # Non-numeric chain/token ids fail the shape gracefully (as before)
        # rather than raising inside the canonical adapter's int() cast.
        if _present(chain_id) and chain_int is None:
            graph.add((ident, XB.chainId, Literal(str(chain_id), datatype=XSD.string)))
        if _present(token_id) and token_int is None:
            graph.add((ident, XB.erc8004TokenId, Literal(str(token_id), datatype=XSD.string)))
    return graph


def validate_erc8004_binding(binding: Dict[str, Any], *, subject_did: str) -> Dict[str, Any]:
    """Validate one ERC-8004 binding against the v0.8 ``erc8004-binding`` shape."""
    result = validate(erc8004_binding_graph(binding, subject_did=subject_did), "erc8004-binding", inference="none")
    return {
        "conforms": result.conforms,
        "shape": result.shape,
        "ontology_version": ontology_version(),
        "reasons": result.reasons(),
    }


def _local_name(value) -> str:
    """Strip a full IRI / ``xb:`` URIRef down to its local name, if any."""
    if isinstance(value, URIRef):
        return str(value).rsplit("#", 1)[-1].rsplit("/", 1)[-1]
    text = str(value or "").strip()
    if text.startswith(("http://", "https://")):
        return text.rsplit("#", 1)[-1].rsplit("/", 1)[-1]
    return text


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
    """Project one pca-os agent into the v0.8 fleet model, via ``membership_to_graph``.

    One deployed harness instance is one agent: ``harness`` names the shared
    software, while the credential, principal, host and deployment scope
    belong to this instance. In v0.8 the agent IS its subject (its DID IRI is
    the agent node), so ``subject_id`` is retained only as the fallback label
    for a DID-less projection and no longer mints a separate subject node.
    Tenancy is expressed only by the ``xb:FleetMembership`` the canonical
    adapter emits. Two instances of the same harness are two agents.
    """
    principal = _iri("principal", operator_id)
    reg_state = _local_name(registration_state)
    live_state = _local_name(liveness_state)
    if live_state.lower().startswith("liveness"):
        live_state = live_state[len("Liveness"):]

    agent_payload: Dict[str, Any] = {
        "did": agent_did,
        "id": subject_id,
        "display_name": agent_name,
        # A URIRef principal: the adapter links it via xb:controlledBy as-is,
        # instead of typing a bare operator name as a second agent.
        "operator": principal,
        "harness": harness,
        "agent_role": agent_role,
        "synthetic": synthetic,
        "host_name": host_name,
        "deployment_scope": deployment_scope,
        "registration_state": reg_state,
        "liveness_state": live_state,
    }
    graph = membership_to_graph(
        [agent_payload],
        tenant=tenant_id,
        surface=observed_on,
        state=reg_state,
        asserted_by=asserted_by,
    )
    # The canonical membership adapter links the tenant without typing it;
    # type both nodes explicitly so the graph is self-describing.
    graph.add((tenant_uri(tenant_id), RDF.type, XB.Tenant))
    graph.add((principal, RDF.type, XB.Principal))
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
