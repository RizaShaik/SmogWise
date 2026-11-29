import { useEffect, useRef, useState, type FormEvent } from "react";
import {
  AlertCircle,
  Bot,
  RotateCcw,
  Send,
  Sparkles,
  User,
  X,
} from "lucide-react";
import type { AqiSnapshot, ChatMessage, HouseholdProfile } from "@shared/schemas";
import { ApiClientError, sendChatApi } from "../../services/apiClient";

const STARTER_PROMPTS = [
  "How should I plan my day today?",
  "Is it a good time to go outdoors?",
  "How can I reduce pollution inside my home?",
  "What are some lower-emission commuting alternatives?",
  "What should my family do during severe smog?",
];

interface AssistantTurn extends ChatMessage {
  id: string;
  generatedBy?: "gemini" | "deterministic_fallback";
}

interface AssistantDrawerProps {
  open: boolean;
  onClose: () => void;
  triggerRef: React.RefObject<HTMLButtonElement>;
  snapshot: AqiSnapshot | null;
  profile: HouseholdProfile;
  geminiConfigured?: boolean;
}

export function AssistantDrawer({
  open,
  onClose,
  triggerRef,
  snapshot,
  profile,
  geminiConfigured,
}: AssistantDrawerProps) {
  const [messages, setMessages] = useState<AssistantTurn[]>([]);
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [lastFailedPrompt, setLastFailedPrompt] = useState<string | null>(null);

  const dialogRef = useRef<HTMLElement | null>(null);
  const closeBtnRef = useRef<HTMLButtonElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const abortRef = useRef<AbortController | null>(null);
  const prevOpenRef = useRef(false);

  useEffect(() => {
    if (open && !prevOpenRef.current) {
      if (snapshot) {
        inputRef.current?.focus();
      } else {
        closeBtnRef.current?.focus();
      }
    } else if (!open && prevOpenRef.current) {
      triggerRef.current?.focus();
    }
    prevOpenRef.current = open;
  }, [open, snapshot, triggerRef]);

  useEffect(() => {
    if (!open) return;
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") {
        onClose();
        return;
      }
      if (e.key === "Tab" && dialogRef.current) {
        const focusables = Array.from(
          dialogRef.current.querySelectorAll<HTMLElement>(
            'button:not([disabled]), input:not([disabled]), [tabindex]:not([tabindex="-1"])'
          )
        );
        if (focusables.length === 0) return;
        const first = focusables[0];
        const last = focusables[focusables.length - 1];
        if (!first || !last) return;
        if (e.shiftKey && document.activeElement === first) {
          e.preventDefault();
          last.focus();
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault();
          first.focus();
        }
      }
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, onClose]);

  useEffect(() => {
    return () => abortRef.current?.abort();
  }, []);

  if (!open) {
    return null;
  }

  async function submitMessage(rawMessage: string, appendUserTurn = true) {
    const trimmed = rawMessage.trim();
    if (!trimmed || !snapshot || loading) return;

    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;

    const historyForApi: ChatMessage[] = messages.slice(-8).map((m) => ({
      role: m.role,
      content: m.content,
    }));

    if (appendUserTurn) {
      setMessages((prev) => [
        ...prev,
        { id: `u-${Date.now()}`, role: "user", content: trimmed },
      ]);
      setInput("");
    }

    setLoading(true);
    setError(null);
    setLastFailedPrompt(null);

    try {
      const response = await sendChatApi(
        {
          message: trimmed,
          history: historyForApi,
          aqiSnapshot: snapshot,
          householdProfile: profile,
        },
        controller.signal
      );

      if (!controller.signal.aborted) {
        setMessages((prev) => [
          ...prev,
          {
            id: `a-${Date.now()}`,
            role: "assistant",
            content: response.reply,
            generatedBy: response.generatedBy,
          },
        ]);
      }
    } catch (err) {
      if (err instanceof Error && err.name === "AbortError") return;
      setLastFailedPrompt(trimmed);
      setError(
        err instanceof ApiClientError
          ? err.message
          : "Unable to reach the SmogWise assistant. Please retry."
      );
    } finally {
      if (!controller.signal.aborted) {
        setLoading(false);
      }
    }
  }

  function handleFormSubmit(e: FormEvent) {
    e.preventDefault();
    void submitMessage(input, true);
  }

  function handleReset() {
    abortRef.current?.abort();
    setMessages([]);
    setError(null);
    setLastFailedPrompt(null);
    setLoading(false);
  }

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-slate-900/40 backdrop-blur-[1px]">
      <div
        role="presentation"
        onClick={onClose}
        className="flex-1"
      />
      <section
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="assistant-dialog-title"
        className="flex h-full w-full max-w-lg flex-col border-l border-slate-200 bg-white shadow-2xl"
      >
        <div className="flex items-center justify-between gap-3 border-b border-slate-200 px-5 py-4">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-700 text-white">
              <Sparkles className="h-4 w-4" aria-hidden="true" />
            </div>
            <div>
              <h2 id="assistant-dialog-title" className="text-base font-bold text-slate-900">
                SmogWise Assistant
              </h2>
              <p className="text-xs text-slate-600">
                {geminiConfigured === true
                  ? "Powered by Gemini · Grounded in live US EPA AQI"
                  : geminiConfigured === false
                    ? "Grounded deterministic fallback mode"
                    : "Grounded in live US EPA AQI"}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={handleReset}
              disabled={messages.length === 0 && !error}
              aria-label="Reset conversation"
              className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100 disabled:opacity-40"
            >
              <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Reset</span>
            </button>
            <button
              ref={closeBtnRef}
              type="button"
              onClick={onClose}
              aria-label="Close SmogWise Assistant"
              className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 text-slate-700 hover:bg-slate-100"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        </div>

        {snapshot && (
          <div className="border-b border-slate-200 bg-stone-50 px-5 py-2.5 text-xs text-slate-700">
            <span>
              Grounded context: <strong className="text-slate-900">{snapshot.location.name}</strong>{" "}
              &middot; US EPA AQI <strong>{snapshot.currentUsAqi}</strong> ({snapshot.category.label})
              {profile.sensitiveGroups.length > 0 &&
                ` · Sensitivities: ${profile.sensitiveGroups.length} selected`}
            </span>
          </div>
        )}

        <div className="flex-1 space-y-4 overflow-y-auto px-5 py-4" aria-live="polite">
          {!snapshot ? (
            <div className="rounded-xl border border-dashed border-slate-300 bg-slate-50 p-5 text-center text-xs text-slate-600">
              Select a location on the dashboard first so the assistant can ground answers in your
              local US EPA AQI readings and 24-hour forecast.
            </div>
          ) : messages.length === 0 ? (
            <div className="space-y-3">
              <p className="text-xs leading-relaxed text-slate-700">
                Ask about outdoor timing, indoor ventilation, commuting alternatives, or family
                protection for <strong>{snapshot.location.name}</strong>.
              </p>
              <div>
                <p className="mb-2 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                  Starter Prompts
                </p>
                <div className="flex flex-wrap gap-2">
                  {STARTER_PROMPTS.map((prompt) => (
                    <button
                      key={prompt}
                      type="button"
                      onClick={() => void submitMessage(prompt, true)}
                      className="rounded-xl border border-emerald-200 bg-emerald-50/70 px-3 py-2 text-left text-xs font-medium text-emerald-950 hover:bg-emerald-100"
                    >
                      {prompt}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          ) : (
            messages.map((msg) => (
              <div
                key={msg.id}
                className={`flex gap-2.5 ${msg.role === "user" ? "justify-end" : "justify-start"}`}
              >
                {msg.role === "assistant" && (
                  <div className="mt-1 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-emerald-100 text-emerald-800">
                    <Bot className="h-4 w-4" aria-hidden="true" />
                  </div>
                )}

                <div
                  className={`max-w-[85%] rounded-2xl px-3.5 py-2.5 text-xs leading-relaxed ${
                    msg.role === "user"
                      ? "bg-emerald-700 text-white"
                      : "border border-slate-200 bg-stone-50 text-slate-800"
                  }`}
                >
                  <p className="whitespace-pre-wrap">{msg.content}</p>
                  {msg.role === "assistant" && msg.generatedBy && (
                    <span className="mt-1.5 inline-block text-[10px] font-medium text-slate-500">
                      {msg.generatedBy === "gemini"
                        ? "Gemini Grounded Response"
                        : "Deterministic Grounded Fallback"}
                    </span>
                  )}
                </div>

                {msg.role === "user" && (
                  <div className="mt-1 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-slate-200 text-slate-700">
                    <User className="h-4 w-4" aria-hidden="true" />
                  </div>
                )}
              </div>
            ))
          )}

          {loading && (
            <div className="flex items-center gap-2 text-xs text-slate-600">
              <Bot className="h-4 w-4 animate-pulse text-emerald-700" aria-hidden="true" />
              <span>Analyzing live AQI context...</span>
            </div>
          )}

          {error && (
            <div
              role="alert"
              className="flex items-center justify-between gap-2 rounded-xl border border-red-200 bg-red-50 p-3 text-xs text-red-900"
            >
              <span className="flex items-center gap-1.5">
                <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
                {error}
              </span>
              {lastFailedPrompt && (
                <button
                  type="button"
                  onClick={() => void submitMessage(lastFailedPrompt, false)}
                  className="shrink-0 rounded-lg bg-red-700 px-2.5 py-1 font-semibold text-white hover:bg-red-800"
                >
                  Retry
                </button>
              )}
            </div>
          )}
        </div>

        <form onSubmit={handleFormSubmit} className="border-t border-slate-200 p-4">
          <label htmlFor="assistant-chat-input" className="sr-only">
            Ask SmogWise a question about air quality
          </label>
          <div className="flex gap-2">
            <input
              ref={inputRef}
              id="assistant-chat-input"
              type="text"
              maxLength={1000}
              disabled={!snapshot || loading}
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder={
                snapshot
                  ? "Ask about masks, indoor air, or outdoor timing..."
                  : "Select a location first..."
              }
              className="flex-1 rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-500 disabled:bg-slate-100"
            />
            <button
              type="submit"
              disabled={!snapshot || loading || input.trim().length === 0}
              aria-label="Send message"
              className="inline-flex items-center justify-center rounded-xl bg-emerald-700 px-4 py-2.5 text-white hover:bg-emerald-800 disabled:opacity-50"
            >
              <Send className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
          <p className="mt-2 text-[11px] text-slate-500">
            Not medical advice. Responses are grounded in US EPA AQI and your local browser
            preferences.
          </p>
        </form>
      </section>
    </div>
  );
}
