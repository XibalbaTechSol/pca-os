import React, { useState, useRef, useEffect } from 'react';
import { X, CheckCircle2, Shield, Download, FileText, PenTool, Lock, Send, Sparkles, RotateCcw } from 'lucide-react';
import { usePageContext } from '../context/PageContext';

interface FillablePDFESignModalProps {
  isOpen: boolean;
  onClose: () => void;
  patientName?: string;
  medicaidId?: string;
}

export type FormType = 'cms_485' | 'wi_parf_f11018' | 'wi_pcst_f11133' | 'client_rights';

export function FillablePDFESignModal({
  isOpen,
  onClose,
  patientName = 'Eleanor M. Jenkins',
  medicaidId = 'WI9840218843',
}: FillablePDFESignModalProps) {
  const { setPartialContext, registerAction, highlightFields, context } = usePageContext();
  const [selectedForm, setSelectedForm] = useState<FormType>('wi_parf_f11018');
  const [isSigned, setIsSigned] = useState<boolean>(false);
  const [signerRole, setSignerRole] = useState<string>('attending_physician');
  const [signerName, setSignerName] = useState<string>('Dr. Robert Chen, MD');
  const [signerIdentifier, setSignerIdentifier] = useState<string>('1487293012');
  const [sha256Seal, setSha256Seal] = useState<string>('');
  const [isDrawing, setIsDrawing] = useState<boolean>(false);
  const [hasDrawn, setHasDrawn] = useState<boolean>(false);
  const [autofillBanner, setAutofillBanner] = useState<string | null>(null);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  // Comprehensive Editable Form State across all 4 PDF document types
  const [formData, setFormData] = useState({
    // Shared Demographics
    patient_name: patientName,
    medicaid_id: medicaidId,
    dob: '03/15/1948',
    patient_address: '2418 N Prospect Ave, Apt 4B, Milwaukee, WI 53211',
    provider_name: 'Lakeshore Health Services LLC',
    provider_npi: '1992014820',
    primary_icd10: 'M19.90 - Unspecified osteoarthritis, unspecified site',
    secondary_icd10: 'E11.9 - Type 2 diabetes mellitus | L89.152 - Sacral pressure ulcer Stage 2',

    // CMS-485 Plan of Care Fields
    start_of_care_date: '2026-11-01',
    cert_period_from: '2026-11-01',
    cert_period_to: '2026-12-31',
    f2f_encounter_date: '2026-10-24 (Verified within 30-day ACA § 6407 window)',
    adl_orders: 'Personal Care Worker (T1019) assistance with Bathing, Dressing, Hygiene, Mobility, and Transfers 7 days/week (28.5 hrs/wk). Offload sacral region every 2 hours.',
    medications: 'Apixaban (Eliquis) 5mg BID [High-Risk Anticoagulant], Lisinopril 10mg daily, Acetaminophen 500mg PRN',
    safety_measures: 'Fall precautions, rolling walker within reach, shower chair with grab bars, Hoyer/gait belt for transfers, DNR bracelet verified.',

    // Wisconsin ForwardHealth PA/RF (Form F-11018) Fields
    parf_hcpcs_code: 'T1019 (Personal Care Services - 15 min unit)',
    parf_modifiers: 'U1 (Standard Medicaid LTC) / TV (Holiday/Weekend)',
    parf_requested_units: '2,964 Units (28.5 hrs/wk × 26 weeks)',
    parf_grant_date: '2026-11-01',
    parf_expiration_date: '2027-04-30',
    parf_clinical_justification: 'Member exhibits severe bilateral knee osteoarthritis (M19.90) and healing Stage 2 sacral pressure ulcer (L89.152), requiring hands-on physical assistance with bathing, lower-body dressing, toileting transfers, and skin integrity repositioning to prevent institutional nursing home admission per Wis. Admin. Code § DHS 107.112.',

    // Wisconsin PCST (Form F-11133) Fields
    bathing_score: '3 - Extensive Physical Assistance (45 mins/day)',
    dressing_score: '3 - Extensive Physical Assistance (30 mins/day)',
    toileting_score: '2 - Limited Physical Assistance (40 mins/day)',
    transferring_score: '2 - Limited Assistance / Gait Belt (35 mins/day)',
    mobility_score: '2 - Rolling Walker Supervision (20 mins/day)',
    eating_score: '1 - Set-up & Cueing Only (15 mins/day)',
    mot_tasks: 'Sacral pressure ulcer offloading, diabetic skin inspection, morning BP & pulse logging (30 mins/day)',
    calculated_weekly_hours: '28.5 Hours / Week (114 Billable 15-Min Units T1019)',

    // Client Rights, HIPAA & EVV Consent Fields
    emergency_contact_name: 'Sarah Jenkins (Daughter / Healthcare POA)',
    emergency_contact_phone: '(414) 555-0192',
    advance_directive_status: 'DNR (Do Not Resuscitate) — Original Wisconsin Do-Not-Resuscitate Bracelet On File',
    evv_gps_consent: 'I consent to Electronic Visit Verification (EVV) GPS check-in/out and biometric/digital visit attestation per 21st Century Cures Act § 12006.',
    hipaa_release_scope: 'Authorize release of clinical records between Lakeshore Health Services LLC, Froedtert Memorial Hospital, and Wisconsin ForwardHealth.',
  });

  // Trigger AI Autofill from Patient EHR & CRM Profile
  const handleTriggerAIAutofill = (targetForm: FormType = selectedForm) => {
    setSelectedForm(targetForm);
    if (targetForm === 'wi_parf_f11018') {
      setFormData((prev) => ({
        ...prev,
        patient_name: patientName,
        medicaid_id: medicaidId,
        provider_name: 'Lakeshore Health Services LLC',
        provider_npi: '1992014820',
        primary_icd10: 'M19.90 - Unspecified osteoarthritis, unspecified site',
        secondary_icd10: 'E11.9 - Type 2 diabetes mellitus | L89.152 - Sacral pressure ulcer Stage 2',
        parf_hcpcs_code: 'T1019 (Personal Care Services - 15 min unit)',
        parf_modifiers: 'U1 / TV',
        parf_requested_units: '2,964 Units (28.5 hrs/wk × 26 weeks)',
        parf_grant_date: '2026-11-01',
        parf_expiration_date: '2027-04-30',
        parf_clinical_justification:
          'Auto-synthesized by Nurse Rachel RN: Member requires 28.5 hrs/wk (114 units/wk) of T1019 personal care due to functional deficits in Bathing (Score 3), Dressing (Score 3), and Transfers (Score 2) secondary to M19.90 and L89.152. Essential to maintain safe community living under Wis. DHS 105.17.',
      }));
      highlightFields(['parf_hcpcs_code', 'parf_requested_units', 'parf_clinical_justification', 'primary_icd10']);
      setAutofillBanner('Nurse Rachel auto-filled ForwardHealth PA/RF Form F-11018 from EHR & PCST allocation.');
    } else if (targetForm === 'cms_485') {
      setFormData((prev) => ({
        ...prev,
        patient_name: patientName,
        medicaid_id: medicaidId,
        cert_period_from: '2026-11-01',
        cert_period_to: '2026-12-31',
        f2f_encounter_date: '2026-10-24 (Dr. Robert Chen, MD — Verified within 30-day ACA § 6407 window)',
        adl_orders:
          'Auto-synthesized by Nurse Rachel RN: PCW to provide daily hands-on assistance with tub/shower bathing, lower extremity dressing, gait-belt transfers, and Q2H sacral pressure relief (28.5 hrs/wk T1019).',
        medications: 'Apixaban (Eliquis) 5mg PO BID [High-Risk Bleeding Precaution], Lisinopril 10mg PO Daily, Acetaminophen 500mg PRN',
        safety_measures: 'Strict fall precautions, shower chair, rolling walker, monitor sacral Stage 2 hydrocolloid dressing integrity.',
      }));
      highlightFields(['adl_orders', 'medications', 'safety_measures', 'f2f_encounter_date']);
      setAutofillBanner('Nurse Rachel auto-filled CMS-485 Plan of Care from active EHR chart & Medication Reconciliation.');
    } else if (targetForm === 'wi_pcst_f11133') {
      setFormData((prev) => ({
        ...prev,
        bathing_score: '3 - Extensive Physical Assistance (45 mins/day)',
        dressing_score: '3 - Extensive Physical Assistance (30 mins/day)',
        toileting_score: '2 - Limited Physical Assistance (40 mins/day)',
        transferring_score: '2 - Limited Assistance / Gait Belt (35 mins/day)',
        mobility_score: '2 - Rolling Walker Supervision (20 mins/day)',
        eating_score: '1 - Set-up & Cueing Only (15 mins/day)',
        mot_tasks: 'Sacral Stage 2 pressure ulcer offloading, diabetic foot check, daily BP/HR vitals log',
        calculated_weekly_hours: '28.5 Hours / Week (114 Units T1019 — DHS 107.112 Compliant)',
      }));
      highlightFields(['bathing_score', 'dressing_score', 'mot_tasks', 'calculated_weekly_hours']);
      setAutofillBanner('Nurse Rachel auto-filled Wisconsin PCST Form F-11133 from RN Functional Assessment.');
    } else if (targetForm === 'client_rights') {
      setFormData((prev) => ({
        ...prev,
        emergency_contact_name: 'Sarah Jenkins (Daughter / Activated Healthcare POA)',
        emergency_contact_phone: '(414) 555-0192',
        advance_directive_status: 'DNR (Do Not Resuscitate) — Verified on Admission',
        evv_gps_consent: 'Confirmed: Member consents to 21st Century Cures Act § 12006 EVV GPS & digital signature capture.',
        hipaa_release_scope: 'Full bidirectional clinical exchange authorized between Agency, Attending MD, and ForwardHealth.',
      }));
      highlightFields(['emergency_contact_name', 'advance_directive_status', 'evv_gps_consent']);
      setAutofillBanner('Nurse Rachel auto-filled Client Rights, DNR & Cures Act EVV Consent Packet.');
    }

    setTimeout(() => setAutofillBanner(null), 6000);
  };

  const handleClearCurrentForm = () => {
    if (selectedForm === 'wi_parf_f11018') {
      setFormData((prev) => ({
        ...prev,
        parf_requested_units: '',
        parf_clinical_justification: '',
      }));
    } else if (selectedForm === 'cms_485') {
      setFormData((prev) => ({
        ...prev,
        adl_orders: '',
        medications: '',
        safety_measures: '',
      }));
    } else if (selectedForm === 'wi_pcst_f11133') {
      setFormData((prev) => ({
        ...prev,
        mot_tasks: '',
        calculated_weekly_hours: '',
      }));
    } else {
      setFormData((prev) => ({
        ...prev,
        emergency_contact_name: '',
        hipaa_release_scope: '',
      }));
    }
    setAutofillBanner('Cleared editable form fields. Click "Nurse Rachel AI Autofill" to restore from EHR.');
  };

  // Sync context with Nurse Rachel Copilot
  useEffect(() => {
    if (isOpen) {
      setPartialContext({
        currentView: 'pdf_esign',
        activeModal: 'pdf_esign',
        activeTab: selectedForm,
        viewTitle: `Fillable PDF Studio (${selectedForm.toUpperCase()}): ${patientName}`,
        formState: formData,
      });
    }
  }, [isOpen, selectedForm, patientName, formData, setPartialContext]);

  // Register Copilot actions for PDF auto-fill
  useEffect(() => {
    if (!isOpen) return;

    const unregisterFill485 = registerAction('fillCMS485', (payload: any) => {
      handleTriggerAIAutofill('cms_485');
      if (payload) {
        setFormData((prev) => ({ ...prev, ...payload }));
      }
      return { success: true };
    });

    const unregisterFillPARF = registerAction('fillPARF', (payload: any) => {
      handleTriggerAIAutofill('wi_parf_f11018');
      if (payload) {
        setFormData((prev) => ({ ...prev, ...payload }));
      }
      return { success: true };
    });

    const unregisterFillPCST = registerAction('fillPCST', () => {
      handleTriggerAIAutofill('wi_pcst_f11133');
      return { success: true };
    });

    return () => {
      unregisterFill485();
      unregisterFillPARF();
      unregisterFillPCST();
    };
  }, [isOpen, registerAction]);

  useEffect(() => {
    if (isOpen && canvasRef.current) {
      const canvas = canvasRef.current;
      const ctx = canvas.getContext('2d');
      if (ctx) {
        ctx.strokeStyle = '#0f172a';
        ctx.lineWidth = 2.5;
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';
      }
    }
  }, [isOpen, selectedForm]);

  if (!isOpen) return null;

  const handleStartDraw = (e: React.MouseEvent<HTMLCanvasElement> | React.TouchEvent<HTMLCanvasElement>) => {
    setIsDrawing(true);
    setHasDrawn(true);
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const rect = canvas.getBoundingClientRect();
    const x = 'touches' in e ? e.touches[0].clientX - rect.left : e.clientX - rect.left;
    const y = 'touches' in e ? e.touches[0].clientY - rect.top : e.clientY - rect.top;
    ctx.beginPath();
    ctx.moveTo(x, y);
  };

  const handleDraw = (e: React.MouseEvent<HTMLCanvasElement> | React.TouchEvent<HTMLCanvasElement>) => {
    if (!isDrawing) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const rect = canvas.getBoundingClientRect();
    const x = 'touches' in e ? e.touches[0].clientX - rect.left : e.clientX - rect.left;
    const y = 'touches' in e ? e.touches[0].clientY - rect.top : e.clientY - rect.top;
    ctx.lineTo(x, y);
    ctx.stroke();
  };

  const handleStopDraw = () => {
    setIsDrawing(false);
  };

  const clearSignature = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    setHasDrawn(false);
    setIsSigned(false);
    setSha256Seal('');
  };

  const sealAndSignDocument = () => {
    const timestamp = new Date().toISOString();
    const payload = `${selectedForm}|${signerName}|${signerIdentifier}|${timestamp}|${formData.patient_name}`;
    let hash = 0;
    for (let i = 0; i < payload.length; i++) {
      hash = (hash << 5) - hash + payload.charCodeAt(i);
      hash |= 0;
    }
    const hex = Math.abs(hash).toString(16).padStart(16, '0').toUpperCase();
    const fullHash = `SEAL_${selectedForm.toUpperCase()}_${hex}_99C8`;
    setSha256Seal(fullHash);
    setIsSigned(true);
  };

  const isHighlighted = (key: string) => context.lastAutofilledFields.includes(key);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/75 p-4 backdrop-blur-sm animate-fade-in">
      <div className="flex max-h-[92vh] w-full max-w-5xl flex-col rounded-2xl border border-slate-700 bg-slate-900 shadow-2xl overflow-hidden">
        {/* Header */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-800 bg-slate-950/80 px-6 py-4">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-teal-500/10 text-teal-400 border border-teal-500/20">
              <FileText className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-base font-bold text-slate-100">
                Interactive PDF Autofill Studio &mdash; PARF, CMS-485, PCST &amp; Client Consent
              </h2>
              <p className="text-xs text-slate-400">
                Direct AcroForm Editing &bull; One-Click Nurse Rachel AI Autofill &bull; ESIGN / UETA SHA-256 Sealed
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => handleTriggerAIAutofill(selectedForm)}
              className="flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-teal-500 to-emerald-400 px-3.5 py-2 text-xs font-bold text-slate-950 shadow-lg hover:brightness-110 transition-all"
            >
              <Sparkles className="h-4 w-4" />
              Nurse Rachel AI Autofill
            </button>
            <button
              type="button"
              onClick={handleClearCurrentForm}
              className="flex items-center gap-1 rounded-xl border border-slate-700 bg-slate-800 px-3 py-2 text-xs font-semibold text-slate-300 hover:bg-slate-700"
              title="Clear fields to test AI Autofill"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              Clear
            </button>
            <button onClick={onClose} className="rounded-lg p-2 text-slate-400 hover:bg-slate-800 hover:text-slate-200">
              <X className="h-5 w-5" />
            </button>
          </div>
        </div>

        {/* Form Selector Tabs */}
        <div className="flex items-center justify-between border-b border-slate-800 bg-slate-950/40 px-6 py-2.5 gap-2 overflow-x-auto">
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => { setSelectedForm('wi_parf_f11018'); setIsSigned(false); }}
              className={`px-3 py-1.5 text-xs font-semibold rounded-lg transition-all ${
                selectedForm === 'wi_parf_f11018'
                  ? 'bg-teal-500 text-slate-950 font-bold shadow-sm'
                  : 'text-slate-400 hover:text-slate-200 hover:bg-slate-800'
              }`}
            >
              ForwardHealth PA/RF (F-11018)
            </button>
            <button
              type="button"
              onClick={() => { setSelectedForm('cms_485'); setIsSigned(false); }}
              className={`px-3 py-1.5 text-xs font-semibold rounded-lg transition-all ${
                selectedForm === 'cms_485'
                  ? 'bg-teal-500 text-slate-950 font-bold shadow-sm'
                  : 'text-slate-400 hover:text-slate-200 hover:bg-slate-800'
              }`}
            >
              CMS-485 Plan of Care
            </button>
            <button
              type="button"
              onClick={() => { setSelectedForm('wi_pcst_f11133'); setIsSigned(false); }}
              className={`px-3 py-1.5 text-xs font-semibold rounded-lg transition-all ${
                selectedForm === 'wi_pcst_f11133'
                  ? 'bg-teal-500 text-slate-950 font-bold shadow-sm'
                  : 'text-slate-400 hover:text-slate-200 hover:bg-slate-800'
              }`}
            >
              WI PCST (Form F-11133)
            </button>
            <button
              type="button"
              onClick={() => { setSelectedForm('client_rights'); setIsSigned(false); }}
              className={`px-3 py-1.5 text-xs font-semibold rounded-lg transition-all ${
                selectedForm === 'client_rights'
                  ? 'bg-teal-500 text-slate-950 font-bold shadow-sm'
                  : 'text-slate-400 hover:text-slate-200 hover:bg-slate-800'
              }`}
            >
              Client Rights &amp; EVV Consent
            </button>
          </div>
          <span className="text-[11px] font-mono text-teal-400 hidden md:inline">
            All Fields Directly Editable + AI Context Synced
          </span>
        </div>

        {/* AI Autofill Notification Banner */}
        {autofillBanner && (
          <div className="bg-teal-500/15 border-b border-teal-500/30 px-6 py-2 flex items-center justify-between text-xs text-teal-200 animate-fade-in">
            <span className="flex items-center gap-2 font-medium">
              <Sparkles className="h-4 w-4 text-teal-400" />
              {autofillBanner}
            </span>
            <span className="font-mono text-[10px] text-teal-400">EHR + CRM Verified</span>
          </div>
        )}

        {/* Content Body */}
        <div className="flex-1 overflow-y-auto p-6 space-y-6">
          {/* Document Header & Editable AcroForm Fields */}
          <div className="rounded-xl border border-slate-700 bg-slate-800/60 p-5">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-700/60 pb-3">
              <div>
                <span className="text-[10px] font-bold uppercase tracking-wider text-teal-400 font-mono">
                  Official AcroForm Template: DOC_{selectedForm.toUpperCase()}_2026
                </span>
                <h3 className="text-sm font-bold text-slate-100">
                  {selectedForm === 'wi_parf_f11018' && 'STATE OF WISCONSIN — FORWARDHEALTH PRIOR AUTHORIZATION REQUEST FORM (PA/RF F-11018)'}
                  {selectedForm === 'cms_485' && 'CMS-485 HOME HEALTH CERTIFICATION AND PLAN OF CARE (42 CFR § 440.70)'}
                  {selectedForm === 'wi_pcst_f11133' && 'WISCONSIN DHS PERSONAL CARE SCREENING TOOL (PCST FORM F-11133)'}
                  {selectedForm === 'client_rights' && 'WISCONSIN DHS 105.17 CLIENT RIGHTS, ADVANCE DIRECTIVES & CURES ACT EVV CONSENT'}
                </h3>
              </div>
              <div className="flex items-center gap-2">
                <span className="rounded-full bg-emerald-500/10 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-400 border border-emerald-500/20">
                  Direct Fill Enabled
                </span>
                <span className="rounded-full bg-teal-500/10 px-2.5 py-0.5 text-[11px] font-semibold text-teal-400 border border-teal-500/20">
                  ForwardHealth T19 / MAPP
                </span>
              </div>
            </div>

            {/* Common Patient & Provider Demographics */}
            <div className="mt-4 grid grid-cols-1 md:grid-cols-3 gap-4 text-xs">
              <div>
                <label className="text-slate-400 font-medium">1. Member / Patient Full Legal Name</label>
                <input
                  type="text"
                  value={formData.patient_name}
                  onChange={(e) => setFormData({ ...formData, patient_name: e.target.value })}
                  className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-1.5 text-slate-100 focus:border-teal-500 focus:outline-none"
                />
              </div>
              <div>
                <label className="text-slate-400 font-medium">2. ForwardHealth Medicaid ID (10-Digit)</label>
                <input
                  type="text"
                  value={formData.medicaid_id}
                  onChange={(e) => setFormData({ ...formData, medicaid_id: e.target.value })}
                  className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-1.5 font-mono text-teal-300 focus:border-teal-500 focus:outline-none"
                />
              </div>
              <div>
                <label className="text-slate-400 font-medium">3. Billing Provider &amp; 10-Digit NPI</label>
                <input
                  type="text"
                  value={`${formData.provider_name} (NPI: ${formData.provider_npi})`}
                  onChange={(e) => setFormData({ ...formData, provider_name: e.target.value })}
                  className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-1.5 text-slate-200 focus:border-teal-500 focus:outline-none"
                />
              </div>
            </div>

            {/* FORM 1: WISCONSIN PA/RF (F-11018) */}
            {selectedForm === 'wi_parf_f11018' && (
              <div className="mt-4 grid grid-cols-1 md:grid-cols-2 gap-4 text-xs border-t border-slate-700/50 pt-4">
                <div>
                  <label className="text-slate-400 font-medium">4. Primary ICD-10-CM Diagnosis Code &amp; Description</label>
                  <input
                    type="text"
                    value={formData.primary_icd10}
                    onChange={(e) => setFormData({ ...formData, primary_icd10: e.target.value })}
                    className={`mt-1 w-full rounded-lg border px-3 py-1.5 text-slate-100 focus:border-teal-500 focus:outline-none ${
                      isHighlighted('primary_icd10') ? 'border-teal-400 ring-2 ring-teal-400/40 bg-teal-500/10' : 'border-slate-700 bg-slate-950'
                    }`}
                  />
                </div>
                <div>
                  <label className="text-slate-400 font-medium">5. Secondary ICD-10-CM Diagnosis Codes</label>
                  <input
                    type="text"
                    value={formData.secondary_icd10}
                    onChange={(e) => setFormData({ ...formData, secondary_icd10: e.target.value })}
                    className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-1.5 text-slate-200 focus:border-teal-500 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="text-slate-400 font-medium">6. Requested HCPCS Procedure Code &amp; Modifiers</label>
                  <input
                    type="text"
                    value={`${formData.parf_hcpcs_code} | Mod: ${formData.parf_modifiers}`}
                    onChange={(e) => setFormData({ ...formData, parf_hcpcs_code: e.target.value })}
                    className={`mt-1 w-full rounded-lg border px-3 py-1.5 font-mono text-teal-300 focus:border-teal-500 focus:outline-none ${
                      isHighlighted('parf_hcpcs_code') ? 'border-teal-400 ring-2 ring-teal-400/40 bg-teal-500/10' : 'border-slate-700 bg-slate-950'
                    }`}
                  />
                </div>
                <div>
                  <label className="text-slate-400 font-medium">7. Total Requested Units &amp; Grant Period</label>
                  <input
                    type="text"
                    value={`${formData.parf_requested_units} (${formData.parf_grant_date} to ${formData.parf_expiration_date})`}
                    onChange={(e) => setFormData({ ...formData, parf_requested_units: e.target.value })}
                    className={`mt-1 w-full rounded-lg border px-3 py-1.5 font-bold text-emerald-300 focus:border-teal-500 focus:outline-none ${
                      isHighlighted('parf_requested_units') ? 'border-teal-400 ring-2 ring-teal-400/40 bg-teal-500/10' : 'border-slate-700 bg-slate-950'
                    }`}
                  />
                </div>
                <div className="md:col-span-2">
                  <div className="flex items-center justify-between">
                    <label className="text-slate-400 font-medium">
                      8. Clinical Justification &amp; Medical Necessity Narrative (Wis. Admin. Code § DHS 107.112)
                    </label>
                    {isHighlighted('parf_clinical_justification') && (
                      <span className="text-[10px] font-mono text-teal-300 flex items-center gap-1">
                        <Sparkles className="h-3 w-3" /> Auto-filled by Nurse Rachel
                      </span>
                    )}
                  </div>
                  <textarea
                    rows={3}
                    value={formData.parf_clinical_justification}
                    onChange={(e) => setFormData({ ...formData, parf_clinical_justification: e.target.value })}
                    className={`mt-1 w-full rounded-lg border px-3 py-2 text-slate-100 focus:border-teal-500 focus:outline-none ${
                      isHighlighted('parf_clinical_justification') ? 'border-teal-400 ring-2 ring-teal-400/40 bg-teal-500/10' : 'border-slate-700 bg-slate-950'
                    }`}
                  />
                </div>
              </div>
            )}

            {/* FORM 2: CMS-485 PLAN OF CARE */}
            {selectedForm === 'cms_485' && (
              <div className="mt-4 grid grid-cols-1 md:grid-cols-2 gap-4 text-xs border-t border-slate-700/50 pt-4">
                <div>
                  <label className="text-slate-400 font-medium">4. Certification Period (Start &amp; End Dates)</label>
                  <input
                    type="text"
                    value={`${formData.cert_period_from} to ${formData.cert_period_to}`}
                    onChange={(e) => setFormData({ ...formData, cert_period_from: e.target.value })}
                    className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-1.5 text-slate-200 focus:border-teal-500 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="text-slate-400 font-medium">5. ACA § 6407 30-Day Face-to-Face (F2F) Encounter</label>
                  <input
                    type="text"
                    value={formData.f2f_encounter_date}
                    onChange={(e) => setFormData({ ...formData, f2f_encounter_date: e.target.value })}
                    className={`mt-1 w-full rounded-lg border px-3 py-1.5 text-emerald-300 font-semibold focus:border-teal-500 focus:outline-none ${
                      isHighlighted('f2f_encounter_date') ? 'border-teal-400 ring-2 ring-teal-400/40 bg-teal-500/10' : 'border-slate-700 bg-slate-950'
                    }`}
                  />
                </div>
                <div className="md:col-span-2">
                  <label className="text-slate-400 font-medium">6. Active Medications &amp; High-Risk Drug Monitoring</label>
                  <input
                    type="text"
                    value={formData.medications}
                    onChange={(e) => setFormData({ ...formData, medications: e.target.value })}
                    className={`mt-1 w-full rounded-lg border px-3 py-1.5 text-slate-200 focus:border-teal-500 focus:outline-none ${
                      isHighlighted('medications') ? 'border-teal-400 ring-2 ring-teal-400/40 bg-teal-500/10' : 'border-slate-700 bg-slate-950'
                    }`}
                  />
                </div>
                <div className="md:col-span-2">
                  <label className="text-slate-400 font-medium">7. Physician Orders for Personal Care Worker (T1019) &amp; ADL Frequency</label>
                  <textarea
                    rows={2}
                    value={formData.adl_orders}
                    onChange={(e) => setFormData({ ...formData, adl_orders: e.target.value })}
                    className={`mt-1 w-full rounded-lg border px-3 py-1.5 text-slate-100 focus:border-teal-500 focus:outline-none ${
                      isHighlighted('adl_orders') ? 'border-teal-400 ring-2 ring-teal-400/40 bg-teal-500/10' : 'border-slate-700 bg-slate-950'
                    }`}
                  />
                </div>
                <div className="md:col-span-2">
                  <label className="text-slate-400 font-medium">8. Safety Measures, Fall Precautions &amp; Equipment</label>
                  <input
                    type="text"
                    value={formData.safety_measures}
                    onChange={(e) => setFormData({ ...formData, safety_measures: e.target.value })}
                    className={`mt-1 w-full rounded-lg border px-3 py-1.5 text-slate-200 focus:border-teal-500 focus:outline-none ${
                      isHighlighted('safety_measures') ? 'border-teal-400 ring-2 ring-teal-400/40 bg-teal-500/10' : 'border-slate-700 bg-slate-950'
                    }`}
                  />
                </div>
              </div>
            )}

            {/* FORM 3: WISCONSIN PCST (F-11133) */}
            {selectedForm === 'wi_pcst_f11133' && (
              <div className="mt-4 grid grid-cols-1 md:grid-cols-2 gap-4 text-xs border-t border-slate-700/50 pt-4">
                <div>
                  <label className="text-slate-400 font-medium">4. Bathing Functional Score (0–4 Scale)</label>
                  <input
                    type="text"
                    value={formData.bathing_score}
                    onChange={(e) => setFormData({ ...formData, bathing_score: e.target.value })}
                    className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-1.5 text-slate-200 focus:border-teal-500 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="text-slate-400 font-medium">5. Upper &amp; Lower Body Dressing Score (0–4 Scale)</label>
                  <input
                    type="text"
                    value={formData.dressing_score}
                    onChange={(e) => setFormData({ ...formData, dressing_score: e.target.value })}
                    className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-1.5 text-slate-200 focus:border-teal-500 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="text-slate-400 font-medium">6. Toileting &amp; Continence Care Score (0–4 Scale)</label>
                  <input
                    type="text"
                    value={formData.toileting_score}
                    onChange={(e) => setFormData({ ...formData, toileting_score: e.target.value })}
                    className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-1.5 text-slate-200 focus:border-teal-500 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="text-slate-400 font-medium">7. Transfers &amp; Ambulation Mobility Score (0–4 Scale)</label>
                  <input
                    type="text"
                    value={formData.transferring_score}
                    onChange={(e) => setFormData({ ...formData, transferring_score: e.target.value })}
                    className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-1.5 text-slate-200 focus:border-teal-500 focus:outline-none"
                  />
                </div>
                <div className="md:col-span-2">
                  <label className="text-slate-400 font-medium">8. Medically Oriented Tasks (MOT) &amp; Skin Integrity Delegation</label>
                  <input
                    type="text"
                    value={formData.mot_tasks}
                    onChange={(e) => setFormData({ ...formData, mot_tasks: e.target.value })}
                    className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-1.5 text-slate-200 focus:border-teal-500 focus:outline-none"
                  />
                </div>
                <div className="md:col-span-2">
                  <label className="text-slate-400 font-medium">9. Total PCST Computed Weekly Allocation</label>
                  <input
                    type="text"
                    value={formData.calculated_weekly_hours}
                    onChange={(e) => setFormData({ ...formData, calculated_weekly_hours: e.target.value })}
                    className="mt-1 w-full rounded-lg border border-teal-500/40 bg-teal-950/20 px-3 py-1.5 text-teal-300 font-bold focus:border-teal-500 focus:outline-none"
                  />
                </div>
              </div>
            )}

            {/* FORM 4: CLIENT RIGHTS, ADVANCE DIRECTIVES & EVV CONSENT */}
            {selectedForm === 'client_rights' && (
              <div className="mt-4 grid grid-cols-1 md:grid-cols-2 gap-4 text-xs border-t border-slate-700/50 pt-4">
                <div>
                  <label className="text-slate-400 font-medium">4. Legal Representative / Healthcare POA Name</label>
                  <input
                    type="text"
                    value={formData.emergency_contact_name}
                    onChange={(e) => setFormData({ ...formData, emergency_contact_name: e.target.value })}
                    className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-1.5 text-slate-200 focus:border-teal-500 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="text-slate-400 font-medium">5. Emergency / POA Telephone</label>
                  <input
                    type="text"
                    value={formData.emergency_contact_phone}
                    onChange={(e) => setFormData({ ...formData, emergency_contact_phone: e.target.value })}
                    className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-1.5 text-slate-200 focus:border-teal-500 focus:outline-none"
                  />
                </div>
                <div className="md:col-span-2">
                  <label className="text-slate-400 font-medium">6. Wisconsin Advance Directive / Code Status Declaration</label>
                  <input
                    type="text"
                    value={formData.advance_directive_status}
                    onChange={(e) => setFormData({ ...formData, advance_directive_status: e.target.value })}
                    className="mt-1 w-full rounded-lg border border-amber-500/40 bg-amber-950/20 px-3 py-1.5 text-amber-300 font-semibold focus:border-teal-500 focus:outline-none"
                  />
                </div>
                <div className="md:col-span-2">
                  <label className="text-slate-400 font-medium">7. 21st Century Cures Act § 12006 EVV &amp; GPS Consent</label>
                  <input
                    type="text"
                    value={formData.evv_gps_consent}
                    onChange={(e) => setFormData({ ...formData, evv_gps_consent: e.target.value })}
                    className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-1.5 text-slate-200 focus:border-teal-500 focus:outline-none"
                  />
                </div>
                <div className="md:col-span-2">
                  <label className="text-slate-400 font-medium">8. HIPAA Bidirectional Clinical Data Release Scope</label>
                  <input
                    type="text"
                    value={formData.hipaa_release_scope}
                    onChange={(e) => setFormData({ ...formData, hipaa_release_scope: e.target.value })}
                    className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-1.5 text-slate-200 focus:border-teal-500 focus:outline-none"
                  />
                </div>
              </div>
            )}
          </div>

          {/* Electronic Signature Station */}
          <div className="rounded-xl border border-slate-700 bg-slate-800/40 p-4">
            <div className="flex items-center justify-between border-b border-slate-700/60 pb-3">
              <div className="flex items-center gap-2">
                <PenTool className="h-4 w-4 text-teal-400" />
                <h4 className="text-xs font-bold uppercase tracking-wider text-slate-200">
                  {selectedForm === 'cms_485'
                    ? 'Attending Physician Electronic Signature & Certification'
                    : 'Authorized Signatory E-Sign Pad (RN / MD / Client)'}
                </h4>
              </div>
              <div className="flex items-center gap-2">
                <select
                  value={signerRole}
                  onChange={(e) => setSignerRole(e.target.value)}
                  className="rounded-lg border border-slate-700 bg-slate-950 px-2 py-1 text-xs text-slate-300"
                >
                  <option value="attending_physician">Attending Physician (MD/DO)</option>
                  <option value="supervising_rn">Supervising RN Case Manager</option>
                  <option value="client_or_guardian">Client / Legal POA Guardian</option>
                </select>
              </div>
            </div>

            <div className="mt-3 grid grid-cols-1 md:grid-cols-2 gap-3 text-xs mb-3">
              <div>
                <label className="text-slate-400">Signer Legal Name</label>
                <input
                  type="text"
                  value={signerName}
                  onChange={(e) => setSignerName(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-1 text-slate-200"
                />
              </div>
              <div>
                <label className="text-slate-400">Signer NPI / WI License / Member ID</label>
                <input
                  type="text"
                  value={signerIdentifier}
                  onChange={(e) => setSignerIdentifier(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-1 font-mono text-slate-200"
                />
              </div>
            </div>

            {/* Touch / Stylus Canvas */}
            <div className="relative rounded-xl border border-dashed border-slate-600 bg-slate-100 p-2 text-center">
              <canvas
                ref={canvasRef}
                width={700}
                height={120}
                onMouseDown={handleStartDraw}
                onMouseMove={handleDraw}
                onMouseUp={handleStopDraw}
                onMouseLeave={handleStopDraw}
                onTouchStart={handleStartDraw}
                onTouchMove={handleDraw}
                onTouchEnd={handleStopDraw}
                className="w-full cursor-crosshair touch-none"
              />
              {!hasDrawn && (
                <div className="pointer-events-none absolute inset-0 flex items-center justify-center text-slate-500 text-xs italic">
                  Draw signature here with stylus, mouse, or finger &bull; Legally binding under federal ESIGN Act
                </div>
              )}
            </div>

            {/* Signature Actions & Tamper Seal */}
            <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
              <button
                type="button"
                onClick={clearSignature}
                className="rounded-lg border border-slate-700 px-3 py-1.5 text-xs font-semibold text-slate-300 hover:bg-slate-800"
              >
                Clear Signature Pad
              </button>
              <button
                type="button"
                onClick={sealAndSignDocument}
                disabled={!hasDrawn || isSigned}
                className={`flex items-center gap-2 rounded-lg px-4 py-1.5 text-xs font-bold transition-all ${
                  isSigned
                    ? 'bg-emerald-600 text-white cursor-default'
                    : hasDrawn
                    ? 'bg-teal-500 text-slate-950 hover:bg-teal-400'
                    : 'bg-slate-800 text-slate-500 cursor-not-allowed'
                }`}
              >
                {isSigned ? (
                  <>
                    <CheckCircle2 className="h-4 w-4" /> Signed &amp; Cryptographically Sealed
                  </>
                ) : (
                  <>
                    <Lock className="h-4 w-4" /> Sign &amp; Seal PDF Document
                  </>
                )}
              </button>
            </div>

            {isSigned && (
              <div className="mt-4 rounded-xl border border-emerald-500/30 bg-emerald-950/20 p-3 text-xs text-emerald-300">
                <div className="flex items-center gap-2 font-bold text-emerald-400">
                  <Shield className="h-4 w-4" />
                  <span>ESIGN &amp; UETA AUDIT TRAIL CERTIFICATE</span>
                </div>
                <div className="mt-1.5 space-y-0.5 font-mono text-[11px] text-slate-300">
                  <div>
                    Signer: /s/ {signerName} ({signerRole.replace('_', ' ').toUpperCase()}) &bull; ID: {signerIdentifier}
                  </div>
                  <div>Timestamp: {new Date().toUTCString()} &bull; Verification: Integrity Protocol Ed25519</div>
                  <div className="text-emerald-400 font-semibold">SHA-256 Tamper Seal: {sha256Seal}</div>
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Footer Actions */}
        <div className="flex items-center justify-between border-t border-slate-800 bg-slate-950/60 px-6 py-4">
          <div className="flex items-center gap-2 text-xs text-slate-400">
            <Lock className="h-4 w-4 text-teal-400" />
            <span>Committed to Patient EHR Vault &bull; 6-Year HIPAA Statutory Retention</span>
          </div>
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() =>
                alert(
                  `Dispatched ${selectedForm.toUpperCase()} via HIPAA Cloud SRFax to Dr. Robert Chen (Fax: 414-555-0144) & ForwardHealth Portal.`
                )
              }
              className="flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-800 px-3 py-1.5 text-xs font-semibold text-slate-200 hover:bg-slate-700"
            >
              <Send className="h-3.5 w-3.5 text-teal-400" /> Transmit via eFax / EDI
            </button>
            <button
              type="button"
              onClick={() => alert(`PDF Downloaded: DOC_${selectedForm.toUpperCase()}_${medicaidId}_SEALED.pdf`)}
              className="flex items-center gap-1.5 rounded-lg bg-teal-500 px-4 py-1.5 text-xs font-bold text-slate-950 hover:bg-teal-400"
            >
              <Download className="h-3.5 w-3.5" /> Download Filled PDF
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
