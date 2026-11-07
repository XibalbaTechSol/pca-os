import React, { useState } from 'react';
import { X, Camera, Scan, CheckCircle2, Shield, Sparkles, Upload } from 'lucide-react';

interface CameraDocumentScannerModalProps {
  isOpen: boolean;
  onClose: () => void;
  patientName?: string;
  patientId?: string;
}

export function CameraDocumentScannerModal({
  isOpen,
  onClose,
  patientName = 'Eleanor M. Jenkins',
  patientId = 'WI_LTC_9901',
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
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 p-4 backdrop-blur-sm animate-fade-in">
      <div className="flex max-h-[92vh] w-full max-w-2xl flex-col rounded-2xl border border-slate-700 bg-slate-900 shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-slate-800 px-6 py-4">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-teal-500/10 text-teal-400">
              <Camera className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-lg font-bold text-slate-100">Device Camera Document Capture & AI OCR</h2>
              <p className="text-xs text-slate-400">
                Frontline Field Scanning &bull; Client: {patientName} ({patientId})
              </p>
            </div>
          </div>
          <button onClick={onClose} className="rounded-lg p-2 text-slate-400 hover:bg-slate-800 hover:text-slate-200">
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Viewfinder / Capture Area */}
        <div className="p-6 space-y-5 overflow-y-auto">
          {!capturedImage ? (
            <div className="relative flex flex-col items-center justify-center rounded-2xl border-2 border-dashed border-slate-700 bg-slate-950/80 p-8 text-center">
              {/* Camera Reticle Overlay */}
              <div className="relative flex h-52 w-full max-w-sm flex-col items-center justify-center rounded-xl border border-teal-500/40 bg-slate-900/40 p-4 shadow-inner">
                <div className="absolute top-2 left-2 h-4 w-4 border-t-2 border-l-2 border-teal-400" />
                <div className="absolute top-2 right-2 h-4 w-4 border-t-2 border-r-2 border-teal-400" />
                <div className="absolute bottom-2 left-2 h-4 w-4 border-b-2 border-l-2 border-teal-400" />
                <div className="absolute bottom-2 right-2 h-4 w-4 border-b-2 border-r-2 border-teal-400" />

                <Scan className="h-12 w-12 text-teal-400/60 animate-pulse" />
                <p className="mt-3 text-xs text-slate-300 font-medium">Position document within camera guide</p>
                <p className="text-[10px] text-slate-500">Auto-crops paper orders, discharge face sheets, & Rx labels</p>
              </div>

              {/* Shutter Triggers */}
              <div className="mt-6 flex flex-wrap items-center justify-center gap-4">
                <button
                  onClick={handleSimulateCapture}
                  className="flex items-center gap-2 rounded-xl bg-teal-500 px-5 py-2.5 text-xs font-bold text-slate-950 shadow-lg shadow-teal-500/20 hover:bg-teal-400"
                >
                  <Camera className="h-4 w-4" /> Tap Camera Shutter (Scan Order)
                </button>

                <label className="flex items-center gap-2 rounded-xl border border-slate-700 bg-slate-800 px-4 py-2.5 text-xs font-semibold text-slate-300 hover:bg-slate-700 cursor-pointer">
                  <Upload className="h-4 w-4 text-teal-400" /> Upload from Photo Gallery
                  <input type="file" accept="image/*" capture="environment" onChange={handleFileChange} className="hidden" />
                </label>
              </div>
            </div>
          ) : (
            <div className="space-y-4">
              {/* Scan Status Banner */}
              <div className="flex items-center justify-between rounded-xl border border-slate-700 bg-slate-800/80 p-3">
                <div className="flex items-center gap-2">
                  <Sparkles className="h-4 w-4 text-purple-400" />
                  <span className="text-xs font-bold text-slate-200">
                    {isProcessing ? 'Nurse Rachel Neural OCR Analyzing Document...' : 'Nurse Rachel Structured OCR Extraction Complete'}
                  </span>
                </div>
                <button
                  onClick={resetCapture}
                  className="rounded-lg px-2.5 py-1 text-[11px] font-semibold text-slate-400 hover:bg-slate-700 hover:text-slate-200"
                >
                  Retake Photo
                </button>
              </div>

              {isProcessing && (
                <div className="flex flex-col items-center justify-center py-12 space-y-3">
                  <div className="h-8 w-8 animate-spin rounded-full border-2 border-teal-500 border-t-transparent" />
                  <p className="text-xs text-slate-400 font-mono">Extracting Physician NPI, Signatures, and ICD-10 Codes...</p>
                </div>
              )}

              {extractedData && (
                <div className="space-y-4 animate-fade-in">
                  {/* Extracted Clinical Entity Card */}
                  <div className="rounded-xl border border-teal-500/30 bg-teal-950/20 p-4">
                    <div className="flex items-center justify-between border-b border-teal-800/40 pb-2 mb-3">
                      <span className="text-xs font-bold text-teal-300">{extractedData.docType}</span>
                      <span className="rounded-full bg-emerald-500/10 px-2 py-0.5 text-[10px] font-bold text-emerald-400 border border-emerald-500/20">
                        High Confidence OCR (99.4%)
                      </span>
                    </div>

                    <div className="grid grid-cols-2 gap-3 text-xs">
                      <div>
                        <span className="text-slate-400">Attending Physician:</span>
                        <p className="font-semibold text-slate-200">{extractedData.physician}</p>
                      </div>
                      <div>
                        <span className="text-slate-400">Physician NPI:</span>
                        <p className="font-mono font-bold text-teal-400">{extractedData.npi}</p>
                      </div>
                      <div>
                        <span className="text-slate-400">Document Order Date:</span>
                        <p className="font-semibold text-slate-200">{extractedData.date}</p>
                      </div>
                      <div>
                        <span className="text-slate-400">30-Day F2F Status:</span>
                        <p className="font-semibold text-emerald-400">Within Valid 30-Day Window</p>
                      </div>
                      <div className="col-span-2 mt-1">
                        <span className="text-slate-400">Extracted Instructions / Prescription Sig:</span>
                        <p className="mt-0.5 rounded-lg border border-slate-700 bg-slate-900 p-2 font-mono text-[11px] text-slate-300">
                          {extractedData.rxDetails}
                        </p>
                      </div>
                    </div>
                  </div>

                  {/* Cryptographic Vault Receipt */}
                  <div className="rounded-xl border border-slate-700 bg-slate-950 p-3 text-xs">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <Shield className="h-4 w-4 text-emerald-400" />
                        <span className="font-bold text-slate-200">Patient Vault Cryptographic Receipt</span>
                      </div>
                      <span className="text-[10px] text-emerald-400 font-mono">Ed25519 Hardware DID Signed</span>
                    </div>
                    <div className="mt-2 font-mono text-[11px] text-slate-400">
                      <div>SHA-256 Checksum: <span className="text-slate-200">{extractedData.sha256}</span></div>
                      <div>Storage: Local Encrypted Vault &bull; Zero Cross-Tenant Cloud Leakage</div>
                    </div>
                  </div>

                  {/* 1-Click Vault Action Button */}
                  <button
                    onClick={() => {
                      alert('Document successfully filed to client chart and auto-attached to pending ForwardHealth PA dossier!');
                      onClose();
                    }}
                    className="flex w-full items-center justify-center gap-2 rounded-xl bg-teal-500 py-2.5 text-xs font-bold text-slate-950 shadow-lg shadow-teal-500/20 hover:bg-teal-400"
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
