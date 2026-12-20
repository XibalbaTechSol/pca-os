import React, { useState } from 'react';
import {
  X,
  BookOpen,
  Search,
  Scale,
  ShieldCheck,
  CheckCircle2,
  Sparkles,
  AlertTriangle,
} from 'lucide-react';

interface RegulatoryRAGModalProps {
  isOpen: boolean;
  onClose: () => void;
  embedded?: boolean;
}

interface StatutoryEntry {
  id: string;
  statute: string;
  section: string;
  title: string;
  category: 'Cures Act' | 'Wisconsin DHS' | 'Federal ACA' | 'ForwardHealth';
  summary: string;
  complianceRule: string;
  penalties: string;
  keywords: string[];
}

const REGULATORY_ENTRIES: StatutoryEntry[] = [
  {
    id: 'CURES_ACT_12006',
    statute: '21st Century Cures Act (Pub. L. 114-255)',
    section: 'Section 12006(a)',
    title: 'Electronic Visit Verification (EVV) Six Statutory Parameters',
    category: 'Cures Act',
    summary:
      'Mandates EVV for all personal care and home health care services funded under Medicaid. Must electronically capture: (1) Service type (T1019), (2) Individual receiving service, (3) Date of service, (4) Service delivery location (GPS coordinates), (5) Individual providing service, (6) Time service begins and ends.',
    complianceRule:
      'Zero federal or state Medicaid reimbursement allowed for unverified shifts. Sandata Alt-EVV visit records must produce a deterministic claim match key (CLM_*) matching EDI 837P claims.',
    penalties: '100% claim clawback and retroactive recoupment on post-payment audit.',
    keywords: ['evv', 'cures act', 'gps', 'timestamp', 'sandata', 'six parameters', 't1019'],
  },
  {
    id: 'DHS_105_17_SUPERVISORY',
    statute: 'Wisconsin Administrative Code',
    section: 'Wis. Admin. Code § DHS 105.17(2)(b)',
    title: 'Supervising Registered Nurse 60-Day In-Person Review Requirement',
    category: 'Wisconsin DHS',
    summary:
      'Supervising RN must conduct an on-site supervisory review to evaluate PCW performance and client condition at least once every 60 days. The visit must review the personal care plan, observe caregiver ADL delivery, and inspect active physician orders.',
    complianceRule:
      'If the 60-day supervisory clock expires, the system contracts the action space to YELLOW zone, requiring mandatory RN co-signature before billing continues.',
    penalties: 'Loss of Medicaid agency billing privileges and full recoupment of all visits beyond day 60.',
    keywords: ['dhs 105.17', '60 day', 'supervisory', 'rn', 'in person', 'co-visit', 'clock'],
  },
  {
    id: 'ACA_6407_F2F',
    statute: 'Affordable Care Act & 42 CFR § 440.70',
    section: 'ACA § 6407 & 42 CFR § 440.70(f)',
    title: 'Mandatory 30-Day Face-to-Face (F2F) Physician Encounter',
    category: 'Federal ACA',
    summary:
      'Attending physician or qualified practitioner (NP, PA, CNS) must document a face-to-face encounter related to the primary clinical condition requiring personal care. Encounter must occur within 90 days prior or 30 days following Start of Care (SOC).',
    complianceRule:
      'Orders submitted without documented F2F encounters result in immediate PA rejection by ForwardHealth. Automatic fax dispatch tracking alerts if day 20 of 30 arrives without physician signature.',
    penalties: 'Prior Authorization denial and non-reimbursable care delivery.',
    keywords: ['f2f', 'face to face', 'physician', 'cms-485', '485', 'order', '30 days'],
  },
  {
    id: 'FORWARDHEALTH_PCST_F11133',
    statute: 'Wisconsin ForwardHealth Provider Handbook',
    section: 'Topic #2483 / Form F-11133',
    title: 'Personal Care Screening Tool (PCST) & T1019 Allocation Formula',
    category: 'ForwardHealth',
    summary:
      'ForwardHealth mandates Form F-11133 to score 5 core ADLs (Bathing, Dressing, Grooming, Toileting, Transferring) and Medically Oriented Tasks (MOTs). Units round according to the federal 8-minute rule (8-22 min = 1 unit; 23-37 min = 2 units).',
    complianceRule:
      'Total weekly personal care worker hours cannot exceed the ForwardHealth allocated limit specified on the approved Prior Authorization (PA/RF).',
    penalties: 'Denial of excess units on EDI 837P remittance advice.',
    keywords: ['pcst', 'f-11133', 'f11133', 't1019', 'allocation', 'units', 'formula'],
  },
  {
    id: 'FORWARDHEALTH_MAPP_DHS_103',
    statute: 'Wisconsin DHS 103 & Medicaid Purchase Plan Policy',
    section: 'Medicaid Eligibility Handbook Ch. 26',
    title: 'MAPP (Medicaid Purchase Plan) Premium Rules & T1019 Billability',
    category: 'ForwardHealth',
    summary:
      'Enables employed individuals with disabilities to maintain Title XIX Medicaid. Beneficiaries must pay an assessed monthly state premium. Failure to pay after the grace period results in retroactive coverage termination.',
    complianceRule:
      'Agencies must run monthly ForwardHealth EDI 270 eligibility checks before delivering and billing care. Delivering services during unpaid premium months results in zero payment.',
    penalties: 'Direct loss of provider revenue; client liable for private duty rates.',
    keywords: ['mapp', 'medicaid purchase plan', 'premium', 'spenddown', 'eligibility', 't19'],
  },
  {
    id: 'FORWARDHEALTH_INPATIENT_EXCLUSION',
    statute: 'Wisconsin Administrative Code',
    section: 'Wis. Admin. Code § DHS 107.112(4)',
    title: 'Statutory Non-Covered Service Exclusion During Inpatient Hospital Stays',
    category: 'Wisconsin DHS',
    summary:
      'Personal care services rendered while a recipient is admitted to a hospital or skilled nursing facility are strictly non-covered. Billing Medicaid for shifts while client is an inpatient is treated as healthcare fraud under the False Claims Act.',
    complianceRule:
      'Real-time ADT admission sentinel webhooks automatically place patient on hospital hold, locking mobile EVV clock-in.',
    penalties: 'Federal False Claims Act penalties ($11,000+ per false claim) and treble damages.',
    keywords: ['hospital', 'inpatient', 'hold', 'exclusion', 'dhs 107.112', 'false claims'],
  },
];

export const RegulatoryRAGModal: React.FC<RegulatoryRAGModalProps> = ({ isOpen, onClose, embedded = false }) => {
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [selectedCategory, setSelectedCategory] = useState<string>('all');
  const [activeEntry, setActiveEntry] = useState<StatutoryEntry | null>(REGULATORY_ENTRIES[0]);

  if (!isOpen) return null;

  const filteredEntries = REGULATORY_ENTRIES.filter((entry) => {
    const matchesCategory = selectedCategory === 'all' || entry.category === selectedCategory;
    const query = searchQuery.toLowerCase().trim();
    if (!query) return matchesCategory;
    const matchesQuery =
      entry.title.toLowerCase().includes(query) ||
      entry.statute.toLowerCase().includes(query) ||
      entry.section.toLowerCase().includes(query) ||
      entry.summary.toLowerCase().includes(query) ||
      entry.keywords.some((kw) => kw.includes(query));
    return matchesCategory && matchesQuery;
  });

  return (
    <div className={embedded ? 'w-full' : 'fixed inset-0 z-50 flex items-center justify-center bg-[#344054]/60 p-4 backdrop-blur-md animate-fade-in'}>
      <div className={embedded ? 'flex min-h-[calc(100vh-8.5rem)] w-full flex-col rounded-xl border border-[#EAECF0] bg-white shadow-sm overflow-hidden' : 'flex h-[90vh] w-full max-w-5xl flex-col rounded-xl border border-[#D0D5DD] bg-white shadow-2xl overflow-hidden'}>
        {/* Header */}
        <div className="flex items-center justify-between border-b border-[#EAECF0] bg-[#F9FAFB] px-6 py-4">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#EFF8FF] text-[#1570EF]">
              <Scale className="h-5 w-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-base font-bold text-[#101828]">Nurse Rachel Regulatory RAG Knowledge Base</h2>
                <span className="rounded-full bg-[#EFF8FF] px-2.5 py-0.5 text-[10px] font-bold text-[#1570EF] border border-[#D1E9FF]">
                  Grounding Engine
                </span>
              </div>
              <p className="text-xs text-[#667085]">
                Grounds AI reasoning in 21st Century Cures Act § 12006, Wis. DHS 105.17, ACA § 6407, and ForwardHealth
              </p>
            </div>
          </div>
          <button onClick={onClose} className="rounded-lg p-2 text-[#667085] hover:bg-[#F2F4F7] hover:text-[#101828]">
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Search & Filter Bar */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#EAECF0] bg-[#F9FAFB] px-6 py-3">
          <div className="relative flex-1 min-w-[280px]">
            <Search className="absolute left-3 top-2.5 h-4 w-4 text-[#667085]" />
            <input
              type="text"
              placeholder="Search statutes, e.g. 'EVV GPS', 'DHS 105.17', '60-day clock', 'MAPP premium'..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full rounded-xl border border-[#D0D5DD] bg-[#F9FAFB] pl-9 pr-4 py-2 text-xs text-[#344054] placeholder-[#667085] focus:border-[#84CAFF] focus:outline-none"
            />
          </div>

          <div className="flex items-center gap-1.5 text-xs">
            {['all', 'Cures Act', 'Wisconsin DHS', 'Federal ACA', 'ForwardHealth'].map((cat) => (
              <button
                key={cat}
                onClick={() => setSelectedCategory(cat)}
                className={`px-2.5 py-1 rounded-lg font-semibold transition-all ${
                  selectedCategory === cat
                    ? 'bg-[#1570EF] text-white font-bold'
                    : 'text-[#667085] hover:bg-[#F2F4F7]'
                }`}
              >
                {cat === 'all' ? 'All Codes' : cat}
              </button>
            ))}
          </div>
        </div>

        {/* Quick Question Chips */}
        <div className="flex items-center gap-2 overflow-x-auto border-b border-[#EAECF0] bg-[#F9FAFB] px-6 py-2 text-[11px]">
          <span className="text-[#667085] shrink-0 flex items-center gap-1">
            <Sparkles className="h-3 w-3 text-[#1570EF]" /> Grounding Queries:
          </span>
          {[
            'Cures Act EVV GPS Mandate',
            'Wis. DHS 105.17 60-Day Clock',
            'ACA § 6407 30-Day F2F Rule',
            'PCST Form F-11133 Formula',
            'MAPP Premium Tracking',
            'Hospital Stay Inpatient Hold',
          ].map((prompt) => (
            <button
              key={prompt}
              onClick={() => setSearchQuery(prompt)}
              className="rounded-full border border-[#EAECF0] bg-white px-2.5 py-0.5 text-[#475467] hover:border-[#84CAFF] hover:text-[#194185] transition-all shrink-0"
            >
              {prompt}
            </button>
          ))}
          {searchQuery && (
            <button
              onClick={() => setSearchQuery('')}
              className="text-[10px] text-[#1570EF] underline hover:text-[#194185] shrink-0 ml-2"
            >
              Reset
            </button>
          )}
        </div>

        {/* Main Content Area: Split List & Detail */}
        <div className="flex flex-1 overflow-hidden">
          {/* Left Column: Statutory Index */}
          <div className="w-2/5 border-r border-[#EAECF0] overflow-y-auto p-4 space-y-2.5 bg-[#F9FAFB]">
            {filteredEntries.length === 0 ? (
              <div className="p-8 text-center text-xs text-[#667085]">
                No statutory records match query "{searchQuery}".
              </div>
            ) : (
              filteredEntries.map((entry) => {
                const isSelected = activeEntry?.id === entry.id;
                return (
                  <div
                    key={entry.id}
                    onClick={() => setActiveEntry(entry)}
                    className={`cursor-pointer rounded-2xl border p-3.5 transition-all text-xs ${
                      isSelected
                        ? 'border-[#1570EF] bg-[#EFF8FF] shadow-md'
                        : 'border-[#EAECF0] bg-white hover:border-[#D0D5DD]'
                    }`}
                  >
                    <div className="flex items-center justify-between mb-1">
                      <span className="font-mono text-[10px] font-bold text-[#1570EF]">
                        {entry.section}
                      </span>
                      <span className="rounded bg-[#F2F4F7] px-1.5 py-0.5 text-[9px] font-semibold text-[#667085]">
                        {entry.category}
                      </span>
                    </div>
                    <div className="font-bold text-[#344054] line-clamp-1 mb-1">{entry.title}</div>
                    <p className="text-[11px] text-[#667085] line-clamp-2 leading-relaxed">
                      {entry.summary}
                    </p>
                  </div>
                );
              })
            )}
          </div>

          {/* Right Column: Grounded Guidance Details */}
          <div className="w-3/5 overflow-y-auto p-6 space-y-4 bg-white">
            {activeEntry ? (
              <div className="space-y-4">
                <div className="border-b border-[#EAECF0] pb-3">
                  <div className="flex items-center gap-2 mb-1">
                    <span className="rounded-full bg-[#EFF8FF] px-2.5 py-0.5 text-[10px] font-mono text-[#1570EF] border border-[#B2DDFF]">
                      {activeEntry.statute}
                    </span>
                    <span className="font-mono text-xs font-bold text-[#175CD3]">
                      § {activeEntry.section}
                    </span>
                  </div>
                  <h3 className="text-lg font-bold text-[#101828]">{activeEntry.title}</h3>
                </div>

                {/* Statutory Text & Summary */}
                <div className="rounded-2xl border border-[#EAECF0] bg-[#F9FAFB] p-4 space-y-2">
                  <div className="flex items-center gap-1.5 text-xs font-bold text-[#475467]">
                    <BookOpen className="h-4 w-4 text-[#1570EF]" />
                    <span>Statutory Text & Federal/State Intent</span>
                  </div>
                  <p className="text-xs text-[#475467] leading-relaxed font-sans">
                    {activeEntry.summary}
                  </p>
                </div>

                {/* Compliance Rule */}
                <div className="rounded-2xl border border-[#A6F4C5] bg-[#ECFDF3] p-4 space-y-1.5">
                  <div className="flex items-center gap-1.5 text-xs font-bold text-[#027A48]">
                    <ShieldCheck className="h-4 w-4" />
                    <span>Integrity Protocol Enforced Rule</span>
                  </div>
                  <p className="text-xs text-[#054F31] leading-relaxed">
                    {activeEntry.complianceRule}
                  </p>
                </div>

                {/* Audit & Penalties Risk */}
                <div className="rounded-2xl border border-[#FEDF89] bg-[#FFFAEB] p-4 space-y-1.5">
                  <div className="flex items-center gap-1.5 text-xs font-bold text-[#B54708]">
                    <AlertTriangle className="h-4 w-4" />
                    <span>Medicaid Audit & Recoupment Risk</span>
                  </div>
                  <p className="text-xs text-[#93370D] leading-relaxed font-mono">
                    {activeEntry.penalties}
                  </p>
                </div>

                {/* Related Keywords */}
                <div className="pt-2">
                  <span className="text-[11px] text-[#667085] block mb-1">Semantic Index Keywords:</span>
                  <div className="flex flex-wrap gap-1.5">
                    {activeEntry.keywords.map((kw) => (
                      <span
                        key={kw}
                        className="rounded-lg bg-[#F2F4F7] px-2 py-0.5 text-[10px] font-mono text-[#667085] border border-[#EAECF0]"
                      >
                        #{kw}
                      </span>
                    ))}
                  </div>
                </div>
              </div>
            ) : (
              <div className="flex h-full items-center justify-center text-xs text-[#667085]">
                Select a statute from the index to view RAG guidance.
              </div>
            )}
          </div>
        </div>

        {/* Footer */}
        <div className="flex items-center justify-between border-t border-[#EAECF0] bg-[#F9FAFB] px-6 py-3 text-xs text-[#667085]">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="h-4 w-4 text-[#1570EF]" />
            <span>Real-time RAG grounding enabled across Voice Assistant & PreToolUse AIS Governor</span>
          </div>
          <span className="font-mono text-[#667085] text-[11px]">Wisconsin Medicaid 2026 Release</span>
        </div>
      </div>
    </div>
  );
};
