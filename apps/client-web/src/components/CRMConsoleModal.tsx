import React, { useState, useEffect } from 'react';
import {
  X,
  Users,
  Compass,
  PhoneCall,
  UserCheck,
  CheckCircle2,
  ArrowRight,
  TrendingUp,
  MapPin,
  ShieldCheck,
  Building2,
} from 'lucide-react';
import { usePageContext } from '../context/PageContext';

interface CRMConsoleModalProps {
  isOpen: boolean;
  onClose: () => void;
  agencyName?: string;
}

type CRMTab = 'pipeline' | 'caregiver_matcher' | 'family_hub' | 'analytics';

export const CRMConsoleModal: React.FC<CRMConsoleModalProps> = ({
  isOpen,
  onClose,
  agencyName = 'Lakeshore Health Services LLC',
}) => {
  const { setPartialContext, registerAction, highlightFields } = usePageContext();
  const [activeTab, setActiveTab] = useState<CRMTab>('pipeline');
  const [leads, setLeads] = useState([
    {
      id: 'LEAD_101',
      client: 'Arthur Kowalski',
      dob: '08/20/1955',
      payer: 'Wisconsin MAPP',
      source: 'Froedtert Memorial Discharge Planning',
      contact: 'Karen Vance, MSW',
      hours: 32.0,
      stage: 'Eligibility Verified',
      stageIdx: 1,
      city: 'West Allis, WI',
      notes: 'Discharge planning referral; 32 hr/wk personal care needed post hip arthroplasty.',
    },
    {
      id: 'LEAD_102',
      client: 'Dorothy Zimmerman',
      dob: '11/04/1942',
      payer: 'Family Care Waiver (Inclusa)',
      source: 'Milwaukee County ADRC',
      contact: 'Marcus Bell, Care Mgr',
      hours: 24.0,
      stage: 'Assessment Scheduled',
      stageIdx: 2,
      city: 'Wauwatosa, WI',
      notes: 'Wisconsin PCST Form F-11133 assessment scheduled with RN Rachel on Nov 12.',
    },
    {
      id: 'LEAD_103',
      client: 'Raymond Cruz',
      dob: '02/19/1950',
      payer: 'ForwardHealth T19 Standard',
      source: 'Aurora St. Luke’s Medical Center',
      contact: 'Dr. Jason Lee, MD',
      hours: 28.0,
      stage: 'Physician Order Pending',
      stageIdx: 3,
      city: 'Milwaukee, WI (Bay View)',
      notes: 'CMS-485 Plan of Care dispatched via SRFax; awaiting MD 30-day Face-to-Face encounter e-sign.',
    },
    {
      id: 'LEAD_104',
      client: 'Eleanor M. Jenkins',
      dob: '03/15/1948',
      payer: 'ForwardHealth T19 Standard',
      source: 'Family Direct Inquiry',
      contact: 'Sarah Jenkins (Daughter)',
      hours: 28.5,
      stage: 'Active Admitted',
      stageIdx: 5,
      city: 'Milwaukee, WI (East Side)',
      notes: 'Admitted; 28.5 hr/wk T1019 personal care active with EVV caregiver Maria Rodriguez.',
    },
  ]);

  // Sync page context with Nurse Rachel Copilot
  useEffect(() => {
    if (isOpen) {
      setPartialContext({
        currentView: 'crm',
        activeModal: 'crm',
        activeTab,
        viewTitle: `Agency CRM: ${agencyName}`,
        formState: {
          leadsCount: leads.length,
          activeTab,
        },
      });
    }
  }, [isOpen, activeTab, agencyName, leads.length, setPartialContext]);

  // Register Copilot actions for CRM
  useEffect(() => {
    if (!isOpen) return;

    const unregisterAdvance = registerAction('advanceLead', (payload: any) => {
      setActiveTab('pipeline');
      setLeads((prevLeads) =>
        prevLeads.map((l) =>
          l.id === payload.leadId
            ? {
                ...l,
                stage: payload.targetStage,
                stageIdx:
                  payload.targetStage === 'Assessment Scheduled'
                    ? 2
                    : payload.targetStage === 'Physician Order Pending'
                    ? 3
                    : 4,
                notes: payload.notes || l.notes,
              }
            : l
        )
      );
      highlightFields([`lead_${payload.leadId}`]);
      return { success: true };
    });

    const unregisterMatcher = registerAction('filterCaregivers', () => {
      setActiveTab('caregiver_matcher');
      return { success: true };
    });

    return () => {
      unregisterAdvance();
      unregisterMatcher();
    };
  }, [isOpen, registerAction, highlightFields]);

  const [familyLogs] = useState([
    {
      id: 'COMM_01',
      client: 'Eleanor M. Jenkins',
      familyMember: 'Sarah Jenkins (Daughter / Medical POA)',
      channel: 'Phone Call',
      direction: 'Inbound',
      date: '2026-11-06 14:15',
      summary: 'Daughter called to confirm Thursday supervisory RN visit time and requested a brief care plan review.',
      sentiment: 'Positive & Coordinated',
    },
    {
      id: 'COMM_02',
      client: 'Arthur Kowalski',
      familyMember: 'Michael Kowalski (Son)',
      channel: 'WebRTC Video Check-in',
      direction: 'Outbound',
      date: '2026-11-05 10:30',
      summary: 'Reviewed prospective MAPP program premium guidelines and in-home PCW morning hours.',
      sentiment: 'Receptive & Clarified',
    },
  ]);

  const [caregiverMatches] = useState([
    {
      id: 'PCW_01',
      name: 'Maria Santos, PCW',
      distance: 2.1,
      skills: ['Dementia Care', 'Hoyer Transfer', 'Bilingual Spanish'],
      certifications: 'CBRF, CPR/First Aid, WI DOJ Cleared',
      availableHours: 25,
      evvScore: '99%',
      matchScore: 96,
      recommended: true,
      rationale: '2.1 mi from client; all required mobility skills present; high EVV score.',
    },
    {
      id: 'PCW_02',
      name: 'Brenda Thorne, PCW',
      distance: 4.8,
      skills: ['Hoyer Transfer', 'Diabetic Meal Prep', 'Catheter Care'],
      certifications: 'CBRF, CPR/First Aid, WI DOJ Cleared',
      availableHours: 18,
      evvScore: '98%',
      matchScore: 88,
      recommended: true,
      rationale: '4.8 mi away; excellent attendance reliability; 18 available weekly hours.',
    },
    {
      id: 'PCW_03',
      name: 'David Yang, PCW',
      distance: 8.4,
      skills: ['Bilingual Hmong', 'Diabetic Meal Prep'],
      certifications: 'CBRF, CPR/First Aid, WI DOJ Cleared',
      availableHours: 30,
      evvScore: '95%',
      matchScore: 74,
      recommended: false,
      rationale: '8.4 mi away; lacks certified Hoyer transfer skill required for this client.',
    },
  ]);

  if (!isOpen) return null;

  const handleAdvanceStage = (leadId: string) => {
    const stages = [
      'New Inquiry',
      'Eligibility Verified',
      'Assessment Scheduled',
      'Physician Order Pending',
      'Prior Auth Submitted',
      'Active Admitted',
    ];
    setLeads((prev) =>
      prev.map((l) => {
        if (l.id === leadId && l.stageIdx < stages.length - 1) {
          const nextIdx = l.stageIdx + 1;
          return {
            ...l,
            stageIdx: nextIdx,
            stage: stages[nextIdx],
            notes: `Advanced to ${stages[nextIdx]} via Agency CRM Workflow.`,
          };
        }
        return l;
      })
    );
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 p-4 backdrop-blur-md animate-fade-in">
      <div className="flex h-[92vh] w-full max-w-5xl flex-col rounded-3xl border border-slate-700 bg-slate-900 shadow-2xl overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-slate-800 bg-slate-950/80 px-6 py-4">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-teal-500/10 text-teal-400">
              <Users className="h-5 w-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-base font-bold text-slate-100">Agency CRM & Caregiver Roster</h2>
                <span className="rounded-full bg-teal-500/10 px-2 py-0.5 text-[10px] font-bold text-teal-400 border border-teal-500/20">
                  Intake & Match Engine
                </span>
              </div>
              <p className="text-xs text-slate-400">
                Agency: <strong className="text-slate-200">{agencyName}</strong> &bull; Pipeline Conversion: <strong className="text-emerald-400">75%</strong>
              </p>
            </div>
          </div>
          <button onClick={onClose} className="rounded-lg p-2 text-slate-400 hover:bg-slate-800 hover:text-slate-200">
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Tab Navigation */}
        <div className="flex border-b border-slate-800 bg-slate-950/40 px-6 py-2 gap-2 overflow-x-auto text-xs">
          <button
            onClick={() => setActiveTab('pipeline')}
            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg font-semibold transition-all ${
              activeTab === 'pipeline' ? 'bg-teal-500 text-slate-950 font-bold' : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            <TrendingUp className="h-3.5 w-3.5" /> Intake Pipeline Funnel ({leads.length})
          </button>
          <button
            onClick={() => setActiveTab('caregiver_matcher')}
            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg font-semibold transition-all ${
              activeTab === 'caregiver_matcher' ? 'bg-teal-500 text-slate-950 font-bold' : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            <Compass className="h-3.5 w-3.5" /> GPS Caregiver Matcher
          </button>
          <button
            onClick={() => setActiveTab('family_hub')}
            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg font-semibold transition-all ${
              activeTab === 'family_hub' ? 'bg-teal-500 text-slate-950 font-bold' : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            <PhoneCall className="h-3.5 w-3.5" /> Family Engagement Log ({familyLogs.length})
          </button>
          <button
            onClick={() => setActiveTab('analytics')}
            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg font-semibold transition-all ${
              activeTab === 'analytics' ? 'bg-teal-500 text-slate-950 font-bold' : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            <Building2 className="h-3.5 w-3.5" /> Pipeline Analytics & ROI
          </button>
        </div>

        {/* Tab Content */}
        <div className="flex-1 overflow-y-auto p-6 space-y-4">
          {/* 1. INTAKE FUNNEL PIPELINE */}
          {activeTab === 'pipeline' && (
            <div className="space-y-4 text-xs">
              <div className="flex items-center justify-between border-b border-slate-800 pb-2">
                <span className="font-bold text-slate-200">Prospective Client Intake & Transition Funnel</span>
                <span className="text-slate-400 text-[11px]">ForwardHealth T19 & Waiver Referrals</span>
              </div>

              <div className="space-y-3">
                {leads.map((lead) => (
                  <div
                    key={lead.id}
                    className="rounded-2xl border border-slate-800 bg-slate-950/60 p-4 space-y-2 hover:border-slate-700 transition-all"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800/80 pb-2">
                      <div className="flex items-center gap-2">
                        <span className="font-bold text-slate-100 text-sm">{lead.client}</span>
                        <span className="rounded bg-teal-500/10 px-2 py-0.5 text-[10px] font-mono text-teal-300 border border-teal-500/20">
                          {lead.payer}
                        </span>
                        <span className="text-slate-500 text-[11px]">&bull; {lead.city}</span>
                      </div>
                      <div className="flex items-center gap-2">
                        <span className="rounded-full bg-slate-800 px-2.5 py-0.5 text-[10px] font-bold text-teal-400">
                          Stage: {lead.stage}
                        </span>
                        <span className="font-mono text-slate-400">{lead.hours} hrs/wk</span>
                      </div>
                    </div>

                    <div className="text-slate-300">
                      <strong>Referral Source:</strong> {lead.source} ({lead.contact})
                    </div>
                    <p className="text-slate-400">{lead.notes}</p>

                    <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-800/60">
                      {lead.stage !== 'Active Admitted' ? (
                        <button
                          onClick={() => handleAdvanceStage(lead.id)}
                          className="flex items-center gap-1.5 rounded-lg bg-teal-500 px-3 py-1.5 text-xs font-bold text-slate-950 hover:bg-teal-400 transition-all shadow-sm"
                        >
                          <ArrowRight className="h-3.5 w-3.5" /> Advance Stage
                        </button>
                      ) : (
                        <span className="text-emerald-400 flex items-center gap-1 text-[11px] font-semibold">
                          <CheckCircle2 className="h-3.5 w-3.5" /> Active in Care &bull; EVV Tracking Nominal
                        </span>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* 2. CAREGIVER MATCHER */}
          {activeTab === 'caregiver_matcher' && (
            <div className="space-y-4 text-xs">
              <div className="rounded-2xl border border-slate-800 bg-slate-950/60 p-4 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="font-bold text-slate-200">Intelligent GPS Proximity & Skill Matching</span>
                  <span className="text-teal-400 font-mono text-[11px]">Client: Eleanor M. Jenkins (53211)</span>
                </div>
                <div className="text-slate-400">
                  Target Criteria: <strong>Mobility / Hoyer Transfer Assist</strong>, <strong>Dementia Support</strong>, <strong>28.5 hrs/wk</strong>.
                </div>
              </div>

              <div className="space-y-3">
                {caregiverMatches.map((pcw) => (
                  <div
                    key={pcw.id}
                    className={`rounded-2xl border p-4 space-y-2.5 transition-all ${
                      pcw.recommended
                        ? 'border-teal-500/40 bg-teal-950/10'
                        : 'border-slate-800 bg-slate-950/40'
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <UserCheck className={`h-4 w-4 ${pcw.recommended ? 'text-teal-400' : 'text-slate-400'}`} />
                        <span className="font-bold text-slate-100 text-sm">{pcw.name}</span>
                        <span className="text-slate-400 text-xs font-mono flex items-center gap-1">
                          <MapPin className="h-3 w-3 text-teal-400" /> {pcw.distance} miles away
                        </span>
                      </div>
                      <div className="flex items-center gap-2">
                        <span className="font-bold text-sm text-teal-300 font-mono">{pcw.matchScore}% Match</span>
                        {pcw.recommended ? (
                          <span className="rounded-full bg-emerald-500/20 px-2 py-0.5 text-[10px] font-bold text-emerald-300 border border-emerald-500/30">
                            HIGHLY RECOMMENDED
                          </span>
                        ) : (
                          <span className="rounded-full bg-slate-800 px-2 py-0.5 text-[10px] text-slate-400">
                            SKILL GAP
                          </span>
                        )}
                      </div>
                    </div>

                    <div className="text-slate-300">
                      <strong>Skills:</strong> {pcw.skills.join(', ')} &bull; <strong>Credentials:</strong> {pcw.certifications}
                    </div>

                    <div className="flex items-center justify-between text-[11px] text-slate-400">
                      <span>Available Capacity: <strong className="text-slate-200">{pcw.availableHours} hrs/wk</strong> &bull; EVV Adherence: <strong className="text-emerald-400">{pcw.evvScore}</strong></span>
                      <span className="italic">{pcw.rationale}</span>
                    </div>

                    <div className="pt-2 flex justify-end">
                      <button
                        onClick={() => alert(`Assigned ${pcw.name} to Eleanor M. Jenkins care team.`)}
                        className="rounded-lg bg-teal-500 px-3 py-1.5 text-xs font-bold text-slate-950 hover:bg-teal-400 transition-all shadow-sm"
                      >
                        Assign Caregiver to Schedule
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* 3. FAMILY ENGAGEMENT HUB */}
          {activeTab === 'family_hub' && (
            <div className="space-y-4 text-xs">
              <div className="flex items-center justify-between border-b border-slate-800 pb-2">
                <span className="font-bold text-slate-200">Family & Guardian Omnichannel Touchpoints</span>
                <span className="text-slate-400 text-[11px]">Audit-Ready Communication Log</span>
              </div>

              <div className="space-y-3">
                {familyLogs.map((log) => (
                  <div key={log.id} className="rounded-2xl border border-slate-800 bg-slate-950/50 p-4 space-y-1.5">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <PhoneCall className="h-4 w-4 text-teal-400" />
                        <span className="font-bold text-slate-100">{log.familyMember}</span>
                        <span className="text-slate-400 text-[11px]">({log.client})</span>
                      </div>
                      <div className="flex items-center gap-2">
                        <span className="rounded bg-slate-800 px-2 py-0.5 text-[10px] text-teal-300 font-mono">
                          {log.channel} &bull; {log.direction}
                        </span>
                        <span className="text-slate-500 text-[11px]">{log.date}</span>
                      </div>
                    </div>
                    <p className="text-slate-300 leading-relaxed">{log.summary}</p>
                    <div className="text-[11px] text-teal-400/80 font-mono">
                      Sentiment: {log.sentiment}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* 4. ANALYTICS & ROI */}
          {activeTab === 'analytics' && (
            <div className="space-y-4 text-xs">
              <div className="grid grid-cols-2 md:grid-cols-4 gap-3 text-center">
                <div className="rounded-xl border border-slate-800 bg-slate-950/60 p-4">
                  <div className="text-slate-500 text-[11px]">Intake Conversion Rate</div>
                  <div className="text-2xl font-bold text-emerald-400 font-mono mt-1">75.0%</div>
                  <div className="text-[10px] text-slate-400 mt-1">Industry Avg: 58%</div>
                </div>
                <div className="rounded-xl border border-slate-800 bg-slate-950/60 p-4">
                  <div className="text-slate-500 text-[11px]">Active Pipeline Weekly Hours</div>
                  <div className="text-2xl font-bold text-teal-300 font-mono mt-1">112.5 hrs</div>
                  <div className="text-[10px] text-slate-400 mt-1">~450 billable units/wk</div>
                </div>
                <div className="rounded-xl border border-slate-800 bg-slate-950/60 p-4">
                  <div className="text-slate-500 text-[11px]">Average Days to Start of Care</div>
                  <div className="text-2xl font-bold text-sky-400 font-mono mt-1">5.2 Days</div>
                  <div className="text-[10px] text-slate-400 mt-1">F2F eFax Acceleration</div>
                </div>
                <div className="rounded-xl border border-slate-800 bg-slate-950/60 p-4">
                  <div className="text-slate-500 text-[11px]">Roster Utilization</div>
                  <div className="text-2xl font-bold text-purple-400 font-mono mt-1">82.4%</div>
                  <div className="text-[10px] text-slate-400 mt-1">12 PCWs Active in Field</div>
                </div>
              </div>

              <div className="rounded-2xl border border-slate-800 bg-slate-950/40 p-4 space-y-2">
                <div className="font-bold text-slate-200">Top Referral Sources by Reimbursement Volume</div>
                <div className="space-y-2 pt-1">
                  <div className="flex items-center justify-between p-2 rounded-xl bg-slate-900 border border-slate-800">
                    <span className="font-semibold text-slate-200">Froedtert Hospital Discharge Planning</span>
                    <span className="font-mono text-teal-300">42% ($48,500/mo)</span>
                  </div>
                  <div className="flex items-center justify-between p-2 rounded-xl bg-slate-900 border border-slate-800">
                    <span className="font-semibold text-slate-200">Milwaukee County Aging & Disability Resource Center (ADRC)</span>
                    <span className="font-mono text-teal-300">31% ($35,800/mo)</span>
                  </div>
                  <div className="flex items-center justify-between p-2 rounded-xl bg-slate-900 border border-slate-800">
                    <span className="font-semibold text-slate-200">Aurora St. Luke’s Medical Center</span>
                    <span className="font-mono text-teal-300">27% ($31,200/mo)</span>
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="flex items-center justify-between border-t border-slate-800 bg-slate-950/80 px-6 py-3 text-xs text-slate-400 font-mono">
          <div className="flex items-center gap-2">
            <ShieldCheck className="h-3.5 w-3.5 text-teal-400" />
            <span>Wisconsin Caregiver Background Check & EVV Rule Compliant</span>
          </div>
          <span className="text-slate-500 text-[11px]">Modular CRM v2.0</span>
        </div>
      </div>
    </div>
  );
};
