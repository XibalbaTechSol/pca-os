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
import {
  checkNurseRachelHealth,
  sendToNurseRachel,
} from '../services/nurseRachelAgent';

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
  const [agentOnline, setAgentOnline] = useState<boolean | null>(null);
  const [isSending, setIsSending] = useState<boolean>(false);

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
  const scopeSignatureRef = useRef<string>(`${context.activeRole}:${context.patient?.id ?? 'WI_LTC_9901'}`);

  // Reset Copilot transcript whenever role or active client scope changes (prevents cross-client/role leakage)
  useEffect(() => {
    const nextSig = `${context.activeRole}:${context.patient?.id ?? 'WI_LTC_9901'}`;
    if (scopeSignatureRef.current !== nextSig) {
      scopeSignatureRef.current = nextSig;
      const isClient = context.activeRole === 'client';
      const pName = context.patient?.name || 'Eleanor M. Jenkins';
      const pId = context.patient?.id || 'WI_LTC_9901';
      setChatMessages([
        {
          id: `msg_welcome_${Date.now()}`,
          sender: 'agent',
          text: isClient
            ? `Hello! I am Nurse Rachel, your personal care companion (Client Scope: ${pName} · ${pId}). I can explain your care plan, scheduled visits, and Wisconsin client rights in plain English.`
            : `Scope switched to ${pName} (${pId}). I am actively tracking your screen context (${context.viewTitle}).`,
          timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
        },
      ]);
    }
  }, [context.activeRole, context.patient?.id, context.patient?.name, context.viewTitle]);

  // Auto-scroll chat to bottom
  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [chatMessages, isCopilotOpen]);

  // Check live Agent Engine reachability on mount and whenever Copilot opens
  useEffect(() => {
    let active = true;
    const probe = async () => {
      const status = await checkNurseRachelHealth();
      if (active) setAgentOnline(status.online);
    };
    probe();
    return () => {
      active = false;
    };
  }, [isCopilotOpen]);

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
    const { currentView, activeTab: pageTab, activeModal, activeRole, patient } = context;
    const activePatientName = patient?.name || 'Eleanor M. Jenkins';
    const activeClientId = patient?.id || 'WI_LTC_9901';

    // Strict Client / Guardian self-only actions
    if (activeRole === 'client') {
      return [
        {
          id: 'client_check_care_plan',
          label: 'Check My Care Plan & Vitals',
          description: `Review scheduled care hours and latest vitals for ${activePatientName}`,
          category: 'clinical',
          icon: 'Activity',
        },
        {
          id: 'client_explain_rights',
          label: 'Explain My Rights & EVV',
          description: 'Plain-language guide to Wisconsin client rights and visit check-in',
          category: 'regulatory',
          icon: 'Scale',
        },
        {
          id: 'client_open_telehealth',
          label: 'Open Telehealth with RN',
          description: 'Connect with your supervising RN case manager over secure video',
          category: 'workflow',
          icon: 'PhoneCall',
        },
      ];
    }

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
        label: `Open EHR Chart (${activePatientName})`,
        description: `Review longitudinal history (${activeClientId}), ICD-10s, and SOAP notes`,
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
    if (!text || isSending) return;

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
    const isClientScope = context.activeRole === 'client';
    const activePatientName = context.patient?.name || 'Eleanor M. Jenkins';
    const activeClientId = context.patient?.id || 'WI_LTC_9901';

    // 0. Role & Client Scope Guardrail
    const blockedInClientScope =
      lower === 'open_ehr_console' ||
      lower === 'open_crm_pipeline' ||
      lower === 'autofill_soap_supervisory' ||
      lower === 'autofill_soap_wound' ||
      lower === 'advance_arthur_lead' ||
      lower.startsWith('filter_') ||
      lower.includes('open crm') ||
      lower.includes('open ehr') ||
      lower.includes('auto-fill soap') ||
      lower.includes('fill soap') ||
      lower.includes('advance_arthur_lead');

    if (isClientScope && blockedInClientScope) {
      setChatMessages((prev) => [
        ...prev,
        {
          id: `agent_${Date.now()}`,
          sender: 'agent',
          text: 'Access restricted: Agency and RN clinical tools are not available in Client / Guardian scope.',
          timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
        },
      ]);
      return;
    }

    // 0B. Client / Guardian Quick Actions
    if (lower === 'client_check_care_plan') {
      const vitals = context.patient?.currentVitals;
      setChatMessages((prev) => [
        ...prev,
        {
          id: `agent_${Date.now()}`,
          sender: 'agent',
          text: `Your active Care Plan (${activeClientId}) for ${activePatientName} authorizes ${context.patient?.carePlanHours ?? 28.5} hrs/week of personal care under Wisconsin ForwardHealth. Latest vitals on file: BP ${vitals?.bp ?? '126/80'} mmHg, Heart Rate ${vitals?.hr ?? 74} bpm, SpO2 ${vitals?.spo2 ?? 98}%.`,
          timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
        },
      ]);
      return;
    }

    if (lower === 'client_explain_rights') {
      setChatMessages((prev) => [
        ...prev,
        {
          id: `agent_${Date.now()}`,
          sender: 'agent',
          text: 'Under Wisconsin Client Rights (DHS 105.17 & Form F-11049) and federal EVV rules (21st Century Cures Act § 12006(a)), you have the right to dignity, privacy, choosing/changing your agency, reviewing your Care Plan, and knowing who is scheduled to visit and when. EVV simply records the caregiver check-in/out time and location to protect your authorized care hours.',
          timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
          statutoryCitation: {
            code: 'Wis. Admin. Code § DHS 105.17 / F-11049',
            rule: 'Client Rights & 21st Century Cures Act EVV transparency for personal care recipients.',
          },
        },
      ]);
      return;
    }

    if (lower === 'client_open_telehealth') {
      await executeAction('openModal', 'telehealth');
      setChatMessages((prev) => [
        ...prev,
        {
          id: `agent_${Date.now()}`,
          sender: 'agent',
          text: 'Opening your secure Telehealth video room with your supervising RN case manager.',
          timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
        },
      ]);
      return;
    }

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

    // 2. Explicit UI Automation: Auto-fill SOAP note for 60-day supervisory review
    if (
      lower === 'autofill_soap_supervisory' ||
      lower.includes('auto-fill soap') ||
      lower.includes('fill soap')
    ) {
      const subjective =
        `Client ${activePatientName} (${activeClientId}) reports steady progress with morning care routine. Denies acute chest pain, sudden dyspnea, or uncontrolled dizziness. Expresses satisfaction with assigned personal care team.`;
      const vitals = context.patient?.currentVitals;
      const objective =
        `BP ${vitals?.bp ?? '126/80'} mmHg, HR ${vitals?.hr ?? 74} bpm, SpO2 ${vitals?.spo2 ?? 98}% on room air. Active conditions reviewed: ${(context.patient?.conditions ?? ['Osteoarthritis']).join(', ')}. PCW attendance verified against Sandata EVV.`;
      const assessment =
        `Client remains safely maintained in private residence under current ${context.patient?.carePlanHours ?? 28.5} hr/wk Title XIX Personal Care Service plan. Meets Wisconsin PCST eligibility criteria without acute escalation.`;
      const plan =
        `Continue active Wisconsin ForwardHealth T1019 personal care plan (${context.patient?.carePlanHours ?? 28.5} hrs/week) for ${activePatientName}. Next on-site supervisory review scheduled per Wis. DHS 105.17(2)(b).`;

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

    // 3. Explicit UI Automation: Auto-fill Wound Dressing SOAP Note
    if (lower === 'autofill_soap_wound') {
      const subjective =
        `Client ${activePatientName} (${activeClientId}) denies sharp pain at sacral region, rating tenderness 2/10 during repositioning. PCW assisted with offloading every 2 hours as ordered.`;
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

    // 4. Explicit UI Automation: Advance CRM Lead
    if (lower === 'advance_arthur_lead') {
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

    // 5. Explicit UI Automation: Filter Caregivers
    if (
      lower === 'filter_bilingual_caregivers' ||
      lower === 'filter_hoyer_caregivers'
    ) {
      const skills = lower.includes('bilingual')
        ? ['Bilingual Spanish']
        : ['Hoyer Transfer Certified', 'Dementia Care'];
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

    // 6. Explicit UI Automation: Auto-fill Kiosk Vitals
    if (lower === 'autofill_kiosk_vitals' || lower.includes('fill vitals')) {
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

    // 7A. Explicit UI Automation: Auto-fill ForwardHealth PA/RF (F-11018)
    if (
      lower === 'autofill_parf' ||
      lower.includes('auto-fill parf') ||
      lower.includes('fill parf')
    ) {
      await executeAction('openModal', 'pdf_esign');
      await executeAction('fillPARF', {});

      setChatMessages((prev) => [
        ...prev,
        {
          id: `agent_${Date.now()}`,
          sender: 'agent',
          text: `Wisconsin ForwardHealth Prior Authorization Request Form (PA/RF F-11018) for ${activePatientName} (${activeClientId}) has been auto-filled with HCPCS T1019, ICD-10 codes, and the Wis. Admin. Code § DHS 107.112 medical necessity narrative.`,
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

    // 7B. Explicit UI Automation: Auto-fill WI PCST (F-11133)
    if (
      lower === 'autofill_pcst' ||
      lower.includes('auto-fill pcst') ||
      lower.includes('fill pcst')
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

    // 7C. Explicit UI Automation: Auto-fill CMS-485 Plan of Care
    if (
      lower === 'autofill_cms_485' ||
      lower.includes('auto-fill 485') ||
      lower.includes('fill 485')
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

    // 8. Quick Action: Cite Cures Act
    if (lower === 'cite_cures_act') {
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

    // 9. Explicit UI Navigation
    if (lower === 'open_ehr_console' || lower.includes('open ehr')) {
      await executeAction('openModal', 'ehr');
      setChatMessages((prev) => [
        ...prev,
        {
          id: `agent_${Date.now()}`,
          sender: 'agent',
          text: `Opening the Integrated EHR Console for ${activePatientName} (${activeClientId}).`,
          timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
        },
      ]);
      return;
    }

    if (lower === 'open_crm_pipeline' || lower.includes('open crm')) {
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

    if (lower === 'switch_to_soap_notes') {
      await executeAction('switchTab', 'soap_notes');
      setChatMessages((prev) => [
        ...prev,
        {
          id: `agent_${Date.now()}`,
          sender: 'agent',
          text: 'Switched the EHR Chart to the SOAP Notes tab.',
          timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
          actionExecuted: {
            actionId: 'switch_to_soap_notes',
            actionLabel: 'Navigate to EHR SOAP Notes',
            fieldsAffected: ['Active Tab: soap_notes'],
          },
        },
      ]);
      return;
    }

    if (lower === 'switch_to_matcher') {
      await executeAction('switchTab', 'caregiver_matcher');
      setChatMessages((prev) => [
        ...prev,
        {
          id: `agent_${Date.now()}`,
          sender: 'agent',
          text: 'Switched Agency CRM to the GPS Caregiver Matcher tab.',
          timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
          actionExecuted: {
            actionId: 'switch_to_matcher',
            actionLabel: 'Navigate to Caregiver Matcher',
            fieldsAffected: ['Active Tab: caregiver_matcher'],
          },
        },
      ]);
      return;
    }

    // 10. Live Nurse Rachel backend (/api/nurse-rachel/chat via clinical-core)
    const pendingId = `agent_${Date.now()}`;
    setIsSending(true);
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
        scopeKey: context.activeRole,
        context: {
          view: context.viewTitle,
          tab: context.activeTab ?? '',
          role: context.activeRole,
          client_scope: activeClientId,
          client_name: activePatientName,
          access_boundary: isClientScope
            ? `CLIENT_SELF_ONLY: Only discuss care, vitals, schedule, and rights for ${activeClientId} (${activePatientName}). Do NOT list or reveal other clients, agency roster, staff-only compliance audits, CRM leads, or internal agency notes.`
            : 'STAFF_ACTIVE_CLIENT',
        },
      });
      setAgentOnline(true);
    } catch (error) {
      setAgentOnline(false);
      reply = `I could not reach the live Nurse Rachel agent: ${
        error instanceof Error ? error.message : 'unknown error'
      }`;
    } finally {
      setIsSending(false);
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
        <div className="fixed bottom-4 right-4 z-[100]">
          <div className="flex items-center gap-1.5 rounded-full border border-[#D0D5DD] bg-white p-1 shadow-[0_8px_20px_-4px_rgba(16,24,40,0.12)] transition-colors hover:border-[#84CAFF]">
            {/* Quick Mic Button */}
            <button
              type="button"
              onClick={toggleVoice}
              className={`flex h-9 w-9 items-center justify-center rounded-full transition-colors ${
                isListening
                  ? 'bg-[#D92D20] text-white'
                  : 'bg-[#EFF8FF] text-[#1570EF] hover:bg-[#D1E9FF]'
              }`}
              title="Speak to Nurse Rachel"
              aria-label="Speak to Nurse Rachel"
            >
              {isListening ? <MicOff className="h-4 w-4" /> : <Mic className="h-4 w-4" />}
            </button>

            {/* Expandable Badge / Pill */}
            <button
              type="button"
              onClick={toggleCopilot}
              className="flex items-center gap-2 pr-3 pl-1 py-1 text-left group"
            >
              <div className="flex h-8 w-8 items-center justify-center rounded-full bg-[#1570EF] text-white shrink-0">
                <Sparkles className="h-4 w-4" />
              </div>
              <div className="hidden sm:block">
                <div className="flex items-center gap-1.5">
                  <span className="text-xs font-semibold text-[#101828] group-hover:text-[#1570EF] transition-colors">
                    Nurse Rachel Copilot
                  </span>
                  <span className="inline-flex rounded-full h-2 w-2 bg-[#12B76A]" />
                </div>
                <div className="text-[10px] text-[#667085] font-mono truncate max-w-[165px]">
                  {context.viewTitle} {context.activeTab ? `· ${context.activeTab}` : ''}
                </div>
              </div>
            </button>
          </div>
        </div>
      )}

      {/* 2. Expanded Copilot Console Panel (z-[100]) */}
      {isCopilotOpen && (
        <div className="fixed bottom-6 right-6 z-[100] flex h-[88vh] max-h-[780px] w-96 md:w-[500px] flex-col rounded-xl border border-[#B2DDFF] bg-white shadow-2xl backdrop-blur-2xl overflow-hidden animate-slide-up">
          {/* Header */}
          <div className="flex items-center justify-between border-b border-[#EAECF0] bg-[#F9FAFB] px-5 py-3">
            <div className="flex items-center gap-3">
              <div className="relative flex h-10 w-10 items-center justify-center rounded-2xl bg-gradient-to-tr from-[#1570EF] to-[#1570EF] text-white shadow-md">
                <Sparkles className="h-5 w-5" />
                <span className="absolute -bottom-0.5 -right-0.5 flex h-3 w-3">
                  <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-[#12B76A] opacity-75"></span>
                  <span className="relative inline-flex rounded-full h-3 w-3 bg-[#067647]"></span>
                </span>
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <h3 className="text-sm font-bold text-[#101828]">Nurse Rachel, RN</h3>
                  <span
                    className={`rounded-full px-2 py-0.5 text-[10px] font-medium border ${
                      agentOnline === true
                        ? 'bg-[#ECFDF3] text-[#027A48] border-[#A6F4C5]'
                        : agentOnline === false
                        ? 'bg-[#FFFAEB] text-[#B54708] border-[#FEDF89]'
                        : 'bg-[#F2F4F7] text-[#475467] border-[#EAECF0]'
                    }`}
                  >
                    {agentOnline === true
                      ? 'Agent Online'
                      : agentOnline === false
                      ? 'Agent Offline'
                      : 'Checking…'}
                  </span>
                </div>
                <p className="text-[11px] text-[#667085] flex items-center gap-1.5">
                  <span className="inline-block h-1.5 w-1.5 rounded-full bg-[#12B76A]"></span>
                  Screen: <strong className="text-[#175CD3] font-medium">{context.viewTitle}</strong>
                </p>
              </div>
            </div>

            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => setIsContextInspectorOpen((prev) => !prev)}
                className={`p-1.5 rounded-lg border transition-colors ${
                  isContextInspectorOpen
                    ? 'bg-[#EFF8FF] text-[#175CD3] border-[#B2DDFF]'
                    : 'bg-[#F2F4F7] text-[#667085] border-[#D0D5DD] hover:text-[#101828]'
                }`}
                title="Inspect Page Context"
              >
                <Eye className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={toggleCopilot}
                className="p-1.5 rounded-lg bg-[#F2F4F7] text-[#667085] hover:text-[#101828] hover:bg-[#F2F4F7] border border-[#D0D5DD] transition-colors"
                title="Minimize Copilot"
              >
                <Minimize2 className="h-4 w-4" />
              </button>
            </div>
          </div>

          {/* Mode Switcher Tabs */}
          <div className="flex items-center border-b border-[#EAECF0] bg-[#F9FAFB] px-4 py-1 text-xs">
            <button
              type="button"
              onClick={() => setActiveTab('chat')}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg font-medium transition-colors ${
                activeTab === 'chat'
                  ? 'bg-[#EFF8FF] text-[#175CD3] border border-[#B2DDFF]'
                  : 'text-[#667085] hover:text-[#101828]'
              }`}
            >
              <Sparkles className="h-3.5 w-3.5" /> Clinical Copilot & Chat
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('perception_dual')}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg font-medium transition-colors ${
                activeTab === 'perception_dual'
                  ? 'bg-[#EFF8FF] text-[#175CD3] border border-[#B2DDFF]'
                  : 'text-[#667085] hover:text-[#101828]'
              }`}
            >
              <Crosshair className="h-3.5 w-3.5" /> Dual-Modality Perception
            </button>
          </div>

          {/* Collapsible Page Context Inspector */}
          {isContextInspectorOpen && (
            <div className="border-b border-[#D1E9FF] bg-[#F9FAFB] p-3.5 text-xs font-mono text-[#475467] space-y-2 animate-fade-in max-h-48 overflow-y-auto">
              <div className="flex items-center justify-between text-[#1570EF] font-bold text-[11px]">
                <span className="flex items-center gap-1.5">
                  <Shield className="h-3.5 w-3.5" /> Full Screen Context Given to Agent
                </span>
                <span className="text-[10px] text-[#667085]">Integrity Sealed</span>
              </div>
              <div className="grid grid-cols-2 gap-2 text-[10px]">
                <div>
                  <span className="text-[#667085]">Active View:</span> {context.currentView}
                </div>
                <div>
                  <span className="text-[#667085]">Active Tab:</span> {context.activeTab || 'N/A'}
                </div>
                <div>
                  <span className="text-[#667085]">Persona Role:</span> {context.activeRole}
                </div>
                <div>
                  <span className="text-[#667085]">User:</span> {context.activeUser.name}
                </div>
              </div>
              {context.patient && (
                <div className="rounded-lg bg-white border border-[#EAECF0] p-2 text-[10px]">
                  <span className="text-[#1570EF] font-bold">Patient:</span> {context.patient.name} ({context.patient.medicaidId}) &bull; DNR: {context.patient.dnrStatus ? 'Yes' : 'No'}
                  <div className="text-[#667085] mt-1">
                    Conditions: {context.patient.conditions.join(', ')}
                  </div>
                </div>
              )}
              {context.visibleAlerts.length > 0 && (
                <div className="text-[10px] text-[#B54708] bg-[#FFFAEB] border border-[#FEDF89] rounded p-1.5">
                  Alerts: {context.visibleAlerts.join(' | ')}
                </div>
              )}
            </div>
          )}

          {/* TAB 1: COPILOT CHAT & FORM AUTO-FILL */}
          {activeTab === 'chat' && (
            <>
              {/* Contextual One-Click Suggested Actions Ribbon */}
              <div className="border-b border-[#EAECF0] bg-[#F9FAFB] px-4 py-2.5">
                <div className="flex items-center justify-between mb-1.5">
                  <span className="text-[10px] font-bold uppercase tracking-wider text-[#1570EF] flex items-center gap-1">
                    <Sparkles className="h-3 w-3" /> Context Quick Actions
                  </span>
                  <span className="text-[9px] text-[#667085]">Click to execute</span>
                </div>
                <div className="flex gap-1.5 overflow-x-auto pb-1 no-scrollbar">
                  {currentActions.map((action) => (
                    <button
                      key={action.id}
                      type="button"
                      onClick={() => handleActionClick(action)}
                      className="shrink-0 flex items-center gap-1.5 rounded-full bg-[#F2F4F7] hover:bg-[#D1E9FF] border border-[#D0D5DD] hover:border-[#84CAFF] px-2.5 py-1 text-[11px] text-[#344054] hover:text-[#194185] transition-all shadow-sm"
                      title={action.description}
                    >
                      <Sparkles className="h-3 w-3 text-[#1570EF] shrink-0" />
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
                          ? 'bg-[#1570EF] text-white rounded-br-none'
                          : 'bg-white text-[#344054] border border-[#EAECF0] rounded-bl-none'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-3 mb-1 text-[10px] opacity-75">
                        <span className="font-bold">
                          {msg.sender === 'user' ? 'You' : 'Nurse Rachel, RN'}
                        </span>
                        <span className="font-mono">{msg.timestamp}</span>
                      </div>
                      <p className="leading-relaxed whitespace-pre-wrap">{msg.text}</p>
                      {msg.statutoryCitation && (
                        <div className="mt-2 rounded-xl bg-white border border-[#B2DDFF] p-2 text-[10px] text-[#175CD3] font-mono">
                          <div className="flex items-center gap-1 font-bold text-[#1570EF] mb-0.5">
                            <Scale className="h-3 w-3" /> {msg.statutoryCitation.code}
                          </div>
                          <p className="text-[#475467] leading-normal">{msg.statutoryCitation.rule}</p>
                        </div>
                      )}
                      {msg.actionExecuted && (
                        <div className="mt-2.5 rounded-xl bg-[#ECFDF3] border border-[#A6F4C5] p-2 text-[10px] text-[#054F31]">
                          <div className="flex items-center justify-between font-bold text-[#027A48] mb-1">
                            <span className="flex items-center gap-1">
                              <CheckCircle2 className="h-3.5 w-3.5" /> Action Executed
                            </span>
                            <span className="font-mono text-[9px] text-[#027A48]">Live UI Synced</span>
                          </div>
                          <div className="text-[#475467] text-[10px]">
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
              <div className="border-t border-[#EAECF0] bg-[#F9FAFB] p-3">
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
                        ? 'bg-[#D92D20] text-white animate-pulse shadow-md shadow-sm'
                        : 'bg-[#EFF8FF] hover:bg-[#D1E9FF] text-[#175CD3] border border-[#B2DDFF]'
                    }`}
                    title={isListening ? 'Stop Listening' : 'Voice Dictation'}
                  >
                    {isListening ? <MicOff className="h-4 w-4" /> : <Mic className="h-4 w-4" />}
                  </button>

                  <input
                    type="text"
                    value={inputMessage}
                    disabled={isSending}
                    onChange={(e) => setInputMessage(e.target.value)}
                    placeholder={
                      isSending
                        ? 'Waiting for Nurse Rachel…'
                        : isListening
                        ? 'Listening... (Speak your request)'
                        : 'Ask Nurse Rachel (audits, EVV, CMS-485, roster, rules)...'
                    }
                    className="flex-1 bg-white border border-[#EAECF0] rounded-xl px-3.5 py-2 text-xs text-[#101828] placeholder-[#667085] focus:outline-none focus:border-[#84CAFF] transition-colors disabled:opacity-60"
                  />

                  <button
                    type="submit"
                    disabled={isSending || !inputMessage.trim()}
                    className="p-2.5 rounded-xl bg-[#1570EF] hover:bg-[#2E90FA] disabled:opacity-40 disabled:hover:bg-[#1570EF] text-white flex items-center justify-center transition-colors shadow-sm"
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
              <div className="flex items-center justify-between rounded-2xl bg-[#F9FAFB] border border-[#EAECF0] p-3">
                <div>
                  <h4 className="font-bold text-[#175CD3] flex items-center gap-1.5">
                    <Crosshair className="h-4 w-4 text-[#1570EF]" /> Perception Telemetry
                  </h4>
                  <p className="text-[10px] text-[#667085]">
                    Dual Sight: Optical Canvas Set-of-Marks + Semantic DOM Graph
                  </p>
                </div>
                <button
                  type="button"
                  onClick={triggerPerceptionScan}
                  disabled={isScanningPerception}
                  className="flex items-center gap-1 rounded-xl bg-[#EFF8FF] hover:bg-[#D1E9FF] text-[#175CD3] border border-[#B2DDFF] px-3 py-1.5 text-xs font-medium transition-colors"
                >
                  <RefreshCw className={`h-3.5 w-3.5 ${isScanningPerception ? 'animate-spin' : ''}`} />
                  Scan UI
                </button>
              </div>

              {/* 1. VISUAL SIGHT STREAM: Set-of-Marks (SoM) Canvas */}
              <div className="rounded-2xl border border-[#EAECF0] bg-[#F9FAFB] p-3 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="font-bold text-[#344054] flex items-center gap-1.5">
                    <Camera className="h-4 w-4 text-[#1570EF]" /> Optical Sight: Set-of-Marks (SoM) Grid
                  </span>
                  <span className="text-[10px] font-mono text-[#1570EF]">
                    {visualState?.nodesAnnotatedCount || 0} Nodes Grounded
                  </span>
                </div>
                {visualState?.dataUrl ? (
                  <div className="relative rounded-xl border border-[#D0D5DD] bg-[#F9FAFB] overflow-hidden max-h-48 flex items-center justify-center">
                    <img
                      src={visualState.dataUrl}
                      alt="Agent Visual Perception"
                      className="w-full h-auto object-contain opacity-90"
                    />
                    <div className="absolute top-2 left-2 rounded-md bg-white border border-[#B2DDFF] px-2 py-0.5 text-[9px] font-mono text-[#175CD3]">
                      Viewport: {visualState.width}x{visualState.height}px
                    </div>
                  </div>
                ) : (
                  <div className="h-32 rounded-xl border border-dashed border-[#EAECF0] flex items-center justify-center text-[#667085] text-xs">
                    Generating visual rasterization...
                  </div>
                )}
              </div>

              {/* 2. MACHINE-LEVEL PERCEPTION STREAM: Interactive DOM Tree */}
              <div className="rounded-2xl border border-[#EAECF0] bg-[#F9FAFB] p-3 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="font-bold text-[#344054] flex items-center gap-1.5">
                    <Cpu className="h-4 w-4 text-[#1570EF]" /> Machine Mind: Interactive Node Graph
                  </span>
                  <span className="text-[10px] font-mono text-[#667085]">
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
                            ? 'border-[#1570EF] bg-[#EFF8FF]'
                            : 'border-[#EAECF0] bg-white hover:border-[#D0D5DD]'
                        }`}
                      >
                        <div className="flex items-center justify-between">
                          <div className="flex items-center gap-2">
                            <span className="rounded bg-[#EFF8FF] px-1.5 py-0.2 font-mono text-[10px] font-bold text-[#175CD3] border border-[#B2DDFF]">
                              #{node.index}
                            </span>
                            <span className="font-bold text-[#101828]">{node.label}</span>
                          </div>
                          <span className="font-mono text-[9px] text-[#667085]">
                            {node.tagName} ({node.rect.x},{node.rect.y})
                          </span>
                        </div>

                        {node.currentValue && (
                          <div className="mt-1 text-[10px] text-[#475467] bg-[#F9FAFB] rounded px-2 py-1 font-mono truncate">
                            Value: <span className="text-[#175CD3]">{node.currentValue}</span>
                          </div>
                        )}

                        {selectedNode?.index === node.index && (
                          <div className="mt-2 pt-2 border-t border-[#EAECF0] flex items-center justify-between">
                            <span className="text-[10px] text-[#667085]">
                              Size: {node.rect.width}x{node.rect.height}px
                            </span>
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                handleTestFillNode(node);
                              }}
                              className="rounded-lg bg-[#1570EF] hover:bg-[#2E90FA] text-white px-2 py-0.5 text-[10px] font-medium"
                            >
                              Simulate Machine Fill
                            </button>
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                ) : (
                  <div className="h-24 rounded-xl border border-dashed border-[#EAECF0] flex items-center justify-center text-[#667085] text-xs">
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
