"""Clinical MongoDB indexes: registry coverage and idempotent creation."""

import mongomock

from clinical_core.db.mongodb import CLINICAL_INDEXES, ensure_clinical_indexes


def test_registry_covers_hot_clinical_collections():
    assert {
        "clients",
        "referrals",
        "claims",
        "evv_shifts",
        "vault_documents",
        "audit_logs",
        "clinical_notes",
        "integrity_outbox",
    } <= set(CLINICAL_INDEXES)
    # Every seeded clinical collection gets at least an id index.
    for collection in ("clients", "referrals", "claims", "vault_documents"):
        key_sets = [tuple(field for field, _ in keys) for keys in CLINICAL_INDEXES[collection]]
        assert ("id",) in key_sets, collection


def test_ensure_clinical_indexes_is_idempotent():
    db = mongomock.MongoClient()["pca_os_clinical"]
    first = ensure_clinical_indexes(db)
    assert first["failed"] == []
    assert "idx_clients_id_asc" in first["created"]
    assert "idx_claims_client_id_asc_created_at_desc" in first["created"]
    assert "idx_audit_logs_seq_asc" in first["created"]

    second = ensure_clinical_indexes(db)
    assert second["failed"] == []

    index_names = {index["name"] for index in db["claims"].list_indexes()}
    assert "idx_claims_client_id_asc_created_at_desc" in index_names
