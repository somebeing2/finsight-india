"use client";

import { useState } from "react";
import { ChevronDown, ChevronUp, Search, Brain, CheckCircle, Loader2 } from "lucide-react";
import { ThinkingStep } from "./types";

interface ThinkingStepsProps {
  steps: ThinkingStep[];
  isStreaming: boolean;
}

const stepIcon = (step: ThinkingStep, isStreaming: boolean) => {
  if (step.type === "thinking")
    return isStreaming
      ? <Loader2 className="w-3.5 h-3.5 text-navy-500 animate-spin flex-shrink-0" />
      : <Brain className="w-3.5 h-3.5 text-navy-500 flex-shrink-0" />;
  if (step.type === "tool_call")
    return <Search className="w-3.5 h-3.5 text-gold-500 flex-shrink-0" />;
  return <CheckCircle className="w-3.5 h-3.5 text-green-500 flex-shrink-0" />;
};

const stepLabel = (step: ThinkingStep) => {
  if (step.type === "tool_call") {
    if (step.tool === "search_annual_reports") return "Annual Reports";
    if (step.tool === "search_rbi_circulars") return "RBI Circulars";
  }
  return null;
};

export default function ThinkingSteps({ steps, isStreaming }: ThinkingStepsProps) {
  const [expanded, setExpanded] = useState(true);

  if (steps.length === 0 && !isStreaming) return null;

  return (
    <div className="mb-3 rounded-lg border border-navy-100 bg-navy-50/50 overflow-hidden">
      <button
        onClick={() => setExpanded((v) => !v)}
        className="w-full flex items-center justify-between px-3 py-2 text-xs font-medium text-navy-700 hover:bg-navy-100/50 transition-colors"
      >
        <span className="flex items-center gap-1.5">
          <Brain className="w-3.5 h-3.5" />
          Research steps {isStreaming && steps.length === 0 ? "…" : `(${steps.length})`}
        </span>
        {expanded ? (
          <ChevronUp className="w-3.5 h-3.5 text-navy-400" />
        ) : (
          <ChevronDown className="w-3.5 h-3.5 text-navy-400" />
        )}
      </button>

      {expanded && (
        <div className="px-3 pb-2 space-y-1.5">
          {steps.map((step, i) => (
            <div
              key={i}
              className="slide-in flex items-start gap-2 text-xs text-gray-600"
            >
              <span className="mt-0.5">{stepIcon(step, isStreaming)}</span>
              <span className="flex-1 leading-relaxed">
                {stepLabel(step) && (
                  <span className="font-medium text-navy-600 mr-1">
                    [{stepLabel(step)}]
                  </span>
                )}
                {step.content}
              </span>
            </div>
          ))}
          {isStreaming && steps.length > 0 && (
            <div className="flex items-center gap-2 text-xs text-gray-400">
              <Loader2 className="w-3 h-3 animate-spin" />
              <span>Synthesizing answer…</span>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
