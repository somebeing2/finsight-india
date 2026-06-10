"use client";

import { useState, useRef } from "react";
import { X, Upload, FileText, Loader2, CheckCircle, AlertCircle } from "lucide-react";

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
  const [status, setStatus] = useState<"idle" | "uploading" | "success" | "error">("idle");
  const [errorMsg, setErrorMsg] = useState("");
  const fileRef = useRef<HTMLInputElement>(null);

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
        const data = await res.json();
        throw new Error(data.detail || "Upload failed");
      }
      setStatus("success");
      setTimeout(() => {
        onSuccess();
        onClose();
      }, 1200);
    } catch (err: unknown) {
      setStatus("error");
      setErrorMsg(err instanceof Error ? err.message : "Upload failed");
    }
  };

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
          <div
            onClick={() => fileRef.current?.click()}
            className={`border-2 border-dashed rounded-xl p-6 text-center cursor-pointer transition-colors ${
              file ? "border-navy-400 bg-navy-50" : "border-gray-300 hover:border-navy-300"
            }`}
          >
            <input
              ref={fileRef}
              type="file"
              accept=".pdf"
              className="hidden"
              onChange={(e) => setFile(e.target.files?.[0] || null)}
            />
            <FileText className={`w-8 h-8 mx-auto mb-2 ${file ? "text-navy-500" : "text-gray-400"}`} />
            {file ? (
              <p className="text-sm font-medium text-navy-700">{file.name}</p>
            ) : (
              <>
                <p className="text-sm font-medium text-gray-600">Click to select PDF</p>
                <p className="text-xs text-gray-400 mt-1">Annual reports, RBI circulars, SEBI docs</p>
              </>
            )}
          </div>

          <div>
            <label className="block text-xs font-medium text-gray-700 mb-1">Document Type *</label>
            <div className="grid grid-cols-2 gap-2">
              {(["annual_report", "rbi_circular"] as const).map((t) => (
                <button
                  key={t}
                  type="button"
                  onClick={() => setDocType(t)}
                  className={`py-2 px-3 rounded-lg border text-xs font-medium transition-all ${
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

          <div>
            <label className="block text-xs font-medium text-gray-700 mb-1">Title *</label>
            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder={
                docType === "annual_report"
                  ? "e.g. Reliance Industries Annual Report FY2024"
                  : "e.g. RBI Master Direction on NBFC Regulations"
              }
              className="w-full border border-gray-200 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-navy-300"
              required
            />
          </div>

          {docType === "annual_report" ? (
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-gray-700 mb-1">Company Name</label>
                <input
                  type="text"
                  value={company}
                  onChange={(e) => setCompany(e.target.value)}
                  placeholder="e.g. Reliance Industries"
                  className="w-full border border-gray-200 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-navy-300"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-gray-700 mb-1">Financial Year</label>
                <input
                  type="text"
                  value={year}
                  onChange={(e) => setYear(e.target.value)}
                  placeholder="e.g. FY2024"
                  className="w-full border border-gray-200 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-navy-300"
                />
              </div>
            </div>
          ) : (
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-gray-700 mb-1">Circular Number</label>
                <input
                  type="text"
                  value={circularNumber}
                  onChange={(e) => setCircularNumber(e.target.value)}
                  placeholder="e.g. RBI/2024-25/42"
                  className="w-full border border-gray-200 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-navy-300"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-gray-700 mb-1">Year</label>
                <input
                  type="text"
                  value={year}
                  onChange={(e) => setYear(e.target.value)}
                  placeholder="e.g. 2024"
                  className="w-full border border-gray-200 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-navy-300"
                />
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
            disabled={!file || !title.trim() || status === "uploading" || status === "success"}
            className="w-full flex items-center justify-center gap-2 py-2.5 rounded-xl bg-navy-900 text-white text-sm font-medium disabled:opacity-50 hover:bg-navy-800 transition-colors"
          >
            {status === "uploading" && <Loader2 className="w-4 h-4 animate-spin" />}
            {status === "success" && <CheckCircle className="w-4 h-4 text-green-400" />}
            {status === "uploading"
              ? "Ingesting document…"
              : status === "success"
              ? "Done!"
              : "Upload & Ingest"}
          </button>
        </form>
      </div>
    </div>
  );
}
