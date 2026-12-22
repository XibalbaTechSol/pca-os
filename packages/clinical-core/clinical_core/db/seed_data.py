"""Seed data for Nurse Rachel database.

Pre-populates Wisconsin Medicaid LTC census members, payer contracts,
EVV shifts, claims, vault documents, staff clearances, and contacts.
"""

import json
import sqlite3
import datetime

NOW = datetime.datetime.now(datetime.timezone.utc).isoformat()

def seed_default_data(conn: sqlite3.Connection):
    """Populate default baseline data into SQLite database."""
    cur = conn.cursor()

    # 1. Payer Contracts
    payers = [
        (
            "payer-fwd-t19", "FWD-T19", "ForwardHealth Title XIX (Wisconsin Medicaid FFS)",
            "Fee-For-Service (FFS)", "WI-DHS-T19-2026", "2026-01-01 to 2027-12-31",
            "$5.84/unit ($23.36/hr)", 23.36, 5.84, "ForwardHealth Interchange Portal (WICARE)",
            "WIMCD", "PA/RF (F-11018) + PCST (F-11133)", "Active In-Network", 0,
            json.dumps({"providerServices": "1-800-947-9627", "ediHelpdesk": "1-866-908-1363", "paDept": "1-608-221-4746"})
        ),
        (
            "payer-mychoice", "MYCHOICE", "My Choice Wisconsin (Family Care / Partnership MCO)",
            "Managed Care Organization (MCO)", "MCW-2026-PC88", "2026-01-01 to 2027-12-31",
            "$6.15/unit ($24.60/hr)", 24.60, 6.15, "Change Healthcare / Optum",
            "MCWI01", "MCW Integrated Care Plan + Provider Service Auth", "Active Preferred Network", 1,
            json.dumps({"careManager": "Sarah Lindemann, BSW (414-287-7600)", "claimsInquiry": "claims@mychoicewi.org"})
        ),
        (
            "payer-inclusa", "INCLUSA", "Inclusa (Humana Long-Term Care Managed Care)",
            "Managed Care Organization (MCO)", "INC-WI-502", "2026-03-01 to 2028-02-28",
            "$6.08/unit ($24.32/hr)", 24.32, 6.08, "Availity Clearinghouse",
            "INCLU", "Inclusa Member-Centered Plan + Addendum", "Active In-Network", 1,
            json.dumps({"careManager": "David Vance, RN (715-422-9010)", "claimsInquiry": "ltcclaims@inclusa.org"})
        ),
        (
            "payer-lakeland", "LAKELAND", "Lakeland Care Inc. (Family Care MCO)",
            "Managed Care Organization (MCO)", "LCI-LTC-410", "2026-01-01 to 2026-12-31",
            "$5.95/unit ($23.80/hr)", 23.80, 5.95, "Optum ClaimShuttle",
            "LAKEL", "LCI Member Care Plan + PCA Service Agreement", "Active In-Network", 1,
            json.dumps({"careManager": "Jessica Miller, MSW (920-906-5100)", "claimsInquiry": "providerrelations@lakelandcareinc.com"})
        ),
        (
            "payer-icare", "ICARE", "iCare (Independent Care Health Plan / Humana SNP)",
            "Special Needs Plan / Medicaid SSI", "IC-SNP-912", "2026-01-01 to 2027-12-31",
            "$6.25/unit ($25.00/hr)", 25.00, 6.25, "RelayHealth / Change Healthcare",
            "ICARE01", "iCare Special Needs Service Authorization", "Active Preferred In-Network", 1,
            json.dumps({"careManager": "Robert Hayes, RN (414-223-4847)", "claimsInquiry": "claims@icarehealthplan.org"})
        )
    ]
    cur.executemany("""
        INSERT OR REPLACE INTO payer_contracts
        (id, code, name, type, contract_number, effective_dates, t1019_rate, hourly_rate, unit_rate,
         clearinghouse, payer_id, pa_form_required, status, managed_care, contacts_json)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    """, payers)

    # 2. Clients
    clients = [
        (
            "c-arthur", "Arthur Kowalski", "1938-07-29", "4490112940", "(414) 555-0184",
            "1842 N Prospect Ave, Apt 8B, Milwaukee, WI 53202",
            "Walter Kowalski (Son / DPOA-HC) · (414) 555-0199",
            "Dr. Robert Chen, MD (NPI 1093847211 · Aurora Internal Med)",
            "FWD-T19", "ForwardHealth Title XIX Personal Care",
            "Dana Whitfield, PCW", "Patricia Nolan, RN, BSN", "Active",
            "T19 Personal Care (PCA) · $0 Copay", "Aurora St. Luke's — Discharge Planning",
            "2026-10-22", "Verified (Dr. Chen · ACA §6407)",
            json.dumps([
                {"code": "M19.90", "desc": "Primary generalized osteoarthritis, bilateral knees & hips"},
                {"code": "I48.91", "desc": "Unspecified atrial fibrillation (on high-risk Eliquis anticoagulant)"},
                {"code": "E11.9", "desc": "Type 2 diabetes mellitus without complications"},
                {"code": "L89.152", "desc": "Pressure ulcer of sacral region, Stage 2"}
            ]),
            json.dumps([
                {"name": "Eliquis (apixaban) 5mg", "schedule": "BID (8 AM / 8 PM)", "alert": "HIGH-RISK ANTICOAGULANT: Electric razor only, gait belt mandatory, report any fall immediately."},
                {"name": "Metformin HCl 500mg", "schedule": "BID with meals", "alert": "Monitor diabetic meal intake & hydration."},
                {"name": "Lisinopril 20mg", "schedule": "Daily 8 AM", "alert": "Check orthostatic BP before standing transfers."}
            ]),
            json.dumps({"bp": "132/78 mmHg", "hr": "74 bpm", "spo2": "97%", "weight": "178 lbs", "temp": "98.4 °F", "pain": "2/10 (Knees)"}),
            "Member is an 88-year-old male with severe osteoarthritis, atrial fibrillation on Eliquis, and Stage 2 sacral pressure injury. Requires 40h/week (160 units/week) T1019 personal care.",
            NOW, NOW
        ),
        (
            "c-ellie", "Eleanor Jenkins", "1943-02-11", "4490182731", "(414) 555-0115",
            "2910 E Kenwood Blvd, Milwaukee, WI 53211",
            "Sarah Jenkins (Daughter / DPOA-HC) · (414) 555-0119",
            "Dr. Robert Chen, MD (NPI 1093847211)",
            "FWD-T19", "ForwardHealth Title XIX Personal Care",
            "Leon Portis, PCW", "Patricia Nolan, RN, BSN", "Active",
            "T19 Personal Care (PCA)", "Froedtert Clinic — PCP Referral (Dr. Chen)",
            "2026-10-14", "Verified (Dr. Chen)",
            json.dumps([
                {"code": "I10", "desc": "Essential (primary) hypertension"},
                {"code": "M25.561", "desc": "Pain in right knee, mobility impairment"},
                {"code": "R26.81", "desc": "Unsteadiness on feet, high fall risk"}
            ]),
            json.dumps([
                {"name": "Amlodipine 5mg", "schedule": "Daily 9 AM", "alert": "Log morning BP prior to shower transfer."}
            ]),
            json.dumps({"bp": "128/76 mmHg", "hr": "68 bpm", "spo2": "98%", "weight": "144 lbs", "temp": "98.2 °F", "pain": "1/10 (Right Knee)"}),
            "Member is an 83-year-old female with gait unsteadiness and hypertension requiring daily assistance with bathing, dressing, and safe transfers (32 hrs/wk, 128 units/wk).",
            NOW, NOW
        ),
        (
            "c-robert", "Robert Thorne", "1949-03-22", "4490331892", "(414) 555-0147",
            "3420 S 27th St, Apt 304, Milwaukee, WI 53215",
            "Eileen Thorne (Spouse) · (414) 555-0149",
            "Dr. Patel, MD (NPI 1849201923)",
            "MYCHOICE", "My Choice Wisconsin MCO",
            "Leon Portis, PCW", "Patricia Nolan, RN", "Active",
            "Family Care Partnership", "Milwaukee County ADRC",
            "2026-10-28", "Verified (Dr. Patel)",
            json.dumps([{"code": "G20", "desc": "Parkinson's disease without cognitive decline"}]),
            json.dumps([{"name": "Carbidopa/Levodopa 25/100", "schedule": "TID", "alert": "Strict on-time medication pass."}]),
            json.dumps({"bp": "122/74 mmHg", "hr": "70 bpm", "spo2": "98%"}),
            "Parkinson's tremors and bradykinesia requiring 30 hrs/wk personal care.",
            NOW, NOW
        ),
        (
            "c-maria", "Maria Delgado", "1951-05-03", "4490774120", "(414) 555-0163",
            "1224 W National Ave, Milwaukee, WI 53204",
            "Carlos Delgado (Son) · (414) 555-0165",
            "Dr. Gomez, MD (NPI 1402938102)",
            "FWD-T19", "ForwardHealth Title XIX Personal Care",
            "Dana Whitfield, PCW", "Patricia Nolan, RN", "Active",
            "Title XIX FFS Active", "Sixteenth Street Community Health",
            "2026-10-30", "Verified (Dr. Gomez)",
            json.dumps([{"code": "I50.9", "desc": "Heart failure, unspecified"}]),
            json.dumps([{"name": "Furosemide 40mg", "schedule": "Daily AM", "alert": "Daily weight tracking."}]),
            json.dumps({"bp": "136/82 mmHg", "hr": "78 bpm", "spo2": "96%"}),
            "Heart failure member requiring 28 hrs/wk personal care.",
            NOW, NOW
        ),
        (
            "c-sam", "Samuel Boateng", "1946-11-20", "4490551908", "(414) 555-0128",
            "4815 W Capitol Dr, Milwaukee, WI 53216",
            "Kofi Boateng (Brother) · (414) 555-0130",
            "Dr. Roberts, MD (NPI 1928374610)",
            "FWD-T19", "ForwardHealth Title XIX Personal Care",
            "Leon Portis, PCW", "Patricia Nolan, RN", "Active",
            "Title XIX PCS Active", "Aurora St. Luke's Cardiology",
            "2026-10-18", "Verified",
            json.dumps([{"code": "I25.10", "desc": "Atherosclerotic heart disease"}]),
            json.dumps([{"name": "Atorvastatin 40mg", "schedule": "Daily QHS"}]),
            json.dumps({"bp": "130/80 mmHg", "hr": "72 bpm", "spo2": "97%"}),
            "Cardiac rehab graduate requiring 24 hrs/wk personal care.",
            NOW, NOW
        )
    ]
    cur.executemany("""
        INSERT OR REPLACE INTO clients
        (id, name, dob, medicaid_id, phone, address, emergency_contact, physician, payer_id, payer_name,
         assigned_pcw, assigned_rn, status, program, referral_source, f2f_date, f2f_status, diagnoses_json,
         medications_json, vitals_json, notes, created_at, updated_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    """, clients)

    # 3. Referrals / Kanban Pipeline
    referrals = [
        ("kb-evelyn", "c-evelyn", "Evelyn Vance", "1941-09-14", "4490918274", "(414) 555-0192",
         "Froedtert Hospital Discharge Planner", "referral", "Pending 270/271 Run", "Unscheduled",
         "Due within 30d of Discharge", "ROI Needed (Froedtert Discharge)", "Drafting", 24.0, 96, "Unassigned", "Patricia Nolan, RN", NOW, NOW),
        ("kb-robert", "c-robert", "Robert Thorne", "1949-03-22", "4490331892", "(414) 555-0147",
         "Milwaukee County ADRC", "verify_271", "VERIFIED · Title XIX + MAPP Paid-Thru 11/30/2026", "Scheduled Tomorrow 10:00 AM",
         "Dr. Patel F2F Scheduled (Day 12/30)", "ROI E-Sign Sent to Client", "Pending Assessment", 30.0, 120, "Leon Portis, PCW", "Patricia Nolan, RN", NOW, NOW),
        ("kb-maria", "c-maria", "Maria Delgado", "1951-05-03", "4490774120", "(414) 555-0163",
         "Sixteenth Street Community Health", "rn_assessment", "VERIFIED · Title XIX FFS Active", "Today 1:30 PM (Bedside PCST F-11133)",
         "Verified (Day 9/30 · Dr. Gomez)", "ROI Signed & Saved to EHR", "PA-2026-8841 (Compiling)", 28.0, 112, "Dana Whitfield, PCW", "Patricia Nolan, RN", NOW, NOW),
        ("kb-sam", "c-sam", "Samuel Boateng", "1946-11-20", "4490551908", "(414) 555-0128",
         "Aurora St. Luke's Cardiology", "f2f_roi", "VERIFIED · Title XIX PCS Active", "Completed (Score: 96 units/wk)",
         "30-Day MD F2F Received (Day 18/30)", "Inbound Cardiology Records Saved to EHR", "PA-2026-8902 (Ready to Compile)", 24.0, 96, "Leon Portis, PCW", "Patricia Nolan, RN", NOW, NOW),
        ("kb-arthur", "c-arthur", "Arthur Kowalski", "1938-07-29", "4490112940", "(414) 555-0184",
         "Aurora Sinai Post-Acute Discharge", "pa_compile", "VERIFIED · Title XIX High-Acuity", "Completed (Maximized to 40h/wk)",
         "Verified (Day 14/30 · Dr. Robert Chen, MD)", "Signed ROI & Discharge Summary in EHR", "PA-RF F-11018 #WI-994812 (Ready for Approval)", 40.0, 160, "Dana Whitfield, PCW", "Patricia Nolan, RN", NOW, NOW),
        ("kb-ellie", "c-ellie", "Eleanor Jenkins", "1943-02-11", "4490182731", "(414) 555-0115",
         "Lakeshore Primary Care Geriatrics", "pa_approved", "VERIFIED · Title XIX PCS Active", "Completed & Sealed in EHR",
         "Verified & Sealed (Dr. Robert Chen, MD)", "All ROI & Consents Sealed in EHR", "PA APPROVED #FH-2026-774190", 32.0, 128, "Leon Portis, PCW", "Patricia Nolan, RN", NOW, NOW)
    ]
    cur.executemany("""
        INSERT OR REPLACE INTO referrals
        (id, client_id, name, dob, medicaid_id, phone, referral_source, stage, insurance_271_status,
         initial_assessment_date, f2f_status, roi_status, pa_number, weekly_hours, weekly_units,
         assigned_pcw, assigned_rn, created_at, updated_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    """, referrals)

    # 4. Care Plans
    care_plans = [
        (
            "cp-arthur", "c-arthur", "Arthur Kowalski", 40.0, 160, 23.36,
            json.dumps([
                {"adl": "Bathing & Showering", "assistance": "Level 3 - Physical Weight Bearing / Shower Bench", "frequency": "Daily AM"},
                {"adl": "Dressing (Lower Body)", "assistance": "Level 3 - Compression Stockings & Shoes", "frequency": "Daily BID"},
                {"adl": "Mobility & Transfers", "assistance": "Level 3 - Gait Belt & Fall Precautions", "frequency": "Continuous"},
                {"adl": "Toileting & Continence", "assistance": "Level 2 - Peri-care & Barrier Cream for Sacral Stage 2", "frequency": "Daily TID"}
            ]),
            json.dumps([
                {"mot": "Eliquis Anticoagulant Sentinel", "schedule": "8 AM & 8 PM", "instructions": "Inspect for bruising or hematuria. Electric razor only."},
                {"mot": "Glucometer Check", "schedule": "AC Breakfast & Dinner", "instructions": "Target 90-140 mg/dL."},
                {"mot": "Orthostatic Blood Pressure", "schedule": "Pre-Transfer AM", "instructions": "Notify RN if SBP < 100 or HR > 110."}
            ]),
            "Patricia Nolan, RN, BSN",
            "Medical necessity justification established under Wis. Admin. Code § DHS 107.112. 160 units/wk personal care prevents institutional nursing home placement.",
            "2026-11-01", "Active", NOW
        ),
        (
            "cp-ellie", "c-ellie", "Eleanor Jenkins", 32.0, 128, 23.36,
            json.dumps([
                {"adl": "Bathing & Hygiene", "assistance": "Level 2 - Standby & Partial Physical", "frequency": "Daily AM"},
                {"adl": "Mobility & Ambulation", "assistance": "Level 2 - Rolling Walker Standby Guard", "frequency": "Continuous"}
            ]),
            json.dumps([
                {"mot": "Amlodipine BP Verification", "schedule": "Daily 9 AM", "instructions": "Log BP before shower."}
            ]),
            "Patricia Nolan, RN, BSN",
            "Established under Wis. Admin. Code § DHS 107.112. 128 units/wk approved by ForwardHealth PA #FH-2026-774190.",
            "2026-10-15", "Active", NOW
        )
    ]
    cur.executemany("""
        INSERT OR REPLACE INTO care_plans
        (id, client_id, client_name, weekly_hours, weekly_units, t1019_hourly_rate, adls_json,
         mots_json, supervising_rn, justification_narrative, effective_date, status, created_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    """, care_plans)

    # 5. PCST Screens
    pcst_screens = [
        (
            "pcst-arthur", "c-arthur", "Arthur Kowalski", "Patricia Nolan, RN", "2026-11-08",
            json.dumps({
                "bathing": 3, "dressing": 3, "toileting": 2, "mobility": 3, "transfer": 3, "eating": 1,
                "mot_eliquis": True, "mot_glucose": True, "hoyer_lift": False, "gait_belt": True,
                "skin_stage2": True, "justification": "High fall risk, Eliquis bleed precautions, Stage 2 sacrum"
            }),
            3, 3, 2, 3, 3, 1, 5.5, 40.0, 160, "Approved", "0x11133f9e441d8821990c", NOW
        ),
        (
            "pcst-ellie", "c-ellie", "Eleanor Jenkins", "Patricia Nolan, RN", "2026-10-14",
            json.dumps({
                "bathing": 2, "dressing": 2, "toileting": 1, "mobility": 2, "transfer": 2, "eating": 0,
                "mot_amlodipine": True, "justification": "Gait unsteadiness, fall risk"
            }),
            2, 2, 1, 2, 2, 0, 2.5, 32.0, 128, "Approved", "0x11133a88c2019b772e01", NOW
        )
    ]
    cur.executemany("""
        INSERT OR REPLACE INTO pcst_screens
        (id, client_id, client_name, screener_name, screen_date, answers_json, bathing_score,
         dressing_score, toileting_score, mobility_score, transfer_score, eating_score, mots_hours,
         total_weekly_hours, total_weekly_units, status, sha256_seal, created_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    """, pcst_screens)

    # 6. EVV Shifts
    evv_shifts = [
        (
            "shift-auth-01", "SH-2026-901", "c-arthur", "Arthur Kowalski", "staff-dana", "Dana Whitfield, PCW",
            "T1019", "2026-11-08T08:00:00Z", "2026-11-08T10:00:00Z", 120, 8,
            43.0528, -87.8920, 43.0529, -87.8921, 64.0, "IN_GEOFENCE", "COMPLETED",
            "RC00", "Morning shower assistance, Eliquis morning prompt, Stage 2 sacral skin barrier cream applied.",
            json.dumps(["Bathing", "Dressing", "Transfer", "Medication Prompt"]), "SYNCED", NOW
        ),
        (
            "shift-ellie-01", "SH-2026-902", "c-ellie", "Eleanor Jenkins", "staff-leon", "Leon Portis, PCW",
            "T1019", "2026-11-08T08:30:00Z", "2026-11-08T10:30:00Z", 120, 8,
            43.0760, -87.8810, 43.0761, -87.8811, 38.0, "IN_GEOFENCE", "COMPLETED",
            "RC00", "Morning hygiene and walker ambulation standby.",
            json.dumps(["Bathing", "Mobility", "Grooming"]), "SYNCED", NOW
        ),
        (
            "shift-auth-active", "SH-2026-903", "c-arthur", "Arthur Kowalski", "staff-dana", "Dana Whitfield, PCW",
            "T1019", "2026-11-08T17:00:00Z", None, 60, 4,
            43.0528, -87.8920, None, None, 58.0, "IN_GEOFENCE", "ACTIVE",
            None, "Evening meal preparation and evening medication prompt.",
            json.dumps(["Meal Prep", "Medication Prompt"]), "PENDING_CLOCKOUT", NOW
        )
    ]
    cur.executemany("""
        INSERT OR REPLACE INTO evv_shifts
        (id, shift_id, client_id, client_name, caregiver_id, caregiver_name, service_code,
         start_time, end_time, duration_minutes, units, clock_in_lat, clock_in_lng,
         clock_out_lat, clock_out_lng, distance_ft, geofence_status, status, reason_code,
         notes, adls_completed_json, sandata_sync_status, created_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    """, evv_shifts)

    # 7. Claims
    claims = [
        (
            "claim-auth-01", "CLM-2026-9941", "c-arthur", "Arthur Kowalski", "FWD-T19",
            "ForwardHealth Title XIX Personal Care", "T1019", "2026-10-31", 488, 5.84, 2856.00,
            "SUBMITTED", "PASSED", "[]",
            "ISA*00*          *00*          *ZZ*NURSERACHEL    *ZZ*WIMCD          *261108*1200*^*00501*000009941*0*T*:~GS*HC*NURSERACHEL*WIMCD*20261108*1200*1*X*005010X222A1~ST*837*0001*005010X222A1~BHT*0019*00*CLM20269941*20261108*1200*CH~NM1*41*2*NURSE RACHEL PERSONAL CARE*****XX*1928374650~PER*IC*BILLING DEPT*TE*4145550100~NM1*40*2*FORWARDHEALTH*****46*WIMCD~HL*1**20*1~NM1*85*2*NURSE RACHEL PERSONAL CARE*****XX*1928374650~N3*1000 N WATER ST STE 500~N4*MILWAUKEE*WI*53202~HL*2*1*22*0~SBR*P*18*******MC~NM1*IL*1*KOWALSKI*ARTHUR****MI*4490112940~N3*1842 N PROSPECT AVE APT 8B~N4*MILWAUKEE*WI*53202~DMG*D8*19380729*M~CLM*CLM20269941*2856.00***11::1*Y*A*Y*Y~HI*BK:M1990*BF:I4891*BF:E119*BF:L89152~LX*1~SV1*HC:T1019*2856.00*UN*488***1~DTP*472*D8*20261031~SE*28*0001~GE*1*1~IEA*1*000009941~",
            2856.00, "EFT-8849201", NOW
        ),
        (
            "claim-ellie-01", "CLM-2026-9942", "c-ellie", "Eleanor Jenkins", "FWD-T19",
            "ForwardHealth Title XIX Personal Care", "T1019", "2026-10-31", 512, 5.84, 2989.92,
            "PAID", "PASSED", "[]",
            "ISA*00*          *00*          *ZZ*NURSERACHEL    *ZZ*WIMCD          *261108*1200*^*00501*000009942*0*T*:~GS*HC*NURSERACHEL*WIMCD*20261108*1200*1*X*005010X222A1~ST*837*0002*005010X222A1~BHT*0019*00*CLM20269942*20261108*1200*CH~NM1*41*2*NURSE RACHEL PERSONAL CARE*****XX*1928374650~NM1*40*2*FORWARDHEALTH*****46*WIMCD~HL*1**20*1~NM1*85*2*NURSE RACHEL PERSONAL CARE*****XX*1928374650~N3*1000 N WATER ST STE 500~N4*MILWAUKEE*WI*53202~HL*2*1*22*0~SBR*P*18*******MC~NM1*IL*1*JENKINS*ELEANOR****MI*4490182731~N3*2910 E KENWOOD BLVD~N4*MILWAUKEE*WI*53211~DMG*D8*19430211*F~CLM*CLM20269942*2989.92***11::1*Y*A*Y*Y~HI*BK:I10*BF:M25561*BF:R2681~LX*1~SV1*HC:T1019*2989.92*UN*512***1~DTP*472*D8*20261031~SE*28*0002~GE*1*1~IEA*1*000009942~",
            2989.92, "EFT-8849202", NOW
        )
    ]
    cur.executemany("""
        INSERT OR REPLACE INTO claims
        (id, claim_number, client_id, client_name, payer_id, payer_name, service_code,
         service_date, units, rate, billed_amount, status, scrub_status, scrub_errors_json,
         edi_837p, paid_amount, check_number, created_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    """, claims)

    # 8. Vault Documents
    vault_docs = [
        ("ehr-f1", "c-arthur", "Arthur Kowalski", "ROI_Aurora_Sinai_Discharge_Arthur_Kowalski.pdf", "HIPAA ROI (Signed)", "E-Sign Received", "sha256:8a41f9210c441b89", 42100, "application/pdf", json.dumps({"pages": 1}), None, NOW),
        ("ehr-f2", "c-arthur", "Arthur Kowalski", "Aurora_Sinai_30Day_F2F_Encounter_Dr_Chen.pdf", "Medical Records", "Inbound Clinic eFax/ROI", "sha256:3c92b0994a12ec88", 128400, "application/pdf", json.dumps({"pages": 3}), None, NOW),
        ("ehr-f3", "c-arthur", "Arthur Kowalski", "WI_PCST_F11133_Arthur_Kowalski_160u.pdf", "PCST F-11133", "Nurse Rachel Auto-Fill", "sha256:7f12e4441d990c88", 1120000, "application/pdf", json.dumps({"pages": 11}), None, NOW),
        ("ehr-f4", "c-arthur", "Arthur Kowalski", "ForwardHealth_PARF_F11018_Arthur_Kowalski_40hr.pdf", "PA/RF F-11018", "TurboTax AI Maximizer", "sha256:9e88c1118b77a012", 2450000, "application/pdf", json.dumps({"pages": 2}), None, NOW),
        ("ehr-f5", "c-arthur", "Arthur Kowalski", "CMS_485_Plan_Of_Care_Arthur_Kowalski.pdf", "CMS-485 Plan of Care", "EHR+CRM Auto-Fill", "sha256:5b30a2772e4419aa", 21500, "application/pdf", json.dumps({"pages": 1}), None, NOW),
        ("ehr-e1", "c-ellie", "Eleanor Jenkins", "ForwardHealth_PA_Approved_Eleanor_Jenkins.pdf", "PA Approval Letter", "ForwardHealth 278/EDI", "sha256:1d44a9883c1182ba", 84500, "application/pdf", json.dumps({"pages": 2}), None, NOW),
        ("ehr-e2", "c-ellie", "Eleanor Jenkins", "CMS_485_Signed_Dr_Chen_Eleanor_Jenkins.pdf", "CMS-485 Signed", "MD Magic Link E-Sign", "sha256:6c01f2332a9941ff", 22100, "application/pdf", json.dumps({"pages": 1}), None, NOW),
        ("ehr-e3", "c-ellie", "Eleanor Jenkins", "WI_Client_Rights_EVV_Consent_Eleanor_Jenkins.pdf", "Client Rights F-11049", "Client Portal E-Sign", "sha256:4a19d0882109cc44", 619000, "application/pdf", json.dumps({"pages": 4}), None, NOW)
    ]
    cur.executemany("""
        INSERT OR REPLACE INTO vault_documents
        (id, client_id, client_name, name, doc_type, source, file_hash, file_size,
         mime_type, metadata_json, file_data_base64, created_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    """, vault_docs)

    # 9. ROI E-Sign Requests
    esign_reqs = [
        ("req-001", "c-arthur", "Arthur Kowalski", "Walter Kowalski", "walter.k@example.com", "(414) 555-0199",
         "DPOA-HC", "F-82009 HIPAA Release of Information", "COMPLETED", "tok_arthur_roi_8841",
         "2026-11-08T09:40:00Z", "<svg height='40' width='120'><path d='M10 25 Q 30 5 60 20 T 110 25' stroke='blue' fill='none'/></svg>", "192.168.1.104", NOW),
        ("req-002", "c-arthur", "Arthur Kowalski", "Dr. Robert Chen, MD", "dr.chen@aurora.org", "(414) 555-7020",
         "Physician", "CMS-485 Home Health Certification", "COMPLETED", "tok_chen_485_9941",
         "2026-11-08T10:15:00Z", "<svg height='40' width='120'><path d='M10 20 Q 40 10 70 30 T 115 15' stroke='blue' fill='none'/></svg>", "10.200.4.15", NOW),
        ("req-003", "c-robert", "Robert Thorne", "Eileen Thorne", "eileen.thorne@example.com", "(414) 555-0149",
         "Spouse", "F-82009 HIPAA Release of Information", "PENDING", "tok_robert_roi_1190",
         None, None, None, NOW)
    ]
    cur.executemany("""
        INSERT OR REPLACE INTO roi_esign_requests
        (id, client_id, client_name, recipient_name, recipient_email, recipient_phone,
         role, form_type, status, token, signed_at, signature_svg, ip_address, created_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    """, esign_reqs)

    # 10. Staff Roster & Background Clearances
    staff = [
        ("staff-patricia", "Patricia Nolan, RN, BSN", "Supervising Registered Nurse", "p.nolan@nurserachel.com", "(414) 555-0101", 1, "CLEARED", "CURRENT", 142, "Active", NOW),
        ("staff-dana", "Dana Whitfield, PCW", "Certified Personal Care Worker", "d.whitfield@nurserachel.com", "(414) 555-0148", 1, "CLEARED", "CURRENT", 4, "Active", NOW),
        ("staff-leon", "Leon Portis, PCW", "Certified Personal Care Worker", "l.portis@nurserachel.com", "(414) 555-0177", 1, "CLEARED", "CURRENT", 5, "Active", NOW),
        ("staff-marcus", "Marcus Vance", "Agency Administrator & QA Officer", "m.vance@nurserachel.com", "(414) 555-0100", 1, "CLEARED", "CURRENT", 0, "Active", NOW)
    ]
    cur.executemany("""
        INSERT OR REPLACE INTO staff_roster
        (id, name, role, email, phone, training_40h_completed, tb_test_status,
         cpr_first_aid_status, assigned_clients_count, status, created_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    """, staff)

    clearances = [
        ("bg-patricia", "staff-patricia", "Patricia Nolan, RN, BSN", "Supervising Registered Nurse", "2026-01-10", "CLEARED", "CLEARED", "CLEARED", "CLEARED", "CLEARED", "2026-01-12", "Wis. Stat. § 50.065 annual clearance passed with zero findings.", NOW),
        ("bg-dana", "staff-dana", "Dana Whitfield, PCW", "Personal Care Worker", "2026-02-15", "CLEARED", "CLEARED", "CLEARED", "CLEARED", "CLEARED", "2026-02-16", "DOJ criminal check + Caregiver Registry cleared.", NOW),
        ("bg-leon", "staff-leon", "Leon Portis, PCW", "Personal Care Worker", "2026-03-01", "CLEARED", "CLEARED", "CLEARED", "CLEARED", "CLEARED", "2026-03-03", "DOJ criminal check + Caregiver Registry cleared.", NOW)
    ]
    cur.executemany("""
        INSERT OR REPLACE INTO background_clearances
        (id, staff_id, name, role, bid_date, doj_status, oig_status, sam_status,
         caregiver_registry_status, overall_status, cleared_date, notes, created_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    """, clearances)

    # 11. Contacts
    contacts = [
        ("cont-001", "Dr. Robert Chen, MD", "Physician", "PCP & Internal Medicine", "Aurora Health Care", "(414) 555-7020", "(414) 555-7021", "dr.chen@aurora.org", "3003 W Good Hope Rd, Milwaukee, WI", "PCP for Arthur Kowalski & Eleanor Jenkins. Signed ACA §6407 F2F.", NOW),
        ("cont-002", "Sarah Lindemann, BSW", "Payer", "Care Manager", "My Choice Wisconsin", "(414) 287-7600", "(414) 287-7601", "s.lindemann@mychoicewi.org", "10201 W Innovation Dr, Milwaukee, WI", "Family Care care management contact for Milwaukee county.", NOW),
        ("cont-003", "ForwardHealth EDI Helpdesk", "Payer", "Clearinghouse Support", "Wisconsin DHS", "(866) 908-1363", "(608) 221-4746", "wicare@forwardhealth.wi.gov", "1 W Wilson St, Madison, WI", "Title XIX EDI 837P / 835 claims clearinghouse.", NOW),
        ("cont-004", "Wisconsin DQA Southeastern Regional Office", "Regulatory", "State Surveyor", "WI DHS Division of Quality Assurance", "(414) 227-4000", "(414) 227-4001", "dhsdqamilwaukee@dhs.wisconsin.gov", "819 N 6th St, Milwaukee, WI", "Wis. Admin. Code § DHS 105.17 licensing and survey agency.", NOW)
    ]
    cur.executemany("""
        INSERT OR REPLACE INTO contacts
        (id, name, category, role, organization, phone, fax, email, address, notes, created_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    """, contacts)

    # 12. Communications
    comms = [
        ("comm-001", "fax", "OUTBOUND", "c-arthur", "Arthur Kowalski", "Nurse Rachel Medical Records", "Dr. Robert Chen, MD (414-555-7021)", "CMS-485 Plan of Care Signature Request", "Please review and sign enclosed CMS-485 certification for Arthur Kowalski.", json.dumps({"pages": 2, "transmission": "SUCCESS"}), "DELIVERED", NOW),
        ("comm-002", "sms", "OUTBOUND", "c-arthur", "Arthur Kowalski", "Nurse Rachel Care Team", "(414) 555-0184", "Visit Reminder", "Good morning Arthur! Your PCW Dana Whitfield is scheduled to arrive at 8:00 AM.", json.dumps({"sid": "SM88410291"}), "DELIVERED", NOW),
        ("comm-003", "messaging", "INTERNAL", "c-arthur", "Arthur Kowalski", "Patricia Nolan, RN", "Dana Whitfield, PCW", "Arthur Eliquis Protocol Confirmation", "Hi Dana, please ensure you check Arthur's morning vitals and report any bruising.", json.dumps({"thread": "th-arthur-care"}), "DELIVERED", NOW)
    ]
    cur.executemany("""
        INSERT OR REPLACE INTO communications
        (id, channel, direction, client_id, client_name, sender, recipient, subject, body, metadata_json, status, created_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    """, comms)

    # 13. Governance Audit Binder
    audits = [
        ("gov-001", "DQA_ANNUAL_SURVEY", "Wis. Admin. Code § DHS 105.17 Annual Survey Binder", "Wis. Admin. Code § DHS 105.17 & § DHS 107.112",
         "COMPLIANT", 100.0,
         json.dumps([
             {"standard": "§ DHS 105.17(2)(b) 60-Day RN Supervisory Visits", "status": "PASSED", "compliance": "100%", "detail": "All 142 clients have documented in-home supervisory visits within 60 days."},
             {"standard": "§ DHS 105.17(3) Caregiver Criminal Background Clearances", "status": "PASSED", "compliance": "100%", "detail": "All 28 direct care workers cleared via DOJ BID F-00180 and OIG/SAM sweeps."},
             {"standard": "§ DHS 107.112 Inpatient Hold / Billing Quarantine", "status": "PASSED", "compliance": "100%", "detail": "Zero overlapping T1019 claims during hospital stays."},
             {"standard": "42 U.S.C. § 1396b(l) Sandata EVV Compliance", "status": "PASSED", "compliance": "99.4%", "detail": "All shifts verified within geofence or validated with CMS reason codes."}
         ]),
         "0xdqa10517f8841209cc441b89", NOW)
    ]
    cur.executemany("""
        INSERT OR REPLACE INTO governance_audits
        (id, audit_type, title, statutory_citation, status, score, findings_json, packet_hash, generated_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    """, audits)

    # 14. Audit Log
    logs = [
        ("log-001", NOW, "Marcus Vance (Admin)", "SYSTEM_INITIALIZE", "SYSTEM", "NURSE_RACHEL_OS", json.dumps({"status": "SUCCESS", "version": "4.2.0"}), "127.0.0.1"),
        ("log-002", NOW, "Patricia Nolan, RN", "PCST_SUBMITTED", "PCST", "pcst-arthur", json.dumps({"weeklyHours": 40.0, "units": 160}), "127.0.0.1"),
        ("log-003", NOW, "Dana Whitfield, PCW", "EVV_CLOCK_IN", "SHIFT", "shift-auth-01", json.dumps({"distance_ft": 64.0, "geofence": "MATCH"}), "127.0.0.1")
    ]
    cur.executemany("""
        INSERT OR REPLACE INTO audit_logs
        (id, timestamp, actor, action, resource_type, resource_id, details_json, ip_address)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    """, logs)

    seed_clinical_notes(conn, commit=False)

    conn.commit()


DEMO_EMAIL_NOTICE = "[DEMO DATA — mock email seeded for UI evaluation. Not sent, not delivered, no real PHI.]"

def seed_demo_emails(conn: sqlite3.Connection, commit: bool = True):
    """Idempotently seed clearly-labeled demo emails covering every folder.

    Top-up (like seed_clinical_notes) so an already-populated production DB
    picks these up on startup. Fixed ids + INSERT OR IGNORE: reruns never
    duplicate and never reset a user's read/starred toggles. Status is
    DEMO (never DELIVERED); metadata flags demo/mock; subjects carry a
    [DEMO] prefix and bodies carry DEMO_EMAIL_NOTICE. Addresses use
    .example/.local so nothing looks like a real mailbox.
    Folder coverage: inbound->Inbox, outbound->Sent, is_read=0->Unread,
    is_starred=1->Starred, client_name->PHI-linked, MCO/Medicaid/care
    manager/ForwardHealth keywords->MCO/Payers, Dr./MD/physician/F2F/485
    keywords->Physicians (matching EmailCenterView filters).
    """
    cur = conn.cursor()
    cols = {r[1] for r in cur.execute("PRAGMA table_info(communications)").fetchall()}
    if not cols:
        return
    for col in ("is_starred", "is_read"):
        if col not in cols:
            cur.execute(f"ALTER TABLE communications ADD COLUMN {col} INTEGER DEFAULT 0")
    now = datetime.datetime.now(datetime.timezone.utc)
    def ts(hours_ago):
        return (now - datetime.timedelta(hours=hours_ago)).isoformat()
    agency = "Agency Clinical Ops <ops@agencyos.local>"
    # id, direction, client_id, client_name, sender, recipient, subject, body, is_read, is_starred, hours_ago
    rows = [
        ("demo-email-01", "INBOUND", "c-arthur", "Arthur Kowalski",
         "Sarah Lindemann, MCO Care Manager <s.lindemann@mychoicewi.example>", agency,
         "[DEMO] MCO care coordination: Arthur Kowalski service authorization renewal",
         "Hello team,\n\nThis is a mock MCO care manager thread. Arthur's Family Care service authorization renews next month; please send the updated plan of care and EVV utilization summary for review.\n\nThanks, Sarah (demo)", 0, 1, 2),
        ("demo-email-02", "INBOUND", "c-ellie", "Eleanor Jenkins",
         "Dr. Sarah Chen, MD <s.chen@clinic.example>", agency,
         "[DEMO] Physician F2F encounter note received — Eleanor Jenkins",
         "Hello,\n\nMock physician reply: the face-to-face encounter note for Eleanor Jenkins is signed and attached to the chart (demo attachment placeholder). Please proceed with the CMS-485.\n\nDr. Chen (demo)", 0, 1, 5),
        ("demo-email-03", "INBOUND", "c-maria", "Maria Delgado",
         "ForwardHealth Provider Services <provider@forwardhealth.example>", agency,
         "[DEMO] ForwardHealth PA status update — Maria Delgado (mock)",
         "Mock payer notice: prior authorization for Maria Delgado personal care units is pending clinical review. No action taken; demo data only.", 0, 0, 9),
        ("demo-email-04", "INBOUND", "c-robert", "Robert Thorne",
         "David Vance, RN — Inclusa MCO <d.vance@inclusa.example>", agency,
         "[DEMO] Inclusa MCO: Robert Thorne member-centered plan review",
         "Hi,\n\nMock MCO thread scheduling Robert Thorne's member-centered plan review. Please confirm RN availability this week.\n\nDavid (demo)", 1, 0, 26),
        ("demo-email-05", "INBOUND", None, None,
         "WI DHS Provider Updates <updates@dhs.example>", agency,
         "[DEMO] DHS 105.17 survey readiness bulletin (mock)",
         "Mock bulletin: reminder of DHS 105.17 documentation expectations for personal care agencies, including 60-day RN supervisory visits. Demo content, not a real DHS notice.", 0, 0, 30),
        ("demo-email-06", "INBOUND", "c-arthur", "Arthur Kowalski",
         "Dr. Robert Chen, MD <r.chen@clinic.example>", agency,
         "[DEMO] Re: CMS-485 signature — Arthur Kowalski",
         "Mock physician reply: CMS-485 reviewed; signature pending one clarification on weekly units. Please call the clinic (demo).", 1, 1, 50),
        ("demo-email-07", "INBOUND", "c-maria", "Maria Delgado",
         "Maria Delgado family contact <family@delgado.example>", agency,
         "[DEMO] Family update request — Maria Delgado weekend visits",
         "Hello,\n\nMock family thread asking to confirm Maria's weekend personal care visit times. Demo data only.", 0, 0, 74),
        ("demo-email-08", "INBOUND", None, None,
         "Sandata EVV Support <evv@sandata.example>", agency,
         "[DEMO] EVV visit maintenance exceptions summary (mock)",
         "Mock vendor summary: 3 EVV exceptions need reason codes before the billing batch. Demo data only.", 1, 0, 98),
        ("demo-email-09", "OUTBOUND", "c-arthur", "Arthur Kowalski",
         agency, "Sarah Lindemann, MCO Care Manager <s.lindemann@mychoicewi.example>",
         "[DEMO] Care coordination update — Arthur Kowalski (Medicaid personal care)",
         "Hello Sarah,\n\nMock outbound MCO update: plan of care and EVV summary for Arthur Kowalski are ready for your review.\n\nAgency Clinical Ops (demo — not sent)", 1, 1, 3),
        ("demo-email-10", "OUTBOUND", "c-ellie", "Eleanor Jenkins",
         agency, "Dr. Sarah Chen, MD <s.chen@clinic.example>",
         "[DEMO] Follow-up: signed physician F2F & personal care orders — Eleanor Jenkins",
         "Hello Dr. Chen,\n\nMock outbound physician follow-up on F2F documentation and CMS-485 signature for Eleanor Jenkins.\n\nAgency Clinical Ops (demo — not sent)", 1, 0, 12),
        ("demo-email-11", "OUTBOUND", "c-robert", "Robert Thorne",
         agency, "ForwardHealth PA Unit <pa@forwardhealth.example>",
         "[DEMO] ForwardHealth PA renewal packet — Robert Thorne (F-11133 + CMS-485)",
         "Mock outbound payer packet summary for Robert Thorne: PCST F-11133 and CMS-485 enclosed in chart (demo). Not submitted.", 1, 1, 28),
        ("demo-email-12", "OUTBOUND", "c-maria", "Maria Delgado",
         agency, "Dr. Gomez, MD <gomez@clinic.example>",
         "[DEMO] 60-day recertification & CMS-485 renewal — Maria Delgado",
         "Hello Dr. Gomez,\n\nMock outbound recertification notice for Maria Delgado; RN supervisory visit scheduled.\n\nAgency Clinical Ops (demo — not sent)", 0, 0, 52),
        ("demo-email-13", "OUTBOUND", None, None,
         agency, "All PCW Staff <staff@agencyos.local>",
         "[DEMO] Staff reminder: EVV clock-in and visit notes",
         "Mock internal reminder: verify GPS clock-in and complete visit notes before end of shift. Demo data only.", 1, 0, 76),
        ("demo-email-14", "OUTBOUND", "c-ellie", "Eleanor Jenkins",
         agency, "Inclusa MCO Claims <ltcclaims@inclusa.example>",
         "[DEMO] MCO claims inquiry — Eleanor Jenkins T1019 units (mock)",
         "Mock outbound MCO claims inquiry for Eleanor Jenkins personal care units. Demo — not sent.", 0, 0, 100),
        ("demo-email-15", "OUTBOUND", "c-arthur", "Arthur Kowalski",
         agency, "Arthur Kowalski family contact <family@kowalski.example>",
         "[DEMO] Visit schedule confirmation — Arthur Kowalski",
         "Mock outbound family confirmation of Arthur's visit schedule this week. Demo data only.", 1, 0, 124),
        ("demo-email-16", "INBOUND", "c-robert", "Robert Thorne",
         "IRIS Consultant Agency <consultant@iris.example>", agency,
         "[DEMO] IRIS participant budget update — Robert Thorne (mock)",
         "Mock IRIS thread: Robert Thorne's participant budget was updated; please align authorized personal care hours. Demo data only.", 1, 1, 148),
    ]
    meta = json.dumps({"demo": True, "mock": True, "delivery": "not_sent_demo", "seed": "seed_demo_emails"})
    cur.executemany(
        """
        INSERT OR IGNORE INTO communications
        (id, channel, direction, client_id, client_name, sender, recipient,
         subject, body, metadata_json, status, created_at, is_read, is_starred)
        VALUES (?, 'email', ?, ?, ?, ?, ?, ?, ?, ?, 'DEMO', ?, ?, ?)
        """,
        [
            (r[0], r[1], r[2], r[3], r[4], r[5], r[6],
             r[7] + "\n\n" + DEMO_EMAIL_NOTICE, meta, ts(r[10]), r[8], r[9])
            for r in rows
        ],
    )
    if commit:
        conn.commit()


def seed_clinical_notes(conn: sqlite3.Connection, commit: bool = True):
    """Seed clinical_notes independently of seed_default_data, so an
    already-populated database (clients table non-empty) can still pick up
    this table the first time it's introduced -- idempotent top-up, not a
    full reseed. Includes a genuine near-duplicate pair (same PCW, two
    different clients, three days apart) so the Similarity Report module has
    a real finding to surface, not a fabricated one."""
    cur = conn.cursor()
    notes = [
        ("note-001", "c-arthur", "Arthur Kowalski", "SOAP", "Dana Whitfield, PCW", "pcw",
         "Client reports mild stiffness in both knees this morning, no acute pain. Denies dizziness or chest discomfort.",
         "Ambulated 40 feet with rolling walker, steady gait. BP 132/78 mmHg, HR 74 bpm. Sacral Stage 2 dressing clean, dry, intact.",
         "Client remains medically stable on current 40 hr/wk personal care plan. Osteoarthritis symptoms consistent with baseline.",
         "Continue current ADL assistance and wound care protocol. Reassess at next 60-day RN supervisory visit.",
         "2026-10-28", NOW),
        ("note-002", "c-ellie", "Eleanor Jenkins", "SOAP", "Dana Whitfield, PCW", "pcw",
         "Client reports mild stiffness in both knees this morning, no acute pain. Denies dizziness or chest discomfort.",
         "Ambulated 40 feet with rolling walker, steady gait. BP 132/78 mmHg, HR 74 bpm. Sacral Stage 2 dressing clean, dry, intact.",
         "Client remains medically stable on current personal care plan. Osteoarthritis symptoms consistent with baseline.",
         "Continue current ADL assistance and wound care protocol. Reassess at next 60-day RN supervisory visit.",
         "2026-10-31", NOW),
        ("note-003", "c-robert", "Robert Thorne", "SOAP", "Patricia Nolan, RN, BSN", "rn",
         "Client reports improved appetite this week and better sleep since medication adjustment. No new complaints.",
         "Alert and oriented x4. Lung sounds clear bilaterally. No peripheral edema noted. Gait steady with cane.",
         "Stable chronic disease management; no acute findings during this 60-day supervisory visit.",
         "Continue current plan of care. Next supervisory visit due within 60 days per DHS 105.17(2)(b).",
         "2026-11-02", NOW),
        ("note-004", "c-maria", "Maria Delgado", "SOAP", "Dana Whitfield, PCW", "pcw",
         "Client was alert and conversational, expressed excitement about an upcoming family visit this weekend.",
         "Assisted with shower and dressing, required standby support for balance only. Breakfast fully consumed.",
         "No clinical concerns identified during this visit; client engagement and mood notably positive.",
         "Continue routine ADL support. No changes to care plan indicated at this time.",
         "2026-11-05", NOW),
        ("note-005", "c-sam", "Samuel Boateng", "SOAP", "Patricia Nolan, RN, BSN", "rn",
         "Client reports intermittent chest tightness after physical therapy sessions, denies radiation to arm or jaw.",
         "BP 148/92 mmHg (elevated from baseline), HR 88 bpm. Cardiology follow-up records received and reviewed.",
         "Possible exertional symptom; blood pressure above target range warrants physician notification.",
         "Notified Dr. Patel's office; awaiting guidance. Will recheck vitals at next visit and escalate if unresolved.",
         "2026-11-06", NOW),
    ]
    cur.executemany("""
        INSERT OR REPLACE INTO clinical_notes
        (id, client_id, client_name, note_type, author_name, author_role,
         subjective, objective, assessment, plan, visit_date, created_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    """, notes)

    conn.commit()
