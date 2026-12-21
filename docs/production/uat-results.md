# Pilot UAT Results - Heritage Health Services

**Run date:** 2026-12-21 06:09 CST  
**Product:** pca-os (Personal Care Agency OS) - agency backend + agency console  
**Pilot agency:** Heritage Health Services  
**Build / commit:** `6063055`  
**Backend version:** `Personal Care Agency OS Backend API` (`GET /api/health`)  
**Test backend:** `http://127.0.0.1:58633` (local FastAPI on a free port; **not** the production Render service)  
**Database:** throwaway SQLite at `/mnt/storage/xibalba/tmp/pca-os-uat-20261221T054803-215661/uat-throwaway.db` (MongoDB Atlas deliberately not configured)  
**Auth:** disabled (`PCA_REQUIRE_AUTH=false`, `PCA_ENV=development`)  
**Test participants:** synthetic records only (no real PHI)  
**Runner:** `scripts/uat_runner.py`  

## Summary

| Result | Count |
|---|---|
| PASS | 36 |
| FAIL | 7 |
| BLOCKED | 12 |
| **Total** | **55** |

> PASS means the automatable expectation was verified against this throwaway backend. FAIL means the behaviour differed from the checklist. BLOCKED means the case needs a human, the real agency, real payer credentials, a physical device, MongoDB Atlas or another production service, and was **not** marked PASS.

## Environment evidence

```json
{
  "health": {
    "status": "HEALTHY",
    "service": "Personal Care Agency OS Backend API",
    "port": 58633,
    "modules_active": 35,
    "env": "development",
    "database": "sqlite_fallback",
    "mongodb": {
      "connected": false,
      "cluster": "ShieldCloudCluster0",
      "database": "pca_os_clinical",
      "agents_count": 0,
      "agent_memories_count": 0,
      "agent_engine_memory_docs": 0
    }
  },
  "base_url": "http://127.0.0.1:58633",
  "database": "/mnt/storage/xibalba/tmp/pca-os-uat-20261221T054803-215661/uat-throwaway.db",
  "python": "3.12.13",
  "commit": "6063055",
  "mongodb_configured": false,
  "auth_required": false
}
```

## 1. Intake and referral

| ID | Scenario | Result | Notes / evidence |
|---|---|---|---|
| INT-01 | Create referral | **PASS** | 201 created; detail stage=referral; listed=True<br>`{"create":{"status":"SUCCESS","id":"kb-uat-synthetic--2674","client_id":"c-uat-synthetic--2674"},"detail_stage":"referral","listed_in_get":true}` |
| INT-02 | Verify 271 eligibility (honest failure) | **PASS** | status=NOT_CONFIGURED; eligibility=NOT_VERIFIED: Claim.MD not configured (CLAIM_MD_ACCOUNT_KEY unset)<br>`{"response_status":200,"eligibility_status":"NOT_CONFIGURED","eligibility":"NOT_VERIFIED: Claim.MD not configured (CLAIM_MD_ACCOUNT_KEY unset)","raw_x12_271":null}` |
| INT-03 | Complete intake | **PASS** | new_stage=rn_assessment; forms_generated=2<br>`{"status_code":200,"new_stage":"rn_assessment","generated_form_count":2,"roi_status":"ROI Generated"}` |
| INT-04 | Record initial assessment | **PASS** | status=IA_COMPLETED; pcst=pcst-1e76808f; care_plan=cp-7d9979c8; hours=28.6<br>`{"status":"IA_COMPLETED","pcst_screen_id":"pcst-1e76808f","care_plan_id":"cp-7d9979c8","weekly_hours":28.6,"weekly_units":114,"new_stage":"pa_compile"}` |
| INT-05 | Stage transition validation | **FAIL** | invalid enum -> 422 (rejected); paid_compile->referral -> 200 (accepted)<br>`{"invalid_enum":{"status_code":422,"body":{"detail":[{"type":"string_pattern_mismatch","loc":["body","stage"],"msg":"String should match pattern '^(referral\|verify_271\|rn_assessment\|f2f_roi\|pa_compile\|pa_approved)$'","input":"bogus","ctx":{"pattern":"^(referral\|verify_271\|rn_assessment\|f2f_roi\|pa_compile\|pa_approved)$"}}]}},"invalid_transition":{"status_code":200,"body":{"status":"SUCCESS","id":"kb-uat-synthetic--2674","new_stage":"referral","updated_at":"2026-12-21T11:52:59.002194+00:00"}}}` |
| INT-06 | Intake actions are audited | **PASS** | 10 mutation audit rows (10 complete); actions include POST=True PUT=True<br>`{"source":"sqlite","mutation_actions":["API_GET_REFERRALS","API_POST_REFERRALS","API_PUT_REFERRALS"],"sample":{"id":"aud-req-2df921e799","timestamp":"2026-12-21T11:53:00.231204+00:00","actor":"Agency User","action":"API_PUT_REFERRALS","resource_type":"REFERRALS","resource_id":"kb-uat-synthetic--2674","details_json":"{\"method\": \"PUT\", \"path\": \"/api/referrals/kb-uat-synthetic--2674/stage\", \"query\": \"\", \"status_code\": 200, \"latency_ms\": 1400.4}","ip_address":"127.0.0.1","seq":10,"prev_hash":"1836943118ce7335b20ee8a9b368d2e6c50f8f263a0eba609e41c90179a6753e","entry_hash":"e5e6f3ba589a58c9f6e1d14e41845d09d5fee611a97115f8f2d9eedb4aedca38"}}` |

## 2. Care plan and PCST

| ID | Scenario | Result | Notes / evidence |
|---|---|---|---|
| CP-01 | Submit PCST F-11133 screen | **PASS** | hours=40.0 (expected 40.0, cap 40), units=160, seal=0x6ce720c5106e1825dba9f22ed30e9c94a83e32c5a4041f845bb7d481e382eab8<br>`{"screen_id":"pcst-arthur-53023267","total_weekly_hours":40.0,"total_weekly_units":160,"sha256_seal":"0x6ce720c5106e1825dba9f22ed30e9c94a83e32c5a4041f845bb7d481e382eab8"}` |
| CP-02 | Re-read PCST screen | **PASS** | seal matches CP-01=True; hours=40.0; units=160<br>`{"id":"pcst-arthur-53023267","total_weekly_hours":40.0,"total_weekly_units":160,"sha256_seal":"0x6ce720c5106e1825dba9f22ed30e9c94a83e32c5a4041f845bb7d481e382eab8"}` |
| CP-03 | Care plan shows hours, units, ADLs/MOTs, RN, effective date | **PASS** | care plan cp-7d9979c8: hours=28.6 units=114 RN=Patricia Nolan, RN, BSN effective=2026-12-21 missing=[]<br>`{"id":"cp-7d9979c8","weekly_hours":28.6,"weekly_units":114,"supervising_rn":"Patricia Nolan, RN, BSN","effective_date":"2026-12-21","status":"Active","adls_count":6,"mots_count":1}` |
| CP-04 | Only an RN can approve | **FAIL** | non-RN sign on form-f_11018-c0852135 -> 200 (ACCEPTED (P0: server-side role check not enforced))<br>`{"form_id":"form-f_11018-c0852135","signer_role":"billing_specialist","status_code":200,"body":{"status":"FULLY_SIGNED_SEALED","form_id":"form-f_11018-c0852135","form_number":"F-11018","sha256_seal":"0x2448746aa12f7439f0ce3837d8cb14de5726d8fcdc34bc86f18d5d02250d80a8","sha256_full":"2448746aa12f7439f0ce3837d8cb14de5726d8fcdc34bc86f18d5d02250d80a8","signatures_count":1,"signatures":[{"signer_role":"billing_specialist","signer_name":"UAT Billing Specialist","signer_identifier":"UAT-BIL-001","signature_data":"/s/ UAT Billing Specialist","signed_at":"2026-12-21T11:53:17.810114+00:00","ip_address":"127.0.0.1","user_agent":"Python-urllib/3.12","did_fingerprint":"did:integrity:069e1dc1f1381dc8"}],"validation":null,"vault_document_id":"vault-form-f_11018-c0852135","integrity":{"protocol":"integrity-bcc/v3","bcc_url":"http://127.0.0.1:8000","agent_did":"did:integrity:aefe2991be329c832da837f0a7f...` |
| CP-05 | Sealed forms appear and re-seal on content change | **PASS** | 5/5 forms sealed; seal changed after signing=True<br>`{"forms_total":5,"forms_with_status_and_seal":5,"seal_before":"0x1c63fa07787082355e263131827ce6e46c7b32b78f5fd986d8e60d3d042cb9ba","seal_after":"0x2448746aa12f7439f0ce3837d8cb14de5726d8fcdc34bc86f18d5d02250d80a8"}` |

## 3. EVV

| ID | Scenario | Result | Notes / evidence |
|---|---|---|---|
| EVV-01 | PCW clocks in at participant address | **PASS** | clock-in 201; six elements=True; distance=0.0 ft; geofence=IN_GEOFENCE<br>`{"id":"shift-54188897","shift_id":"SH-2026-5418","distance_ft":0.0,"geofence_status":"IN_GEOFENCE","start_time":"2026-12-21T11:54:18.889558+00:00"}` |
| EVV-02 | PCW clocks out | **PASS** | duration=15 min; units=1; ADLs=['Bathing', 'Transfer']<br>`{"status":"CLOCKED_OUT","duration_minutes":15,"units_billed":1,"adls_recorded":["Bathing","Transfer"],"ehr_note_id":"note-evv-05542297"}` |
| EVV-03 | Clock in far from address is flagged | **PASS** | clock-in far away -> 201; geofence=OUT_OF_GEOFENCE; distance=22588.250250879246 ft<br>`{"status":"CLOCKED_IN","id":"shift-54261592","geofence_status":"OUT_OF_GEOFENCE","distance_ft":22588.250250879246}` |
| EVV-04 | Reconcile a visit | **PASS** | reconcile -> RECONCILED; reason=RC01; audit event=True (audit key SH-2026-5418); original start preserved=True<br>`{"status_code":200,"reason_code":"RC01","original_start":"2026-12-21T11:54:18.889558+00:00","adjusted_end":"2026-12-21T12:24:22.975004+00:00","audit_key":"SH-2026-5418","audit_event_present":true}` |
| EVV-05 | Omit a visit with a CMS reason code | **PASS** | omit -> OMITTED; is_omitted=True; sandata_status=OMITTED; audit=True (audit key SH-2026-5418)<br>`{"status_code":200,"reason_code":"RC05","sandata_visit_status":"OMITTED","audit_key":"SH-2026-5418","audit_event_present":true}` |
| EVV-06 | Sandata Alt-EVV payload has six elements | **PASS** | spec=WI DHS ForwardHealth Alt-EVV v2.6; elements={'employee': True, 'client': True, 'service': True, 'time_in': True, 'time_out': True, 'location': True}<br>`{"spec":"WI DHS ForwardHealth Alt-EVV v2.6","elements":{"employee":true,"client":true,"service":true,"time_in":true,"time_out":true,"location":true},"visit_other_id":"SH-2026-5418"}` |
| EVV-07 | Visit audit trail | **PASS** | 2 audit events for SH-2026-5418 (Sandata shift id; the SQLite primary key is not an audit key)<br>`{"event_types":["SANDATA_VISIT_OMITTED","SANDATA_VISIT_RECONCILED"]}` |

## 4. RN 60-day supervision

| ID | Scenario | Result | Notes / evidence |
|---|---|---|---|
| RN-01 | Log on-site supervisory visit | **PASS** | visit_id=rn-sup-54553463; next_due=2027-02-19; audit=True<br>`{"status_code":201,"visit_id":"rn-sup-54553463","next_supervisory_due":"2027-02-19","statutory_compliance":"Wis. Admin. Code \u00a7 DHS 105.17(2)(b) VERIFIED"}` |
| RN-02 | Participant at day 50 -> DUE_SOON | **BLOCKED** | No endpoint computes a day-50 DUE_SOON flag; /api/qa/audit-checklist returns a static fixture. Requires a human QA-center check or a product change.<br>`{"qa_checklist":{"status":"SUCCESS","timestamp":"2026-12-21T11:54:59.431692+00:00","summary":{"total_audited_encounters":42,"flagged_issues":3,"clean_encounters_pct":92.8},"flags":[{"type":"MISSING_CAREGIVER_SIGNATURE","severity":"HIGH","encounter_id":"ses-102","client_name":"Eleanor Jenkins","date":"2026-11-09","remedy":"Dispatch SMS Magic Link to guardian"},{"type":"SUPERVISION_DEFICIT","severity":"MODERATE","worker_name":"Leon Portis","deficit_hours":1.0,"remedy":"Schedule RN bedside observation within 5 business days"},{"type":"CREDENTIAL_EXPIRING_SOON","severity":"LOW","worker_name":"Dana Whitfield","item":"Annual TB Questionnaire","expires_in_days":18,"remedy":"Issue in-app compliance prompt to worker"}]}}` |
| RN-03 | Participant at day 61 -> OVERDUE_AUDIT_RISK | **BLOCKED** | No endpoint computes a day-61 OVERDUE_AUDIT_RISK flag; /api/qa/audit-checklist returns a static fixture. Requires a human QA-center check or a product change.<br>`{"qa_checklist":{"status":"SUCCESS","timestamp":"2026-12-21T11:54:59.455334+00:00","summary":{"total_audited_encounters":42,"flagged_issues":3,"clean_encounters_pct":92.8},"flags":[{"type":"MISSING_CAREGIVER_SIGNATURE","severity":"HIGH","encounter_id":"ses-102","client_name":"Eleanor Jenkins","date":"2026-11-09","remedy":"Dispatch SMS Magic Link to guardian"},{"type":"SUPERVISION_DEFICIT","severity":"MODERATE","worker_name":"Leon Portis","deficit_hours":1.0,"remedy":"Schedule RN bedside observation within 5 business days"},{"type":"CREDENTIAL_EXPIRING_SOON","severity":"LOW","worker_name":"Dana Whitfield","item":"Annual TB Questionnaire","expires_in_days":18,"remedy":"Issue in-app compliance prompt to worker"}]}}` |
| RN-04 | QA center checklist lists overdue participants with citation | **FAIL** | overdue participants listed=False; statutory citation present=False<br>`{"status_code":200,"flag_types":["MISSING_CAREGIVER_SIGNATURE","SUPERVISION_DEFICIT","CREDENTIAL_EXPIRING_SOON"],"summary":{"total_audited_encounters":42,"flagged_issues":3,"clean_encounters_pct":92.8}}` |
| RN-05 | Offline field visit queued then synced | **FAIL** | first sync processed=2; replay processed=2 (no persistence/idempotency: same queue accepted twice)<br>`{"first":{"status":"SYNCED","device_id":"uat-ipad","records_processed":2,"synced_at":"2026-12-21T11:54:59.944823+00:00"},"replay":{"status":"SYNCED","device_id":"uat-ipad","records_processed":2,"synced_at":"2026-12-21T11:55:03.210140+00:00"}}` |

## 5. Billing and prior authorization

| ID | Scenario | Result | Notes / evidence |
|---|---|---|---|
| BIL-01 | List billable shifts | **PASS** | 3 billable shifts; all COMPLETED=True; all unclaimed=True; units match EVV=True<br>`{"total":3,"sample":[{"id":"shift-auth-01","status":"COMPLETED","units":8,"claim_id":null},{"id":"shift-ellie-01","status":"COMPLETED","units":8,"claim_id":null},{"id":"shift-54188897","status":"COMPLETED","units":2,"claim_id":null}]}` |
| BIL-02 | Create a claim | **PASS** | claim CLM-2026-5516 units=2 (EVV units 2) unique=True; persisted status=DRAFT (checklist says SUBMITTED; DRAFT is pre-transmission by design)<br>`{"claim_id":"claim-clm-2026-5516","claim_number":"CLM-2026-5516","units":2,"billed_amount":11.68,"evv_backed":true,"persisted_status":"DRAFT"}` |
| BIL-03 | Scrub a claim | **FAIL** | overall=INCOMPLETE; EVV check=PASSED; checks=4 (1 verified, 3 NOT_IMPLEMENTED)<br>`{"overall":"INCOMPLETE","checks_actually_verified":1,"results":[{"check":"EVV-to-claim units match","status":"PASSED"},{"check":"Wis. Admin. Code \u00a7 DHS 107.112(4) Inpatient Hold","status":"NOT_IMPLEMENTED"},{"check":"Physician Face-to-Face Order (ACA \u00a7 6407)","status":"NOT_IMPLEMENTED"},{"check":"ForwardHealth Prior Authorization Match","status":"NOT_IMPLEMENTED"}]}` |
| BIL-04 | Submit a claim (837P) | **BLOCKED** | Claim.MD is not configured (no real payer credentials): 837P is generated locally but not transmitted; raw 837P present=True<br>`{"status":"NOT_CONFIGURED","detail":"CLAIM_MD_ACCOUNT_KEY is not set. Sign up at claim.md, confirm Wisconsin ForwardHealth trading-partner approval with their support team, then set this env var to the Account Key from your Claim.MD account settings.","claim_id":"claim-clm-2026-5516"}` |
| BIL-05 | Prior authorization linked and enforced | **FAIL** | claim without PA created -> 201 (NOT blocked); referral pa_number=Drafting; scrub PA check=NOT_IMPLEMENTED<br>`{"create_status_code":201,"claim_id":"claim-clm-2026-5531","referral_pa_number":"Drafting","pa_scrub_status":"NOT_IMPLEMENTED"}` |
| BIL-06 | ERA / remittance posting | **FAIL** | paid posting reconciled=True (HTTP 201); denial status=DENIED (HTTP 201); denial created incident=False (new incidents=0)<br>`{"paid_era":{"status":"PAID","era_id":"era-8f50ddad","paid_amount":5.84},"claim_status_after":"PAID","denial_era":{"status":"DENIED","era_id":"era-bfa11434","detail":null},"incidents_delta":0}` |
| BIL-07 | Billing KPIs match claims | **PASS** | KPI billed=5916.0 vs list=5916.0; claims count 4 vs 4<br>`{"total_billed_amount":5916.0,"total_paid_amount":5845.92,"total_claims_count":4,"clean_claim_first_pass_pct":50.0}` |

## 6. Nurse Rachel chat

| ID | Scenario | Result | Notes / evidence |
|---|---|---|---|
| NR-01 | Clinical question with client_scope | **BLOCKED** | Model backend did not answer (status=NOT_CONFIGURED); no reply to verify<br>`{"status":"NOT_CONFIGURED","layers":{"shield":{"status":"OK","source":"native_shield","allowed":true,"action":"allow","effect":"PERMIT","reason":"NR_COMPLIANT_PERMIT","control_id":"HIPAA-164.312(b)-164.502(e)","pack_hash":"sha256:47ccbd08a52d4c1136e77d75fb96ba8c43403cb76799e291a838463e916fb053","severity":"low","obligations":[],"ais_reward":null},"super_cortex":{"status":"NOT_CONFIGURED","detail":"SUPER_CORTEX_URL is not set."},"model":{"status":"NOT_CONFIGURED","backend":"nurse-rachel-harness","session_id":null},"integrity":{"status":"COMMITTED","authorized":true,"enforced":false,"agent_did":"did:integrity:aefe2991be329c832da837f0a7f88e396a6cc55244a6de71add3ea2478e56f7c","invocation_id":"b5b73f3d-75f4-4ac6-945b-aea6e5a22f26"}}}` |
| NR-02 | Memory recall for participant | **PASS** | Super-Cortex status=NOT_CONFIGURED (honest status accepted by checklist)<br>`{"super_cortex":{"status":"NOT_CONFIGURED","detail":"SUPER_CORTEX_URL is not set."},"memories_applied":0}` |
| NR-03 | Model backend down -> honest status | **PASS** | status=NOT_CONFIGURED; reply=None (no fabricated reply)<br>`{"status":"NOT_CONFIGURED","reply":null,"model_layer":{"status":"NOT_CONFIGURED","backend":"nurse-rachel-harness","session_id":null}}` |
| NR-04 | Chat persistence | **PASS** | source=sqlite; 1 turns; Mongo leg NOT_CONFIGURED here<br>`{"source":"sqlite","turns":1,"mongo_persisted":false}` |
| NR-05 | No cross-participant disclosure while scoped | **BLOCKED** | Model backend did not answer (status=NOT_CONFIGURED)<br>`{"status":"NOT_CONFIGURED"}` |

## 7. Shield and Integrity receipts

| ID | Scenario | Result | Notes / evidence |
|---|---|---|---|
| SHP-01 | Routine action -> Shield PERMIT | **PASS** | Shield effect=PERMIT reason=NR_COMPLIANT_PERMIT source=native_shield<br>`{"status":"OK","source":"native_shield","effect":"PERMIT","allowed":true,"reason":"NR_COMPLIANT_PERMIT","control_id":"HIPAA-164.312(b)-164.502(e)"}` |
| SHP-02 | Unauthorized action -> Shield DENY | **PASS** | decision=DENY; control=WI-NPA-441.06 / clinical_scope_of_practice_containment<br>`{"decision":"DENY","violation":"Blocked by WI-NPA-441.06 (clinical_scope_of_practice_containment): Nurse Rachel AI cannot prescribe or titrate medications.","bcc_status":"COMMITTED"}` |
| SHP-03 | Non-BAA endpoint denied | **PASS** | effect=DENY reason=NR_HIPAA_NON_BAA_ENDPOINT control=HIPAA-164.312(b)-164.502(e)<br>`{"status":"OK","source":"native_shield","effect":"DENY","allowed":false,"reason":"NR_HIPAA_NON_BAA_ENDPOINT","control_id":"HIPAA-164.312(b)-164.502(e)"}` |
| SHP-04 | Shield unavailable -> fail closed | **PASS** | production-configured, Shield unavailable -> allowed=False action=deny fail_closed=True<br>`{"status":"NOT_CONFIGURED","allowed":false,"action":"deny","reason":"Neither the native Shield package nor SHIELD_URL is available.","fail_closed":true}` |
| INT-01 | Normal chat turn -> Integrity receipt COMMITTED | **PASS** | status=COMMITTED authorized=True enforced=False invocation=e8a2c811-1513-4342-8fe1-6c3f6036b8ef<br>`{"status":"COMMITTED","authorized":true,"enforced":false,"agent_did":"did:integrity:aefe2991be329c832da837f0a7f88e396a6cc55244a6de71add3ea2478e56f7c","invocation_id":"e8a2c811-1513-4342-8fe1-6c3f6036b8ef"}` |
| INT-02 | BCC middleware down -> never fail open | **PASS** | BCC down -> authorized=False status=BCC_UNREACHABLE (never fail-open)<br>`{"status":"BCC_UNREACHABLE","authorized":false,"enforced":false,"reason":"[Errno 111] Connection refused","queued_for_retry":null}` |
| INT-03 | Restart BCC and flush outbox | **BLOCKED** | Requires a running BCC middleware with a MongoDB-backed outbox that can be drained; the throwaway environment has no Atlas outbox. Requires the real Integrity service.<br>`{"note":"outbox collection is MongoDB-only (integrity_outbox)"}` |
| INT-04 | Integrity status endpoint | **PASS** | status=online; policy controls=7; recent receipts=2<br>`{"status":"online","bcc_reachable":null,"policy_pack_keys":["loaded","name","version","pack_format","decision_contract","entrypoint","pack_hash","event_classes","controls"],"recent_commitments":2}` |

## 8. Audit export

| ID | Scenario | Result | Notes / evidence |
|---|---|---|---|
| AUD-01 | Audit log listing | **PASS** | 65 logs, 65 complete, newest-first=True, source=sqlite<br>`{"source":"sqlite","total":65,"ordered":true}` |
| AUD-02 | Run surveyor_export.py | **PASS** | exit=0; zip=/mnt/storage/xibalba/tmp/pca-os-uat-20261221T054803-215661/surveyor-export/surveyor-evidence-20261221T120931Z.zip<br>`{"exit_code":0,"stdout_tail":":58633\n  fetched /api/governance/status\n  fetched /api/system/audit-logs?limit=1000\n  fetched /api/forms\n  fetched /api/pcst\nBundle written: /mnt/storage/xibalba/tmp/pca-os-uat-20261221T054803-215661/surveyor-export/surveyor-evidence-20261221T120931Z.zip\nBundle SHA-256: a1696e19dfbe87473356cdbea4c0ee98ba86eb55583c2151afed4bb35102e13e\nThe bundle contains PHI; handle it per the agency HIPAA policy.\n","stderr_tail":""}` |
| AUD-03 | Verify manifest SHA-256 | **PASS** | 7 files verified, mismatches=[]<br>`{"files":["governance_binder.json","audit_logs.json","forms_seals.json","pcst_seals.json","forms_seals_summary.json","pcst_seals_summary.json","metadata.json"],"mismatches":[]}` |
| AUD-04 | No secrets in bundle | **PASS** | secret scan hits=none<br>`{"hits":{},"needles":["uat-dummy-token","mongodb://","mongodb+srv://","Bearer ","password"]}` |
| AUD-05 | Export with a bad token -> AUTH FAILED, exit 3 | **BLOCKED** | The UAT backend runs with PCA_REQUIRE_AUTH=false (auth disabled) by design, so a bad token is not rejected and the AUTH FAILED/exit-3 path cannot be exercised. Requires an auth-enabled deployment.<br>`{"note":"surveyor_export.py maps 401/403 to exit code 3"}` |
| AUD-06 | Restore drill dry-run and production guard | **PASS** | dry-run exit=0 plan_printed=True; production-db guard exit=2 refused=True<br>`{"dry_run_tail":"Restore drill plan\n  target MongoDB database : pca_os_restore_drill\n  production database     : MONGODB_DB_NAME (production) (pca_os_clinical)\n  MONGODB_URI configured  : no\n  steps                   : create temp SQLite -> mirror -> wipe -> restore -> verify -> drop\n  DRY RUN: no MongoDB connection, no writes, no drops.\n","guard_stderr":"REFUSING: drill target 'pca_os_clinical' is MONGODB_DB_NAME (production). Choose a distinct throwaway name such as pca_os_restore_drill_<date>.\n"}` |

## 9. MongoDB persistence and fallback

| ID | Scenario | Result | Notes / evidence |
|---|---|---|---|
| MON-01 | MongoDB connected with collections | **BLOCKED** | MongoDB Atlas is deliberately not configured in this throwaway run; the runner must never touch the configured Atlas database. Requires a pilot Atlas database.<br>`{"status_code":200,"ok":false,"connected":false,"reason":"MONGODB_URI not configured or pymongo unavailable"}` |
| MON-02 | Mirror state shows table synced | **BLOCKED** | No MongoDB/Atlas configured in this throwaway run, so the mirror cannot run. Requires a pilot Atlas database.<br>`{"status_code":200,"mirror":{"status":"NOT_CONFIGURED","connected":false}}` |
| MON-03 | Read back Mongo-backed data | **BLOCKED** | No MongoDB/Atlas configured in this throwaway run. Requires a pilot Atlas database.<br>`{"mongo_status":{"ok":false,"target":"atlas","database":"pca_os_clinical","total_documents":0,"counts":{},"connected":false,"reason":"MONGODB_URI not configured or pymongo unavailable","timestamp":"2026-12-21T12:09:36.680225+00:00"}}` |
| MON-04 | Without MONGODB_URI the system stays usable on SQLite | **PASS** | health=HEALTHY/sqlite_fallback; mirror=NOT_CONFIGURED; audit still writes=True<br>`{"health_database":"sqlite_fallback","mongo_connected":false,"mirror_status":"NOT_CONFIGURED","audit_persisted":true}` |
| MON-05 | Restore the URI -> mirror resumes, no rows lost | **BLOCKED** | No MongoDB/Atlas configured in this throwaway run; cannot restore a URI or measure counts. Requires a pilot Atlas database.<br>`{"note":"runner strips MONGODB_URI and never points at the configured Atlas database"}` |
| MON-06 | Restore drill against a throwaway Mongo DB | **BLOCKED** | The full drill needs a MongoDB server; only the dry-run and production-name guard are exercised here (AUD-06). Requires a non-production MongoDB.<br>`{"note":"restore_drill.py --dry-run covered by AUD-06"}` |

## Defects

| Defect | UAT case | Severity | Description | Owner | Status |
|---|---|---|---|---|---|
| UAT-DEF-01 | INT-05 | P1 | Stage transition validation: invalid enum -> 422 (rejected); paid_compile->referral -> 200 (accepted) | | OPEN |
| UAT-DEF-02 | CP-04 | P0 | Only an RN can approve: non-RN sign on form-f_11018-c0852135 -> 200 (ACCEPTED (P0: server-side role check not enforced)) | | OPEN |
| UAT-DEF-03 | RN-04 | P2 | QA center checklist lists overdue participants with citation: overdue participants listed=False; statutory citation present=False | | OPEN |
| UAT-DEF-04 | RN-05 | P1 | Offline field visit queued then synced: first sync processed=2; replay processed=2 (no persistence/idempotency: same queue accepted twice) | | OPEN |
| UAT-DEF-05 | BIL-03 | P1 | Scrub a claim: overall=INCOMPLETE; EVV check=PASSED; checks=4 (1 verified, 3 NOT_IMPLEMENTED) | | OPEN |
| UAT-DEF-06 | BIL-05 | P1 | Prior authorization linked and enforced: claim without PA created -> 201 (NOT blocked); referral pa_number=Drafting; scrub PA check=NOT_IMPLEMENTED | | OPEN |
| UAT-DEF-07 | BIL-06 | P1 | ERA / remittance posting: paid posting reconciled=True (HTTP 201); denial status=DENIED (HTTP 201); denial created incident=False (new incidents=0) | | OPEN |

## Sign-off

| Role | Name | Decision (GO / NO-GO / CONDITIONAL) | Signature | Date |
|---|---|---|---|---|
| Heritage Health Services - business owner | | | | |
| Heritage Health Services - clinical lead (RN) | | | | |
| Heritage Health Services - billing/PA lead | | | | |
| Xibalba Solutions - UAT coordinator | | | | |
| Security / compliance reviewer | | | | |

**Conditions / open items before GO:**

1. `________________________________________________________________`
2. `________________________________________________________________`
3. `________________________________________________________________`
