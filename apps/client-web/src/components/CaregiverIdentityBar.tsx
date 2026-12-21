import { Lock, UserCheck } from 'lucide-react';
import type { ApiAuthUser } from '../services/clinicalApi';
import { ROLE_LABELS } from '../hooks/useCaregiverIdentity';

interface CaregiverIdentityBarProps {
  user: ApiAuthUser;
}

/** Always-visible statement of who is operating the kiosk. */
export function CaregiverIdentityBar({ user }: CaregiverIdentityBarProps) {
  return (
    <div className="rounded-xl border border-[#D1E9FF] bg-[#EFF8FF] px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs">
      <div className="flex items-center gap-2 min-w-0">
        <UserCheck className="w-4 h-4 text-[#1570EF] shrink-0" />
        <span className="font-semibold text-[#101828] truncate">{user.name || user.email}</span>
        <span className="text-[#667085] truncate hidden sm:inline">{user.email}</span>
        <span className="shrink-0 text-[10px] font-mono uppercase tracking-wide px-1.5 py-0.5 rounded bg-white text-[#175CD3] border border-[#B2DDFF]">
          {ROLE_LABELS[user.role] ?? user.role}
        </span>
      </div>
      <span className="flex items-center gap-1 text-[10px] text-[#475467] shrink-0">
        <Lock className="w-3 h-3 text-[#1570EF]" /> Kiosk operator · session cookie only
      </span>
    </div>
  );
}
