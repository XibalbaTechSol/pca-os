import React from 'react';
import { ShieldCheck, AlertTriangle, ShieldAlert, KeyRound, Menu, Lock } from 'lucide-react';
import { ActionSpaceZone } from '../types/clinical';
import { ClientRecord } from '../data/clients';

interface HeaderAISStatusProps {
  patientToken: string;
  aisScore: number;
  zone: ActionSpaceZone;
  supervisingRN: string;
  agentDid: string;
  patientName?: string;
  sectionLabel?: string;
  clients?: ClientRecord[];
  selectedClientId?: string;
  onSelectClient?: (clientId: string) => void;
  clientScopeLocked?: boolean;
  roleLabel?: string;
  onToggleMobileNav?: () => void;
  rightAction?: React.ReactNode;
  dataSource?: 'live' | 'cached' | 'offline';
  lastSyncedAt?: string | null;
  onRefreshData?: () => void;
}

export const HeaderAISStatus: React.FC<HeaderAISStatusProps> = ({
  patientToken,
  aisScore,
  zone,
  supervisingRN,
  agentDid,
  patientName = 'Eleanor M. Jenkins',
  sectionLabel = 'Shift Workspace',
  clients,
  selectedClientId,
  onSelectClient,
  clientScopeLocked = false,
  roleLabel,
  onToggleMobileNav,
  rightAction,
  dataSource,
  lastSyncedAt,
  onRefreshData,
}) => {
  const getBadgeStyle = () => {
    switch (zone) {
      case 'GREEN':
        return {
          bg: 'bg-[#ECFDF3] border-[#A6F4C5] text-[#027A48]',
          dot: 'bg-[#12B76A]',
          icon: <ShieldCheck className="w-4 h-4 text-[#027A48]" />,
          label: 'NOMINAL AUTONOMY',
        };
      case 'YELLOW':
        return {
          bg: 'bg-[#FFFAEB] border-[#FEDF89] text-[#B54708]',
          dot: 'bg-[#F79009]',
          icon: <AlertTriangle className="w-4 h-4 text-[#B54708]" />,
          label: 'SUPERVISED · RN CO-SIGN',
        };
      case 'RED':
        return {
          bg: 'bg-[#FEF3F2] border-[#FECDCA] text-[#B42318]',
          dot: 'bg-[#F04438]',
          icon: <ShieldAlert className="w-4 h-4 text-[#B42318]" />,
          label: 'INTERLOCK TRIPPED',
        };
    }
  };

  const badge = getBadgeStyle();

  return (
    <header className="sticky top-0 z-30 min-h-16 w-full bg-white border-b border-[#EAECF0] px-4 sm:px-6 py-2 flex items-center justify-between gap-4">
      <div className="flex items-center gap-3 min-w-0 flex-1">
        {onToggleMobileNav && (
          <button
            type="button"
            onClick={onToggleMobileNav}
            aria-label="Open navigation menu"
            className="lg:hidden inline-flex items-center justify-center w-9 h-9 rounded-lg border border-[#EAECF0] bg-white text-[#475467] hover:bg-[#F9FAFB] hover:text-[#101828] transition-colors shrink-0"
          >
            <Menu className="w-5 h-5" />
          </button>
        )}
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2 text-sm min-w-0">
            <span className="text-[#667085] hidden sm:inline font-medium">{sectionLabel}</span>
            <span className="text-[#98A2B3] hidden sm:inline">/</span>
            <h1 className="font-semibold text-[#101828] truncate">{patientName}</h1>
            <span className="hidden md:inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-[#F2F4F7] border border-[#EAECF0] text-[11px] font-mono text-[#344054] shrink-0">
              <KeyRound className="w-3 h-3 text-[#667085]" />
              {patientToken}
            </span>
          </div>
          <div className="flex flex-wrap items-center gap-2 mt-0.5">
            {clientScopeLocked ? (
              <span
                className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md bg-[#EFF8FF] border border-[#B2DDFF] text-[11px] font-medium text-[#175CD3]"
                data-testid="client-scope-locked-pill"
              >
                <Lock className="w-3 h-3 shrink-0" />
                <span>
                  Client Scope: {patientName} · {selectedClientId || patientToken.replace('SUBJECT_', '')}
                </span>
              </span>
            ) : clients && onSelectClient && selectedClientId ? (
              <label className="inline-flex items-center gap-1.5 text-[11px] text-[#667085]">
                <span className="font-medium text-[#475467]">Client:</span>
                <select
                  aria-label="Active client scope"
                  value={selectedClientId}
                  onChange={(e) => onSelectClient(e.target.value)}
                  className="h-6 rounded-md border border-[#D0D5DD] bg-white px-2 text-[11px] font-medium text-[#101828] focus:border-[#84CAFF] focus:outline-none focus:ring-2 focus:ring-[#D1E9FF]"
                >
                  {clients.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name} ({c.id})
                    </option>
                  ))}
                </select>
              </label>
            ) : null}
            {dataSource ? (
              <button
                type="button"
                onClick={onRefreshData}
                disabled={!onRefreshData}
                title={
                  dataSource === 'live'
                    ? `Live clinical API${lastSyncedAt ? ` · synced ${new Date(lastSyncedAt).toLocaleTimeString()}` : ''}`
                    : dataSource === 'cached'
                      ? `Cached clinical API snapshot${lastSyncedAt ? ` from ${new Date(lastSyncedAt).toLocaleString()}` : ''} · not live`
                      : 'Offline fallback data · not live'
                }
                className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md border text-[11px] font-medium ${
                  dataSource === 'live'
                    ? 'bg-[#ECFDF3] border-[#A6F4C5] text-[#027A48]'
                    : dataSource === 'cached'
                      ? 'bg-[#FFFAEB] border-[#FEDF89] text-[#B54708]'
                      : 'bg-[#FEF3F2] border-[#FECDCA] text-[#B42318]'
                } ${onRefreshData ? 'cursor-pointer' : 'cursor-default'}`}
              >
                <span
                  className={`w-1.5 h-1.5 rounded-full ${
                    dataSource === 'live'
                      ? 'bg-[#12B76A]'
                      : dataSource === 'cached'
                        ? 'bg-[#F79009]'
                        : 'bg-[#F04438]'
                  }`}
                />
                {dataSource === 'live' ? 'LIVE API' : dataSource === 'cached' ? 'CACHED' : 'OFFLINE'}
              </button>
            ) : null}
            <p className="text-xs text-[#667085] truncate hidden sm:block">
              Supervising RN: <span className="text-[#344054] font-medium">{supervisingRN}</span>
              {roleLabel ? <span className="text-[#98A2B3]"> · {roleLabel}</span> : null}
            </p>
          </div>
        </div>
      </div>

      <div className="flex items-center gap-2.5 shrink-0">
        {/* Integrity Protocol Dynamic AIS Status Pill */}
        <div
          className={`flex items-center gap-2 px-3 py-1.5 rounded-full border text-xs font-medium ${badge.bg}`}
        >
          <span className={`w-2 h-2 rounded-full shrink-0 ${badge.dot}`} />
          {badge.icon}
          <span className="font-mono font-semibold tabular-nums">AIS {aisScore.toFixed(2)}</span>
          <span className="hidden sm:inline text-[11px] font-semibold tracking-wide">
            · {badge.label}
          </span>
        </div>

        {/* Cryptographic Boundary DID Chip */}
        <div
          className="hidden xl:flex items-center gap-1.5 text-[11px] text-[#667085] font-mono bg-[#F2F4F7] px-2.5 py-1.5 rounded-lg border border-[#EAECF0]"
          title={agentDid}
        >
          <span className="font-semibold text-[#475467]">DID</span>
          <span className="text-[#667085] truncate max-w-[132px]">{agentDid}</span>
        </div>

        {rightAction}
      </div>
    </header>
  );
};
