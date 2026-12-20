import React, { useState, useEffect } from 'react';
import {
  X,
  MapPin,
  Mic,
  CheckCircle2,
  Camera,
  Pill,
  Send,
  Lock,
  Navigation,
  Clock,
  Shield,
  UserCheck,
} from 'lucide-react';
import { usePageContext } from '../context/PageContext';

interface RNFieldMobileModalProps {
  isOpen: boolean;
  onClose: () => void;
  rnName?: string;
  rnLicense?: string;
  embedded?: boolean;
}

export const RNFieldMobileModal: React.FC<RNFieldMobileModalProps> = ({
  isOpen,
  onClose,
  rnName = 'Rachel Vance, RN, BSN',
  rnLicense = 'WI-RN-88412',
  embedded = false,
}) => {
  const { setPartialContext, registerAction, highlightFields, context } = usePageContext();

  const [isAmbientListening, setIsAmbientListening] = useState<boolean>(true);
  const [ambientTranscript, setAmbientTranscript] = useState<string>(
    "RN Rachel: 'Let's inspect the sacral dressing... no erythema spreading, healing nicely with a 95% pink granulation bed. BP is 126/80, pulse 74. PCW Brenda demonstrated safe gait-belt pivot transfer.'"
  );

  // 4 Simultaneous Forms Auto-Filled by Ambient Scribe
  const [formsStatus] = useState({
    soap_note: {
      title: 'SOAP Progress Note (DHS 105.17)',
      status: '100% READY',
      detail: 'Subjective, Objective, Assessment & Plan auto-synthesized from visit audio',
      complete: true,
    },
    wi_pcst: {
      title: 'WI PCST Screening (Form F-11133)',
      status: '100% SCORED',
      detail: '28.5 hrs/wk (114 units T1019) calculated · Bathing: 3, Dressing: 3, Transfers: 2',
      complete: true,
    },
    wi_parf: {
      title: 'ForwardHealth PA/RF (Form F-11018)',
      status: '100% MAPPED',
      detail: '25/25 statutory fields verified · ICD-10 M19.90, L89.152 · 2,964 units requested',
      complete: true,
    },
    pcw_cosign: {
      title: 'PCW Competency Co-Sign (DHS 105.17(2)(b))',
      status: '5/5 OBSERVED',
      detail: 'Brenda Clark, PCW passed Gait Belt, Infection Control, Sacral Offloading & EVV',
      complete: true,
    },
  });

  const [woundScan] = useState({
    location: 'Sacral Decubitus Ulcer (Coccyx)',
    stage: 'Stage 2 Controlled',
    dimensions: '1.8 × 1.2 × 0.1 cm',
    delta: 'Contracted -14% vs Day 30',
    granulation: '95% Pink Granulation Bed · Minimal Serosanguinous Exudate',
    protocol: 'Duoderm Hydrocolloid Q72H Affirmed',
  });

  const [isSealedAndDispatched, setIsSealedAndDispatched] = useState<boolean>(false);
  const [sealHash, setSealHash] = useState<string>('');

  // Sync context with Nurse Rachel Copilot
  useEffect(() => {
    if (isOpen) {
      setPartialContext({
        currentView: 'agency_admin',
        activeModal: 'rn_field_mobile',
        activeTab: 'ambient_scribe',
        viewTitle: `RN Field Mobile Companion (${rnName})`,
        formState: {
          isAmbientListening,
          formsStatus,
          woundScan,
          isSealedAndDispatched,
        },
      });
    }
  }, [isOpen, isAmbientListening, formsStatus, woundScan, isSealedAndDispatched, rnName, setPartialContext]);

  // Register Copilot actions for Zero-Burden RN Field Mode
  useEffect(() => {
    if (!isOpen) return;

    const unregisterAmbient = registerAction('runAmbientRNVisitScribe', () => {
      setIsAmbientListening(true);
      setAmbientTranscript(
        "RN Rachel (Auto-Scribed): 'Completed 60-day DHS 105.17 supervisory review at Eleanor Jenkins residence. Sacral Stage 2 ulcer contracted to 1.8x1.2x0.1cm. Eliquis 5mg BID reconciled with zero bruising. PCW Brenda Clark competency verified across all 5 delegated ADLs.'"
      );
      highlightFields(['ambient_scribe_card', 'four_forms_grid', 'wound_scanner_card']);
      return { success: true };
    });

    const unregisterSealAll = registerAction('sealAllFieldVisitForms', () => {
      handleSealAndDispatchAll();
      return { success: true };
    });

    return () => {
      unregisterAmbient();
      unregisterSealAll();
    };
  }, [isOpen, registerAction, highlightFields]);

  if (!isOpen) return null;

  const handleSealAndDispatchAll = () => {
    const hex = Math.floor(100000000 + Math.random() * 900000000)
      .toString(16)
      .toUpperCase();
    setSealHash(`SEAL_RN_FIELD_${hex}_MMIS_VERIFIED`);
    setIsSealedAndDispatched(true);
    highlightFields(['dispatch_confirmation_banner']);
  };

  const isHighlighted = (key: string) => context.lastAutofilledFields.includes(key);

  return (
    <div className={embedded ? 'w-full flex justify-center py-1' : 'fixed inset-0 z-50 flex items-center justify-center bg-[#344054]/60 p-3 backdrop-blur-md animate-fade-in'}>
      {/* Mobile Device Frame Simulation (Responsive Full-Height Card) */}
      <div className={embedded ? 'flex h-[calc(100vh-9.5rem)] min-h-[640px] w-full max-w-md flex-col rounded-[32px] border-2 border-[#D0D5DD] bg-[#F9FAFB] shadow-md overflow-hidden' : 'flex h-[94vh] w-full max-w-md flex-col rounded-[32px] border-2 border-[#D0D5DD] bg-[#F9FAFB] shadow-2xl overflow-hidden'}>
        {/* Top Mobile Status & EVV Geofence Header */}
        <div className="border-b border-[#EAECF0] bg-white px-5 py-3.5">
          <div className="flex items-center justify-between text-[10px] font-mono text-[#1570EF] mb-2">
            <span className="flex items-center gap-1">
              <Shield className="h-3 w-3" /> WISCONSIN TITLE XIX EVV &bull; SANDATA v3.4
            </span>
            <span className="rounded-full bg-[#ECFDF3] px-2 py-0.5 text-[#027A48] border border-[#A6F4C5] font-bold">
              GPS ±6ft LOCKED
            </span>
          </div>

          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2.5">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#EFF8FF] text-[#175CD3] font-bold text-xs border border-[#B2DDFF]">
                RV
              </div>
              <div>
                <div className="flex items-center gap-1.5">
                  <h2 className="text-sm font-bold text-[#101828]">{rnName}</h2>
                  <span className="rounded bg-[#EFF8FF] px-1.5 py-0.2 text-[9px] font-mono font-bold text-[#175CD3]">
                    FIELD MODE
                  </span>
                </div>
                <p className="text-[11px] text-[#667085] font-mono">
                  License: {rnLicense} &bull; Zero-Burden Scribe
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={onClose}
              className="rounded-xl p-1.5 text-[#667085] hover:bg-[#F2F4F7] hover:text-[#101828]"
            >
              <X className="h-5 w-5" />
            </button>
          </div>

          <div className="mt-2.5 flex items-center justify-between rounded-xl bg-[#F9FAFB] border border-[#EAECF0] px-3 py-1.5 text-[11px]">
            <span className="flex items-center gap-1.5 text-[#344054] truncate">
              <MapPin className="h-3.5 w-3.5 text-[#027A48] shrink-0" />
              Eleanor Jenkins Home &bull; 2418 N Prospect Ave
            </span>
            <span className="text-[10px] font-mono text-[#027A48] shrink-0">Offline Cache Ready</span>
          </div>
        </div>

        {/* Scrollable Mobile Field Workspace */}
        <div className="flex-1 overflow-y-auto p-4 space-y-4 text-xs">
          {/* 1. TODAY'S RN FIELD ROUTE KANBAN */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-bold uppercase tracking-wider text-[#475467] flex items-center gap-1.5">
                <Navigation className="h-3.5 w-3.5 text-[#1570EF]" /> Today&apos;s RN Field Route Kanban
              </span>
              <div className="flex gap-1 text-[10px] font-mono">
                <span className="rounded bg-[#ECFDF3] px-1.5 py-0.5 text-[#027A48]">1 Active</span>
                <span className="rounded bg-[#F2F4F7] px-1.5 py-0.5 text-[#475467]">1 Next</span>
                <span className="rounded bg-[#F2F4F7] px-1.5 py-0.5 text-[#667085]">1 Done</span>
              </div>
            </div>

            {/* Active Visit Card */}
            <div className="rounded-2xl border-2 border-[#84CAFF] bg-white p-3.5 space-y-2 shadow-lg">
              <div className="flex items-center justify-between">
                <span className="text-[10px] font-mono font-bold uppercase text-[#1570EF] flex items-center gap-1">
                  <span className="h-2 w-2 rounded-full bg-[#1570EF] animate-ping" /> Active Clinical Encounter
                </span>
                <span className="rounded-full bg-[#FFFAEB] px-2 py-0.5 text-[10px] font-bold text-[#B54708] border border-[#FEDF89]">
                  DHS 105.17 Day 58/60
                </span>
              </div>
              <div>
                <h3 className="text-sm font-bold text-[#101828]">Eleanor M. Jenkins (84y/o &bull; MID: WI9840218843)</h3>
                <p className="text-[11px] text-[#475467]">
                  60-Day RN Supervisory Visit + Stage 2 Sacral Wound Evaluation
                </p>
              </div>
              <div className="flex flex-wrap gap-1.5 text-[10px]">
                <span className="rounded-lg bg-[#F9FAFB] px-2 py-1 text-[#475467] border border-[#EAECF0] flex items-center gap-1">
                  <Clock className="h-3 w-3 text-[#1570EF]" /> Elapsed: 38m
                </span>
                <span className="rounded-lg bg-[#F9FAFB] px-2 py-1 text-[#027A48] border border-[#A6F4C5] flex items-center gap-1">
                  <UserCheck className="h-3 w-3" /> PCW Brenda Clark On-Site
                </span>
              </div>
            </div>

            {/* Queued & Completed Route Mini-Cards */}
            <div className="grid grid-cols-2 gap-2">
              <div className="rounded-xl border border-[#EAECF0] bg-white p-2.5">
                <div className="text-[10px] font-mono text-[#1570EF] font-bold">UP NEXT &bull; 11:30 AM</div>
                <div className="font-bold text-[#344054] truncate">Dorothy Zimmerman</div>
                <div className="text-[10px] text-[#667085] truncate">SOC Admission &amp; WI PCST</div>
              </div>
              <div className="rounded-xl border border-[#EAECF0] bg-[#F9FAFB] p-2.5 opacity-80">
                <div className="text-[10px] font-mono text-[#027A48] font-bold">DONE &bull; 09:15 AM</div>
                <div className="font-bold text-[#475467] truncate">Arthur Kowalski</div>
                <div className="text-[10px] text-[#667085] truncate">Post-Discharge Med Rec</div>
              </div>
            </div>
          </div>

          {/* 2. ZERO-BURDEN AMBIENT VISIT SCRIBE (AUTO-FILLING 4 FORMS SIMULTANEOUSLY) */}
          <div
            className={`rounded-2xl border p-3.5 space-y-3 transition-all ${
              isHighlighted('ambient_scribe_card')
                ? 'border-[#1570EF] ring-2 ring-teal-400/50 bg-[#EFF8FF]'
                : 'border-[#EAECF0] bg-white'
            }`}
          >
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-[#EFF8FF] text-[#175CD3]">
                  <Mic className="h-4 w-4 animate-pulse" />
                </div>
                <div>
                  <h4 className="font-bold text-[#101828] text-xs">Zero-Burden Ambient Visit Scribe</h4>
                  <p className="text-[10px] text-[#1570EF] font-mono">
                    Auto-filling 4 state &amp; clinical forms simultaneously
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setIsAmbientListening((prev) => !prev)}
                className={`rounded-lg px-2.5 py-1 text-[10px] font-bold transition-all ${
                  isAmbientListening
                    ? 'bg-[#ECFDF3] text-[#027A48] border border-[#A6F4C5]'
                    : 'bg-[#F2F4F7] text-[#667085]'
                }`}
              >
                {isAmbientListening ? '● Live Scribe ON' : 'Paused'}
              </button>
            </div>

            {/* Live Transcript Box */}
            <div className="rounded-xl bg-[#F9FAFB] border border-[#EAECF0] p-2.5 text-[11px] text-[#475467] italic leading-relaxed">
              {ambientTranscript}
              <div className="mt-1 text-[10px] font-mono text-[#1570EF] not-italic font-semibold">
                &rarr; Auto-mapped to SOAP Objective, Wound Tracker, PCST F-11133 &amp; PA/RF F-11018
              </div>
            </div>

            {/* 4 Simultaneous Form Progress Cards */}
            <div className="space-y-1.5">
              {Object.entries(formsStatus).map(([key, form]) => (
                <div
                  key={key}
                  className="flex items-center justify-between rounded-xl border border-[#EAECF0] bg-[#F9FAFB] px-3 py-2"
                >
                  <div className="pr-2">
                    <div className="font-bold text-[#101828] text-[11px] flex items-center gap-1.5">
                      <CheckCircle2 className="h-3.5 w-3.5 text-[#027A48] shrink-0" />
                      {form.title}
                    </div>
                    <div className="text-[10px] text-[#667085]">{form.detail}</div>
                  </div>
                  <span className="shrink-0 rounded-md bg-[#ECFDF3] px-2 py-0.5 font-mono text-[9px] font-bold text-[#027A48] border border-[#A6F4C5]">
                    {form.status}
                  </span>
                </div>
              ))}
            </div>
          </div>

          {/* 3. AI VISION WOUND & MEDICATION SCANNER */}
          <div className="rounded-2xl border border-[#EAECF0] bg-white p-3.5 space-y-3">
            <div className="flex items-center justify-between">
              <span className="font-bold text-[#344054] flex items-center gap-1.5 text-xs">
                <Camera className="h-4 w-4 text-[#1570EF]" /> AI Vision Wound &amp; Med Scanner
              </span>
              <span className="text-[10px] font-mono text-[#1570EF]">Clinical AR v2.1</span>
            </div>

            {/* Wound Auto-Measurement Card */}
            <div className="rounded-xl border border-[#EAECF0] bg-[#F9FAFB] p-3 space-y-1.5">
              <div className="flex items-center justify-between">
                <span className="font-bold text-[#101828]">{woundScan.location}</span>
                <span className="rounded bg-[#ECFDF3] px-2 py-0.5 text-[10px] font-bold text-[#027A48] border border-[#A6F4C5]">
                  {woundScan.stage}
                </span>
              </div>
              <div className="grid grid-cols-2 gap-2 pt-1">
                <div className="rounded-lg bg-white p-2 border border-[#EAECF0]">
                  <div className="text-[9px] font-mono text-[#667085]">AUTO-MEASURED AREA</div>
                  <div className="text-xs font-bold text-[#175CD3] font-mono">{woundScan.dimensions}</div>
                  <div className="text-[10px] text-[#027A48]">{woundScan.delta}</div>
                </div>
                <div className="rounded-lg bg-white p-2 border border-[#EAECF0]">
                  <div className="text-[9px] font-mono text-[#667085]">TISSUE MORPHOLOGY</div>
                  <div className="text-[11px] font-semibold text-[#344054]">{woundScan.granulation}</div>
                </div>
              </div>
            </div>

            {/* High-Risk Med Barcode / OCR Card */}
            <div className="flex items-center justify-between rounded-xl border border-[#FEDF89] bg-[#FFFAEB] px-3 py-2">
              <div className="flex items-center gap-2">
                <Pill className="h-4 w-4 text-[#B54708] shrink-0" />
                <div>
                  <div className="font-bold text-[#101828] text-[11px]">
                    Apixaban (Eliquis) 5mg PO BID &bull; Reconciled
                  </div>
                  <div className="text-[10px] text-[#93370D]">
                    Zero petechiae or ecchymosis observed on skin check
                  </div>
                </div>
              </div>
              <span className="rounded bg-[#ECFDF3] px-1.5 py-0.5 text-[9px] font-mono text-[#027A48]">
                VERIFIED
              </span>
            </div>
          </div>

          {/* 4. ONE-SWIPE VISIT SIGN-OFF & DISPATCH */}
          <div className="rounded-2xl border border-[#B2DDFF] bg-white p-3.5 space-y-3">
            <div className="flex items-center justify-between">
              <span className="font-bold text-[#101828] flex items-center gap-1.5">
                <Lock className="h-4 w-4 text-[#1570EF]" /> One-Tap Visit Attestation &amp; Dispatch
              </span>
              <span className="text-[10px] font-mono text-[#1570EF]">ESIGN / UETA</span>
            </div>

            <div className="grid grid-cols-2 gap-2 text-center">
              <div className="rounded-xl border border-dashed border-[#D0D5DD] bg-[#F9FAFB] p-2">
                <div className="text-[9px] text-[#667085]">SUPERVISING RN SIGNATURE</div>
                <div className="font-serif italic text-[#175CD3] text-sm py-1">/s/ Rachel Vance, RN</div>
                <div className="text-[9px] font-mono text-[#027A48]">WI-RN-88412 Verified</div>
              </div>
              <div className="rounded-xl border border-dashed border-[#D0D5DD] bg-[#F9FAFB] p-2">
                <div className="text-[9px] text-[#667085]">CLIENT / POA TOUCH SIGN</div>
                <div className="font-serif italic text-[#175CD3] text-sm py-1">/s/ Eleanor M. Jenkins</div>
                <div className="text-[9px] font-mono text-[#027A48]">Biometric Touch Verified</div>
              </div>
            </div>

            <button
              type="button"
              onClick={handleSealAndDispatchAll}
              className="w-full rounded-xl bg-gradient-to-r from-[#1570EF] to-[#1570EF] py-3 text-xs font-bold text-white shadow-lg hover:brightness-110 transition-all flex items-center justify-center gap-2"
            >
              <Send className="h-4 w-4" />
              {isSealedAndDispatched
                ? 'All 4 Forms Sealed & Transmitted to ForwardHealth MMIS'
                : 'Seal All 4 Forms & eFax CMS-485 to Dr. Chen'}
            </button>

            {isSealedAndDispatched && (
              <div className="rounded-xl border border-[#A6F4C5] bg-[#ECFDF3] p-2.5 text-[10px] font-mono text-[#027A48] space-y-1 animate-fade-in">
                <div className="font-bold text-[#027A48]">
                  ✓ ZERO-BURDEN VISIT COMPLETE &bull; 60-DAY CLOCK RESET (0/60 DAYS)
                </div>
                <div>Cryptographic Seal: {sealHash}</div>
                <div className="text-[#475467]">
                  &bull; SOAP Note + Wound Eval committed to EHR Vault
                  <br />
                  &bull; WI PCST (F-11133) + PA/RF (F-11018) transmitted to ForwardHealth
                  <br />
                  &bull; CMS-485 eFaxed to Dr. Robert Chen, MD (414-555-0144)
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
