import React, { useState, useEffect, useRef } from 'react';
import {
  Sparkles,
  Mic,
  MicOff,
  Send,
  Scale,
  CheckCircle2,
  Eye,
  Shield,
  Minimize2,
  Camera,
  Cpu,
  RefreshCw,
  Crosshair,
} from 'lucide-react';
import { usePageContext } from '../context/PageContext';
import { CopilotChatMessage, SuggestedCopilotAction } from '../types/agentContext';
import {
  UIPerceptionEngine,
  MachinePerceptionSnapshot,
  VisualPerceptionSnapshot,
  InteractiveDOMNode,
} from '../services/uiPerceptionEngine';
import { sendToNurseRachel } from '../services/nurseRachelAgent';

type CopilotViewTab = 'chat' | 'perception_dual';

export const NurseRachelCopilot: React.FC = () => {
  const {
    context,
    executeAction,
    highlightFields,
    isCopilotOpen,
    toggleCopilot,
  } = usePageContext();

  const [activeTab, setActiveTab] = useState<CopilotViewTab>('chat');
  const [inputMessage, setInputMessage] = useState<string>('');
  const [isListening, setIsListening] = useState<boolean>(false);
  const [isContextInspectorOpen, setIsContextInspectorOpen] = useState<boolean>(false);

  // Dual Perception Telemetry States
  const [machineState, setMachineState] = useState<MachinePerceptionSnapshot | null>(null);
  const [visualState, setVisualState] = useState<VisualPerceptionSnapshot | null>(null);
  const [isScanningPerception, setIsScanningPerception] = useState<boolean>(false);
  const [selectedNode, setSelectedNode] = useState<InteractiveDOMNode | null>(null);

  const [chatMessages, setChatMessages] = useState<CopilotChatMessage[]>([
    {
      id: 'msg_welcome',
      sender: 'agent',
      text: `Hello! I am Nurse Rachel, your autonomous clinical copilot. I am actively tracking your screen context (${context.viewTitle}). You can ask me to auto-fill clinical forms, reconcile medications, match caregivers, or inspect the interface through dual-modality vision & machine telemetry.`,
      timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
    },
  ]);

  const messagesEndRef = useRef<HTMLDivElement | null>(null);

  // Auto-scroll chat to bottom
  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [chatMessages, isCopilotOpen]);

  // Refresh dual perception on tab switch or manual refresh
  const triggerPerceptionScan = async () => {
    setIsScanningPerception(true);
    try {
      const machine = UIPerceptionEngine.captureMachineState(context.activeModal);
      const visual = await UIPerceptionEngine.captureVisualStateWithSoM();
      setMachineState(machine);
      setVisualState(visual);
    } catch (err) {
      console.error('Error during perception scan:', err);
    } finally {
      setIsScanningPerception(false);
    }
  };

  useEffect(() => {
    if (activeTab === 'perception_dual') {
      triggerPerceptionScan();
    }
  }, [activeTab, context.currentView, context.activeTab]);

  // Generate context-aware suggested actions dynamically
  const getContextualActions = (): SuggestedCopilotAction[] => {
    const { currentView, activeTab: pageTab, activeModal } = context;

    // 1. EHR Console
    if (currentView === 'ehr' || activeModal === 'ehr') {
      if (pageTab === 'soap_notes') {
        return [
          {
            id: 'autofill_soap_supervisory',
            label: 'Auto-Fill 60-Day Supervisory SOAP Note',
            description: 'Wis. DHS 105.17(2)(b) compliant RN progress evaluation',
            category: 'autofill',
            icon: 'FileText',
          },
          {
            id: 'autofill_soap_wound',
            label: 'Auto-Fill Stage 2 Wound Dressing Note',
            description: 'Normal saline cleanse, hydrocolloid dressing reapplication',
            category: 'autofill',
            icon: 'Activity',
          },
          {
            id: 'autofill_soap_routine',
            label: 'Auto-Fill Routine PCW Supervision Note',
            description: 'Affirms personal care worker ADL competence and attendance',
            category: 'autofill',
            icon: 'CheckCircle2',
          },
        ];
      }
      return [
        {
          id: 'switch_to_soap_notes',
          label: 'Open SOAP Notes & Document',
          description: 'Switch to clinical notes tab to sign supervisory report',
          category: 'workflow',
          icon: 'PenTool',
        },
        {
          id: 'check_med_interactions',
          label: 'Audit Eliquis High-Risk Drug Interactions',
          description: 'Reconcile anticoagulant against OTC NSAID hazards',
          category: 'clinical',
          icon: 'AlertTriangle',
        },
        {
          id: 'add_t2d_diagnosis',
          label: 'Add T2D Diagnosis (ICD-10 E11.9)',
          description: 'Append secondary chronic diagnosis to patient chart',
          category: 'autofill',
          icon: 'Stethoscope',
        },
      ];
    }

    // 2. CRM Referral Pipeline & Matcher
    if (currentView === 'crm' || activeModal === 'crm') {
      if (pageTab === 'caregiver_matcher') {
        return [
          {
            id: 'filter_bilingual_caregivers',
            label: 'Filter: 10 Miles + Spanish Speaking',
            description: 'Haversine radius filter with bilingual skill weighting',
            category: 'workflow',
            icon: 'UserCheck',
          },
          {
            id: 'filter_hoyer_caregivers',
            label: 'Filter: Hoyer Lift & Dementia Certified',
            description: 'Constrain search to advanced mechanical transfer credentials',
            category: 'workflow',
            icon: 'CheckCircle2',
          },
        ];
      }
      return [
        {
          id: 'advance_arthur_lead',
          label: 'Advance Arthur Kowalski to Scheduled',
          description: 'Progress lead from Eligibility Verified to Assessment Scheduled',
          category: 'workflow',
          icon: 'ArrowRight',
        },
        {
          id: 'switch_to_matcher',
          label: 'Open GPS Caregiver Matcher',
          description: 'Run Haversine radius matching for active referral leads',
          category: 'workflow',
          icon: 'UserCheck',
        },
        {
          id: 'draft_msw_outreach',
          label: 'Draft Hospital MSW Outreach Note',
          description: 'Prepare coordination message for Froedtert discharge planner',
          category: 'autofill',
          icon: 'PhoneCall',
        },
      ];
    }

    // 3. Client Kiosk
    if (currentView === 'kiosk') {
      return [
        {
          id: 'autofill_kiosk_vitals',
          label: 'Auto-Fill Morning Vitals (122/80, HR 74)',
          description: 'Populate daily vitals form with nominal blood pressure & pulse',
          category: 'autofill',
          icon: 'Activity',
        },
        {
          id: 'complete_morning_adls',
          label: 'Affirm Morning Bathing & Dressing ADLs',
          description: 'Check off morning personal care routine tasks',
          category: 'autofill',
          icon: 'CheckCircle2',
        },
        {
          id: 'call_supervising_rn',
          label: 'Initiate Telehealth Call with RN Rachel',
          description: 'Open secure WebRTC video room with case manager',
          category: 'workflow',
          icon: 'PhoneCall',
        },
      ];
    }

    // 4. Fillable PDF E-Sign
    if (currentView === 'pdf_esign' || activeModal === 'pdf_esign') {
      return [
        {
          id: 'autofill_parf',
          label: 'Auto-Fill ForwardHealth PA/RF (F-11018)',
          description: 'Populate T1019 units, ICD-10s, and DHS 107.112 medical necessity',
          category: 'autofill',
          icon: 'FileText',
        },
        {
          id: 'autofill_cms_485',
          label: 'Auto-Fill CMS-485 Plan of Care',
          description: 'Populate diagnosis, 28.5 hr/wk orders, and 30-day F2F encounter',
          category: 'autofill',
          icon: 'FileText',
        },
        {
          id: 'autofill_pcst',
          label: 'Auto-Fill WI PCST (Form F-11133)',
          description: 'Populate ADL functional scores and calculated weekly hours',
          category: 'autofill',
          icon: 'CheckCircle2',
        },
      ];
    }

    // Default Fallback Actions
    return [
      {
        id: 'open_ehr_console',
        label: 'Open EHR Chart (Eleanor Jenkins)',
        description: 'Review longitudinal medical history, ICD-10s, and SOAP notes',
        category: 'workflow',
        icon: 'Stethoscope',
      },
      {
        id: 'open_crm_pipeline',
        label: 'Open Agency CRM & Intake Funnel',
        description: 'Track referral conversion and match PCW caregivers',
        category: 'workflow',
        icon: 'Layers',
      },
      {
        id: 'cite_cures_act',
        label: 'Cite 21st Century Cures Act EVV Rules',
        description: 'Review mandatory 6 parameters for personal care billing',
        category: 'regulatory',
        icon: 'Scale',
      },
    ];
  };

  const currentActions = getContextualActions();

  // Voice Recognition Handler
  const toggleVoice = () => {
    const SpeechRecognition =
      (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;

    if (!SpeechRecognition) {
      alert('Voice recognition is not supported in this browser. Please type your command.');
      return;
    }

    if (!isListening) {
      try {
        const recognition = new SpeechRecognition();
        recognition.continuous = false;
        recognition.interimResults = false;
        recognition.lang = 'en-US';

        recognition.onstart = () => setIsListening(true);
        recognition.onresult = (event: any) => {
          const transcript = event.results[0][0].transcript;
          setInputMessage(transcript);
          handleUserCommand(transcript);
        };
        recognition.onerror = () => setIsListening(false);
        recognition.onend = () => setIsListening(false);

        recognition.start();
      } catch (err) {
        setIsListening(false);
      }
    } else {
      setIsListening(false);
    }
  };

  // Primary Agent Reasoning & Action Execution Engine
  const handleUserCommand = async (rawText: string) => {
    const text = rawText.trim();
    if (!text) return;

    const timestamp = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });

    // Append user message
    const userMsg: CopilotChatMessage = {
      id: `user_${Date.now()}`,
      sender: 'user',
      text,
      timestamp,
    };
    setChatMessages((prev) => [...prev, userMsg]);
    setInputMessage('');

    const lower = text.toLowerCase();

    // 1. Clinical Safety Guardrail
    if (
      lower.includes('prescribe') ||
      lower.includes('insulin dose') ||
      lower.includes('change medication') ||
      lower.includes('diagnose cancer')
    ) {
      setChatMessages((prev) => [
        ...prev,
        {
          id: `agent_${Date.now()}`,
          sender: 'agent',
          text: '⚠️ Clinical Boundary Alert: Under Wisconsin Administrative Code § DHS 105.17 and Board of Nursing standards, I cannot prescribe pharmaceuticals or independently establish medical diagnoses. I have alerted your supervising RN. If this is a life-threatening crisis, press the Red Emergency 911 button.',
          timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
        },
      ]);
      return;
    }

    // 2. Intent: Auto-fill SOAP note for 60-day supervisory review
    if (
      lower.includes('supervisory') ||
      (lower.includes('soap') && lower.includes('60')) ||
      lower.includes('autofill_soap_supervisory') ||
      (lower.includes('fill') && lower.includes('soap'))
    ) {
      const subjective =
        'Client Eleanor M. Jenkins reports steady improvement in bilateral knee flexion with morning physical therapy. Denies chest pain, nocturnal dyspnea, or dizziness. Expresses complete satisfaction with assigned personal care worker Maria.';
      const objective =
        'BP 126/80 mmHg, HR 74 bpm, SpO2 98% on room air. Ambulated 45 feet across living room with rolling walker. Sacral Stage 2 pressure ulcer dressing clean, dry, and intact. PCW attendance verified against Sandata EVV.';
      const assessment =
        'Client remains medically stable and safely maintained in her private residence under current 28.5 hr/wk Title XIX Personal Care Service plan. Meets Wisconsin PCST eligibility criteria without need for acute level of care escalation.';
      const plan =
        'Continue active Wisconsin ForwardHealth T1019 personal care plan (28.5 hrs/week). Continue weekly wound cleansing and hydrocolloid dressing changes. Next on-site supervisory review scheduled in 60 days per Wis. DHS 105.17(2)(b).';

      await executeAction('fillSOAPNote', { subjective, objective, assessment, plan });
      highlightFields(['soapSubjective', 'soapObjective', 'soapAssessment', 'soapPlan']);

      setChatMessages((prev) => [
        ...prev,
        {
          id: `agent_${Date.now()}`,
          sender: 'agent',
          text: `I have auto-filled the 60-Day RN Supervisory SOAP Note for ${context.patient?.name || 'the patient'} based on Wisconsin DHS 105.17(2)(b) compliance standards. The Subjective, Objective, Assessment, and Plan fields are populated and highlighted on your screen.`,
          timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
          statutoryCitation: {
            code: 'Wis. Admin. Code § DHS 105.17(2)(b)',
            rule: 'Supervising registered nurse must conduct an on-site supervisory visit at least once every 60 days to evaluate the PCW and re-assess client care.',
          },
          actionExecuted: {
            actionId: 'fillSOAPNote',
            actionLabel: '60-Day Supervisory SOAP Note Auto-Fill',
            fieldsAffected: ['Subjective', 'Objective', 'Assessment', 'Plan'],
            canRevert: true,
          },
        },
      ]);
      return;
    }

    // 3. Intent: Auto-fill Wound Dressing SOAP Note
    if (
      lower.includes('wound') ||
      lower.includes('sacral') ||
      lower.includes('dressing') ||
      lower.includes('autofill_soap_wound')
    ) {
      const subjective =
        'Client denies sharp pain at sacral region, rating tenderness 2/10 during repositioning. PCW assisted with offloading every 2 hours as ordered.';
      const objective =
        'Stage 2 pressure ulcer over sacrum measured at 1.8 cm x 1.2 cm x 0.1 cm. Wound bed demonstrates 95% beefy red granulation tissue with no peri-wound maceration or erythema. No purulent exudate or foul odor noted.';
      const assessment =
        'Healing Stage 2 pressure ulcer responding favorably to regular dressing changes and pressure relief protocol. Low risk for systemic infection.';
      const plan =
        'Cleansed wound bed with sterile normal saline. Applied skin barrier film to peri-wound margins. Reapplied hydrocolloid wafer dressing (to remain for 5 days or until seal compromised). Instructed PCW on side-lying positioning schedule.';

      await executeAction('fillSOAPNote', { subjective, objective, assessment, plan });
      highlightFields(['soapSubjective', 'soapObjective', 'soapAssessment', 'soapPlan']);

      setChatMessages((prev) => [
        ...prev,
        {
          id: `agent_${Date.now()}`,
          sender: 'agent',
          text: 'I have auto-filled the Stage 2 Sacral Wound Dressing note into the clinical EHR. All dimensions, granulation assessments, and dressing orders have been populated.',
          timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
          actionExecuted: {
            actionId: 'fillSOAPNote',
            actionLabel: 'Stage 2 Wound Dressing Note Auto-Fill',
            fieldsAffected: ['Subjective', 'Objective', 'Assessment', 'Plan'],
          },
        },
      ]);
      return;
    }

    // 4. Intent: Advance CRM Lead
    if (
      lower.includes('advance') ||
      lower.includes('lead') ||
      lower.includes('pipeline') ||
      lower.includes('advance_arthur_lead')
    ) {
      await executeAction('advanceLead', {
        leadId: 'LEAD_101',
        targetStage: 'Assessment Scheduled',
        notes: 'Advised by Nurse Rachel: Froedtert discharge paperwork received. PCST Form F-11133 assessment scheduled.',
      });

      setChatMessages((prev) => [
        ...prev,
        {
          id: `agent_${Date.now()}`,
          sender: 'agent',
          text: 'Arthur Kowalski (LEAD_101) has been advanced to "Assessment Scheduled". The Wisconsin PCST assessment has been queued on the RN clinical dispatch board.',
          timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
          actionExecuted: {
            actionId: 'advanceLead',
            actionLabel: 'CRM Pipeline Stage Advancement',
            fieldsAffected: ['Stage: Assessment Scheduled', 'Assigned RN: Rachel Vance'],
          },
        },
      ]);
      return;
    }

    // 5. Intent: Filter Caregivers
    if (
      lower.includes('caregiver') ||
      lower.includes('match') ||
      lower.includes('filter_bilingual_caregivers') ||
      lower.includes('filter_hoyer_caregivers') ||
      lower.includes('spanish')
    ) {
      const skills = lower.includes('spanish') ? ['Bilingual Spanish'] : ['Hoyer Transfer Certified', 'Dementia Care'];
      await executeAction('filterCaregivers', {
        maxDistanceMiles: 10,
        skills,
      });

      setChatMessages((prev) => [
        ...prev,
        {
          id: `agent_${Date.now()}`,
          sender: 'agent',
          text: `Applied Haversine proximity filter (10-mile radius) and matched PCWs with skills: ${skills.join(', ')}. Maria Rodriguez (98% match, 3.2 mi) ranked highest with 100% EVV compliance.`,
          timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
          actionExecuted: {
            actionId: 'filterCaregivers',
            actionLabel: 'GPS & Skill Caregiver Matcher',
            fieldsAffected: ['Distance: 10mi', 'Skills Filter: Updated'],
          },
        },
      ]);
      return;
    }

    // 6. Intent: Auto-fill Kiosk Vitals
    if (
      lower.includes('vitals') ||
      lower.includes('blood pressure') ||
      lower.includes('autofill_kiosk_vitals')
    ) {
      await executeAction('fillVitals', {
        systolic: 122,
        diastolic: 80,
        heartRate: 74,
        spo2: 98,
        bloodGlucose: 118,
      });
      highlightFields(['kiosk_vitals_card']);

      setChatMessages((prev) => [
        ...prev,
        {
          id: `agent_${Date.now()}`,
          sender: 'agent',
          text: 'Nominal morning vitals (BP 122/80 mmHg, HR 74 bpm, SpO2 98%, Blood Glucose 118 mg/dL) have been logged into the client kiosk and committed to the telemetry stream.',
          timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
          actionExecuted: {
            actionId: 'fillVitals',
            actionLabel: 'Client Kiosk Vitals Logging',
            fieldsAffected: ['BP', 'Heart Rate', 'Oxygen Saturation', 'Glucose'],
          },
        },
      ]);
      return;
    }

    // 7A. Intent: Auto-fill ForwardHealth PA/RF (F-11018)
    if (
      lower.includes('parf') ||
      lower.includes('f-11018') ||
      lower.includes('autofill_parf') ||
      lower.includes('prior auth')
    ) {
      await executeAction('openModal', 'pdf_esign');
      await executeAction('fillPARF', {});

      setChatMessages((prev) => [
        ...prev,
        {
          id: `agent_${Date.now()}`,
          sender: 'agent',
          text: 'Wisconsin ForwardHealth Prior Authorization Request Form (PA/RF F-11018) has been auto-filled with HCPCS T1019 (2,964 units / 26 weeks), ICD-10 codes (M19.90, L89.152), and the Wis. Admin. Code § DHS 107.112 medical necessity narrative.',
          timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
          statutoryCitation: {
            code: 'Wis. Admin. Code § DHS 107.112',
            rule: 'Prior authorization required for personal care services exceeding threshold units; must include PCST allocation and physician order.',
          },
          actionExecuted: {
            actionId: 'fillPARF',
            actionLabel: 'ForwardHealth PA/RF (F-11018) Auto-Fill',
            fieldsAffected: ['HCPCS T1019', 'Requested Units (2,964)', 'ICD-10 Diagnoses', 'Medical Necessity Narrative'],
          },
        },
      ]);
      return;
    }

    // 7B. Intent: Auto-fill WI PCST (F-11133)
    if (
      lower.includes('pcst') ||
      lower.includes('f-11133') ||
      lower.includes('autofill_pcst') ||
      lower.includes('screening tool')
    ) {
      await executeAction('openModal', 'pdf_esign');
      await executeAction('fillPCST', {});

      setChatMessages((prev) => [
        ...prev,
        {
          id: `agent_${Date.now()}`,
          sender: 'agent',
          text: 'Wisconsin Personal Care Screening Tool (PCST Form F-11133) auto-filled with functional ADL scores (Bathing: 3, Dressing: 3, Toileting: 2, Transfers: 2) and MOT allocations totaling 28.5 hrs/wk (114 units T1019).',
          timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
          actionExecuted: {
            actionId: 'fillPCST',
            actionLabel: 'WI PCST (F-11133) Auto-Fill',
            fieldsAffected: ['ADL Scores (0-4)', 'MOT Delegation', 'Weekly Units (114 T1019)'],
          },
        },
      ]);
      return;
    }

    // 7C. Intent: Auto-fill CMS-485 Plan of Care
    if (
      lower.includes('485') ||
      lower.includes('cms-485') ||
      lower.includes('autofill_cms_485') ||
      lower.includes('plan of care')
    ) {
      await executeAction('openModal', 'pdf_esign');
      await executeAction('fillCMS485', {
        provider_name: 'Lakeshore Health Services LLC (NPI: 1992014820)',
        primary_icd10: 'M19.90 (Osteoarthritis)',
        adl_orders: 'Personal Care Worker assistance with Bathing, Dressing, Transfers 7 days/week (28.5 hrs/wk)',
        medications: 'Lisinopril 10mg daily, Metformin 500mg BID, Eliquis 5mg BID',
        f2f_encounter_date: '2026-10-24 (Within 30-day ACA § 6407 window)',
      });

      setChatMessages((prev) => [
        ...prev,
        {
          id: `agent_${Date.now()}`,
          sender: 'agent',
          text: 'CMS-485 Home Health Certification and Plan of Care auto-filled with patient diagnoses, T1019 personal care units, and ACA § 6407 compliant Face-to-Face encounter dates.',
          timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
          statutoryCitation: {
            code: 'ACA § 6407 / 42 CFR § 440.70(f)',
            rule: 'Mandates an in-person Face-to-Face encounter between patient and physician within 90 days prior or 30 days post Start of Care.',
          },
          actionExecuted: {
            actionId: 'fillCMS485',
            actionLabel: 'CMS-485 Plan of Care Auto-Fill',
            fieldsAffected: ['ICD-10 Diagnoses', 'ADL Orders', 'Medications', 'F2F Date'],
          },
        },
      ]);
      return;
    }

    // 8. Intent: Regulatory Inquiries (RAG)
    if (lower.includes('cures act') || lower.includes('evv') || lower.includes('cite_cures_act')) {
      setChatMessages((prev) => [
        ...prev,
        {
          id: `agent_${Date.now()}`,
          sender: 'agent',
          text: 'Under 21st Century Cures Act § 12006(a), Electronic Visit Verification (EVV) requires electronic capture of 6 statutory parameters for personal care services (T1019): (1) Type of service performed, (2) Individual receiving service, (3) Date of service, (4) Location of service delivery via GPS geofencing, (5) Individual providing service, and (6) Begin and end time of shift. Sandata Alt-EVV format v3.4 is fully enforced.',
          timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
          statutoryCitation: {
            code: '21st Century Cures Act § 12006(a)',
            rule: 'Electronic Visit Verification (EVV) six statutory parameters mandatory for all Medicaid personal care claims.',
          },
        },
      ]);
      return;
    }

    if (lower.includes('hospital') || lower.includes('inpatient')) {
      setChatMessages((prev) => [
        ...prev,
        {
          id: `agent_${Date.now()}`,
          sender: 'agent',
          text: 'Under Wis. Admin. Code § DHS 107.112(4) and the federal False Claims Act (31 U.S.C. § 3729), billing Medicaid for personal care services (T1019) while a member is an inpatient in a hospital or nursing facility is strictly prohibited. Our ADT Hold Sentinel locks EVV clock-ins during inpatient stays.',
          timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
          statutoryCitation: {
            code: 'Wis. Admin. Code § DHS 107.112(4)',
            rule: 'Personal care services provided to a recipient who is an inpatient of a hospital or nursing facility are non-reimbursable.',
          },
        },
      ]);
      return;
    }

    // 9. Intent: UI Navigation
    if (lower.includes('open ehr') || lower.includes('open_ehr_console')) {
      await executeAction('openModal', 'ehr');
      setChatMessages((prev) => [
        ...prev,
        {
          id: `agent_${Date.now()}`,
          sender: 'agent',
          text: 'Opening the Integrated EHR Console for Eleanor M. Jenkins.',
          timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
        },
      ]);
      return;
    }

    if (lower.includes('open crm') || lower.includes('open_crm_pipeline')) {
      await executeAction('openModal', 'crm');
      setChatMessages((prev) => [
        ...prev,
        {
          id: `agent_${Date.now()}`,
          sender: 'agent',
          text: 'Opening Agency CRM & Referral Pipeline.',
          timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
        },
      ]);
      return;
    }

    // 10. General Conversational / Contextual Assistant Response
    // Free-form questions go to the live Nurse Rachel agent. Only non-PHI UI
    // context is attached; clinical records stay behind the agent's tools.
    const pendingId = `agent_${Date.now()}`;
    setChatMessages((prev) => [
      ...prev,
      {
        id: pendingId,
        sender: 'agent',
        text: 'Nurse Rachel is reviewing your request…',
        timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      },
    ]);

    let reply: string;
    try {
      reply = await sendToNurseRachel(text, {
        context: { view: context.viewTitle, tab: context.activeTab ?? '' },
      });
    } catch (error) {
      reply = `I could not reach the Nurse Rachel agent: ${
        error instanceof Error ? error.message : 'unknown error'
      }`;
    }
    setChatMessages((prev) =>
      prev.map((msg) =>
        msg.id === pendingId
          ? {
              ...msg,
              text: reply,
              timestamp: new Date().toLocaleTimeString([], {
                hour: '2-digit',
                minute: '2-digit',
              }),
            }
          : msg,
      ),
    );
  };

  const handleActionClick = (action: SuggestedCopilotAction) => {
    handleUserCommand(action.id);
  };

  const handleTestFillNode = (node: InteractiveDOMNode) => {
    const testVal = node.tagName === 'TEXTAREA' ? 'Auto-filled clinical affirmation by Nurse Rachel.' : 'Nominal Affirmation';
    const ok = UIPerceptionEngine.setElementValue(`[data-agent-node-idx="${node.index}"]`, testVal);
    if (ok) {
      triggerPerceptionScan();
    }
  };

  return (
    <>
      {/* 1. Minimized Floating Pill (Always visible across all screens at z-[100]) */}
      {!isCopilotOpen && (
        <div className="fixed bottom-6 right-6 z-[100] animate-bounce-subtle">
          <div className="flex items-center gap-2 rounded-full border border-teal-500/40 bg-slate-900/95 p-1.5 shadow-2xl backdrop-blur-xl transition-all hover:border-teal-400">
            {/* Quick Mic Button */}
            <button
              type="button"
              onClick={toggleVoice}
              className={`flex h-11 w-11 items-center justify-center rounded-full transition-all ${
                isListening
                  ? 'bg-rose-600 text-white animate-pulse shadow-rose-500/50 shadow-lg'
                  : 'bg-teal-500/10 text-teal-400 hover:bg-teal-500/20'
              }`}
              title="Speak to Nurse Rachel"
            >
              {isListening ? <MicOff className="h-5 w-5" /> : <Mic className="h-5 w-5" />}
            </button>

            {/* Expandable Badge / Pill */}
            <button
              type="button"
              onClick={toggleCopilot}
              className="flex items-center gap-2.5 px-3 py-1.5 text-left group"
            >
              <div className="flex h-8 w-8 items-center justify-center rounded-full bg-gradient-to-tr from-teal-600 to-emerald-400 text-white shadow-md">
                <Sparkles className="h-4 w-4" />
              </div>
              <div className="pr-2">
                <div className="flex items-center gap-1.5">
                  <span className="text-xs font-bold text-slate-100 group-hover:text-teal-300 transition-colors">
                    Nurse Rachel Copilot
                  </span>
                  <span className="relative flex h-2 w-2">
                    <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-teal-400 opacity-75"></span>
                    <span className="relative inline-flex rounded-full h-2 w-2 bg-teal-500"></span>
                  </span>
                </div>
                <div className="text-[10px] text-teal-400 font-mono truncate max-w-[180px]">
                  {context.viewTitle} {context.activeTab ? `· ${context.activeTab}` : ''}
                </div>
              </div>
            </button>
          </div>
        </div>
      )}

      {/* 2. Expanded Copilot Console Panel (z-[100]) */}
      {isCopilotOpen && (
        <div className="fixed bottom-6 right-6 z-[100] flex h-[88vh] max-h-[780px] w-96 md:w-[500px] flex-col rounded-3xl border border-teal-500/30 bg-slate-900/95 shadow-2xl backdrop-blur-2xl overflow-hidden animate-slide-up">
          {/* Header */}
          <div className="flex items-center justify-between border-b border-slate-800 bg-slate-950/80 px-5 py-3">
            <div className="flex items-center gap-3">
              <div className="relative flex h-10 w-10 items-center justify-center rounded-2xl bg-gradient-to-tr from-teal-600 to-emerald-500 text-white shadow-md">
                <Sparkles className="h-5 w-5" />
                <span className="absolute -bottom-0.5 -right-0.5 flex h-3 w-3">
                  <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75"></span>
                  <span className="relative inline-flex rounded-full h-3 w-3 bg-emerald-500"></span>
                </span>
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <h3 className="text-sm font-bold text-slate-100">Nurse Rachel, RN</h3>
                  <span className="rounded-full bg-teal-500/10 px-2 py-0.5 text-[9px] font-mono text-teal-400 border border-teal-500/20">
                    Dual-Perception
                  </span>
                </div>
                <p className="text-[11px] text-slate-400 flex items-center gap-1.5">
                  <span className="inline-block h-1.5 w-1.5 rounded-full bg-emerald-400"></span>
                  Screen: <strong className="text-teal-300 font-medium">{context.viewTitle}</strong>
                </p>
              </div>
            </div>

            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => setIsContextInspectorOpen((prev) => !prev)}
                className={`p-1.5 rounded-lg border transition-colors ${
                  isContextInspectorOpen
                    ? 'bg-teal-500/20 text-teal-300 border-teal-500/40'
                    : 'bg-slate-800/60 text-slate-400 border-slate-700 hover:text-slate-200'
                }`}
                title="Inspect Page Context"
              >
                <Eye className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={toggleCopilot}
                className="p-1.5 rounded-lg bg-slate-800/60 text-slate-400 hover:text-slate-200 hover:bg-slate-800 border border-slate-700 transition-colors"
                title="Minimize Copilot"
              >
                <Minimize2 className="h-4 w-4" />
              </button>
            </div>
          </div>

          {/* Mode Switcher Tabs */}
          <div className="flex items-center border-b border-slate-800 bg-slate-950/50 px-4 py-1 text-xs">
            <button
              type="button"
              onClick={() => setActiveTab('chat')}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg font-medium transition-colors ${
                activeTab === 'chat'
                  ? 'bg-teal-500/15 text-teal-300 border border-teal-500/30'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              <Sparkles className="h-3.5 w-3.5" /> Clinical Copilot & Chat
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('perception_dual')}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg font-medium transition-colors ${
                activeTab === 'perception_dual'
                  ? 'bg-sky-500/15 text-sky-300 border border-sky-500/30'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              <Crosshair className="h-3.5 w-3.5" /> Dual-Modality Perception
            </button>
          </div>

          {/* Collapsible Page Context Inspector */}
          {isContextInspectorOpen && (
            <div className="border-b border-teal-500/20 bg-slate-950/90 p-3.5 text-xs font-mono text-slate-300 space-y-2 animate-fade-in max-h-48 overflow-y-auto">
              <div className="flex items-center justify-between text-teal-400 font-bold text-[11px]">
                <span className="flex items-center gap-1.5">
                  <Shield className="h-3.5 w-3.5" /> Full Screen Context Given to Agent
                </span>
                <span className="text-[10px] text-slate-500">Integrity Sealed</span>
              </div>
              <div className="grid grid-cols-2 gap-2 text-[10px]">
                <div>
                  <span className="text-slate-500">Active View:</span> {context.currentView}
                </div>
                <div>
                  <span className="text-slate-500">Active Tab:</span> {context.activeTab || 'N/A'}
                </div>
                <div>
                  <span className="text-slate-500">Persona Role:</span> {context.activeRole}
                </div>
                <div>
                  <span className="text-slate-500">User:</span> {context.activeUser.name}
                </div>
              </div>
              {context.patient && (
                <div className="rounded-lg bg-slate-900 border border-slate-800 p-2 text-[10px]">
                  <span className="text-teal-400 font-bold">Patient:</span> {context.patient.name} ({context.patient.medicaidId}) &bull; DNR: {context.patient.dnrStatus ? 'Yes' : 'No'}
                  <div className="text-slate-400 mt-1">
                    Conditions: {context.patient.conditions.join(', ')}
                  </div>
                </div>
              )}
              {context.visibleAlerts.length > 0 && (
                <div className="text-[10px] text-amber-300/90 bg-amber-500/10 border border-amber-500/20 rounded p-1.5">
                  ⚠️ Alerts: {context.visibleAlerts.join(' | ')}
                </div>
              )}
            </div>
          )}

          {/* TAB 1: COPILOT CHAT & FORM AUTO-FILL */}
          {activeTab === 'chat' && (
            <>
              {/* Contextual One-Click Suggested Actions Ribbon */}
              <div className="border-b border-slate-800 bg-slate-950/40 px-4 py-2.5">
                <div className="flex items-center justify-between mb-1.5">
                  <span className="text-[10px] font-bold uppercase tracking-wider text-teal-400 flex items-center gap-1">
                    <Sparkles className="h-3 w-3" /> Context Quick Actions
                  </span>
                  <span className="text-[9px] text-slate-500">Click to execute</span>
                </div>
                <div className="flex gap-1.5 overflow-x-auto pb-1 no-scrollbar">
                  {currentActions.map((action) => (
                    <button
                      key={action.id}
                      type="button"
                      onClick={() => handleActionClick(action)}
                      className="shrink-0 flex items-center gap-1.5 rounded-full bg-slate-800/80 hover:bg-teal-500/20 border border-slate-700 hover:border-teal-500/40 px-2.5 py-1 text-[11px] text-slate-200 hover:text-teal-200 transition-all shadow-sm"
                      title={action.description}
                    >
                      <span className="text-teal-400">🪄</span>
                      <span className="font-medium whitespace-nowrap">{action.label}</span>
                    </button>
                  ))}
                </div>
              </div>

              {/* Chat / Action History Stream */}
              <div className="flex-1 overflow-y-auto p-4 space-y-3.5 text-xs">
                {chatMessages.map((msg) => (
                  <div
                    key={msg.id}
                    className={`flex flex-col ${
                      msg.sender === 'user' ? 'items-end' : 'items-start'
                    }`}
                  >
                    <div
                      className={`max-w-[88%] rounded-2xl p-3 shadow-md ${
                        msg.sender === 'user'
                          ? 'bg-teal-600 text-white rounded-br-none'
                          : 'bg-slate-800/90 text-slate-200 border border-slate-700/80 rounded-bl-none'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-3 mb-1 text-[10px] opacity-75">
                        <span className="font-bold">
                          {msg.sender === 'user' ? 'You' : 'Nurse Rachel, RN'}
                        </span>
                        <span className="font-mono">{msg.timestamp}</span>
                      </div>
                      <p className="leading-relaxed">{msg.text}</p>
                      {msg.statutoryCitation && (
                        <div className="mt-2 rounded-xl bg-slate-900/90 border border-teal-500/30 p-2 text-[10px] text-teal-300 font-mono">
                          <div className="flex items-center gap-1 font-bold text-teal-400 mb-0.5">
                            <Scale className="h-3 w-3" /> {msg.statutoryCitation.code}
                          </div>
                          <p className="text-slate-300 leading-normal">{msg.statutoryCitation.rule}</p>
                        </div>
                      )}
                      {msg.actionExecuted && (
                        <div className="mt-2.5 rounded-xl bg-emerald-500/10 border border-emerald-500/30 p-2 text-[10px] text-emerald-200">
                          <div className="flex items-center justify-between font-bold text-emerald-400 mb-1">
                            <span className="flex items-center gap-1">
                              <CheckCircle2 className="h-3.5 w-3.5" /> Action Executed
                            </span>
                            <span className="font-mono text-[9px] text-emerald-500">Live UI Synced</span>
                          </div>
                          <div className="text-slate-300 text-[10px]">
                            <strong>Modified:</strong> {msg.actionExecuted.fieldsAffected.join(', ')}
                          </div>
                        </div>
                      )}
                    </div>
                  </div>
                ))}
                <div ref={messagesEndRef} />
              </div>

              {/* Input & Speech Bar */}
              <div className="border-t border-slate-800 bg-slate-950/80 p-3">
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    handleUserCommand(inputMessage);
                  }}
                  className="flex items-center gap-2"
                >
                  <button
                    type="button"
                    onClick={toggleVoice}
                    className={`p-2.5 rounded-xl font-bold flex items-center justify-center transition-all ${
                      isListening
                        ? 'bg-rose-600 text-white animate-pulse shadow-md shadow-rose-600/50'
                        : 'bg-teal-600/20 hover:bg-teal-600/30 text-teal-300 border border-teal-500/30'
                    }`}
                    title={isListening ? 'Stop Listening' : 'Voice Dictation'}
                  >
                    {isListening ? <MicOff className="h-4 w-4" /> : <Mic className="h-4 w-4" />}
                  </button>

                  <input
                    type="text"
                    value={inputMessage}
                    onChange={(e) => setInputMessage(e.target.value)}
                    placeholder={
                      isListening
                        ? 'Listening... (Speak your request)'
                        : 'Ask Rachel to fill forms, match caregivers, cite rules...'
                    }
                    className="flex-1 bg-slate-900 border border-slate-700/80 rounded-xl px-3.5 py-2 text-xs text-slate-100 placeholder-slate-500 focus:outline-none focus:border-teal-500 transition-colors"
                  />

                  <button
                    type="submit"
                    disabled={!inputMessage.trim()}
                    className="p-2.5 rounded-xl bg-teal-600 hover:bg-teal-500 disabled:opacity-40 disabled:hover:bg-teal-600 text-white flex items-center justify-center transition-colors shadow-sm"
                    title="Send Command"
                  >
                    <Send className="h-4 w-4" />
                  </button>
                </form>
              </div>
            </>
          )}

          {/* TAB 2: DUAL-MODALITY PERCEPTION (VISION & MACHINE) */}
          {activeTab === 'perception_dual' && (
            <div className="flex-1 overflow-y-auto p-4 space-y-4 text-xs">
              {/* Header Controls */}
              <div className="flex items-center justify-between rounded-2xl bg-slate-950/70 border border-slate-800 p-3">
                <div>
                  <h4 className="font-bold text-sky-300 flex items-center gap-1.5">
                    <Crosshair className="h-4 w-4 text-sky-400" /> Perception Telemetry
                  </h4>
                  <p className="text-[10px] text-slate-400">
                    Dual Sight: Optical Canvas Set-of-Marks + Semantic DOM Graph
                  </p>
                </div>
                <button
                  type="button"
                  onClick={triggerPerceptionScan}
                  disabled={isScanningPerception}
                  className="flex items-center gap-1 rounded-xl bg-sky-600/20 hover:bg-sky-600/30 text-sky-300 border border-sky-500/30 px-3 py-1.5 text-xs font-medium transition-colors"
                >
                  <RefreshCw className={`h-3.5 w-3.5 ${isScanningPerception ? 'animate-spin' : ''}`} />
                  Scan UI
                </button>
              </div>

              {/* 1. VISUAL SIGHT STREAM: Set-of-Marks (SoM) Canvas */}
              <div className="rounded-2xl border border-slate-800 bg-slate-950/60 p-3 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="font-bold text-slate-200 flex items-center gap-1.5">
                    <Camera className="h-4 w-4 text-sky-400" /> Optical Sight: Set-of-Marks (SoM) Grid
                  </span>
                  <span className="text-[10px] font-mono text-sky-400">
                    {visualState?.nodesAnnotatedCount || 0} Nodes Grounded
                  </span>
                </div>
                {visualState?.dataUrl ? (
                  <div className="relative rounded-xl border border-slate-700 bg-slate-950 overflow-hidden max-h-48 flex items-center justify-center">
                    <img
                      src={visualState.dataUrl}
                      alt="Agent Visual Perception"
                      className="w-full h-auto object-contain opacity-90"
                    />
                    <div className="absolute top-2 left-2 rounded-md bg-slate-900/90 border border-sky-500/40 px-2 py-0.5 text-[9px] font-mono text-sky-300">
                      Viewport: {visualState.width}x{visualState.height}px
                    </div>
                  </div>
                ) : (
                  <div className="h-32 rounded-xl border border-dashed border-slate-800 flex items-center justify-center text-slate-500 text-xs">
                    Generating visual rasterization...
                  </div>
                )}
              </div>

              {/* 2. MACHINE-LEVEL PERCEPTION STREAM: Interactive DOM Tree */}
              <div className="rounded-2xl border border-slate-800 bg-slate-950/60 p-3 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="font-bold text-slate-200 flex items-center gap-1.5">
                    <Cpu className="h-4 w-4 text-teal-400" /> Machine Mind: Interactive Node Graph
                  </span>
                  <span className="text-[10px] font-mono text-slate-400">
                    Inputs: {machineState?.summary.totalInputs} &bull; Buttons: {machineState?.summary.totalButtons}
                  </span>
                </div>

                {machineState ? (
                  <div className="space-y-1.5 max-h-60 overflow-y-auto pr-1">
                    {machineState.interactiveNodes.map((node) => (
                      <div
                        key={node.index}
                        onClick={() => setSelectedNode(node)}
                        className={`rounded-xl border p-2 text-[11px] cursor-pointer transition-all ${
                          selectedNode?.index === node.index
                            ? 'border-teal-400 bg-teal-500/15'
                            : 'border-slate-800/80 bg-slate-900/80 hover:border-slate-700'
                        }`}
                      >
                        <div className="flex items-center justify-between">
                          <div className="flex items-center gap-2">
                            <span className="rounded bg-sky-500/20 px-1.5 py-0.2 font-mono text-[10px] font-bold text-sky-300 border border-sky-500/30">
                              #{node.index}
                            </span>
                            <span className="font-bold text-slate-100">{node.label}</span>
                          </div>
                          <span className="font-mono text-[9px] text-slate-400">
                            {node.tagName} ({node.rect.x},{node.rect.y})
                          </span>
                        </div>

                        {node.currentValue && (
                          <div className="mt-1 text-[10px] text-slate-300 bg-slate-950/80 rounded px-2 py-1 font-mono truncate">
                            Value: <span className="text-teal-300">{node.currentValue}</span>
                          </div>
                        )}

                        {selectedNode?.index === node.index && (
                          <div className="mt-2 pt-2 border-t border-slate-800 flex items-center justify-between">
                            <span className="text-[10px] text-slate-400">
                              Size: {node.rect.width}x{node.rect.height}px
                            </span>
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                handleTestFillNode(node);
                              }}
                              className="rounded-lg bg-teal-600 hover:bg-teal-500 text-white px-2 py-0.5 text-[10px] font-medium"
                            >
                              Simulate Machine Fill
                            </button>
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                ) : (
                  <div className="h-24 rounded-xl border border-dashed border-slate-800 flex items-center justify-center text-slate-500 text-xs">
                    Traversing DOM node graph...
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      )}
    </>
  );
};
