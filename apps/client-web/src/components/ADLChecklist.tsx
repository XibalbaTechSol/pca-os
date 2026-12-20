import React, { useState } from 'react';
import { ClipboardCheck, CheckCircle2, Circle } from 'lucide-react';
import { ADLItem } from '../types/clinical';

interface ADLChecklistProps {
  onToggleADL: (id: string) => void;
  disabled?: boolean;
}

export const ADLChecklist: React.FC<ADLChecklistProps> = ({ onToggleADL, disabled }) => {
  const [adls, setAdls] = useState<ADLItem[]>([
    { id: 'adl_1', name: 'Morning Bathing & Hygiene', category: 'bathing', completed: true, assistance: 'partial' },
    { id: 'adl_2', name: 'Dressing & Grooming', category: 'dressing', completed: true, assistance: 'standby' },
    { id: 'adl_3', name: 'Breakfast & Nutritional Meal Prep', category: 'eating', completed: false, assistance: 'independent' },
    { id: 'adl_4', name: 'Transfer & Ambulation Assistance', category: 'mobility', completed: false, assistance: 'partial' },
    { id: 'adl_5', name: 'Scheduled Medication Self-Admin Prompt', category: 'toileting', completed: false, assistance: 'standby' },
  ]);

  const completedCount = adls.filter(item => item.completed).length;

  const handleToggle = (id: string) => {
    if (disabled) return;
    setAdls(prev =>
      prev.map(item => (item.id === id ? { ...item, completed: !item.completed } : item))
    );
    onToggleADL(id);
  };

  return (
    <section className="bg-white border border-[#EAECF0] rounded-xl p-6 transition-shadow hover:shadow-[0_1px_2px_rgba(16,24,40,0.05)]">
      <div className="flex items-start justify-between gap-3 mb-5">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-lg bg-[#EFF8FF] text-[#1570EF] border border-[#D1E9FF] flex items-center justify-center shrink-0">
            <ClipboardCheck className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-base font-semibold text-[#101828] tracking-tight">
              Activities of Daily Living (ADLs)
            </h2>
            <p className="text-xs text-[#667085] mt-0.5">
              Wisconsin DHS 105.17 Medicaid LTC Care Plan
            </p>
          </div>
        </div>
        <span className="inline-flex items-center px-2.5 py-1 rounded-full bg-[#F2F4F7] border border-[#EAECF0] text-xs font-medium text-[#344054] tabular-nums shrink-0">
          {completedCount} / {adls.length} Complete
        </span>
      </div>

      <div className="space-y-2.5">
        {adls.map((item) => (
          <button
            key={item.id}
            type="button"
            disabled={disabled}
            onClick={() => handleToggle(item.id)}
            className={`w-full p-3.5 rounded-lg border flex items-center justify-between gap-3 text-left transition-colors ${
              item.completed
                ? 'bg-[#ECFDF3]/60 border-[#A6F4C5] text-[#027A48]'
                : 'bg-white border-[#EAECF0] text-[#101828] hover:bg-[#F9FAFB] hover:border-[#D0D5DD]'
            } ${disabled ? 'opacity-60 cursor-not-allowed' : 'cursor-pointer'}`}
          >
            <div className="flex items-center gap-3 min-w-0">
              {item.completed ? (
                <CheckCircle2 className="w-5 h-5 text-[#12B76A] shrink-0" />
              ) : (
                <Circle className="w-5 h-5 text-[#98A2B3] shrink-0" />
              )}
              <div className="min-w-0">
                <span className={`text-sm font-medium block truncate ${item.completed ? 'line-through text-[#475467]' : 'text-[#101828]'}`}>
                  {item.name}
                </span>
                <span className="text-[11px] uppercase tracking-wider font-mono text-[#667085] mt-0.5 block">
                  Level: {item.assistance} · {item.category}
                </span>
              </div>
            </div>

            <span
              className={`text-xs font-medium px-2.5 py-0.5 rounded-full shrink-0 border ${
                item.completed
                  ? 'bg-[#ECFDF3] text-[#027A48] border-[#A6F4C5]'
                  : 'bg-[#F2F4F7] text-[#344054] border-[#EAECF0]'
              }`}
            >
              {item.completed ? 'Delivered' : 'Pending'}
            </span>
          </button>
        ))}
      </div>
    </section>
  );
};
