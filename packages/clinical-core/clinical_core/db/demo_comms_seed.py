"""Clearly-labeled demo/mock communications seed (fax, phone, video, team).

Idempotent: INSERT OR IGNORE on stable ``demo-*`` ids, safe on every startup.
Every row is visibly demo: ``[DEMO]`` subject/body prefix, ``DEMO*`` status,
metadata ``{"demo": true, "mock": true, ...}``, fictional 555 numbers.
Nothing here was sent, delivered, received, or recorded; SRFax/VoIP/video
providers remain not configured unless their env vars are set. Demo rows are
seeded into SQLite at startup and mirrored to MongoDB by the mirror loop,
so the Mongo-backed comms logs show them too.
"""

import datetime
import json
import sqlite3

DEMO_NOTICE = (
    "[DEMO DATA — mock record seeded for UI evaluation. "
    "Not sent, not delivered, not received, no real PHI.]"
)

_META = {"demo": True, "mock": True, "delivery": "not_sent_demo", "seed": "seed_demo_comms"}


def _meta(**extra):
    return json.dumps({**_META, **extra})


def seed_demo_comms(conn: sqlite3.Connection, commit: bool = True) -> dict:
    """Seed demo fax/voice/sms/video communications + interoffice messages."""
    cur = conn.cursor()
    # Schema guards (mirror communications router's _ensure_comms_tables).
    cols = {r[1] for r in cur.execute("PRAGMA table_info(communications)")}
    if not cols:
        return {"communications": 0, "interoffice_messages": 0}
    if "is_starred" not in cols:
        cur.execute("ALTER TABLE communications ADD COLUMN is_starred INTEGER DEFAULT 0")
    if "is_read" not in cols:
        cur.execute("ALTER TABLE communications ADD COLUMN is_read INTEGER DEFAULT 0")
    cur.execute(
        """
        CREATE TABLE IF NOT EXISTS interoffice_messages (
            id TEXT PRIMARY KEY,
            room_type TEXT NOT NULL DEFAULT 'channel',
            room_id TEXT NOT NULL,
            sender_id TEXT NOT NULL,
            sender_name TEXT NOT NULL,
            sender_role TEXT NOT NULL,
            recipient_id TEXT,
            recipient_name TEXT,
            client_id TEXT,
            client_name TEXT,
            body TEXT NOT NULL,
            is_urgent INTEGER NOT NULL DEFAULT 0,
            is_pinned INTEGER NOT NULL DEFAULT 0,
            created_at TEXT NOT NULL
        )
        """
    )

    now = datetime.datetime.now(datetime.timezone.utc)

    def ts(hours_ago):
        return (now - datetime.timedelta(hours=hours_ago)).isoformat()

    # (id, channel, direction, client_id, client_name, sender, recipient,
    #  subject, body, metadata, status, hours_ago, is_read, is_starred)
    comms = [
        # ---- Fax: inbound ----
        ("demo-fax-01", "fax", "INBOUND", "c-arthur", "Arthur Kowalski",
         "Aurora Health Care — Dr. Robert Chen, MD (414-555-7021) (demo)",
         "Agency Medical Records (demo fax line)",
         "[DEMO] Signed CMS-485 returned — Arthur Kowalski",
         "Mock inbound fax: physician-signed CMS-485 plan of care for Arthur Kowalski (demo pages placeholder).",
         _meta(pages=2, vendor="SRFax", configured=False), "DEMO_RECEIVED", 3, 0, 1),
        ("demo-fax-02", "fax", "INBOUND", "c-ellie", "Eleanor Jenkins",
         "My Choice Wisconsin MCO (414-555-7601) (demo)",
         "Agency Medical Records (demo fax line)",
         "[DEMO] Service authorization approval — Eleanor Jenkins",
         "Mock inbound MCO fax: Family Care service authorization approved for Eleanor Jenkins personal care units (demo).",
         _meta(pages=3, vendor="SRFax", configured=False), "DEMO_RECEIVED", 9, 0, 0),
        ("demo-fax-03", "fax", "INBOUND", "c-maria", "Maria Delgado",
         "ForwardHealth / WI DHS (608-555-4746) (demo)",
         "Agency Medical Records (demo fax line)",
         "[DEMO] Prior authorization determination — Maria Delgado",
         "Mock inbound payer fax: ForwardHealth PA determination notice for Maria Delgado (demo, no real determination).",
         _meta(pages=1, vendor="SRFax", configured=False), "DEMO_RECEIVED", 30, 1, 0),
        ("demo-fax-04", "fax", "INBOUND", "c-robert", "Robert Thorne",
         "Inclusa MCO (demo fax)",
         "Agency Medical Records (demo fax line)",
         "[DEMO] Member-centered plan review invite — Robert Thorne",
         "Mock inbound MCO fax inviting the RN to Robert Thorne's member-centered plan review (demo).",
         _meta(pages=2, vendor="SRFax", configured=False), "DEMO_RECEIVED", 55, 1, 0),
        # ---- Fax: outbound (never transmitted; SRFax not configured) ----
        ("demo-fax-05", "fax", "OUTBOUND", "c-maria", "Maria Delgado",
         "Agency Medical Records (demo)",
         "Dr. Gomez, MD (414-555-0199) (demo)",
         "[DEMO] F2F & Personal Care Orders Request — Maria Delgado",
         "Mock outbound fax packet: face-to-face encounter and personal care orders request for Maria Delgado. Not transmitted.",
         _meta(pages=4, vendor="SRFax", configured=False), "DEMO_NOT_CONFIGURED", 5, 1, 1),
        ("demo-fax-06", "fax", "OUTBOUND", "c-arthur", "Arthur Kowalski",
         "Agency Medical Records (demo)",
         "Dr. Robert Chen, MD (414-555-7021) (demo)",
         "[DEMO] CMS-485 60-Day Plan of Care Signature Request — Arthur Kowalski",
         "Mock outbound fax: CMS-485 recertification signature request for Arthur Kowalski. Not transmitted.",
         _meta(pages=2, vendor="SRFax", configured=False), "DEMO_NOT_CONFIGURED", 14, 1, 0),
        ("demo-fax-07", "fax", "OUTBOUND", "c-ellie", "Eleanor Jenkins",
         "Agency Medical Records (demo)",
         "Sarah Lindemann, BSW — My Choice Wisconsin (414-555-7601) (demo)",
         "[DEMO] PCST F-11133 + care plan update — Eleanor Jenkins",
         "Mock outbound MCO fax: updated PCST and care plan for Eleanor Jenkins. Not transmitted.",
         _meta(pages=6, vendor="SRFax", configured=False), "DEMO_QUEUED", 28, 1, 0),
        ("demo-fax-08", "fax", "OUTBOUND", "c-robert", "Robert Thorne",
         "Agency Medical Records (demo)",
         "ForwardHealth PA Unit (demo fax)",
         "[DEMO] PA renewal packet (F-11133 + CMS-485) — Robert Thorne",
         "Mock outbound payer fax packet for Robert Thorne prior authorization renewal. Not transmitted or submitted.",
         _meta(pages=8, vendor="SRFax", configured=False), "DEMO_FAILED", 72, 1, 0),
        # ---- Phone / voice ----
        ("demo-voice-01", "voice", "INBOUND", "c-arthur", "Arthur Kowalski",
         "Arthur Kowalski (414-555-0184) (demo)", "Agency VoIP line (demo)",
         "[DEMO] Client check-in call — Arthur Kowalski",
         "Mock call note: Arthur confirmed tomorrow's 8 AM visit and reported no new swelling. Demo transcript placeholder.",
         _meta(duration_seconds=384, transcript="demo"), "DEMO_COMPLETED", 2, 0, 1),
        ("demo-voice-02", "voice", "OUTBOUND", "c-ellie", "Eleanor Jenkins",
         "Rachel Vance, RN (demo)", "Eleanor Jenkins (414-555-0142) (demo)",
         "[DEMO] 60-day RN supervisory scheduling call — Eleanor Jenkins",
         "Mock outbound call: scheduled Eleanor's 60-day RN supervisory visit for Thursday morning (demo).",
         _meta(duration_seconds=512, transcript="demo"), "DEMO_COMPLETED", 6, 1, 0),
        ("demo-voice-03", "voice", "INBOUND", "c-maria", "Maria Delgado",
         "Maria Delgado family (414-555-0117) (demo)", "Agency VoIP line (demo)",
         "[DEMO] Voicemail — weekend visit confirmation, Maria Delgado",
         "Mock voicemail transcript: family confirming Maria's Saturday personal care visit time (demo audio placeholder).",
         _meta(duration_seconds=47, voicemail=True, transcript="demo"), "DEMO_VOICEMAIL", 11, 0, 0),
        ("demo-voice-04", "voice", "OUTBOUND", "c-robert", "Robert Thorne",
         "Marcus Thorne, CPC (demo)", "Inclusa MCO care team (414-555-0160) (demo)",
         "[DEMO] MCO authorization follow-up call — Robert Thorne",
         "Mock outbound payer call: checked Robert Thorne authorization units against the member-centered plan (demo).",
         _meta(duration_seconds=733, transcript="demo"), "DEMO_COMPLETED", 26, 1, 0),
        ("demo-voice-05", "voice", "INBOUND", "c-ellie", "Eleanor Jenkins",
         "Eleanor Jenkins (414-555-0142) (demo)", "Agency VoIP line (demo)",
         "[DEMO] Missed call — Eleanor Jenkins",
         "Mock missed-call record; callback task created for RN (demo).",
         _meta(duration_seconds=0), "DEMO_MISSED", 33, 0, 0),
        ("demo-voice-06", "voice", "OUTBOUND", "c-arthur", "Arthur Kowalski",
         "Dana Whitfield, PCW (demo)", "Arthur Kowalski (414-555-0184) (demo)",
         "[DEMO] Visit reminder call — Arthur Kowalski",
         "Mock outbound reminder: Dana confirmed arrival window and bathing-assist supplies (demo).",
         _meta(duration_seconds=198, transcript="demo"), "DEMO_COMPLETED", 49, 1, 0),
        ("demo-voice-07", "voice", "INBOUND", None, None,
         "Sandata EVV support (demo)", "Agency VoIP line (demo)",
         "[DEMO] EVV vendor support call — visit maintenance",
         "Mock inbound vendor call about GPS clock-in exceptions and reason codes (demo).",
         _meta(duration_seconds=905, transcript="demo"), "DEMO_COMPLETED", 76, 1, 0),
        ("demo-voice-08", "voice", "OUTBOUND", "c-maria", "Maria Delgado",
         "Rachel Vance, RN (demo)", "Dr. Gomez clinic (414-555-0199) (demo)",
         "[DEMO] Physician orders clarification call — Maria Delgado",
         "Mock outbound clinic call clarifying weekly personal care units on Maria's orders (demo).",
         _meta(duration_seconds=441, transcript="demo"), "DEMO_COMPLETED", 100, 1, 1),
        # ---- SMS / phone messages ----
        ("demo-sms-01", "sms", "OUTBOUND", "c-arthur", "Arthur Kowalski",
         "Agency Care Team (demo)", "(414) 555-0184 (demo)",
         "[DEMO] Visit reminder — Arthur Kowalski",
         "Mock SMS: Good morning Arthur, Dana is scheduled to arrive at 8:00 AM (demo — not sent).",
         _meta(phone="(414) 555-0184"), "DEMO", 4, 1, 0),
        ("demo-sms-02", "sms", "INBOUND", "c-arthur", "Arthur Kowalski",
         "(414) 555-0184 (demo)", "Agency Care Team (demo)",
         "[DEMO] Reply — Arthur Kowalski",
         "Mock inbound SMS: Thanks, see you at 8 (demo).",
         _meta(phone="(414) 555-0184"), "DEMO", 4, 0, 0),
        ("demo-sms-03", "sms", "OUTBOUND", "c-maria", "Maria Delgado",
         "Agency Care Team (demo)", "(414) 555-0117 (demo)",
         "[DEMO] Weekend visit confirmation — Maria Delgado",
         "Mock SMS confirming Maria's Saturday visit window with family (demo — not sent).",
         _meta(phone="(414) 555-0117"), "DEMO", 18, 1, 0),
        ("demo-sms-04", "sms", "INBOUND", "c-ellie", "Eleanor Jenkins",
         "(414) 555-0142 (demo)", "Agency Care Team (demo)",
         "[DEMO] Schedule change request — Eleanor Jenkins",
         "Mock inbound SMS asking to move Friday's visit to the afternoon (demo).",
         _meta(phone="(414) 555-0142"), "DEMO", 40, 0, 1),
        ("demo-sms-05", "sms", "OUTBOUND", "c-robert", "Robert Thorne",
         "Agency Care Team (demo)", "(414) 555-0133 (demo)",
         "[DEMO] RN supervisory visit reminder — Robert Thorne",
         "Mock SMS reminder for Robert's 60-day RN supervisory visit (demo — not sent).",
         _meta(phone="(414) 555-0133"), "DEMO", 64, 1, 0),
        ("demo-sms-06", "sms", "INBOUND", None, None,
         "Dana Whitfield, PCW (414-555-0185) (demo)", "Agency Care Team (demo)",
         "[DEMO] Shift coverage text — Dana Whitfield",
         "Mock inbound staff SMS offering weekend coverage (demo).",
         _meta(phone="(414) 555-0185"), "DEMO", 90, 1, 0),
        # ---- Video / telehealth sessions ----
        ("demo-video-01", "video", "OUTBOUND", "c-arthur", "Arthur Kowalski",
         "Rachel Vance, RN (demo host)", "Arthur Kowalski + family (demo)",
         "[DEMO] 60-Day RN Supervisory Visit (DHS 105.17) — Arthur Kowalski",
         "Mock telehealth session record: supervisory visit completed, care plan reviewed (demo — no real session).",
         _meta(room_id="demo-room-arthur-01", duration_seconds=1740, provider_configured=False),
         "DEMO_COMPLETED", 8, 1, 1),
        ("demo-video-02", "video", "OUTBOUND", "c-ellie", "Eleanor Jenkins",
         "Rachel Vance, RN (demo host)", "Eleanor Jenkins (demo)",
         "[DEMO] Care plan review — Eleanor Jenkins",
         "Mock scheduled telehealth care-plan review with Eleanor and her daughter (demo).",
         _meta(room_id="demo-room-ellie-02", provider_configured=False),
         "DEMO_SCHEDULED", -26, 1, 0),
        ("demo-video-03", "video", "OUTBOUND", "c-maria", "Maria Delgado",
         "Patricia Nolan, RN (demo host)", "Maria Delgado + interpreter (demo)",
         "[DEMO] Family care conference — Maria Delgado",
         "Mock telehealth family conference covering weekend coverage and ADL goals (demo).",
         _meta(room_id="demo-room-maria-03", duration_seconds=2280, provider_configured=False),
         "DEMO_COMPLETED", 52, 1, 0),
        ("demo-video-04", "video", "OUTBOUND", "c-robert", "Robert Thorne",
         "Rachel Vance, RN (demo host)", "Robert Thorne + Inclusa care manager (demo)",
         "[DEMO] MCO member-centered plan review — Robert Thorne",
         "Mock scheduled MCO plan-review video session (demo).",
         _meta(room_id="demo-room-robert-04", provider_configured=False),
         "DEMO_SCHEDULED", -50, 1, 0),
        ("demo-video-05", "video", "OUTBOUND", "c-ellie", "Eleanor Jenkins",
         "Rachel Vance, RN (demo host)", "Eleanor Jenkins (demo)",
         "[DEMO] Post-hospital check-in — Eleanor Jenkins",
         "Mock telehealth check-in after Eleanor's clinic visit; no new orders (demo).",
         _meta(room_id="demo-room-ellie-05", duration_seconds=960, provider_configured=False),
         "DEMO_COMPLETED", 120, 1, 0),
        ("demo-video-06", "video", "OUTBOUND", "c-arthur", "Arthur Kowalski",
         "Rachel Vance, RN (demo host)", "Arthur Kowalski (demo)",
         "[DEMO] Rescheduled supervisory visit — Arthur Kowalski",
         "Mock cancelled/rescheduled telehealth session record (demo).",
         _meta(room_id="demo-room-arthur-06", provider_configured=False),
         "DEMO_CANCELLED", 144, 1, 0),
    ]
    cur.executemany(
        """
        INSERT OR IGNORE INTO communications
        (id, channel, direction, client_id, client_name, sender, recipient,
         subject, body, metadata_json, status, created_at, is_read, is_starred)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        """,
        [
            (r[0], r[1], r[2], r[3], r[4], r[5], r[6], r[7],
             r[8] + "\n\n" + DEMO_NOTICE, r[9], r[10], ts(r[11]), r[12], r[13])
            for r in comms
        ],
    )
    comm_count = cur.rowcount

    # (id, room_type, room_id, sender_id, sender_name, sender_role,
    #  recipient_id, recipient_name, client_id, client_name, body,
    #  is_urgent, is_pinned, hours_ago)
    team = [
        ("demo-io-01", "channel", "general", "admin-ops", "Elena Rostova, Admin",
         "Operations Director", None, None, None, None,
         "[DEMO] Morning huddle at 8:30 — census, open shifts, and DHS 105.17 survey binder review.", 0, 1, 2),
        ("demo-io-02", "channel", "general", "rn-rachel", "Rachel Vance, RN",
         "RN Supervisor", None, None, None, None,
         "[DEMO] Reminder: 60-day RN supervisory visits for Milwaukee County clients are due before Friday 5 PM.", 0, 0, 5),
        ("demo-io-03", "channel", "general", "billing-lead", "Marcus Thorne, CPC",
         "Billing & PA Specialist", None, None, None, None,
         "[DEMO] 837P batch scrubbed clean; T1019 units reconciled against Sandata EVV before submission.", 0, 0, 27),
        ("demo-io-04", "channel", "rn-supervision", "staff-dana", "Dana Whitfield, PCW",
         "Personal Care Worker", None, None, "c-arthur", "Arthur Kowalski",
         "[DEMO] Arthur's lower-extremity swelling looks improved today; legs elevated per care plan, vitals stable.", 0, 0, 3),
        ("demo-io-05", "channel", "rn-supervision", "rn-rachel", "Rachel Vance, RN",
         "RN Supervisor", None, None, "c-ellie", "Eleanor Jenkins",
         "[DEMO] Eleanor's CMS-485 is signed; updating her care plan tasks and PCW assignments now.", 0, 1, 7),
        ("demo-io-06", "channel", "rn-supervision", "staff-leon", "Leon Portis, PCW",
         "Personal Care Worker", None, None, "c-maria", "Maria Delgado",
         "[DEMO] Maria needed standby assist for transfers today — flagging for RN reassessment of ADL level.", 1, 0, 20),
        ("demo-io-07", "channel", "dispatch-evv", "admin-ops", "Elena Rostova, Admin",
         "Operations Director", None, None, None, None,
         "[DEMO] EVV: 3 GPS clock-in exceptions need reason codes in Sandata Visit Maintenance before the 4 PM cutoff.", 0, 1, 4),
        ("demo-io-08", "channel", "dispatch-evv", "staff-dana", "Dana Whitfield, PCW",
         "Personal Care Worker", None, None, "c-robert", "Robert Thorne",
         "[DEMO] Clocked in at Robert's home; EVV geofence matched. Starting morning ADL routine.", 0, 0, 9),
        ("demo-io-09", "channel", "dispatch-evv", "admin-ops", "Elena Rostova, Admin",
         "Operations Director", None, None, None, None,
         "[DEMO] Weekend coverage board updated — two open Saturday shifts in Racine, volunteers welcome.", 0, 0, 31),
        ("demo-io-10", "channel", "billing-pa", "billing-lead", "Marcus Thorne, CPC",
         "Billing & PA Specialist", None, None, "c-maria", "Maria Delgado",
         "[DEMO] Maria's ForwardHealth PA packet (F-11133 + CMS-485) is assembled and awaiting physician signature.", 0, 0, 6),
        ("demo-io-11", "channel", "billing-pa", "billing-lead", "Marcus Thorne, CPC",
         "Billing & PA Specialist", None, None, "c-ellie", "Eleanor Jenkins",
         "[DEMO] My Choice Wisconsin authorized Eleanor's units through next quarter; auth loaded to her chart.", 0, 0, 29),
        ("demo-io-12", "channel", "billing-pa", "admin-ops", "Elena Rostova, Admin",
         "Operations Director", None, None, None, None,
         "[DEMO] Reminder: PCST F-11133 renewals due for 4 clients this month — check the Forms module list view.", 0, 0, 53),
        ("demo-io-13", "channel", "urgent-handoff", "rn-rachel", "Rachel Vance, RN",
         "RN Supervisor", None, None, "c-arthur", "Arthur Kowalski",
         "[DEMO] Handoff: Arthur's evening PCW called out; Dana covering, family notified. No care gap.", 1, 1, 12),
        ("demo-io-14", "channel", "urgent-handoff", "staff-leon", "Leon Portis, PCW",
         "Personal Care Worker", None, None, "c-robert", "Robert Thorne",
         "[DEMO] Robert reported a near-fall transferring to shower chair; no injury, RN notified, incident note filed.", 1, 0, 44),
        ("demo-io-15", "dm", "dm:staff-dana", "rn-rachel", "Rachel Vance, RN",
         "RN Supervisor", "staff-dana", "Dana Whitfield, PCW", "c-arthur", "Arthur Kowalski",
         "[DEMO] Thanks for the swelling update, Dana — I added Arthur's follow-up to the Nurse Calendar.", 0, 0, 2),
        ("demo-io-16", "dm", "dm:staff-dana", "staff-dana", "Dana Whitfield, PCW",
         "Personal Care Worker", "rn-rachel", "Rachel Vance, RN", "c-arthur", "Arthur Kowalski",
         "[DEMO] Will do — I'll recheck his vitals at tomorrow's visit and message you the readings.", 0, 0, 1),
        ("demo-io-17", "dm", "dm:billing-lead", "admin-ops", "Elena Rostova, Admin",
         "Operations Director", "billing-lead", "Marcus Thorne, CPC", None, None,
         "[DEMO] Can you confirm the 837P remittance posted before I close the billing week?", 0, 0, 15),
        ("demo-io-18", "dm", "dm:rn-rachel", "billing-lead", "Marcus Thorne, CPC",
         "Billing & PA Specialist", "rn-rachel", "Rachel Vance, RN", "c-maria", "Maria Delgado",
         "[DEMO] Maria's PA needs your RN signature on the CMS-485 before I can submit to ForwardHealth.", 0, 0, 22),
    ]
    cur.executemany(
        """
        INSERT OR IGNORE INTO interoffice_messages
        (id, room_type, room_id, sender_id, sender_name, sender_role,
         recipient_id, recipient_name, client_id, client_name, body,
         is_urgent, is_pinned, created_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        """,
        [(*r[:13], ts(r[13])) for r in team],
    )
    team_count = cur.rowcount

    if commit:
        conn.commit()
    return {"communications": comm_count, "interoffice_messages": team_count}
