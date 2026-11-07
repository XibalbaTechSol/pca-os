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

  const handleToggle = (id: string) => {
    if (disabled) return;
    setAdls(prev =>
      prev.map(item => (item.id === id ? { ...item, completed: !item.completed } : item))
    );
    onToggleADL(id);
  };

  return (
    <section className="bg-slate-800/60 border border-slate-700/60 rounded-2xl p-6 backdrop-blur-sm shadow-xl">
      <div className="flex items-center gap-3 mb-5">
        <div className="p-2.5 rounded-xl bg-indigo-500/10 text-indigo-400 border border-indigo-500/20">
          <ClipboardCheck className="w-6 h-6" />
        </div>
        <div>
          <h2 className="text-lg font-bold text-white tracking-tight">Activities of Daily Living (ADLs)</h2>
          <p className="text-xs text-slate-400">Wisconsin DHS 105.17 Medicaid LTC Care Plan</p>
        </div>
      </div>

      <div className="space-y-3">
        {adls.map((item) => (
          <button
            key={item.id}
            type="button"
            disabled={disabled}
            onClick={() => handleToggle(item.id)}
            className={`w-full p-4 rounded-xl border flex items-center justify-between text-left transition-all ${
              item.completed
                ? 'bg-emerald-950/20 border-emerald-500/40 text-emerald-200'
                : 'bg-slate-900/60 border-slate-700/50 text-slate-300 hover:border-slate-600'
            } ${disabled ? 'opacity-60 cursor-not-allowed' : 'cursor-pointer'}`}
          >
            <div className="flex items-center gap-3.5">
              {item.completed ? (
                <CheckCircle2 className="w-6 h-6 text-emerald-400 shrink-0" />
              ) : (
                <Circle className="w-6 h-6 text-slate-500 shrink-0" />
              )}
              <div>
                <span className={`text-base font-semibold block ${item.completed ? 'line-through text-slate-400' : 'text-white'}`}>
                  {item.name}
                </span>
                <span className="text-xs uppercase tracking-wider font-mono text-slate-400">
                  Level: {item.assistance} · Category: {item.category}
                </span>
              </div>
            </div>

            <span className={`text-xs font-semibold px-2.5 py-1 rounded-full ${
              item.completed ? 'bg-emerald-500/20 text-emerald-300' : 'bg-slate-800 text-slate-400'
            }`}>
              {item.completed ? 'Delivered' : 'Pending'}
            </span>
          </button>
        ))}
      </div>
    </section>
  );
};
