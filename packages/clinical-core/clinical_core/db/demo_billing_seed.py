"""Clearly-labeled demo/mock billing seed (claims, ERA, denials, timeline).

Idempotent: INSERT OR IGNORE on stable ``demo-claim-*`` ids, safe every startup.
Every row is visibly demo: ``DEMO-CLM-*`` claim numbers, ``DEMO_*`` statuses,
``[DEMO]`` payer names, and ``demo_metadata_json`` with
``{"demo": true, "mock": true, "transmitted": false, ...}`` carrying the
claim timeline, denial (CARC/RARC) detail, and ERA posting for the UI.
Nothing here was submitted to Claim.MD/ForwardHealth or paid by anyone;
real submission stays gated on CLAIM_MD_ACCOUNT_KEY (see billing router).
Seeded into SQLite at startup and mirrored to MongoDB by the mirror loop.
"""

import datetime
import json
import sqlite3

DEMO_NOTICE = (
    "[DEMO DATA — mock billing record seeded for UI evaluation. "
    "Not submitted, not paid, no real PHI.]"
)

# (suffix, client_id, client_name, payer_id, payer_name, code, dos, units,
#  status, scrub_status, paid_ratio, denial, timeline_events)
# denial: (carc, rarc, description, fix) or None
_CLAIMS = [
    ("01", "c-arthur", "Arthur Kowalski", "FWD-T19", "[DEMO] Wisconsin Medicaid",
     "T1019", "2026-12-15", 120, "DEMO_DRAFT", "UNSCRUBBED", 0, None,
     [("created", "Draft created from EVV shifts (demo)")]),
    ("02", "c-ellie", "Eleanor Jenkins", "FWD-T19", "[DEMO] Wisconsin Medicaid",
     "T1019", "2026-12-14", 96, "DEMO_DRAFT", "UNSCRUBBED", 0, None,
     [("created", "Draft created, awaiting RN review (demo)")]),
    ("03", "c-maria", "Maria Delgado", "MCO-MCWI", "[DEMO] My Choice Wisconsin",
     "T1019", "2026-12-12", 140, "DEMO_SCRUBBED", "PASSED", 0, None,
     [("created", "Draft created (demo)"), ("scrubbed", "Scrubber passed all checks (demo)")]),
    ("04", "c-robert", "Robert Thorne", "MCO-INCLUSA", "[DEMO] Inclusa",
     "S5125", "2026-12-11", 80, "DEMO_SCRUBBED", "PASSED", 0, None,
     [("created", "Draft created (demo)"), ("scrubbed", "Scrubber passed (demo)")]),
    ("05", "c-samuel", "Samuel Boateng", "FWD-T19", "[DEMO] Wisconsin Medicaid",
     "T1019", "2026-12-10", 160, "DEMO_HOLD", "FAILED", 0,
     ("CO-16", "N657", "Claim lacks information needed for adjudication (demo).",
      "Attach signed CMS-485 / F2F orders for the cert period, then re-scrub."),
     [("created", "Draft created (demo)"), ("scrubbed", "Scrubber hold: missing F2F orders (demo)")]),
    ("06", "c-arthur", "Arthur Kowalski", "FWD-T19", "[DEMO] Wisconsin Medicaid",
     "T1019", "2026-12-08", 132, "DEMO_HOLD", "FAILED", 0,
     ("CO-197", "N54", "Precertification/authorization absent (demo).",
      "Confirm approved PA covers this DOS and weekly units in ForwardHealth."),
     [("created", "Draft created (demo)"), ("scrubbed", "Scrubber hold: PA mismatch (demo)")]),
    ("07", "c-ellie", "Eleanor Jenkins", "MCO-MCWI", "[DEMO] My Choice Wisconsin",
     "T1019", "2026-12-05", 108, "DEMO_SUBMITTED", "PASSED", 0, None,
     [("created", "Draft created (demo)"), ("scrubbed", "Scrubber passed (demo)"),
      ("submitted", "Submitted to MOCK clearinghouse — not transmitted (demo)"),
      ("ack", "999 accepted by mock clearinghouse (demo)")]),
    ("08", "c-maria", "Maria Delgado", "FWD-T19", "[DEMO] Wisconsin Medicaid",
     "T1019", "2026-12-03", 144, "DEMO_SUBMITTED", "PASSED", 0, None,
     [("created", "Draft created (demo)"), ("scrubbed", "Scrubber passed (demo)"),
      ("submitted", "Submitted to MOCK clearinghouse — not transmitted (demo)")]),
    ("09", "c-robert", "Robert Thorne", "FWD-T19", "[DEMO] Wisconsin Medicaid",
     "T1019", "2026-11-24", 152, "DEMO_PAID", "PASSED", 1.0, None,
     [("created", "Draft created (demo)"), ("scrubbed", "Scrubber passed (demo)"),
      ("submitted", "Submitted to MOCK clearinghouse (demo)"),
      ("era", "835 ERA posted: paid in full, EFT DEMO-EFT-1009 (demo)")]),
    ("10", "c-samuel", "Samuel Boateng", "MCO-INCLUSA", "[DEMO] Inclusa",
     "S5125", "2026-11-20", 88, "DEMO_PAID", "PASSED", 0.92,
     ("CO-45", None, "Charge exceeds fee schedule/maximum allowable (demo).",
      "Contractual adjustment — no action; verify rate table at renewal."),
     [("created", "Draft created (demo)"), ("submitted", "Submitted to MOCK clearinghouse (demo)"),
      ("era", "835 ERA posted: paid with CO-45 contractual adjustment (demo)")]),
    ("11", "c-arthur", "Arthur Kowalski", "FWD-T19", "[DEMO] Wisconsin Medicaid",
     "T1019", "2026-11-17", 128, "DEMO_DENIED", "PASSED", 0,
     ("CO-97", "M15", "Payment included in allowance for another service (demo).",
      "Check for duplicate DOS/units; submit corrected claim (frequency 7) if distinct."),
     [("created", "Draft created (demo)"), ("submitted", "Submitted to MOCK clearinghouse (demo)"),
      ("era", "835 ERA posted: denied CO-97 (demo)")]),
    ("12", "c-ellie", "Eleanor Jenkins", "FWD-T19", "[DEMO] Wisconsin Medicaid",
     "T1019", "2026-11-10", 116, "DEMO_APPEAL", "PASSED", 0,
     ("CO-29", "N30", "Time limit for filing has expired (demo).",
      "Appeal with proof of timely filing (999 ack + clearinghouse report)."),
     [("created", "Draft created (demo)"), ("submitted", "Submitted to MOCK clearinghouse (demo)"),
      ("era", "835 ERA posted: denied CO-29 (demo)"),
      ("appeal", "Appeal filed with timely-filing evidence (demo)")]),
]

RATE = 5.84


def _edi(claim_num, code, dos, units, billed):
    return (
        "ISA*00*          *00*          *ZZ*DEMOAGENCY     *ZZ*WIMCD          *261222*0100*^*00501*000000001*0*T*:~"
        "GS*HC*DEMOAGENCY*WIMCD*20261222*0100*1*X*005010X222A1~ST*837*0001*005010X222A1~"
        f"BHT*0019*00*{claim_num}*20261222*0100*CH~"
        f"CLM*{claim_num}*{billed:.2f}***11::1*Y*A*Y*Y~"
        f"LX*1~SV1*HC:{code}*{billed:.2f}*UN*{units}***1~"
        f"DTP*472*D8*{dos.replace('-', '')}~SE*12*0001~GE*1*1~IEA*1*000000001~"
    )


def seed_demo_billing(conn: sqlite3.Connection, commit: bool = True) -> dict:
    """Seed demo claims across the full revenue-cycle status pipeline + ERA rows."""
    cur = conn.cursor()
    cols = {r[1] for r in cur.execute("PRAGMA table_info(claims)")}
    if not cols:
        return {"claims": 0, "era_remittances": 0}
    if "demo_metadata_json" not in cols:
        cur.execute("ALTER TABLE claims ADD COLUMN demo_metadata_json TEXT")
    cur.execute(
        """
        CREATE TABLE IF NOT EXISTS era_remittances (
            id TEXT PRIMARY KEY, claim_id TEXT NOT NULL, payer_name TEXT NOT NULL,
            check_eft_number TEXT NOT NULL, billed_amount REAL NOT NULL,
            paid_amount REAL NOT NULL, adjustment_amount REAL NOT NULL DEFAULT 0.0,
            carc_code TEXT, rarc_code TEXT, status TEXT NOT NULL DEFAULT 'POSTED',
            posted_at TEXT NOT NULL
        )
        """
    )
    now = datetime.datetime.now(datetime.timezone.utc)
    inserted = {"claims": 0, "era_remittances": 0}
    for i, (sfx, cid, cname, pid, pname, code, dos, units, status,
            scrub, paid_ratio, denial, events) in enumerate(_CLAIMS):
        claim_id = f"demo-claim-{sfx}"
        claim_num = f"DEMO-CLM-2026-{sfx}"
        billed = round(units * RATE, 2)
        paid = round(billed * paid_ratio, 2)
        created = (now - datetime.timedelta(days=2 + i * 3)).isoformat()
        timeline = [
            {"event": ev, "label": label,
             "at": (now - datetime.timedelta(days=2 + i * 3 - j)).isoformat()}
            for j, (ev, label) in enumerate(events)
        ]
        meta = {
            "demo": True, "mock": True, "transmitted": False,
            "clearinghouse": "MOCK (not Claim.MD)", "notice": DEMO_NOTICE,
            "seed": "seed_demo_billing", "timeline": timeline,
            "denial": ({"carc": denial[0], "rarc": denial[1],
                        "description": denial[2], "fix": denial[3]} if denial else None),
        }
        scrub_errors = []
        if scrub == "FAILED" and denial:
            scrub_errors = [{"check": "Demo scrubber hold", "status": "FAILED",
                             "notes": denial[2]}]
        elif scrub == "PASSED":
            scrub_errors = [{"check": "EVV-to-claim units match", "status": "PASSED",
                             "notes": "[DEMO] Units match linked EVV shifts."}]
        cur.execute(
            """
            INSERT OR IGNORE INTO claims
            (id, claim_number, client_id, client_name, payer_id, payer_name,
             service_code, service_date, units, rate, billed_amount, status,
             scrub_status, scrub_errors_json, edi_837p, paid_amount,
             check_number, created_at, demo_metadata_json)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (claim_id, claim_num, cid, cname, pid, pname, code, dos, units,
             RATE, billed, status, scrub, json.dumps(scrub_errors),
             _edi(claim_num, code, dos, units, billed), paid,
             f"DEMO-EFT-10{sfx}" if paid else None, created, json.dumps(meta)),
        )
        inserted["claims"] += cur.rowcount
        if status in ("DEMO_PAID", "DEMO_DENIED", "DEMO_APPEAL"):
            cur.execute(
                """
                INSERT OR IGNORE INTO era_remittances
                (id, claim_id, payer_name, check_eft_number, billed_amount,
                 paid_amount, adjustment_amount, carc_code, rarc_code, status, posted_at)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                """,
                (f"demo-era-{sfx}", claim_id, pname, f"DEMO-EFT-10{sfx}", billed,
                 paid, round(billed - paid, 2),
                 denial[0] if denial else None, denial[1] if denial else None,
                 "DEMO_DENIED" if paid == 0 else "DEMO_POSTED",
                 (now - datetime.timedelta(days=1 + i)).isoformat()),
            )
            inserted["era_remittances"] += cur.rowcount
    if commit:
        conn.commit()
    return inserted
