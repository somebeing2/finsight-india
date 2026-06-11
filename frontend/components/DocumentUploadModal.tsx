"use client";

import { useState, useRef } from "react";
import { X, Upload, FileText, Loader2, CheckCircle, AlertCircle, Sparkles } from "lucide-react";

interface UploadModalProps {
  onClose: () => void;
  onSuccess: () => void;
}

export default function DocumentUploadModal({ onClose, onSuccess }: UploadModalProps) {
  const [file, setFile] = useState<File | null>(null);
  const [docType, setDocType] = useState<"annual_report" | "rbi_circular">("annual_report");
  const [title, setTitle] = useState("");
  const [company, setCompany] = useState("");
  const [circularNumber, setCircularNumber] = useState("");
  const [year, setYear] = useState("");
  const [extracting, setExtracting] = useState(false);
  const [status, setStatus] = useState<"idle" | "uploading" | "success" | "error">("idle");
  const [errorMsg, setErrorMsg] = useState("");
  const fileRef = useRef<HTMLInputElement>(null);

  const handleFileSelect = async (selected: File | null) => {
    setFile(selected);
    if (!selected) return;

    setExtracting(true);
    setTitle("");
    setCompany("");
    setCircularNumber("");
    setYear("");

    try {
      const form = new FormData();
      form.append("file", selected);
      const res = await fetch("/api/documents/extract-metadata", { method: "POST", body: form });
      if (res.ok) {
        const meta = await res.json();
        setTitle(meta.title || "");
        setDocType(meta.doc_type === "rbi_circular" ? "rbi_circular" : "annual_report");
        setCompany(meta.company || "");
        setCircularNumber(meta.circular_number || "");
        setYear(meta.year || "");
      }
    } catch {
      /* silently fail — user can fill manually */
    } finally {
      setExtracting(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!file || !title.trim()) return;

    setStatus("uploading");
    setErrorMsg("");

    const form = new FormData();
    form.append("file", file);
    form.append("title", title.trim());
    form.append("doc_type", docType);
    if (company.trim()) form.append("company", company.trim());
    if (circularNumber.trim()) form.append("circular_number", circularNumber.trim());
    if (year.trim()) form.append("year", year.trim());

    try {
      const res = await fetch("/api/documents/upload", { method: "POST", body: form });
      if (!res.ok) {
        let errMsg = `Upload failed (${res.status})`;
        try { const d = await res.json(); errMsg = d.detail || errMsg; } catch {}
        throw new Error(errMsg);
      }
      setStatus("success");
      setTimeout(() => { onSuccess(); onClose(); }, 1200);
    } catch (err: unknown) {
      setStatus("error");
      const msg = err instanceof Error ? err.message : "Upload failed";
      setErrorMsg(msg.includes("not valid JSON") || msg.includes("fetch") ? "Cannot reach backend — is the server running on port 8000?" : msg);
    }
  };

  const inputClass = "w-full border border-gray-200 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-navy-300 disabled:bg-gray-50 disabled:text-gray-400";

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 backdrop-blur-sm">
      <div className="bg-white rounded-2xl shadow-2xl w-full max-w-md mx-4 overflow-hidden">
        <div className="flex items-center justify-between px-6 py-4 bg-navy-900 text-white">
          <div className="flex items-center gap-2">
            <Upload className="w-4 h-4" />
            <h2 className="font-semibold text-sm">Add Document to Knowledge Base</h2>
          </div>
          <button onClick={onClose} className="hover:text-gray-300 transition-colors">
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-4">
          {/* File picker */}
          <div
            onClick={() => fileRef.current?.click()}
            className={`border-2 border-dashed rounded-xl p-5 text-center cursor-pointer transition-colors ${
              file ? "border-navy-400 bg-navy-50" : "border-gray-300 hover:border-navy-300"
            }`}
          >
            <input
              ref={fileRef}
              type="file"
              accept=".pdf"
              className="hidden"
              onChange={(e) => handleFileSelect(e.target.files?.[0] || null)}
            />
            {extracting ? (
              <div className="flex flex-col items-center gap-2">
                <Loader2 className="w-7 h-7 text-navy-400 animate-spin" />
                <p className="text-xs text-navy-600 font-medium flex items-center gap-1">
                  <Sparkles className="w-3 h-3" /> AI is reading the document…
                </p>
              </div>
            ) : (
              <>
                <FileText className={`w-8 h-8 mx-auto mb-2 ${file ? "text-navy-500" : "text-gray-400"}`} />
                {file ? (
                  <p className="text-sm font-medium text-navy-700">{file.name}</p>
                ) : (
                  <>
                    <p className="text-sm font-medium text-gray-600">Click to select PDF</p>
                    <p className="text-xs text-gray-400 mt-1">Metadata will be auto-detected by AI</p>
                  </>
                )}
              </>
            )}
          </div>

          {/* Doc type toggle */}
          <div>
            <label className="block text-xs font-medium text-gray-700 mb-1">Document Type</label>
            <div className="grid grid-cols-2 gap-2">
              {(["annual_report", "rbi_circular"] as const).map((t) => (
                <button
                  key={t}
                  type="button"
                  onClick={() => setDocType(t)}
                  disabled={extracting}
                  className={`py-2 px-3 rounded-lg border text-xs font-medium transition-all disabled:opacity-50 ${
                    docType === t
                      ? "border-navy-500 bg-navy-50 text-navy-700"
                      : "border-gray-200 text-gray-600 hover:border-gray-300"
                  }`}
                >
                  {t === "annual_report" ? "Annual Report" : "RBI Circular"}
                </button>
              ))}
            </div>
          </div>

          {/* Title */}
          <div>
            <label className="block text-xs font-medium text-gray-700 mb-1">Title *</label>
            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Auto-detected from document…"
              disabled={extracting}
              className={inputClass}
              required
            />
          </div>

          {/* Conditional fields */}
          {docType === "annual_report" ? (
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-gray-700 mb-1">Company</label>
                <input type="text" value={company} onChange={(e) => setCompany(e.target.value)}
                  placeholder="Auto-detected…" disabled={extracting} className={inputClass} />
              </div>
              <div>
                <label className="block text-xs font-medium text-gray-700 mb-1">Financial Year</label>
                <input type="text" value={year} onChange={(e) => setYear(e.target.value)}
                  placeholder="e.g. FY2024" disabled={extracting} className={inputClass} />
              </div>
            </div>
          ) : (
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-gray-700 mb-1">Circular No.</label>
                <input type="text" value={circularNumber} onChange={(e) => setCircularNumber(e.target.value)}
                  placeholder="Auto-detected…" disabled={extracting} className={inputClass} />
              </div>
              <div>
                <label className="block text-xs font-medium text-gray-700 mb-1">Year</label>
                <input type="text" value={year} onChange={(e) => setYear(e.target.value)}
                  placeholder="e.g. 2024" disabled={extracting} className={inputClass} />
              </div>
            </div>
          )}

          {status === "error" && (
            <div className="flex items-center gap-2 text-red-600 bg-red-50 rounded-lg px-3 py-2 text-xs">
              <AlertCircle className="w-3.5 h-3.5 flex-shrink-0" />
              {errorMsg}
            </div>
          )}

          <button
            type="submit"
            disabled={!file || !title.trim() || extracting || status === "uploading" || status === "success"}
            className="w-full flex items-center justify-center gap-2 py-2.5 rounded-xl bg-navy-900 text-white text-sm font-medium disabled:opacity-50 hover:bg-navy-800 transition-colors"
          >
            {status === "uploading" && <Loader2 className="w-4 h-4 animate-spin" />}
            {status === "success" && <CheckCircle className="w-4 h-4 text-green-400" />}
            {status === "uploading" ? "Ingesting document…" : status === "success" ? "Done!" : "Upload & Ingest"}
          </button>
        </form>
      </div>
    </div>
  );
}
