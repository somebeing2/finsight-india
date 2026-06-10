"use client";

import { useState } from "react";
import {
  TrendingUp,
  FileText,
  FileStack,
  Building2,
  Upload,
  Trash2,
  ChevronRight,
  Database,
  Sparkles,
} from "lucide-react";
import { KBDocument } from "./types";

interface SidebarProps {
  documents: KBDocument[];
  onUploadClick: () => void;
  onDeleteDoc: (id: string) => void;
}

function DocItem({
  doc,
  onDelete,
}: {
  doc: KBDocument;
  onDelete: (id: string) => void;
}) {
  const [hovering, setHovering] = useState(false);

  const isAnnual = doc.doc_type === "annual_report";

  return (
    <div
      className="group flex items-start gap-2 rounded-lg px-2 py-2 hover:bg-white/10 transition-colors cursor-default"
      onMouseEnter={() => setHovering(true)}
      onMouseLeave={() => setHovering(false)}
    >
      <div className="mt-0.5 flex-shrink-0">
        {isAnnual ? (
          <Building2 className="w-3.5 h-3.5 text-blue-300" />
        ) : (
          <FileStack className="w-3.5 h-3.5 text-amber-300" />
        )}
      </div>
      <div className="flex-1 min-w-0">
        <p className="text-xs font-medium text-white/90 truncate leading-tight">
          {doc.title}
        </p>
        <p className="text-[10px] text-white/40 mt-0.5">
          {isAnnual ? doc.company || "Company" : `RBI Circular`}
          {doc.year ? ` • ${doc.year}` : ""}
          {" • "}{doc.chunk_count} chunks
        </p>
      </div>
      {hovering && (
        <button
          onClick={() => onDelete(doc.id)}
          className="flex-shrink-0 p-0.5 rounded text-white/30 hover:text-red-400 transition-colors"
          title="Remove document"
        >
          <Trash2 className="w-3 h-3" />
        </button>
      )}
    </div>
  );
}

export default function Sidebar({ documents, onUploadClick, onDeleteDoc }: SidebarProps) {
  const annualReports = documents.filter((d) => d.doc_type === "annual_report");
  const rbiDocs = documents.filter((d) => d.doc_type === "rbi_circular");

  return (
    <div className="flex flex-col h-full bg-navy-950 text-white select-none">
      <div className="px-5 py-5 border-b border-white/10">
        <div className="flex items-center gap-2.5">
          <div className="w-8 h-8 rounded-xl bg-gradient-to-br from-blue-400 to-navy-500 flex items-center justify-center flex-shrink-0">
            <TrendingUp className="w-4 h-4 text-white" />
          </div>
          <div>
            <h1 className="text-sm font-bold text-white leading-tight">FinSight India</h1>
            <p className="text-[10px] text-white/40 leading-tight">Financial Research AI</p>
          </div>
        </div>

        <div className="mt-4 flex items-center gap-2 px-2.5 py-1.5 rounded-lg bg-white/5 border border-white/10">
          <Sparkles className="w-3 h-3 text-gold-400 flex-shrink-0" />
          <span className="text-[10px] text-white/60 leading-tight">
            Powered by Groq · Llama 3.3 70B
          </span>
        </div>
      </div>

      <div className="flex-1 overflow-y-auto px-3 py-4 space-y-4">
        <div>
          <div className="flex items-center justify-between px-2 mb-2">
            <div className="flex items-center gap-1.5">
              <Database className="w-3 h-3 text-white/30" />
              <span className="text-[10px] font-semibold text-white/40 uppercase tracking-wider">
                Knowledge Base
              </span>
            </div>
            <span className="text-[10px] text-white/30">{documents.length} docs</span>
          </div>

          {documents.length === 0 ? (
            <div className="text-center py-6 px-3">
              <FileText className="w-8 h-8 text-white/15 mx-auto mb-2" />
              <p className="text-xs text-white/30 leading-relaxed">
                No documents yet. Upload annual reports or RBI circulars to get started.
              </p>
            </div>
          ) : (
            <div className="space-y-1">
              {annualReports.length > 0 && (
                <div>
                  <div className="flex items-center gap-1 px-2 mb-1 mt-2">
                    <ChevronRight className="w-3 h-3 text-blue-400/60" />
                    <span className="text-[10px] font-medium text-blue-300/70">
                      Annual Reports ({annualReports.length})
                    </span>
                  </div>
                  {annualReports.map((doc) => (
                    <DocItem key={doc.id} doc={doc} onDelete={onDeleteDoc} />
                  ))}
                </div>
              )}

              {rbiDocs.length > 0 && (
                <div>
                  <div className="flex items-center gap-1 px-2 mb-1 mt-3">
                    <ChevronRight className="w-3 h-3 text-amber-400/60" />
                    <span className="text-[10px] font-medium text-amber-300/70">
                      RBI Circulars ({rbiDocs.length})
                    </span>
                  </div>
                  {rbiDocs.map((doc) => (
                    <DocItem key={doc.id} doc={doc} onDelete={onDeleteDoc} />
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      <div className="px-3 py-4 border-t border-white/10">
        <button
          onClick={onUploadClick}
          className="w-full flex items-center justify-center gap-2 py-2.5 rounded-xl bg-blue-500 hover:bg-blue-400 text-white text-xs font-semibold transition-colors"
        >
          <Upload className="w-3.5 h-3.5" />
          Add Document
        </button>
      </div>
    </div>
  );
}
