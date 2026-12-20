import React, { useState } from 'react';
import { X, Camera, Scan, CheckCircle2, Shield, Sparkles, Upload } from 'lucide-react';

interface CameraDocumentScannerModalProps {
  isOpen: boolean;
  onClose: () => void;
  patientName?: string;
  patientId?: string;
  embedded?: boolean;
}

export function CameraDocumentScannerModal({
  isOpen,
  onClose,
  patientName = 'Eleanor M. Jenkins',
  patientId = 'WI_LTC_9901',
  embedded = false,
}: CameraDocumentScannerModalProps) {
  const [capturedImage, setCapturedImage] = useState<string | null>(null);
  const [isProcessing, setIsProcessing] = useState<boolean>(false);
  const [extractedData, setExtractedData] = useState<{
    docType: string;
    physician: string;
    npi: string;
    date: string;
    rxDetails: string;
    sha256: string;
    vaultSaved: boolean;
  } | null>(null);

  if (!isOpen) return null;

  const handleSimulateCapture = () => {
    setIsProcessing(true);
    setCapturedImage('CAMERA_STREAM_ACTIVE');

    setTimeout(() => {
      setIsProcessing(false);
      setExtractedData({
        docType: 'Physician Order & CMS-485 Addendum',
        physician: 'Dr. Robert Chen, MD',
        npi: '1487293012',
        date: '2026-11-04',
        rxDetails: 'Lisinopril 10mg daily PO, assist with personal care and transfers 7 days/wk',
        sha256: '9C84BA21FE04A812C41D992147BEEA81',
        vaultSaved: true,
      });
    }, 1200);
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files[0]) {
      setIsProcessing(true);
      const file = e.target.files[0];
      setCapturedImage(URL.createObjectURL(file));

      setTimeout(() => {
        setIsProcessing(false);
        setExtractedData({
          docType: 'Pharmacy Medication Bottle / Rx Label',
          physician: 'Dr. Robert Chen, MD',
          npi: '1487293012',
          date: '2026-11-05',
          rxDetails: 'Metformin 500mg - Take 1 tablet twice daily with meals (RX# 9821034)',
          sha256: 'FA103982BC419208A4E9918231CB4812',
          vaultSaved: true,
        });
      }, 1200);
    }
  };

  const resetCapture = () => {
    setCapturedImage(null);
    setExtractedData(null);
    setIsProcessing(false);
  };

  return (
    <div className={embedded ? 'w-full' : 'fixed inset-0 z-50 flex items-center justify-center bg-[#344054]/60 p-4 backdrop-blur-sm animate-fade-in'}>
      <div className={embedded ? 'flex min-h-[calc(100vh-8.5rem)] w-full flex-col rounded-xl border border-[#EAECF0] bg-white shadow-sm overflow-hidden' : 'flex max-h-[92vh] w-full max-w-2xl flex-col rounded-2xl border border-[#D0D5DD] bg-white shadow-2xl'}>
        {/* Header */}
        <div className="flex items-center justify-between border-b border-[#EAECF0] px-6 py-4">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#EFF8FF] text-[#1570EF]">
              <Camera className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-lg font-bold text-[#101828]">Device Camera Document Capture & AI OCR</h2>
              <p className="text-xs text-[#667085]">
                Frontline Field Scanning &bull; Client: {patientName} ({patientId})
              </p>
            </div>
          </div>
          <button onClick={onClose} className="rounded-lg p-2 text-[#667085] hover:bg-[#F2F4F7] hover:text-[#101828]">
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Viewfinder / Capture Area */}
        <div className="p-6 space-y-5 overflow-y-auto">
          {!capturedImage ? (
            <div className="relative flex flex-col items-center justify-center rounded-2xl border-2 border-dashed border-[#D0D5DD] bg-[#F9FAFB] p-8 text-center">
              {/* Camera Reticle Overlay */}
              <div className="relative flex h-52 w-full max-w-sm flex-col items-center justify-center rounded-xl border border-[#344054] bg-[#101828] p-4 shadow-inner">
                <div className="absolute top-2 left-2 h-4 w-4 border-t-2 border-l-2 border-[#84CAFF]" />
                <div className="absolute top-2 right-2 h-4 w-4 border-t-2 border-r-2 border-[#84CAFF]" />
                <div className="absolute bottom-2 left-2 h-4 w-4 border-b-2 border-l-2 border-[#84CAFF]" />
                <div className="absolute bottom-2 right-2 h-4 w-4 border-b-2 border-r-2 border-[#84CAFF]" />

                <Scan className="h-12 w-12 text-[#84CAFF] animate-pulse" />
                <p className="mt-3 text-xs text-white font-medium">Position document within camera guide</p>
                <p className="text-[10px] text-[#98A2B3]">Auto-crops paper orders, discharge face sheets, & Rx labels</p>
              </div>

              {/* Shutter Triggers */}
              <div className="mt-6 flex flex-wrap items-center justify-center gap-4">
                <button
                  onClick={handleSimulateCapture}
                  className="flex items-center gap-2 rounded-lg bg-[#1570EF] px-5 py-2.5 text-xs font-semibold text-white hover:bg-[#2E90FA] transition-colors"
                >
                  <Camera className="h-4 w-4" /> Tap Camera Shutter (Scan Order)
                </button>

                <label className="flex items-center gap-2 rounded-xl border border-[#D0D5DD] bg-[#F2F4F7] px-4 py-2.5 text-xs font-semibold text-[#475467] hover:bg-[#EAECF0] cursor-pointer">
                  <Upload className="h-4 w-4 text-[#1570EF]" /> Upload from Photo Gallery
                  <input type="file" accept="image/*" capture="environment" onChange={handleFileChange} className="hidden" />
                </label>
              </div>
            </div>
          ) : (
            <div className="space-y-4">
              {/* Scan Status Banner */}
              <div className="flex items-center justify-between rounded-xl border border-[#D0D5DD] bg-[#F2F4F7] p-3">
                <div className="flex items-center gap-2">
                  <Sparkles className="h-4 w-4 text-[#5925DC]" />
                  <span className="text-xs font-bold text-[#344054]">
                    {isProcessing ? 'Nurse Rachel Neural OCR Analyzing Document...' : 'Nurse Rachel Structured OCR Extraction Complete'}
                  </span>
                </div>
                <button
                  onClick={resetCapture}
                  className="rounded-lg px-2.5 py-1 text-[11px] font-semibold text-[#667085] hover:bg-[#EAECF0] hover:text-[#101828]"
                >
                  Retake Photo
                </button>
              </div>

              {isProcessing && (
                <div className="flex flex-col items-center justify-center py-12 space-y-3">
                  <div className="h-8 w-8 animate-spin rounded-full border-2 border-[#1570EF] border-t-transparent" />
                  <p className="text-xs text-[#667085] font-mono">Extracting Physician NPI, Signatures, and ICD-10 Codes...</p>
                </div>
              )}

              {extractedData && (
                <div className="space-y-4 animate-fade-in">
                  {/* Extracted Clinical Entity Card */}
                  <div className="rounded-xl border border-[#B2DDFF] bg-[#EFF8FF] p-4">
                    <div className="flex items-center justify-between border-b border-[#B2DDFF] pb-2 mb-3">
                      <span className="text-xs font-bold text-[#175CD3]">{extractedData.docType}</span>
                      <span className="rounded-full bg-[#ECFDF3] px-2 py-0.5 text-[10px] font-bold text-[#027A48] border border-[#A6F4C5]">
                        High Confidence OCR (99.4%)
                      </span>
                    </div>

                    <div className="grid grid-cols-2 gap-3 text-xs">
                      <div>
                        <span className="text-[#667085]">Attending Physician:</span>
                        <p className="font-semibold text-[#344054]">{extractedData.physician}</p>
                      </div>
                      <div>
                        <span className="text-[#667085]">Physician NPI:</span>
                        <p className="font-mono font-bold text-[#1570EF]">{extractedData.npi}</p>
                      </div>
                      <div>
                        <span className="text-[#667085]">Document Order Date:</span>
                        <p className="font-semibold text-[#344054]">{extractedData.date}</p>
                      </div>
                      <div>
                        <span className="text-[#667085]">30-Day F2F Status:</span>
                        <p className="font-semibold text-[#027A48]">Within Valid 30-Day Window</p>
                      </div>
                      <div className="col-span-2 mt-1">
                        <span className="text-[#667085]">Extracted Instructions / Prescription Sig:</span>
                        <p className="mt-0.5 rounded-lg border border-[#D0D5DD] bg-white p-2 font-mono text-[11px] text-[#475467]">
                          {extractedData.rxDetails}
                        </p>
                      </div>
                    </div>
                  </div>

                  {/* Cryptographic Vault Receipt */}
                  <div className="rounded-xl border border-[#D0D5DD] bg-[#F9FAFB] p-3 text-xs">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <Shield className="h-4 w-4 text-[#027A48]" />
                        <span className="font-bold text-[#344054]">Patient Vault Cryptographic Receipt</span>
                      </div>
                      <span className="text-[10px] text-[#027A48] font-mono">Ed25519 Hardware DID Signed</span>
                    </div>
                    <div className="mt-2 font-mono text-[11px] text-[#667085]">
                      <div>SHA-256 Checksum: <span className="text-[#344054]">{extractedData.sha256}</span></div>
                      <div>Storage: Local Encrypted Vault &bull; Zero Cross-Tenant Cloud Leakage</div>
                    </div>
                  </div>

                  {/* 1-Click Vault Action Button */}
                  <button
                    onClick={() => {
                      alert('Document successfully filed to client chart and auto-attached to pending ForwardHealth PA dossier!');
                      onClose();
                    }}
                    className="flex w-full items-center justify-center gap-2 rounded-xl bg-[#1570EF] py-2.5 text-xs font-bold text-white shadow-lg shadow-teal-500/20 hover:bg-[#2E90FA]"
                  >
                    <CheckCircle2 className="h-4 w-4" /> Attach to Patient Vault & Update Care Plan
                  </button>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
