"use client";

import { useState, useEffect, useRef, useCallback } from "react";
import {
  Send,
  TrendingUp,
  Loader2,
  AlertTriangle,
  MessageSquare,
  BarChart3,
  Landmark,
  HelpCircle,
} from "lucide-react";
import Sidebar from "@/components/Sidebar";
import ThinkingSteps from "@/components/ThinkingSteps";
import CitationPanel from "@/components/CitationPanel";
import DocumentUploadModal from "@/components/DocumentUploadModal";
import { Message, ThinkingStep, KBDocument } from "@/components/types";

const SAMPLE_QUESTIONS = [
  { icon: BarChart3, text: "What is the revenue and net profit of the ingested company for the latest year?" },
  { icon: Landmark, text: "Summarize the key RBI circular on NBFC regulations." },
  { icon: TrendingUp, text: "What are the key risk factors mentioned in the annual report?" },
  { icon: HelpCircle, text: "What does RBI say about the repo rate and its impact on lending?" },
];

function MessageBubble({ message }: { message: Message }) {
  const isUser = message.role === "user";

  return (
    <div className={`flex ${isUser ? "justify-end" : "justify-start"} mb-4`}>
      {!isUser && (
        <div className="w-7 h-7 rounded-full bg-gradient-to-br from-blue-500 to-navy-700 flex items-center justify-center flex-shrink-0 mr-2.5 mt-0.5">
          <TrendingUp className="w-3.5 h-3.5 text-white" />
        </div>
      )}

      <div className={`max-w-[82%] ${isUser ? "max-w-[70%]" : ""}`}>
        {!isUser && message.thinkingSteps && (
          <ThinkingSteps
            steps={message.thinkingSteps}
            isStreaming={message.isStreaming ?? false}
          />
        )}

        <div
          className={`rounded-2xl px-4 py-3 text-sm leading-relaxed shadow-sm ${
            isUser
              ? "bg-navy-600 text-white rounded-tr-sm"
              : "bg-white text-gray-800 border border-gray-100 rounded-tl-sm"
          }`}
        >
          {isUser ? (
            <p className="whitespace-pre-wrap">{message.content}</p>
          ) : (
            <div
              className={`message-content whitespace-pre-wrap ${
                message.isStreaming ? "streaming-cursor" : ""
              }`}
              dangerouslySetInnerHTML={{ __html: formatContent(message.content) }}
            />
          )}
          {!isUser && !message.content && message.isStreaming && (
            <span className="inline-flex items-center gap-1 text-gray-400 text-xs">
              <Loader2 className="w-3 h-3 animate-spin" />
              Thinking…
            </span>
          )}
        </div>

        {!isUser && message.citations && message.citations.length > 0 && (
          <CitationPanel citations={message.citations} />
        )}
      </div>

      {isUser && (
        <div className="w-7 h-7 rounded-full bg-gray-200 flex items-center justify-center flex-shrink-0 ml-2.5 mt-0.5 text-xs font-bold text-gray-600">
          Y
        </div>
      )}
    </div>
  );
}

function formatContent(text: string): string {
  if (!text) return "";
  return text
    .replace(/\*\*(.+?)\*\*/g, "<strong>$1</strong>")
    .replace(/\*(.+?)\*/g, "<em>$1</em>")
    .replace(/^### (.+)$/gm, "<h3>$1</h3>")
    .replace(/^## (.+)$/gm, "<h2>$1</h2>")
    .replace(/^- (.+)$/gm, "<li>$1</li>")
    .replace(/(<li>.*<\/li>)/gs, "<ul>$1</ul>")
    .replace(/\n\n/g, "</p><p>")
    .replace(/^(?!<[hul])(.+)$/gm, (match) =>
      match.startsWith("<") ? match : `<p>${match}</p>`
    );
}

export default function HomePage() {
  const [messages, setMessages] = useState<Message[]>([]);
  const [input, setInput] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const [documents, setDocuments] = useState<KBDocument[]>([]);
  const [showUpload, setShowUpload] = useState(false);
  const [backendError, setBackendError] = useState(false);
  const bottomRef = useRef<HTMLDivElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  const fetchDocuments = useCallback(async () => {
    try {
      const res = await fetch("/api/documents");
      if (res.ok) {
        const data = await res.json();
        setDocuments(data.documents || []);
        setBackendError(false);
      }
    } catch {
      setBackendError(true);
    }
  }, []);

  useEffect(() => {
    fetchDocuments();
  }, [fetchDocuments]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages]);

  const handleDeleteDoc = async (id: string) => {
    try {
      await fetch(`/api/documents/${id}`, { method: "DELETE" });
      fetchDocuments();
    } catch {
      /* noop */
    }
  };

  const sendMessage = async (query: string) => {
    if (!query.trim() || isLoading) return;

    const userMsg: Message = {
      id: `user-${Date.now()}`,
      role: "user",
      content: query.trim(),
    };

    const assistantMsg: Message = {
      id: `assistant-${Date.now()}`,
      role: "assistant",
      content: "",
      thinkingSteps: [],
      isStreaming: true,
    };

    setMessages((prev) => [...prev, userMsg, assistantMsg]);
    setInput("");
    setIsLoading(true);

    try {
      const res = await fetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ query: query.trim() }),
      });

      if (!res.ok || !res.body) throw new Error("Stream failed");

      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let buffer = "";

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;

        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split("\n");
        buffer = lines.pop() ?? "";

        for (const line of lines) {
          if (!line.startsWith("data: ")) continue;
          const raw = line.slice(6).trim();
          if (!raw) continue;

          try {
            const evt = JSON.parse(raw);
            handleSSEEvent(evt, assistantMsg.id);
          } catch {
            /* skip malformed */
          }
        }
      }
    } catch (err) {
      setMessages((prev) =>
        prev.map((m) =>
          m.id === assistantMsg.id
            ? {
                ...m,
                content: "⚠️ Failed to connect to the backend. Make sure the server is running on port 8000.",
                isStreaming: false,
              }
            : m
        )
      );
    } finally {
      setIsLoading(false);
      setMessages((prev) =>
        prev.map((m) =>
          m.id === assistantMsg.id ? { ...m, isStreaming: false } : m
        )
      );
    }
  };

  const handleSSEEvent = (evt: Record<string, unknown>, msgId: string) => {
    setMessages((prev) =>
      prev.map((m) => {
        if (m.id !== msgId) return m;
        switch (evt.type) {
          case "thinking":
          case "tool_call":
          case "tool_result":
            return {
              ...m,
              thinkingSteps: [
                ...(m.thinkingSteps ?? []),
                evt as unknown as ThinkingStep,
              ],
            };
          case "answer_chunk":
            return { ...m, content: m.content + (evt.content as string) };
          case "citations":
            return { ...m, citations: evt.citations as Message["citations"] };
          case "done":
            return { ...m, isStreaming: false };
          default:
            return m;
        }
      })
    );
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      sendMessage(input);
    }
  };

  const handleTextareaChange = (e: React.ChangeEvent<HTMLTextAreaElement>) => {
    setInput(e.target.value);
    e.target.style.height = "auto";
    e.target.style.height = Math.min(e.target.scrollHeight, 140) + "px";
  };

  return (
    <div className="flex h-screen overflow-hidden bg-gray-50">
      <div className="w-72 flex-shrink-0 border-r border-white/5">
        <Sidebar
          documents={documents}
          onUploadClick={() => setShowUpload(true)}
          onDeleteDoc={handleDeleteDoc}
        />
      </div>

      <div className="flex-1 flex flex-col min-w-0">
        <header className="flex items-center gap-3 px-6 py-3.5 bg-white border-b border-gray-100 shadow-sm flex-shrink-0">
          <div className="w-7 h-7 rounded-lg bg-gradient-to-br from-blue-500 to-navy-700 flex items-center justify-center">
            <TrendingUp className="w-4 h-4 text-white" />
          </div>
          <div>
            <h1 className="text-sm font-bold text-gray-900">FinSight India</h1>
            <p className="text-xs text-gray-400">
              Agentic RAG · Indian Financial Intelligence
            </p>
          </div>
          {backendError && (
            <div className="ml-auto flex items-center gap-1.5 text-xs text-red-500 bg-red-50 px-2.5 py-1 rounded-full border border-red-200">
              <AlertTriangle className="w-3 h-3" />
              Backend offline
            </div>
          )}
        </header>

        <div className="flex-1 overflow-y-auto px-6 py-6">
          {messages.length === 0 ? (
            <div className="flex flex-col items-center justify-center h-full text-center max-w-xl mx-auto">
              <div className="w-14 h-14 rounded-2xl bg-gradient-to-br from-blue-500 to-navy-800 flex items-center justify-center mb-5 shadow-lg">
                <TrendingUp className="w-7 h-7 text-white" />
              </div>
              <h2 className="text-xl font-bold text-gray-900 mb-2">
                FinSight India
              </h2>
              <p className="text-sm text-gray-500 mb-1">
                Agentic AI research assistant for Indian financial documents
              </p>
              <p className="text-xs text-gray-400 mb-8">
                Annual Reports · RBI Circulars · SEBI Regulations
              </p>

              {documents.length === 0 ? (
                <div className="w-full p-5 rounded-2xl border-2 border-dashed border-gray-200 bg-gray-50 mb-6">
                  <MessageSquare className="w-8 h-8 text-gray-300 mx-auto mb-2" />
                  <p className="text-sm font-medium text-gray-500">
                    No documents in knowledge base
                  </p>
                  <p className="text-xs text-gray-400 mt-1">
                    Upload annual reports or RBI circulars using the sidebar to get started
                  </p>
                </div>
              ) : (
                <div className="w-full grid grid-cols-2 gap-3 mb-6">
                  {SAMPLE_QUESTIONS.map((q, i) => (
                    <button
                      key={i}
                      onClick={() => sendMessage(q.text)}
                      className="flex items-start gap-2.5 p-3.5 rounded-xl border border-gray-200 bg-white hover:border-navy-300 hover:shadow-sm text-left transition-all"
                    >
                      <q.icon className="w-4 h-4 text-navy-500 flex-shrink-0 mt-0.5" />
                      <span className="text-xs text-gray-600 leading-relaxed">
                        {q.text}
                      </span>
                    </button>
                  ))}
                </div>
              )}
            </div>
          ) : (
            <div className="max-w-3xl mx-auto">
              {messages.map((msg) => (
                <MessageBubble key={msg.id} message={msg} />
              ))}
              <div ref={bottomRef} />
            </div>
          )}
        </div>

        <div className="px-6 py-4 bg-white border-t border-gray-100 flex-shrink-0">
          <div className="max-w-3xl mx-auto">
            <div className="flex items-end gap-3 p-3 rounded-2xl border border-gray-200 bg-gray-50 focus-within:border-navy-400 focus-within:bg-white transition-all shadow-sm">
              <textarea
                ref={textareaRef}
                value={input}
                onChange={handleTextareaChange}
                onKeyDown={handleKeyDown}
                placeholder={
                  documents.length === 0
                    ? "Upload documents first, then ask questions…"
                    : "Ask about annual reports, RBI circulars, financial metrics…"
                }
                rows={1}
                className="flex-1 bg-transparent text-sm text-gray-800 placeholder-gray-400 resize-none focus:outline-none min-h-[24px] max-h-[140px] leading-relaxed"
                style={{ height: "24px" }}
              />
              <button
                onClick={() => sendMessage(input)}
                disabled={!input.trim() || isLoading}
                className="flex-shrink-0 w-8 h-8 rounded-xl bg-navy-900 text-white flex items-center justify-center disabled:opacity-40 hover:bg-navy-700 transition-colors"
              >
                {isLoading ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Send className="w-3.5 h-3.5" />
                )}
              </button>
            </div>
            <p className="text-center text-[10px] text-gray-300 mt-2">
              For research purposes only · Not investment advice · FinSight India
            </p>
          </div>
        </div>
      </div>

      {showUpload && (
        <DocumentUploadModal
          onClose={() => setShowUpload(false)}
          onSuccess={fetchDocuments}
        />
      )}
    </div>
  );
}
