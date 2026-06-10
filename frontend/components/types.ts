export interface Citation {
  index: number;
  label: string;
  source: string;
  title: string;
  page: number | string;
  doc_type: string;
  company: string;
  circular_number: string;
  year: string;
  excerpt: string;
}

export interface ThinkingStep {
  type: "thinking" | "tool_call" | "tool_result";
  content: string;
  tool?: string;
  count?: number;
}

export interface Message {
  id: string;
  role: "user" | "assistant";
  content: string;
  citations?: Citation[];
  thinkingSteps?: ThinkingStep[];
  isStreaming?: boolean;
}

export interface KBDocument {
  id: string;
  source: string;
  title: string;
  doc_type: "annual_report" | "rbi_circular";
  company?: string;
  circular_number?: string;
  year?: string;
  chunk_count: number;
  collection: string;
}
