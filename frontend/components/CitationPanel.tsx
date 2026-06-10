"use client";

import { useState } from "react";
import { BookOpen, ChevronDown, ChevronUp, FileText, Building2, FileStack } from "lucide-react";
import { Citation } from "./types";

interface CitationPanelProps {
  citations: Citation[];
}

const DocTypeIcon = ({ docType }: { docType: string }) => {
  if (docType === "annual_report")
    return <Building2 className="w-3.5 h-3.5 text-navy-500 flex-shrink-0" />;
  return <FileStack className="w-3.5 h-3.5 text-gold-500 flex-shrink-0" />;
};

const DocTypeBadge = ({ docType }: { docType: string }) => {
  if (docType === "annual_report") {
    return (
      <span className="inline-flex items-center px-1.5 py-0.5 rounded text-[10px] font-medium bg-navy-100 text-navy-700">
        Annual Report
      </span>
    );
  }
  return (
    <span className="inline-flex items-center px-1.5 py-0.5 rounded text-[10px] font-medium bg-amber-100 text-amber-700">
      RBI Circular
    </span>
  );
};

function CitationCard({ citation }: { citation: Citation }) {
  const [open, setOpen] = useState(false);

  return (
    <div className="citation-card rounded-lg border border-gray-200 bg-white overflow-hidden">
      <button
        onClick={() => setOpen((v) => !v)}
        className="w-full flex items-start gap-2 p-3 text-left hover:bg-gray-50 transition-colors"
      >
        <span className="flex items-center justify-center w-5 h-5 rounded-full bg-navy-100 text-navy-700 text-[10px] font-bold flex-shrink-0 mt-0.5">
          {citation.index}
        </span>
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-1.5 flex-wrap mb-0.5">
            <DocTypeIcon docType={citation.doc_type} />
            <span className="text-xs font-semibold text-gray-800 truncate">
              {citation.label}
            </span>
          </div>
          <div className="flex items-center gap-2">
            <DocTypeBadge docType={citation.doc_type} />
            <span className="text-[10px] text-gray-400">Page {citation.page}</span>
            {citation.year && (
              <span className="text-[10px] text-gray-400">• {citation.year}</span>
            )}
          </div>
        </div>
        {open ? (
          <ChevronUp className="w-3.5 h-3.5 text-gray-400 flex-shrink-0 mt-1" />
        ) : (
          <ChevronDown className="w-3.5 h-3.5 text-gray-400 flex-shrink-0 mt-1" />
        )}
      </button>

      {open && (
        <div className="px-3 pb-3 border-t border-gray-100">
          <p className="text-[11px] text-gray-500 font-medium mt-2 mb-1">
            Source: {citation.source}
          </p>
          <p className="text-xs text-gray-700 leading-relaxed italic bg-gray-50 rounded p-2 border-l-2 border-navy-300">
            "{citation.excerpt}"
          </p>
        </div>
      )}
    </div>
  );
}

export default function CitationPanel({ citations }: CitationPanelProps) {
  const [expanded, setExpanded] = useState(true);

  if (!citations || citations.length === 0) return null;

  return (
    <div className="mt-3 rounded-xl border border-navy-200 bg-navy-50/40 overflow-hidden">
      <button
        onClick={() => setExpanded((v) => !v)}
        className="w-full flex items-center justify-between px-4 py-2.5 text-xs font-semibold text-navy-800 hover:bg-navy-100/50 transition-colors"
      >
        <span className="flex items-center gap-2">
          <BookOpen className="w-3.5 h-3.5" />
          Sources & Citations ({citations.length})
        </span>
        {expanded ? (
          <ChevronUp className="w-3.5 h-3.5 text-navy-400" />
        ) : (
          <ChevronDown className="w-3.5 h-3.5 text-navy-400" />
        )}
      </button>

      {expanded && (
        <div className="px-3 pb-3 space-y-2">
          {citations.map((c) => (
            <CitationCard key={`${c.source}-${c.page}-${c.index}`} citation={c} />
          ))}
        </div>
      )}
    </div>
  );
}
