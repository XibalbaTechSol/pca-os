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

export const RegulatoryRAGModal: React.FC<RegulatoryRAGModalProps> = ({ isOpen, onClose }) => {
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
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 p-4 backdrop-blur-md animate-fade-in">
      <div className="flex h-[90vh] w-full max-w-5xl flex-col rounded-3xl border border-slate-700 bg-slate-900 shadow-2xl overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-slate-800 bg-slate-950/80 px-6 py-4">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-teal-500/10 text-teal-400">
              <Scale className="h-5 w-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-base font-bold text-slate-100">Nurse Rachel Regulatory RAG Knowledge Base</h2>
                <span className="rounded-full bg-teal-500/10 px-2.5 py-0.5 text-[10px] font-bold text-teal-400 border border-teal-500/20">
                  Grounding Engine
                </span>
              </div>
              <p className="text-xs text-slate-400">
                Grounds AI reasoning in 21st Century Cures Act § 12006, Wis. DHS 105.17, ACA § 6407, and ForwardHealth
              </p>
            </div>
          </div>
          <button onClick={onClose} className="rounded-lg p-2 text-slate-400 hover:bg-slate-800 hover:text-slate-200">
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Search & Filter Bar */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-800 bg-slate-950/40 px-6 py-3">
          <div className="relative flex-1 min-w-[280px]">
            <Search className="absolute left-3 top-2.5 h-4 w-4 text-slate-500" />
            <input
              type="text"
              placeholder="Search statutes, e.g. 'EVV GPS', 'DHS 105.17', '60-day clock', 'MAPP premium'..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full rounded-xl border border-slate-700 bg-slate-950 pl-9 pr-4 py-2 text-xs text-slate-200 placeholder-slate-500 focus:border-teal-500 focus:outline-none"
            />
          </div>

          <div className="flex items-center gap-1.5 text-xs">
            {['all', 'Cures Act', 'Wisconsin DHS', 'Federal ACA', 'ForwardHealth'].map((cat) => (
              <button
                key={cat}
                onClick={() => setSelectedCategory(cat)}
                className={`px-2.5 py-1 rounded-lg font-semibold transition-all ${
                  selectedCategory === cat
                    ? 'bg-teal-500 text-slate-950 font-bold'
                    : 'text-slate-400 hover:bg-slate-800'
                }`}
              >
                {cat === 'all' ? 'All Codes' : cat}
              </button>
            ))}
          </div>
        </div>

        {/* Quick Question Chips */}
        <div className="flex items-center gap-2 overflow-x-auto border-b border-slate-800/80 bg-slate-950/20 px-6 py-2 text-[11px]">
          <span className="text-slate-500 shrink-0 flex items-center gap-1">
            <Sparkles className="h-3 w-3 text-teal-400" /> Grounding Queries:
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
              className="rounded-full border border-slate-800 bg-slate-900 px-2.5 py-0.5 text-slate-300 hover:border-teal-500/40 hover:text-teal-300 transition-all shrink-0"
            >
              {prompt}
            </button>
          ))}
          {searchQuery && (
            <button
              onClick={() => setSearchQuery('')}
              className="text-[10px] text-teal-400 underline hover:text-teal-300 shrink-0 ml-2"
            >
              Reset
            </button>
          )}
        </div>

        {/* Main Content Area: Split List & Detail */}
        <div className="flex flex-1 overflow-hidden">
          {/* Left Column: Statutory Index */}
          <div className="w-2/5 border-r border-slate-800 overflow-y-auto p-4 space-y-2.5 bg-slate-950/30">
            {filteredEntries.length === 0 ? (
              <div className="p-8 text-center text-xs text-slate-500">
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
                        ? 'border-teal-500 bg-teal-500/10 shadow-md'
                        : 'border-slate-800 bg-slate-900/60 hover:border-slate-700'
                    }`}
                  >
                    <div className="flex items-center justify-between mb-1">
                      <span className="font-mono text-[10px] font-bold text-teal-400">
                        {entry.section}
                      </span>
                      <span className="rounded bg-slate-800 px-1.5 py-0.5 text-[9px] font-semibold text-slate-400">
                        {entry.category}
                      </span>
                    </div>
                    <div className="font-bold text-slate-200 line-clamp-1 mb-1">{entry.title}</div>
                    <p className="text-[11px] text-slate-400 line-clamp-2 leading-relaxed">
                      {entry.summary}
                    </p>
                  </div>
                );
              })
            )}
          </div>

          {/* Right Column: Grounded Guidance Details */}
          <div className="w-3/5 overflow-y-auto p-6 space-y-4 bg-slate-900">
            {activeEntry ? (
              <div className="space-y-4">
                <div className="border-b border-slate-800 pb-3">
                  <div className="flex items-center gap-2 mb-1">
                    <span className="rounded-full bg-teal-500/10 px-2.5 py-0.5 text-[10px] font-mono text-teal-400 border border-teal-500/30">
                      {activeEntry.statute}
                    </span>
                    <span className="font-mono text-xs font-bold text-teal-300">
                      § {activeEntry.section}
                    </span>
                  </div>
                  <h3 className="text-lg font-bold text-slate-100">{activeEntry.title}</h3>
                </div>

                {/* Statutory Text & Summary */}
                <div className="rounded-2xl border border-slate-800 bg-slate-950/60 p-4 space-y-2">
                  <div className="flex items-center gap-1.5 text-xs font-bold text-slate-300">
                    <BookOpen className="h-4 w-4 text-teal-400" />
                    <span>Statutory Text & Federal/State Intent</span>
                  </div>
                  <p className="text-xs text-slate-300 leading-relaxed font-sans">
                    {activeEntry.summary}
                  </p>
                </div>

                {/* Compliance Rule */}
                <div className="rounded-2xl border border-emerald-500/30 bg-emerald-950/20 p-4 space-y-1.5">
                  <div className="flex items-center gap-1.5 text-xs font-bold text-emerald-400">
                    <ShieldCheck className="h-4 w-4" />
                    <span>Integrity Protocol Enforced Rule</span>
                  </div>
                  <p className="text-xs text-emerald-200 leading-relaxed">
                    {activeEntry.complianceRule}
                  </p>
                </div>

                {/* Audit & Penalties Risk */}
                <div className="rounded-2xl border border-amber-500/30 bg-amber-950/20 p-4 space-y-1.5">
                  <div className="flex items-center gap-1.5 text-xs font-bold text-amber-400">
                    <AlertTriangle className="h-4 w-4" />
                    <span>Medicaid Audit & Recoupment Risk</span>
                  </div>
                  <p className="text-xs text-amber-200 leading-relaxed font-mono">
                    {activeEntry.penalties}
                  </p>
                </div>

                {/* Related Keywords */}
                <div className="pt-2">
                  <span className="text-[11px] text-slate-500 block mb-1">Semantic Index Keywords:</span>
                  <div className="flex flex-wrap gap-1.5">
                    {activeEntry.keywords.map((kw) => (
                      <span
                        key={kw}
                        className="rounded-lg bg-slate-800 px-2 py-0.5 text-[10px] font-mono text-slate-400 border border-slate-700/50"
                      >
                        #{kw}
                      </span>
                    ))}
                  </div>
                </div>
              </div>
            ) : (
              <div className="flex h-full items-center justify-center text-xs text-slate-500">
                Select a statute from the index to view RAG guidance.
              </div>
            )}
          </div>
        </div>

        {/* Footer */}
        <div className="flex items-center justify-between border-t border-slate-800 bg-slate-950/80 px-6 py-3 text-xs text-slate-400">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="h-4 w-4 text-teal-400" />
            <span>Real-time RAG grounding enabled across Voice Assistant & PreToolUse AIS Governor</span>
          </div>
          <span className="font-mono text-slate-500 text-[11px]">Wisconsin Medicaid 2026 Release</span>
        </div>
      </div>
    </div>
  );
};
