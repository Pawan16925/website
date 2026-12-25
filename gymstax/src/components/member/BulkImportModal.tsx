import React, { useState } from 'react';
import { useGym } from '../../context/GymContext';
import { useToast } from '../../context/ToastContext';
import { getUserFriendlyErrorMessage } from '../../utils/errorHandler';
import { Batch, Gender } from '../../types';
import {
  X,
  Upload,
  Download,
  FileSpreadsheet,
  CheckCircle2,
  AlertCircle,
  FileText,
  Users,
  Copy,
  Check,
  Loader2
} from 'lucide-react';
import { triggerSoftHaptic } from '../../utils/haptics';

interface BulkImportModalProps {
  isOpen: boolean;
  onClose: () => void;
}

interface ParsedRow {
  name: string;
  phone: string;
  gender: Gender;
  batch: Batch;
  planName: string;
  joiningDate: string;
  isValid: boolean;
  error?: string;
}

const SAMPLE_CSV = `Name,Phone,Batch,Gender,Joining Date,Plan Name
Rahul Sharma,9876543210,morning,male,2026-11-01,1 Month Basic
Pooja Patel,9823456789,evening,female,2026-11-01,3 Months Standard
Amit Verma,9123456780,morning,male,2026-10-15,6 Months Pro`;

export const BulkImportModal: React.FC<BulkImportModalProps> = ({ isOpen, onClose }) => {
  const { bulkImportMembers, plans } = useGym();
  const { showToast } = useToast();

  const [csvText, setCsvText] = useState('');
  const [parsedRows, setParsedRows] = useState<ParsedRow[]>([]);
  const [isImporting, setIsImporting] = useState(false);
  const [importResult, setImportResult] = useState<{ imported: number; errors: string[] } | null>(null);
  const [copied, setCopied] = useState(false);

  if (!isOpen) return null;

  const handleParseCsv = (raw: string) => {
    setCsvText(raw);
    setImportResult(null);
    const lines = raw.split(/\r?\n/).filter((line) => line.trim().length > 0);
    if (lines.length <= 1) {
      setParsedRows([]);
      return;
    }

    // Skip header line if it starts with Name or Phone
    const startIdx = lines[0].toLowerCase().includes('name') ? 1 : 0;
    const rows: ParsedRow[] = [];

    for (let i = startIdx; i < lines.length; i++) {
      const parts = lines[i].split(',').map((p) => p.trim());
      const name = parts[0] || '';
      const phone = parts[1] || '';
      const batchRaw = (parts[2] || 'morning').toLowerCase();
      const genderRaw = (parts[3] || 'male').toLowerCase();
      const joiningDate = parts[4] || new Date().toISOString().slice(0, 10);
      const planName = parts[5] || plans[0]?.name || '';

      const batch: Batch = ['morning', 'noon', 'evening', 'night'].includes(batchRaw)
        ? (batchRaw as Batch)
        : 'morning';

      const gender: Gender = ['male', 'female', 'other'].includes(genderRaw)
        ? (genderRaw as Gender)
        : 'male';

      const isValid = Boolean(name && phone && phone.replace(/\D/g, '').length >= 10);

      rows.push({
        name,
        phone,
        batch,
        gender,
        joiningDate,
        planName,
        isValid,
        error: !name ? 'Missing Name' : phone.length < 10 ? 'Invalid Phone' : undefined
      });
    }

    setParsedRows(rows);
  };

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (event) => {
      const content = event.target?.result as string;
      if (content) handleParseCsv(content);
    };
    reader.readAsText(file);
  };

  const handleCopySample = async () => {
    try {
      await navigator.clipboard.writeText(SAMPLE_CSV);
      setCopied(true);
      triggerSoftHaptic();
      setTimeout(() => setCopied(false), 2000);
    } catch {}
  };

  const handleDownloadSample = () => {
    const blob = new Blob([SAMPLE_CSV], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.setAttribute('download', 'gymstax_members_sample.csv');
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const executeImport = async () => {
    const validRows = parsedRows.filter((r) => r.isValid);
    if (validRows.length === 0) {
      showToast({ type: 'error', message: 'No valid member records found to import.' });
      return;
    }

    try {
      setIsImporting(true);
      const res = await bulkImportMembers(validRows);
      setImportResult(res);
      triggerSoftHaptic();
      showToast({
        type: 'success',
        title: 'Bulk Import Complete',
        message: `Successfully imported ${res.imported} member(s).`
      });
    } catch (err: any) {
      const friendly = getUserFriendlyErrorMessage(err, 'Unable to import members. Please try again.');
      showToast({ type: 'error', message: friendly });
    } finally {
      setIsImporting(false);
    }
  };

  const validCount = parsedRows.filter((r) => r.isValid).length;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-black/60 backdrop-blur-xs animate-in fade-in duration-200">
      <div className="bg-white rounded-3xl w-full max-w-2xl shadow-2xl flex flex-col max-h-[92vh] overflow-hidden border border-slate-200">
        {/* Header */}
        <div className="p-4 sm:p-5 bg-slate-900 text-white flex items-center justify-between shrink-0">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl bg-amber-500/20 text-amber-400 flex items-center justify-center border border-amber-500/30">
              <FileSpreadsheet className="w-5 h-5" />
            </div>
            <div>
              <span className="text-[10px] uppercase font-bold text-amber-400 tracking-wider">
                Fast Data Onboarding
              </span>
              <h3 className="font-extrabold text-base sm:text-lg">Bulk Import Members (CSV)</h3>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 rounded-xl hover:bg-slate-800 text-slate-400 hover:text-white cursor-pointer transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-4 bg-slate-50/50">
          {importResult ? (
            <div className="p-6 bg-white rounded-2xl border border-slate-200 text-center space-y-3">
              <div className="w-12 h-12 rounded-full bg-emerald-50 text-emerald-600 flex items-center justify-center mx-auto">
                <CheckCircle2 className="w-6 h-6" />
              </div>
              <h3 className="text-lg font-black text-slate-900">
                {importResult.imported} Members Imported Successfully!
              </h3>
              <p className="text-xs text-slate-500 max-w-md mx-auto">
                Members have been enrolled with active passes and can now receive WhatsApp welcome messages.
              </p>
              {importResult.errors.length > 0 && (
                <div className="mt-3 p-3 bg-amber-50 rounded-xl text-left text-xs text-amber-900">
                  <span className="font-bold block mb-1">Warnings ({importResult.errors.length}):</span>
                  <ul className="list-disc pl-4 space-y-0.5">
                    {importResult.errors.map((e, idx) => (
                      <li key={idx}>{e}</li>
                    ))}
                  </ul>
                </div>
              )}
              <div className="pt-2">
                <button
                  onClick={onClose}
                  className="px-6 py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white font-bold text-xs cursor-pointer shadow-md"
                >
                  Close & View Members
                </button>
              </div>
            </div>
          ) : (
            <>
              {/* Instructions and Sample */}
              <div className="p-4 bg-white rounded-2xl border border-slate-200 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="font-bold text-xs text-slate-800 flex items-center gap-1.5">
                    <FileText className="w-4 h-4 text-brand-600" /> CSV Format: Name, Phone, Batch, Gender, Joining Date, Plan Name
                  </span>
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={handleCopySample}
                      className="px-2.5 py-1 text-[11px] font-bold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg flex items-center gap-1 cursor-pointer"
                    >
                      {copied ? <Check className="w-3 h-3 text-emerald-600" /> : <Copy className="w-3 h-3" />}
                      <span>{copied ? 'Copied' : 'Copy Sample'}</span>
                    </button>
                    <button
                      type="button"
                      onClick={handleDownloadSample}
                      className="px-2.5 py-1 text-[11px] font-bold text-brand-600 bg-brand-50 hover:bg-brand-100 rounded-lg flex items-center gap-1 cursor-pointer"
                    >
                      <Download className="w-3 h-3" />
                      <span>Download Sample</span>
                    </button>
                  </div>
                </div>
              </div>

              {/* Upload Input & Paste Textarea */}
              <div className="space-y-2">
                <div className="flex items-center gap-3">
                  <label className="flex-1 py-3 px-4 border-2 border-dashed border-slate-300 hover:border-brand-500 rounded-2xl bg-white flex items-center justify-center gap-2 cursor-pointer transition-colors text-xs font-bold text-slate-700">
                    <Upload className="w-4 h-4 text-brand-600" />
                    <span>Upload CSV File (.csv)</span>
                    <input type="file" accept=".csv" onChange={handleFileUpload} className="hidden" />
                  </label>
                </div>

                <div className="space-y-1">
                  <span className="text-[11px] font-bold text-slate-500 uppercase">Or Paste CSV Data Below:</span>
                  <textarea
                    rows={4}
                    value={csvText}
                    onChange={(e) => handleParseCsv(e.target.value)}
                    placeholder="Name,Phone,Batch,Gender,Joining Date,Plan Name&#10;Rahul Sharma,9876543210,morning,male,2026-11-01,1 Month Basic"
                    className="w-full p-3 bg-white border border-slate-200 rounded-xl text-xs font-mono leading-relaxed"
                  />
                </div>
              </div>

              {/* Preview Table */}
              {parsedRows.length > 0 && (
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-slate-700">
                      Parsed Preview: <strong className="text-emerald-700">{validCount} Valid</strong> / {parsedRows.length} Total
                    </span>
                  </div>

                  <div className="max-h-56 overflow-y-auto border border-slate-200 rounded-xl bg-white divide-y divide-slate-100 text-xs">
                    {parsedRows.map((row, idx) => (
                      <div key={idx} className="p-2.5 flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2 min-w-0">
                          {row.isValid ? (
                            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                          ) : (
                            <AlertCircle className="w-4 h-4 text-rose-500 shrink-0" />
                          )}
                          <div className="min-w-0">
                            <span className="font-extrabold text-slate-900 block truncate">{row.name}</span>
                            <span className="text-[11px] text-slate-500">
                              {row.phone} • {row.batch} • {row.gender} • {row.planName}
                            </span>
                          </div>
                        </div>
                        {row.error && (
                          <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-rose-50 text-rose-700 border border-rose-200 shrink-0">
                            {row.error}
                          </span>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </>
          )}
        </div>

        {/* Footer */}
        {!importResult && (
          <div className="p-3.5 bg-white border-t border-slate-200 flex items-center justify-between shrink-0">
            <button
              onClick={onClose}
              className="px-4 py-2 rounded-xl border border-slate-300 font-bold text-xs text-slate-700 hover:bg-slate-50 cursor-pointer"
            >
              Cancel
            </button>
            <button
              onClick={executeImport}
              disabled={isImporting || validCount === 0}
              className="px-5 py-2.5 rounded-xl bg-amber-600 hover:bg-amber-700 disabled:opacity-40 text-white font-extrabold text-xs flex items-center gap-2 shadow-md cursor-pointer transition-all"
            >
              {isImporting ? <Loader2 className="w-4 h-4 animate-spin" /> : <FileSpreadsheet className="w-4 h-4" />}
              <span>{isImporting ? 'Importing Members...' : `Import ${validCount} Members`}</span>
            </button>
          </div>
        )}
      </div>
    </div>
  );
};
