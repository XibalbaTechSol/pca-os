"""v0.8 fleet/control projection: identity is classified, never promoted."""

from rdflib import Literal
from rdflib.namespace import RDF

from clinical_core.agent import ontology
from xibalba_ontology.namespaces import XB, XBI


def _projection(**kwargs):
    return ontology.fleet_membership_graph(
        agent_did="did:integrity:" + "a" * 64,
        tenant_id="heritage-health-services",
        operator_id="heritage-health-services",
        **kwargs,
    )


def test_legacy_key_did_is_classified_not_promoted():
    assert ontology.classify_did("did:integrity:" + "a" * 64) == "DidClassKey"
    assert ontology.classify_did("did:integrity:agent:g6r7tjfcwabqa4wgt6w5gdgxtu") == "DidClassSubject"


def test_fleet_projection_conforms():
    result = ontology.validate_fleet_projection(_projection())
    assert result["conforms"] is True, result["reasons"]


def test_duplicate_membership_is_rejected():
    graph = _projection()
    agent = next(graph.subjects(RDF.type, XB.Agent))
    tenant = next(graph.subjects(RDF.type, XB.Tenant))
    duplicate = XBI["membership/duplicate"]
    graph.add((duplicate, RDF.type, XB.FleetMembership))
    graph.add((duplicate, XB.memberAgent, agent))
    graph.add((duplicate, XB.memberOf, tenant))
    graph.add((duplicate, XB.registrationState, XB.RegistrationStateRegistered))
    graph.add((duplicate, XB.observedOn, Literal("local")))
    graph.add((duplicate, XB.assertedBy, Literal("local-control-plane")))

    result = ontology.validate_fleet_projection(graph)
    assert result["conforms"] is False
    messages = " ".join(r["message"].lower() for r in result["reasons"])
    assert "duplicate fleet membership" in messages


def test_synthetic_agent_cannot_be_asserted_by_the_oracle():
    graph = _projection(synthetic=True, asserted_by="oracle-directory")
    result = ontology.validate_fleet_projection(graph)
    assert result["conforms"] is False
    messages = " ".join(r["message"].lower() for r in result["reasons"])
    assert "synthetic agent" in messages


def test_membership_requires_evidence_source():
    graph = _projection()
    membership = next(graph.subjects(RDF.type, XB.FleetMembership))
    graph.remove((membership, XB.assertedBy, None))

    result = ontology.validate_fleet_projection(graph)
    assert result["conforms"] is False
    messages = " ".join(r["message"].lower() for r in result["reasons"])
    assert "evidence source" in messages


def test_two_instances_of_the_same_harness_are_distinct_agents():
    kiosk = ontology.fleet_membership_graph(
        agent_did="did:integrity:" + "b" * 64,
        tenant_id="heritage-health-services",
        operator_id="heritage-health-services",
        subject_id="kiosk-1",
        host_name="kiosk-1",
        deployment_scope="DedicatedLocal",
        agent_role="EndpointEnforcer",
    )
    cloud = ontology.fleet_membership_graph(
        agent_did="did:integrity:agent:g6r7tjfcwabqa4wgt6w5gdgxtu",
        tenant_id="heritage-health-services",
        operator_id="heritage-health-services",
        subject_id="agency-backend",
        host_name="pca-os-render",
        deployment_scope="SharedCloud",
        agent_role="DomainAgent",
    )

    kiosk_agents = set(kiosk.subjects(RDF.type, XB.Agent))
    cloud_agents = set(cloud.subjects(RDF.type, XB.Agent))
    kiosk_memberships = set(kiosk.subjects(RDF.type, XB.FleetMembership))
    cloud_memberships = set(cloud.subjects(RDF.type, XB.FleetMembership))

    assert kiosk_agents.isdisjoint(cloud_agents)
    assert kiosk_memberships.isdisjoint(cloud_memberships)
    assert ontology.validate_fleet_projection(kiosk)["conforms"] is True
    assert ontology.validate_fleet_projection(cloud)["conforms"] is True


def test_did_class_must_match_the_did_form():
    graph = _projection()
    identity = next(graph.subjects(RDF.type, XB.Identity))
    graph.set((identity, XB.didClass, XB.DidClassSubject))  # key DID promoted

    result = ontology.validate_fleet_projection(graph)

    assert result["conforms"] is False
    messages = " ".join(r["message"].lower() for r in result["reasons"])
    assert "did class must match" in messages
