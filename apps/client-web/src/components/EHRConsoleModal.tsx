import React, { useState, useEffect } from 'react';
import {
  X,
  FileHeart,
  Stethoscope,
  Pill,
  AlertTriangle,
  Activity,
  CheckCircle2,
  Lock,
  Plus,
  Shield,
  Sparkles,
} from 'lucide-react';
import { usePageContext } from '../context/PageContext';

interface EHRConsoleModalProps {
  isOpen: boolean;
  onClose: () => void;
  patientName?: string;
  medicaidId?: string;
  embedded?: boolean;
}

type EHRTab = 'overview' | 'diagnoses' | 'medications' | 'soap_notes' | 'wounds' | 'incidents';

export const EHRConsoleModal: React.FC<EHRConsoleModalProps> = ({
  isOpen,
  onClose,
  patientName = 'Eleanor M. Jenkins',
  medicaidId = 'WI9840218843',
  embedded = false,
}) => {
  const { setPartialContext, registerAction, context } = usePageContext();
  const [activeTab, setActiveTab] = useState<EHRTab>('overview');
  const [newSoapSubjective, setNewSoapSubjective] = useState('');
  const [newSoapAssessment, setNewSoapAssessment] = useState('');

  // Synchronize EHR context with Nurse Rachel Copilot
  useEffect(() => {
    if (isOpen) {
      setPartialContext({
        currentView: 'ehr',
        activeModal: 'ehr',
        activeTab,
        viewTitle: `EHR Chart: ${patientName}`,
        formState: {
          newSoapSubjective,
          newSoapAssessment,
        },
      });
    }
  }, [isOpen, activeTab, patientName, newSoapSubjective, newSoapAssessment, setPartialContext]);

  // Register Copilot machine actions for EHR
  useEffect(() => {
    if (!isOpen) return;

    const unregisterSOAP = registerAction('fillSOAPNote', (payload: any) => {
      setActiveTab('soap_notes');
      if (payload.subjective) setNewSoapSubjective(payload.subjective);
      if (payload.assessment) setNewSoapAssessment(payload.assessment);
      return { success: true };
    });

    const unregisterTab = registerAction('switchTab', (tab: EHRTab) => {
      setActiveTab(tab);
      return { success: true };
    });

    return () => {
      unregisterSOAP();
      unregisterTab();
    };
  }, [isOpen, registerAction]);
  const [soapList, setSoapList] = useState([
    {
      id: 'SOAP_4401',
      date: '2026-11-04',
      type: 'Wis. DHS 105.17 60-Day RN Supervisory Review',
      author: 'Rachel Vance, RN, BSN (WI-RN-88412)',
      subjective: 'Client reports improved morning knee mobility with new walker. Denies chest pain or shortness of breath.',
      objective: 'BP 126/80 mmHg, HR 74 bpm, SpO2 98% room air. Ambulated 45 ft with steady gait.',
      assessment: 'Adequate support under 28.5 hr/wk T1019 care plan. Transfer safety verified with PCW Maria.',
      plan: 'Continue active personal care authorization. Reassess sacral redness at next supervisory interval.',
      seal: 'SIG_SOAP_A890F11C824E',
    },
    {
      id: 'SOAP_4388',
      date: '2026-09-08',
      type: 'Routine RN Care Plan Modification',
      author: 'Rachel Vance, RN, BSN (WI-RN-88412)',
      subjective: 'Daughter requested shift adjustment to accommodate Tuesday physical therapy.',
      objective: 'Review of ForwardHealth PCST Form F-11133 confirmed available authorized weekly units.',
      assessment: 'Care plan updated without exceeding prior authorization cap.',
      plan: 'Notified PCW field companion of shifted Tuesday morning schedule.',
      seal: 'SIG_SOAP_12C9FA88410B',
    },
  ]);

  if (!isOpen) return null;

  const handleAddSOAP = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newSoapSubjective.trim() || !newSoapAssessment.trim()) return;

    const newNote = {
      id: `SOAP_${Math.floor(1000 + Math.random() * 9000)}`,
      date: new Date().toISOString().split('T')[0],
      type: 'On-Demand RN Clinical Progress Note',
      author: 'Rachel Vance, RN, BSN (WI-RN-88412)',
      subjective: newSoapSubjective,
      objective: 'Vitals stable; review of logged PCW daily routine affirmations verified.',
      assessment: newSoapAssessment,
      plan: 'Continue monitored in-home ADL assistance. Synchronized with Patient HIPAA Vault.',
      seal: `SIG_SOAP_${Math.random().toString(16).substring(2, 14).toUpperCase()}`,
    };

    setSoapList([newNote, ...soapList]);
    setNewSoapSubjective('');
    setNewSoapAssessment('');
  };

  return (
    <div className={embedded ? 'w-full' : 'fixed inset-0 z-50 flex items-center justify-center bg-[#344054]/60 p-4 backdrop-blur-md animate-fade-in'}>
      <div className={embedded ? 'flex min-h-[calc(100vh-8.5rem)] w-full flex-col rounded-xl border border-[#EAECF0] bg-white shadow-sm overflow-hidden' : 'flex h-[92vh] w-full max-w-5xl flex-col rounded-xl border border-[#D0D5DD] bg-white shadow-2xl overflow-hidden'}>
        {/* Header */}
        <div className="flex items-center justify-between border-b border-[#EAECF0] bg-[#F9FAFB] px-6 py-4">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#EFF8FF] text-[#1570EF]">
              <FileHeart className="h-5 w-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-base font-bold text-[#101828]">Integrated EHR Clinical Chart</h2>
                <span className="rounded-full bg-[#ECFDF3] px-2 py-0.5 text-[10px] font-bold text-[#027A48] border border-[#A6F4C5]">
                  DNR &bull; Full Chart Active
                </span>
              </div>
              <p className="text-xs text-[#667085]">
                Patient: <strong className="text-[#344054]">{patientName}</strong> &bull; DOB: 03/15/1948 &bull; ForwardHealth MID: <span className="font-mono text-[#175CD3]">{medicaidId}</span>
              </p>
            </div>
          </div>
          <button onClick={onClose} className="rounded-lg p-2 text-[#667085] hover:bg-[#F2F4F7] hover:text-[#101828]">
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Tab Navigation */}
        <div className="flex border-b border-[#EAECF0] bg-[#F9FAFB] px-6 py-2 gap-2 overflow-x-auto text-xs">
          <button
            onClick={() => setActiveTab('overview')}
            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg font-semibold transition-all ${
              activeTab === 'overview' ? 'bg-[#1570EF] text-white font-bold' : 'text-[#667085] hover:text-[#101828]'
            }`}
          >
            <Activity className="h-3.5 w-3.5" /> Chart Overview
          </button>
          <button
            onClick={() => setActiveTab('diagnoses')}
            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg font-semibold transition-all ${
              activeTab === 'diagnoses' ? 'bg-[#1570EF] text-white font-bold' : 'text-[#667085] hover:text-[#101828]'
            }`}
          >
            <Stethoscope className="h-3.5 w-3.5" /> Diagnoses (ICD-10)
          </button>
          <button
            onClick={() => setActiveTab('medications')}
            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg font-semibold transition-all ${
              activeTab === 'medications' ? 'bg-[#1570EF] text-white font-bold' : 'text-[#667085] hover:text-[#101828]'
            }`}
          >
            <Pill className="h-3.5 w-3.5" /> Medications & High-Risk
          </button>
          <button
            onClick={() => setActiveTab('soap_notes')}
            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg font-semibold transition-all ${
              activeTab === 'soap_notes' ? 'bg-[#1570EF] text-white font-bold' : 'text-[#667085] hover:text-[#101828]'
            }`}
          >
            <FileHeart className="h-3.5 w-3.5" /> Nursing SOAP Notes ({soapList.length})
          </button>
          <button
            onClick={() => setActiveTab('wounds')}
            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg font-semibold transition-all ${
              activeTab === 'wounds' ? 'bg-[#1570EF] text-white font-bold' : 'text-[#667085] hover:text-[#101828]'
            }`}
          >
            <Shield className="h-3.5 w-3.5" /> Skin & Wounds (1)
          </button>
          <button
            onClick={() => setActiveTab('incidents')}
            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg font-semibold transition-all ${
              activeTab === 'incidents' ? 'bg-[#1570EF] text-white font-bold' : 'text-[#667085] hover:text-[#101828]'
            }`}
          >
            <AlertTriangle className="h-3.5 w-3.5" /> Incident Logs
          </button>
        </div>

        {/* Tab Content */}
        <div className="flex-1 overflow-y-auto p-6 space-y-4">
          {/* 1. OVERVIEW */}
          {activeTab === 'overview' && (
            <div className="space-y-4 text-xs">
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <div className="rounded-2xl border border-[#EAECF0] bg-[#F9FAFB] p-4 space-y-2">
                  <div className="text-[#667085] font-semibold">Primary Care Providers</div>
                  <div className="font-bold text-[#101828] text-sm">Dr. Robert Chen, MD</div>
                  <div className="text-[#667085]">Milwaukee Internal Medicine &bull; NPI: 1982736450</div>
                  <div className="text-[#1570EF] font-mono mt-1">Supervising RN: Rachel Vance, RN</div>
                </div>

                <div className="rounded-2xl border border-[#EAECF0] bg-[#F9FAFB] p-4 space-y-2">
                  <div className="text-[#667085] font-semibold">Medicaid & Authorization</div>
                  <div className="font-bold text-[#101828] text-sm">Wisconsin Title XIX (T19) Fee-for-Service</div>
                  <div className="text-[#667085]">PA #99214 &bull; 28.5 hrs/wk (114 units/wk)</div>
                  <div className="text-[#027A48] flex items-center gap-1 font-semibold mt-1">
                    <CheckCircle2 className="h-3.5 w-3.5" /> Eligibility Active Through Dec 2026
                  </div>
                </div>

                <div className="rounded-2xl border border-[#EAECF0] bg-[#F9FAFB] p-4 space-y-2">
                  <div className="text-[#667085] font-semibold">Advance Directives & Safety</div>
                  <div className="font-bold text-[#B54708] text-sm">DNR (Do Not Resuscitate) on File</div>
                  <div className="text-[#667085]">Allergies: Penicillin (Severe Angioedema)</div>
                  <div className="text-[#3E4784] font-mono mt-1">Wisconsin POLST Signed 2026-01-15</div>
                </div>
              </div>

              {/* Longitudinal Health Timeline */}
              <div className="rounded-2xl border border-[#EAECF0] bg-[#F9FAFB] p-4 space-y-3">
                <div className="flex items-center justify-between border-b border-[#EAECF0] pb-2">
                  <span className="font-bold text-[#344054]">Longitudinal Vitals & Clinical Trend (Last 7 Days)</span>
                  <span className="font-mono text-[#1570EF] text-[11px]">Daily BLE Sync Active</span>
                </div>
                <div className="grid grid-cols-2 md:grid-cols-4 gap-3 text-center">
                  <div className="rounded-xl border border-[#EAECF0] bg-white p-3">
                    <div className="text-[#667085] text-[11px]">Mean Blood Pressure</div>
                    <div className="text-lg font-bold text-[#027A48] font-mono">124/80</div>
                    <div className="text-[10px] text-[#667085]">Optimal (Target &lt; 130/85)</div>
                  </div>
                  <div className="rounded-xl border border-[#EAECF0] bg-white p-3">
                    <div className="text-[#667085] text-[11px]">Resting Pulse</div>
                    <div className="text-lg font-bold text-[#175CD3] font-mono">72 bpm</div>
                    <div className="text-[10px] text-[#667085]">Normal Sinus Rhythm</div>
                  </div>
                  <div className="rounded-xl border border-[#EAECF0] bg-white p-3">
                    <div className="text-[#667085] text-[11px]">Oxygen Saturation</div>
                    <div className="text-lg font-bold text-[#1570EF] font-mono">98%</div>
                    <div className="text-[10px] text-[#667085]">Room Air (PulseOx)</div>
                  </div>
                  <div className="rounded-xl border border-[#EAECF0] bg-white p-3">
                    <div className="text-[#667085] text-[11px]">EVV Shift Adherence</div>
                    <div className="text-lg font-bold text-[#5925DC] font-mono">100%</div>
                    <div className="text-[10px] text-[#667085]">Sandata Alt-EVV Certified</div>
                  </div>
                </div>
              </div>

              {/* Cryptographic Seal Card */}
              <div className="rounded-2xl border border-[#B2DDFF] bg-[#EFF8FF] p-4 flex items-center justify-between font-mono text-[11px]">
                <div className="flex items-center gap-2 text-[#175CD3]">
                  <Lock className="h-4 w-4" />
                  <span>Immutable EHR SHA-256 Seal: SEAL_EHR_79F218840C1A990B...</span>
                </div>
                <span className="text-[#667085]">Verified by did:integrity:68fed133...</span>
              </div>
            </div>
          )}

          {/* 2. DIAGNOSES */}
          {activeTab === 'diagnoses' && (
            <div className="space-y-3 text-xs">
              {[
                {
                  code: 'M19.90',
                  title: 'Primary osteoarthritis, unspecified site',
                  severity: 'Primary',
                  onset: '2022-04-10',
                  notes: 'Impairs ambulation and bathtub transfer; requires standby physical assist and walker.',
                },
                {
                  code: 'I10',
                  title: 'Essential (primary) hypertension',
                  severity: 'Secondary',
                  onset: '2019-11-03',
                  notes: 'Managed with Lisinopril 10mg daily. Daily morning blood pressure checks logged.',
                },
                {
                  code: 'E11.9',
                  title: 'Type 2 diabetes mellitus without complications',
                  severity: 'Secondary',
                  onset: '2021-08-14',
                  notes: 'Diet-controlled. Personal care plan includes diabetic meal preparation and skin inspection.',
                },
              ].map((dx) => (
                <div key={dx.code} className="rounded-2xl border border-[#EAECF0] bg-[#F9FAFB] p-4 space-y-1">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <span className="font-mono text-sm font-bold text-[#175CD3]">{dx.code}</span>
                      <span className="text-[#344054] font-bold">{dx.title}</span>
                    </div>
                    <span
                      className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                        dx.severity === 'Primary' ? 'bg-[#EFF8FF] text-[#175CD3] border border-[#B2DDFF]' : 'bg-[#F2F4F7] text-[#667085]'
                      }`}
                    >
                      {dx.severity}
                    </span>
                  </div>
                  <p className="text-[#667085]">{dx.notes}</p>
                  <div className="text-[10px] text-[#667085] font-mono pt-1">Diagnosed by: Dr. Robert Chen, MD &bull; Onset: {dx.onset}</div>
                </div>
              ))}
            </div>
          )}

          {/* 3. MEDICATIONS */}
          {activeTab === 'medications' && (
            <div className="space-y-3 text-xs">
              {[
                {
                  name: 'Apixaban (Eliquis)',
                  dosage: '5 mg',
                  route: 'Oral',
                  freq: 'Twice daily (08:00, 20:00)',
                  indication: 'Atrial Fibrillation / Stroke Prevention',
                  isHighRisk: true,
                  instructions: 'High-risk anticoagulant: observe for spontaneous bruising, epistaxis, or bleeding gums.',
                },
                {
                  name: 'Lisinopril',
                  dosage: '10 mg',
                  route: 'Oral',
                  freq: 'Once daily in morning (08:00)',
                  indication: 'Hypertension',
                  isHighRisk: false,
                  instructions: 'Hold if systolic BP < 100 mmHg and alert supervising RN.',
                },
                {
                  name: 'Acetaminophen (Tylenol)',
                  dosage: '500 mg',
                  route: 'Oral',
                  freq: 'PRN every 6 hours for knee arthralgia',
                  indication: 'Osteoarthritis Pain Relief',
                  isHighRisk: false,
                  instructions: 'Maximum 2,000 mg in 24 hours. Log in PCW shift note.',
                },
              ].map((med) => (
                <div
                  key={med.name}
                  className={`rounded-2xl border p-4 space-y-2 ${
                    med.isHighRisk
                      ? 'border-[#FEDF89] bg-[#FFFAEB]'
                      : 'border-[#EAECF0] bg-[#F9FAFB]'
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <Pill className={`h-4 w-4 ${med.isHighRisk ? 'text-[#B54708]' : 'text-[#1570EF]'}`} />
                      <span className="font-bold text-[#101828] text-sm">{med.name}</span>
                      <span className="font-mono text-[#667085]">({med.dosage} - {med.route})</span>
                    </div>
                    {med.isHighRisk && (
                      <span className="rounded-full bg-[#FFFAEB] px-2 py-0.5 text-[10px] font-bold text-[#B54708] border border-[#FEDF89]">
                        HIGH RISK MEDICATION
                      </span>
                    )}
                  </div>
                  <div className="text-[#475467] font-semibold">Frequency: {med.freq} &bull; Indication: {med.indication}</div>
                  <p className="text-[#667085] text-[11px]">{med.instructions}</p>
                </div>
              ))}
            </div>
          )}

          {/* 4. SOAP NOTES */}
          {activeTab === 'soap_notes' && (
            <div className="space-y-4 text-xs">
              {/* Add Note Form */}
              <form onSubmit={handleAddSOAP} className="rounded-2xl border border-[#D0D5DD] bg-[#F9FAFB] p-4 space-y-3">
                <div className="flex items-center justify-between">
                  <span className="font-bold text-[#344054] flex items-center gap-1.5">
                    <Plus className="h-4 w-4 text-[#1570EF]" /> New RN Clinical SOAP Progress Note
                  </span>
                  <span className="text-[#667085] text-[11px]">Author: Rachel Vance, RN</span>
                </div>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between gap-2 min-h-[20px]">
                      <label htmlFor="soap-subjective-input" className="text-[11px] font-semibold text-[#344054]">
                        Subjective
                      </label>
                      {context.lastAutofilledFields.includes('soapSubjective') && (
                        <span className="rounded-full bg-[#EFF8FF] px-2 py-0.5 text-[9px] font-mono font-bold text-[#175CD3] border border-[#B2DDFF] inline-flex items-center gap-1 shrink-0">
                          <Sparkles className="h-2.5 w-2.5" /> Auto-filled by Nurse Rachel
                        </span>
                      )}
                    </div>
                    <textarea
                      id="soap-subjective-input"
                      placeholder="Subjective (client complaints, reported symptoms, caregiver input)..."
                      value={newSoapSubjective}
                      onChange={(e) => setNewSoapSubjective(e.target.value)}
                      className={`w-full rounded-xl border bg-white p-2.5 text-[#344054] focus:border-[#84CAFF] focus:outline-none h-24 text-xs transition-all ${
                        context.lastAutofilledFields.includes('soapSubjective')
                          ? 'border-[#1570EF] ring-2 ring-[#D1E9FF] bg-[#EFF8FF]'
                          : 'border-[#D0D5DD]'
                      }`}
                      required
                    />
                  </div>

                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between gap-2 min-h-[20px]">
                      <label htmlFor="soap-assessment-input" className="text-[11px] font-semibold text-[#344054]">
                        Assessment &amp; Plan
                      </label>
                      {context.lastAutofilledFields.includes('soapAssessment') && (
                        <span className="rounded-full bg-[#EFF8FF] px-2 py-0.5 text-[9px] font-mono font-bold text-[#175CD3] border border-[#B2DDFF] inline-flex items-center gap-1 shrink-0">
                          <Sparkles className="h-2.5 w-2.5" /> Auto-filled by Nurse Rachel
                        </span>
                      )}
                    </div>
                    <textarea
                      id="soap-assessment-input"
                      placeholder="Assessment & Plan (clinical evaluation, safety goals, order follow-ups)..."
                      value={newSoapAssessment}
                      onChange={(e) => setNewSoapAssessment(e.target.value)}
                      className={`w-full rounded-xl border bg-white p-2.5 text-[#344054] focus:border-[#84CAFF] focus:outline-none h-24 text-xs transition-all ${
                        context.lastAutofilledFields.includes('soapAssessment')
                          ? 'border-[#1570EF] ring-2 ring-[#D1E9FF] bg-[#EFF8FF]'
                          : 'border-[#D0D5DD]'
                      }`}
                      required
                    />
                  </div>
                </div>
                <button
                  type="submit"
                  className="rounded-xl bg-[#1570EF] px-4 py-2 text-xs font-bold text-white hover:bg-[#2E90FA] transition-all flex items-center gap-1.5"
                >
                  <Lock className="h-3.5 w-3.5" /> Sign & Cryptographically Seal SOAP Note
                </button>
              </form>

              {/* SOAP Note Timeline */}
              {soapList.map((note) => (
                <div key={note.id} className="rounded-2xl border border-[#EAECF0] bg-[#F9FAFB] p-4 space-y-2">
                  <div className="flex items-center justify-between border-b border-[#EAECF0] pb-2">
                    <div>
                      <span className="font-bold text-[#101828]">{note.type}</span>
                      <span className="text-[#667085] text-[11px] block">{note.author} &bull; {note.date}</span>
                    </div>
                    <span className="rounded bg-[#EFF8FF] px-2 py-0.5 text-[10px] font-mono text-[#1570EF] border border-[#D1E9FF]">
                      {note.seal}
                    </span>
                  </div>
                  <div className="space-y-1 pt-1">
                    <div><strong className="text-[#175CD3]">S:</strong> <span className="text-[#475467]">{note.subjective}</span></div>
                    <div><strong className="text-[#175CD3]">O:</strong> <span className="text-[#475467]">{note.objective}</span></div>
                    <div><strong className="text-[#175CD3]">A:</strong> <span className="text-[#475467]">{note.assessment}</span></div>
                    <div><strong className="text-[#175CD3]">P:</strong> <span className="text-[#475467]">{note.plan}</span></div>
                  </div>
                </div>
              ))}
            </div>
          )}

          {/* 5. WOUNDS */}
          {activeTab === 'wounds' && (
            <div className="space-y-3 text-xs">
              <div className="rounded-2xl border border-[#FEDF89] bg-[#FFFAEB] p-4 space-y-2">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <Shield className="h-4 w-4 text-[#B54708]" />
                    <span className="font-bold text-[#101828] text-sm">Sacral Area - Stage 2 Pressure Injury</span>
                  </div>
                  <span className="rounded bg-[#FFFAEB] px-2 py-0.5 text-[10px] font-bold text-[#B54708] border border-[#FEDF89]">
                    STAGE 2 ACTIVE
                  </span>
                </div>
                <div className="grid grid-cols-3 gap-2 text-center py-1">
                  <div className="rounded-lg bg-white p-2 border border-[#EAECF0]">
                    <span className="text-[#667085] text-[10px] block">Dimensions</span>
                    <span className="font-mono font-bold text-[#344054]">1.2 cm &times; 0.8 cm</span>
                  </div>
                  <div className="rounded-lg bg-white p-2 border border-[#EAECF0]">
                    <span className="text-[#667085] text-[10px] block">Wound Bed</span>
                    <span className="font-semibold text-[#027A48]">100% Granulation</span>
                  </div>
                  <div className="rounded-lg bg-white p-2 border border-[#EAECF0]">
                    <span className="text-[#667085] text-[10px] block">Drainage</span>
                    <span className="font-semibold text-[#475467]">Scant Serous</span>
                  </div>
                </div>
                <p className="text-[#475467]">
                  <strong>Treatment Care Plan:</strong> Cleanse with Normal Saline, apply skin barrier prep to periwound, cover with thin hydrocolloid dressing Q3D. PCW assists with Q2H repositioning while seated.
                </p>
                <div className="text-[10px] text-[#667085] font-mono">Assessed by: Rachel Vance, RN on 2026-11-04</div>
              </div>
            </div>
          )}

          {/* 6. INCIDENTS */}
          {activeTab === 'incidents' && (
            <div className="space-y-3 text-xs">
              <div className="rounded-2xl border border-[#EAECF0] bg-[#F9FAFB] p-4 space-y-2">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <AlertTriangle className="h-4 w-4 text-[#3E4784]" />
                    <span className="font-bold text-[#101828]">Assisted Gentle Lowering to Floor</span>
                  </div>
                  <span className="rounded bg-[#F2F4F7] px-2 py-0.5 text-[10px] text-[#667085]">
                    Resolved &bull; Non-Reportable
                  </span>
                </div>
                <p className="text-[#475467]">
                  During bedroom ambulation, client reported sudden knee buckle. Caregiver Brenda Thorne, PCW properly used gait belt to gently guide client to carpeted floor without impact. Zero injury or head contact.
                </p>
                <div className="text-[#667085] font-mono text-[11px]">
                  Vitals Post-Event: BP 128/82, HR 76 &bull; Supervising RN & Family notified within 15 minutes.
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="flex items-center justify-between border-t border-[#EAECF0] bg-[#F9FAFB] px-6 py-3 text-xs text-[#667085]">
          <div className="flex items-center gap-2 font-mono">
            <Lock className="h-3.5 w-3.5 text-[#1570EF]" />
            <span>HL7 FHIR R4 & Wisconsin ForwardHealth EHR Compliant &bull; HIPAA Encrypted</span>
          </div>
          <span className="text-[#667085] text-[11px]">Auto-Synced with Edge Vault</span>
        </div>
      </div>
    </div>
  );
};
