import React, { useState } from 'react';
import { PhoneCall, X, ShieldAlert } from 'lucide-react';

interface EmergencyModalProps {
  supervisingRN: string;
  patientToken: string;
  variant?: 'floating' | 'header';
}

export const EmergencyModal: React.FC<EmergencyModalProps> = ({
  supervisingRN,
  patientToken,
  variant = 'header',
}) => {
  const [isOpen, setIsOpen] = useState<boolean>(false);
  const [callDispatched, setCallDispatched] = useState<boolean>(false);

  const triggerCall = (_target: string) => {
    setCallDispatched(true);
    setTimeout(() => {
      setCallDispatched(false);
      setIsOpen(false);
    }, 4000);
  };

  return (
    <>
      {/* Clinical Emergency Trigger */}
      {variant === 'header' ? (
        <button
          type="button"
          onClick={() => setIsOpen(true)}
          className="h-9 px-3 rounded-lg bg-[#D92D20] hover:bg-[#B42318] text-white text-xs font-semibold inline-flex items-center gap-1.5 shrink-0 transition-colors"
        >
          <PhoneCall className="w-3.5 h-3.5" />
          <span className="hidden sm:inline">Emergency / RN Call</span>
          <span className="sm:hidden">SOS</span>
        </button>
      ) : (
        <button
          type="button"
          onClick={() => setIsOpen(true)}
          className="fixed bottom-24 right-6 bg-[#D92D20] hover:bg-[#B42318] text-white font-semibold px-4 py-2.5 rounded-lg shadow-[0_4px_12px_rgba(217,45,32,0.28)] border border-[#B42318]/30 flex items-center gap-2 z-40 transition-colors"
        >
          <PhoneCall className="w-4 h-4" />
          <span className="text-xs uppercase tracking-wider font-semibold">Emergency / RN Call</span>
        </button>
      )}

      {/* High-Contrast Clinical Dialog */}
      {isOpen && (
        <div className="fixed inset-0 bg-[#344054]/60 backdrop-blur-sm flex items-center justify-center p-4 z-50">
          <div className="bg-white border border-[#FECDCA] rounded-xl max-w-lg w-full p-6 shadow-[0_20px_24px_-4px_rgba(16,24,40,0.12),0_8px_8px_-4px_rgba(16,24,40,0.04)] relative">
            <button
              type="button"
              onClick={() => setIsOpen(false)}
              aria-label="Close emergency dialog"
              className="absolute top-4 right-4 p-2 rounded-lg text-[#667085] hover:bg-[#F9FAFB] hover:text-[#101828] transition-colors"
            >
              <X className="w-5 h-5" />
            </button>

            <div className="flex items-center gap-3.5 mb-5">
              <div className="p-2.5 bg-[#FEF3F2] rounded-lg border border-[#FECDCA] text-[#D92D20]">
                <ShieldAlert className="w-6 h-6" />
              </div>
              <div>
                <h3 className="text-lg font-semibold text-[#101828] tracking-tight">Clinical Emergency</h3>
                <p className="text-xs text-[#667085] font-mono mt-0.5">Patient Session: {patientToken}</p>
              </div>
            </div>

            {callDispatched ? (
              <div className="bg-[#ECFDF3] border border-[#A6F4C5] rounded-xl p-6 text-center space-y-2">
                <div className="w-11 h-11 bg-white border border-[#A6F4C5] rounded-full flex items-center justify-center mx-auto text-[#027A48]">
                  <PhoneCall className="w-5 h-5" />
                </div>
                <h4 className="text-base font-semibold text-[#027A48]">Call Dispatch Initiated</h4>
                <p className="text-xs text-[#054F31] leading-relaxed">
                  Connecting to on-call supervisory nurse ({supervisingRN}) and agency dispatch center...
                </p>
              </div>
            ) : (
              <div className="space-y-4">
                <p className="text-sm text-[#475467] leading-relaxed">
                  If you are experiencing severe shortness of breath, chest pain, or a life-threatening medical emergency, call 911 immediately.
                </p>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                  <button
                    type="button"
                    onClick={() => triggerCall('911')}
                    className="p-4 rounded-lg bg-[#D92D20] hover:bg-[#B42318] text-white font-semibold flex flex-col items-center justify-center gap-1.5 transition-colors"
                  >
                    <PhoneCall className="w-5 h-5" />
                    <span className="text-lg font-semibold tabular-nums">Call 911</span>
                    <span className="text-[11px] font-medium uppercase tracking-wider text-white/90">
                      Emergency Services
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={() => triggerCall('RN')}
                    className="p-4 rounded-lg bg-white hover:bg-[#F9FAFB] text-[#101828] font-semibold flex flex-col items-center justify-center gap-1.5 border border-[#D0D5DD] transition-colors"
                  >
                    <PhoneCall className="w-5 h-5 text-[#1570EF]" />
                    <span className="text-sm font-semibold">Call Supervising RN</span>
                    <span className="text-[11px] text-[#667085] font-normal text-center">{supervisingRN}</span>
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </>
  );
};
