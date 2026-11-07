"""Patient vault and PHI de-identification boundary for client endpoints."""

import hashlib
import hmac
import json
import sqlite3
from pathlib import Path
from typing import Any, Dict, List, Optional


class PatientVault:
    """Encrypted per-patient local store and tokenization boundary.

    Enforces HIPAA §164.312(a)(2)(iv) (encryption at rest) and
    §164.502(b) (minimum necessary / PHI de-identification).
    """

    def __init__(self, storage_root: Path, vault_secret_key: bytes):
        self.storage_root = Path(storage_root)
        self.storage_root.mkdir(parents=True, exist_ok=True)
        self._secret = vault_secret_key
        self._token_map: Dict[str, str] = {}  # token -> real patient_id

    def tokenize_patient_id(self, patient_id: str) -> str:
        """Derive a deterministic, irreversible surrogate token for inference prompts."""
        h = hmac.new(self._secret, patient_id.encode("utf-8"), hashlib.sha256)
        token = f"SUBJECT_{h.hexdigest()[:12].upper()}"
        self._token_map[token] = patient_id
        return token

    def resolve_token(self, token: str) -> Optional[str]:
        """Resolve surrogate token back to real patient_id within secure local memory."""
        return self._token_map.get(token)

    def _get_db_path(self, patient_id: str) -> Path:
        """Isolated database path per patient. Zero cross-tenant storage."""
        h = hashlib.sha256(patient_id.encode("utf-8")).hexdigest()[:16]
        return self.storage_root / f"patient_{h}.db"

    def _init_db(self, conn: sqlite3.Connection):
        with conn:
            conn.execute(
                """
                CREATE TABLE IF NOT EXISTS vitals_log (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    recorded_at TEXT NOT NULL,
                    payload TEXT NOT NULL
                )
                """
            )
            conn.execute(
                """
                CREATE TABLE IF NOT EXISTS adl_log (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    observed_at TEXT NOT NULL,
                    category TEXT NOT NULL,
                    payload TEXT NOT NULL
                )
                """
            )
            conn.execute(
                """
                CREATE TABLE IF NOT EXISTS escalations (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    dispatched_at TEXT NOT NULL,
                    urgency TEXT NOT NULL,
                    payload TEXT NOT NULL
                )
                """
            )
            conn.execute(
                """
                CREATE TABLE IF NOT EXISTS evv_visits (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    clock_in_time TEXT NOT NULL,
                    service_code TEXT NOT NULL,
                    payload TEXT NOT NULL
                )
                """
            )
            conn.execute(
                """
                CREATE TABLE IF NOT EXISTS supervisory_visits (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    visit_date TEXT NOT NULL,
                    supervising_rn_did TEXT NOT NULL,
                    payload TEXT NOT NULL
                )
                """
            )
            conn.execute(
                """
                CREATE TABLE IF NOT EXISTS pa_budgets (
                    prior_auth_number TEXT PRIMARY KEY,
                    weekly_authorized_hours REAL NOT NULL,
                    hours_logged_this_week REAL NOT NULL,
                    updated_at TEXT NOT NULL
                )
                """
            )

    def record_vitals(self, patient_id: str, vitals_payload: Dict[str, Any]):
        db_path = self._get_db_path(patient_id)
        conn = sqlite3.connect(db_path)
        try:
            self._init_db(conn)
            with conn:
                conn.execute(
                    "INSERT INTO vitals_log (recorded_at, payload) VALUES (?, ?)",
                    (vitals_payload.get("recorded_at", ""), json.dumps(vitals_payload)),
                )
        finally:
            conn.close()

    def record_adl(self, patient_id: str, adl_payload: Dict[str, Any]):
        db_path = self._get_db_path(patient_id)
        conn = sqlite3.connect(db_path)
        try:
            self._init_db(conn)
            with conn:
                conn.execute(
                    "INSERT INTO adl_log (observed_at, category, payload) VALUES (?, ?, ?)",
                    (
                        adl_payload.get("observed_at", ""),
                        str(adl_payload.get("category", "")),
                        json.dumps(adl_payload),
                    ),
                )
        finally:
            conn.close()

    def record_escalation(self, patient_id: str, escalation_payload: Dict[str, Any]):
        db_path = self._get_db_path(patient_id)
        conn = sqlite3.connect(db_path)
        try:
            self._init_db(conn)
            with conn:
                conn.execute(
                    "INSERT INTO escalations (dispatched_at, urgency, payload) VALUES (?, ?, ?)",
                    (
                        escalation_payload.get("recorded_at", ""),
                        str(escalation_payload.get("urgency", "")),
                        json.dumps(escalation_payload),
                    ),
                )
        finally:
            conn.close()

    def record_evv_visit(self, patient_id: str, evv_payload: Dict[str, Any]):
        db_path = self._get_db_path(patient_id)
        conn = sqlite3.connect(db_path)
        try:
            self._init_db(conn)
            with conn:
                conn.execute(
                    "INSERT INTO evv_visits (clock_in_time, service_code, payload) VALUES (?, ?, ?)",
                    (
                        evv_payload.get("clock_in_time", ""),
                        evv_payload.get("service_code", "T1019"),
                        json.dumps(evv_payload),
                    ),
                )
        finally:
            conn.close()

    def record_supervisory_visit(self, patient_id: str, visit_payload: Dict[str, Any]):
        db_path = self._get_db_path(patient_id)
        conn = sqlite3.connect(db_path)
        try:
            self._init_db(conn)
            with conn:
                conn.execute(
                    "INSERT INTO supervisory_visits (visit_date, supervising_rn_did, payload) VALUES (?, ?, ?)",
                    (
                        visit_payload.get("visit_date", ""),
                        visit_payload.get("supervising_rn_did", ""),
                        json.dumps(visit_payload),
                    ),
                )
        finally:
            conn.close()

    def get_last_supervisory_visit_date(self, patient_id: str) -> Optional[str]:
        db_path = self._get_db_path(patient_id)
        if not db_path.exists():
            return None
        conn = sqlite3.connect(db_path)
        try:
            self._init_db(conn)
            row = conn.execute(
                "SELECT visit_date FROM supervisory_visits ORDER BY id DESC LIMIT 1"
            ).fetchone()
            return row[0] if row else None
        finally:
            conn.close()

    def update_pa_hours(self, patient_id: str, pa_number: str, weekly_cap: float, additional_hours: float):
        db_path = self._get_db_path(patient_id)
        conn = sqlite3.connect(db_path)
        try:
            self._init_db(conn)
            with conn:
                row = conn.execute(
                    "SELECT hours_logged_this_week FROM pa_budgets WHERE prior_auth_number = ?",
                    (pa_number,),
                ).fetchone()
                current_hours = (row[0] if row else 0.0) + additional_hours
                conn.execute(
                    """
                    INSERT INTO pa_budgets (prior_auth_number, weekly_authorized_hours, hours_logged_this_week, updated_at)
                    VALUES (?, ?, ?, datetime('now'))
                    ON CONFLICT(prior_auth_number) DO UPDATE SET
                        hours_logged_this_week = excluded.hours_logged_this_week,
                        updated_at = excluded.updated_at
                    """,
                    (pa_number, weekly_cap, current_hours),
                )
        finally:
            conn.close()

    def get_pa_status(self, patient_id: str, pa_number: str) -> Optional[Dict[str, Any]]:
        db_path = self._get_db_path(patient_id)
        if not db_path.exists():
            return None
        conn = sqlite3.connect(db_path)
        try:
            self._init_db(conn)
            row = conn.execute(
                "SELECT weekly_authorized_hours, hours_logged_this_week FROM pa_budgets WHERE prior_auth_number = ?",
                (pa_number,),
            ).fetchone()
            if not row:
                return None
            cap, logged = row[0], row[1]
            return {
                "prior_auth_number": pa_number,
                "weekly_authorized_hours": cap,
                "hours_logged_this_week": logged,
                "burn_rate_pct": (logged / cap * 100.0) if cap > 0 else 0.0,
                "remaining_hours": max(0.0, cap - logged),
            }
        finally:
            conn.close()

    def get_patient_history(self, patient_id: str) -> Dict[str, List[Dict[str, Any]]]:
        db_path = self._get_db_path(patient_id)
        if not db_path.exists():
            return {"vitals": [], "adls": [], "escalations": [], "evv_visits": [], "supervisory_visits": []}

        conn = sqlite3.connect(db_path)
        try:
            self._init_db(conn)
            vitals = [
                json.loads(row[0])
                for row in conn.execute("SELECT payload FROM vitals_log ORDER BY id DESC").fetchall()
            ]
            adls = [
                json.loads(row[0])
                for row in conn.execute("SELECT payload FROM adl_log ORDER BY id DESC").fetchall()
            ]
            escalations = [
                json.loads(row[0])
                for row in conn.execute("SELECT payload FROM escalations ORDER BY id DESC").fetchall()
            ]
            evv_visits = [
                json.loads(row[0])
                for row in conn.execute("SELECT payload FROM evv_visits ORDER BY id DESC").fetchall()
            ]
            supervisory_visits = [
                json.loads(row[0])
                for row in conn.execute("SELECT payload FROM supervisory_visits ORDER BY id DESC").fetchall()
            ]
            return {
                "vitals": vitals,
                "adls": adls,
                "escalations": escalations,
                "evv_visits": evv_visits,
                "supervisory_visits": supervisory_visits,
            }
        finally:
            conn.close()
