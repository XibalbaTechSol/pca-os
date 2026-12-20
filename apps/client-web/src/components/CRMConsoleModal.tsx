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
  embedded?: boolean;
}

type CRMTab = 'pipeline' | 'caregiver_matcher' | 'family_hub' | 'analytics';

export const CRMConsoleModal: React.FC<CRMConsoleModalProps> = ({
  isOpen,
  onClose,
  agencyName = 'Lakeshore Health Services LLC',
  embedded = false,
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
    <div className={embedded ? 'w-full' : 'fixed inset-0 z-50 flex items-center justify-center bg-[#344054]/60 p-4 backdrop-blur-md animate-fade-in'}>
      <div className={embedded ? 'flex min-h-[calc(100vh-8.5rem)] w-full flex-col rounded-xl border border-[#EAECF0] bg-white shadow-sm overflow-hidden' : 'flex h-[92vh] w-full max-w-5xl flex-col rounded-xl border border-[#D0D5DD] bg-white shadow-2xl overflow-hidden'}>
        {/* Header */}
        <div className="flex items-center justify-between border-b border-[#EAECF0] bg-[#F9FAFB] px-6 py-4">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#EFF8FF] text-[#1570EF]">
              <Users className="h-5 w-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-base font-bold text-[#101828]">Agency CRM & Caregiver Roster</h2>
                <span className="rounded-full bg-[#EFF8FF] px-2 py-0.5 text-[10px] font-bold text-[#1570EF] border border-[#D1E9FF]">
                  Intake & Match Engine
                </span>
              </div>
              <p className="text-xs text-[#667085]">
                Agency: <strong className="text-[#344054]">{agencyName}</strong> &bull; Pipeline Conversion: <strong className="text-[#027A48]">75%</strong>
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
            onClick={() => setActiveTab('pipeline')}
            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg font-semibold transition-all ${
              activeTab === 'pipeline' ? 'bg-[#1570EF] text-white font-bold' : 'text-[#667085] hover:text-[#101828]'
            }`}
          >
            <TrendingUp className="h-3.5 w-3.5" /> Intake Pipeline Funnel ({leads.length})
          </button>
          <button
            onClick={() => setActiveTab('caregiver_matcher')}
            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg font-semibold transition-all ${
              activeTab === 'caregiver_matcher' ? 'bg-[#1570EF] text-white font-bold' : 'text-[#667085] hover:text-[#101828]'
            }`}
          >
            <Compass className="h-3.5 w-3.5" /> GPS Caregiver Matcher
          </button>
          <button
            onClick={() => setActiveTab('family_hub')}
            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg font-semibold transition-all ${
              activeTab === 'family_hub' ? 'bg-[#1570EF] text-white font-bold' : 'text-[#667085] hover:text-[#101828]'
            }`}
          >
            <PhoneCall className="h-3.5 w-3.5" /> Family Engagement Log ({familyLogs.length})
          </button>
          <button
            onClick={() => setActiveTab('analytics')}
            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg font-semibold transition-all ${
              activeTab === 'analytics' ? 'bg-[#1570EF] text-white font-bold' : 'text-[#667085] hover:text-[#101828]'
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
              <div className="flex items-center justify-between border-b border-[#EAECF0] pb-2">
                <span className="font-bold text-[#344054]">Prospective Client Intake & Transition Funnel</span>
                <span className="text-[#667085] text-[11px]">ForwardHealth T19 & Waiver Referrals</span>
              </div>

              <div className="space-y-3">
                {leads.map((lead) => (
                  <div
                    key={lead.id}
                    className="rounded-2xl border border-[#EAECF0] bg-[#F9FAFB] p-4 space-y-2 hover:border-[#D0D5DD] transition-all"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#EAECF0] pb-2">
                      <div className="flex items-center gap-2">
                        <span className="font-bold text-[#101828] text-sm">{lead.client}</span>
                        <span className="rounded bg-[#EFF8FF] px-2 py-0.5 text-[10px] font-mono text-[#175CD3] border border-[#D1E9FF]">
                          {lead.payer}
                        </span>
                        <span className="text-[#667085] text-[11px]">&bull; {lead.city}</span>
                      </div>
                      <div className="flex items-center gap-2">
                        <span className="rounded-full bg-[#F2F4F7] px-2.5 py-0.5 text-[10px] font-bold text-[#1570EF]">
                          Stage: {lead.stage}
                        </span>
                        <span className="font-mono text-[#667085]">{lead.hours} hrs/wk</span>
                      </div>
                    </div>

                    <div className="text-[#475467]">
                      <strong>Referral Source:</strong> {lead.source} ({lead.contact})
                    </div>
                    <p className="text-[#667085]">{lead.notes}</p>

                    <div className="flex items-center justify-end gap-2 pt-2 border-t border-[#EAECF0]">
                      {lead.stage !== 'Active Admitted' ? (
                        <button
                          onClick={() => handleAdvanceStage(lead.id)}
                          className="flex items-center gap-1.5 rounded-lg bg-[#1570EF] px-3 py-1.5 text-xs font-bold text-white hover:bg-[#2E90FA] transition-all shadow-sm"
                        >
                          <ArrowRight className="h-3.5 w-3.5" /> Advance Stage
                        </button>
                      ) : (
                        <span className="text-[#027A48] flex items-center gap-1 text-[11px] font-semibold">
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
              <div className="rounded-2xl border border-[#EAECF0] bg-[#F9FAFB] p-4 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="font-bold text-[#344054]">Intelligent GPS Proximity & Skill Matching</span>
                  <span className="text-[#1570EF] font-mono text-[11px]">Client: Eleanor M. Jenkins (53211)</span>
                </div>
                <div className="text-[#667085]">
                  Target Criteria: <strong>Mobility / Hoyer Transfer Assist</strong>, <strong>Dementia Support</strong>, <strong>28.5 hrs/wk</strong>.
                </div>
              </div>

              <div className="space-y-3">
                {caregiverMatches.map((pcw) => (
                  <div
                    key={pcw.id}
                    className={`rounded-2xl border p-4 space-y-2.5 transition-all ${
                      pcw.recommended
                        ? 'border-[#B2DDFF] bg-[#EFF8FF]'
                        : 'border-[#EAECF0] bg-[#F9FAFB]'
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <UserCheck className={`h-4 w-4 ${pcw.recommended ? 'text-[#1570EF]' : 'text-[#667085]'}`} />
                        <span className="font-bold text-[#101828] text-sm">{pcw.name}</span>
                        <span className="text-[#667085] text-xs font-mono flex items-center gap-1">
                          <MapPin className="h-3 w-3 text-[#1570EF]" /> {pcw.distance} miles away
                        </span>
                      </div>
                      <div className="flex items-center gap-2">
                        <span className="font-bold text-sm text-[#175CD3] font-mono">{pcw.matchScore}% Match</span>
                        {pcw.recommended ? (
                          <span className="rounded-full bg-[#ECFDF3] px-2 py-0.5 text-[10px] font-bold text-[#027A48] border border-[#A6F4C5]">
                            HIGHLY RECOMMENDED
                          </span>
                        ) : (
                          <span className="rounded-full bg-[#F2F4F7] px-2 py-0.5 text-[10px] text-[#667085]">
                            SKILL GAP
                          </span>
                        )}
                      </div>
                    </div>

                    <div className="text-[#475467]">
                      <strong>Skills:</strong> {pcw.skills.join(', ')} &bull; <strong>Credentials:</strong> {pcw.certifications}
                    </div>

                    <div className="flex items-center justify-between text-[11px] text-[#667085]">
                      <span>Available Capacity: <strong className="text-[#344054]">{pcw.availableHours} hrs/wk</strong> &bull; EVV Adherence: <strong className="text-[#027A48]">{pcw.evvScore}</strong></span>
                      <span className="italic">{pcw.rationale}</span>
                    </div>

                    <div className="pt-2 flex justify-end">
                      <button
                        onClick={() => alert(`Assigned ${pcw.name} to Eleanor M. Jenkins care team.`)}
                        className="rounded-lg bg-[#1570EF] px-3 py-1.5 text-xs font-bold text-white hover:bg-[#2E90FA] transition-all shadow-sm"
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
              <div className="flex items-center justify-between border-b border-[#EAECF0] pb-2">
                <span className="font-bold text-[#344054]">Family & Guardian Omnichannel Touchpoints</span>
                <span className="text-[#667085] text-[11px]">Audit-Ready Communication Log</span>
              </div>

              <div className="space-y-3">
                {familyLogs.map((log) => (
                  <div key={log.id} className="rounded-2xl border border-[#EAECF0] bg-[#F9FAFB] p-4 space-y-1.5">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <PhoneCall className="h-4 w-4 text-[#1570EF]" />
                        <span className="font-bold text-[#101828]">{log.familyMember}</span>
                        <span className="text-[#667085] text-[11px]">({log.client})</span>
                      </div>
                      <div className="flex items-center gap-2">
                        <span className="rounded bg-[#F2F4F7] px-2 py-0.5 text-[10px] text-[#175CD3] font-mono">
                          {log.channel} &bull; {log.direction}
                        </span>
                        <span className="text-[#667085] text-[11px]">{log.date}</span>
                      </div>
                    </div>
                    <p className="text-[#475467] leading-relaxed">{log.summary}</p>
                    <div className="text-[11px] text-[#175CD3] font-mono">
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
                <div className="rounded-xl border border-[#EAECF0] bg-[#F9FAFB] p-4">
                  <div className="text-[#667085] text-[11px]">Intake Conversion Rate</div>
                  <div className="text-2xl font-bold text-[#027A48] font-mono mt-1">75.0%</div>
                  <div className="text-[10px] text-[#667085] mt-1">Industry Avg: 58%</div>
                </div>
                <div className="rounded-xl border border-[#EAECF0] bg-[#F9FAFB] p-4">
                  <div className="text-[#667085] text-[11px]">Active Pipeline Weekly Hours</div>
                  <div className="text-2xl font-bold text-[#175CD3] font-mono mt-1">112.5 hrs</div>
                  <div className="text-[10px] text-[#667085] mt-1">~450 billable units/wk</div>
                </div>
                <div className="rounded-xl border border-[#EAECF0] bg-[#F9FAFB] p-4">
                  <div className="text-[#667085] text-[11px]">Average Days to Start of Care</div>
                  <div className="text-2xl font-bold text-[#1570EF] font-mono mt-1">5.2 Days</div>
                  <div className="text-[10px] text-[#667085] mt-1">F2F eFax Acceleration</div>
                </div>
                <div className="rounded-xl border border-[#EAECF0] bg-[#F9FAFB] p-4">
                  <div className="text-[#667085] text-[11px]">Roster Utilization</div>
                  <div className="text-2xl font-bold text-[#5925DC] font-mono mt-1">82.4%</div>
                  <div className="text-[10px] text-[#667085] mt-1">12 PCWs Active in Field</div>
                </div>
              </div>

              <div className="rounded-2xl border border-[#EAECF0] bg-[#F9FAFB] p-4 space-y-2">
                <div className="font-bold text-[#344054]">Top Referral Sources by Reimbursement Volume</div>
                <div className="space-y-2 pt-1">
                  <div className="flex items-center justify-between p-2 rounded-xl bg-white border border-[#EAECF0]">
                    <span className="font-semibold text-[#344054]">Froedtert Hospital Discharge Planning</span>
                    <span className="font-mono text-[#175CD3]">42% ($48,500/mo)</span>
                  </div>
                  <div className="flex items-center justify-between p-2 rounded-xl bg-white border border-[#EAECF0]">
                    <span className="font-semibold text-[#344054]">Milwaukee County Aging & Disability Resource Center (ADRC)</span>
                    <span className="font-mono text-[#175CD3]">31% ($35,800/mo)</span>
                  </div>
                  <div className="flex items-center justify-between p-2 rounded-xl bg-white border border-[#EAECF0]">
                    <span className="font-semibold text-[#344054]">Aurora St. Luke’s Medical Center</span>
                    <span className="font-mono text-[#175CD3]">27% ($31,200/mo)</span>
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="flex items-center justify-between border-t border-[#EAECF0] bg-[#F9FAFB] px-6 py-3 text-xs text-[#667085] font-mono">
          <div className="flex items-center gap-2">
            <ShieldCheck className="h-3.5 w-3.5 text-[#1570EF]" />
            <span>Wisconsin Caregiver Background Check & EVV Rule Compliant</span>
          </div>
          <span className="text-[#667085] text-[11px]">Modular CRM v2.0</span>
        </div>
      </div>
    </div>
  );
};
