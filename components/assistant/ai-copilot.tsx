"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  Copy,
  History,
  Mic,
  MicOff,
  Minus,
  Plus,
  RotateCcw,
  Send,
  Trash2,
  Volume2,
  VolumeX,
  X,
} from "lucide-react";
import { useStore } from "@/lib/store";
import { useBackendSession } from "@/lib/backend-session";
import { BrandLogo } from "@/components/brand/logo";
import { ROLE_LABELS } from "@/lib/constants";
import { cn, localId, relativeTime } from "@/lib/utils";
import {
  askCopilot,
  sendAssistantMessage,
  conversationApi,
  type Conversation,
  type CopilotMessage,
} from "@/lib/api";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/form";
import { ConfirmDialog } from "@/components/ui/modal";

type SpeechResultEvent = { results: ArrayLike<ArrayLike<{ transcript: string }>> };
type SpeechRecognitionLike = {
  lang: string;
  interimResults: boolean;
  continuous: boolean;
  onresult: ((event: SpeechResultEvent) => void) | null;
  onerror: ((event: { error: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
};

function getSpeechRecognition(): (new () => SpeechRecognitionLike) | null {
  if (typeof window === "undefined") return null;
  const w = window as Window & {
    SpeechRecognition?: new () => SpeechRecognitionLike;
    webkitSpeechRecognition?: new () => SpeechRecognitionLike;
  };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null;
}

/** Suggestions limited to roles that actually exist in the project. */
const SUGGESTIONS: Record<string, string[]> = {
  admin: [
    "Show overall service operations",
    "How many service requests are pending?",
    "Show service performance",
    "Explain my dashboard",
  ],
  oem: [
    "Show my service requests",
    "Which engineers are available?",
    "Show pending assignments",
    "Explain OEM dashboard statistics",
  ],
  engineer: [
    "Show my assigned jobs",
    "What jobs are pending?",
    "Show my completed jobs",
    "How do I update a service request?",
  ],
  vendor: [
    "How can I raise a service request?",
    "Track my service request",
    "Show my service history",
  ],
  customer: [
    "How can I raise a service request?",
    "Track my service request",
    "Show my service history",
  ],
};

const ROLE_FALLBACK = "admin";

/**
 * Rayviq AI Copilot — floating, role-aware panel mounted on authenticated
 * dashboards. Reuses the existing Gemini backend through /assistant/ask and
 * the existing conversation API; no marketplace or dashboard code is touched.
 */
export default function AiCopilot() {
  const { effectiveRole } = useStore();
  const { role: jwtRole, authenticated } = useBackendSession();
  const role = jwtRole ?? ROLE_FALLBACK;
  const suggestions = SUGGESTIONS[role] ?? SUGGESTIONS[ROLE_FALLBACK];

  const [mounted, setMounted] = useState(false);
  const [open, setOpen] = useState(false);
  const [minimized, setMinimized] = useState(false);
  const [view, setView] = useState<"chat" | "history">("chat");
  const [messages, setMessages] = useState<CopilotMessage[]>([]);
  const [input, setInput] = useState("");
  const [typing, setTyping] = useState(false);
  const [error, setError] = useState("");
  const [voiceError, setVoiceError] = useState("");
  const [listening, setListening] = useState(false);
  const [speakingId, setSpeakingId] = useState<string | null>(null);
  const [voiceEnabled, setVoiceEnabled] = useState(true);
  const [speechSupported, setSpeechSupported] = useState(false);
  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [confirmClear, setConfirmClear] = useState(false);

  const endRef = useRef<HTMLDivElement>(null);
  const recognitionRef = useRef<SpeechRecognitionLike | null>(null);
  const finalTranscriptRef = useRef("");
  const lastPromptRef = useRef("");

  // eslint-disable-next-line react-hooks/set-state-in-effect -- one-time mount guard (avoids hydration mismatch)
  useEffect(() => setMounted(true), []);
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- browser capability probe after mount
    setSpeechSupported(typeof window !== "undefined" && "speechSynthesis" in window);
    return () => {
      recognitionRef.current?.stop();
      if (typeof window !== "undefined" && "speechSynthesis" in window) {
        window.speechSynthesis.cancel();
      }
    };
  }, []);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, [messages, typing, view]);

  const loadConversations = useCallback(async () => {
    try {
      const data = await conversationApi.list();
      setConversations(data.conversations ?? []);
    } catch {
      // History is optional — the chat still works without it.
    }
  }, []);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- load external history when the panel opens
    if (mounted && open) void loadConversations();
  }, [mounted, open, loadConversations]);

  const openConversation = async (id: string) => {
    try {
      const conv = await conversationApi.get(id);
      setMessages(conv.messages ?? []);
      setActiveId(conv.conversationId);
      setView("chat");
      setError("");
    } catch {
      setError("Could not load that conversation.");
    }
  };

  const startNewChat = () => {
    setMessages([]);
    setActiveId(null);
    setView("chat");
    setError("");
    setInput("");
    setSpeakingId(null);
    if (typeof window !== "undefined" && "speechSynthesis" in window) window.speechSynthesis.cancel();
  };

  const send = useCallback(
    async (text: string) => {
      const trimmed = text.trim();
      if (!trimmed || typing) return;
      lastPromptRef.current = trimmed;
      setTyping(true);
      setError("");
      setInput("");
      const userMessage: CopilotMessage = {
        id: localId("MSG"),
        role: "user",
        text: trimmed,
        at: new Date().toISOString(),
      };
      const history = messages.slice(-20).map((m) => ({ role: m.role, text: m.text }));
      setMessages((prev) => [...prev, userMessage]);

      try {
        // Without a verified backend session use the public assistant for
        // workflow guidance — never claim live private data in that mode.
        const reply = authenticated
          ? (await askCopilot({ message: trimmed, history })).reply
          : await sendAssistantMessage({
              message: trimmed,
              history,
              role: ROLE_LABELS[effectiveRole] ?? role,
            });
        const assistantMessage: CopilotMessage = {
          id: localId("MSG"),
          role: "assistant",
          text: reply,
          at: new Date().toISOString(),
        };
        setMessages((prev) => [...prev, assistantMessage]);

        // Persist both turns to the signed-in user's conversation.
        let id = activeId;
        try {
          if (!id) {
            const conv = await conversationApi.create(
              trimmed.length > 60 ? `${trimmed.slice(0, 60)}…` : trimmed,
            );
            id = conv.conversationId;
            setActiveId(id);
          }
          await conversationApi.append(id, [
            { role: "user", text: trimmed },
            { role: "assistant", text: reply },
          ]);
          void loadConversations();
        } catch {
          // Persisting history is best-effort; the answer is already shown.
        }
      } catch (err) {
        const detail = err instanceof Error ? err.message : "The assistant is unavailable.";
        setError(detail.slice(0, 300));
      } finally {
        setTyping(false);
      }
    },
    [typing, messages, activeId, loadConversations, authenticated, effectiveRole, role],
  );

  const regenerate = async () => {
    if (typing || !lastPromptRef.current) return;
    const prompt = lastPromptRef.current;
    setMessages((prev) => {
      const next = [...prev];
      while (next.length && next[next.length - 1].role === "assistant") next.pop();
      return next;
    });
    await send(prompt);
  };

  const copy = async (text: string) => {
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      setError("Could not copy to clipboard.");
    }
  };

  const toggleListening = () => {
    if (listening) {
      recognitionRef.current?.stop();
      setListening(false);
      return;
    }
    const Recognition = getSpeechRecognition();
    if (!Recognition) {
      setVoiceError("Voice input is not supported in this browser. Type your question instead.");
      return;
    }
    setVoiceError("");
    finalTranscriptRef.current = "";
    const recognition = new Recognition();
    recognition.lang = "en-IN";
    recognition.interimResults = false;
    recognition.continuous = false;
    recognition.onresult = (event) => {
      let transcript = "";
      for (let i = 0; i < event.results.length; i++) transcript += event.results[i][0].transcript;
      finalTranscriptRef.current = transcript.trim();
      setInput(finalTranscriptRef.current);
    };
    recognition.onerror = (event) => {
      setListening(false);
      setVoiceError(
        event.error === "not-allowed" || event.error === "service-not-allowed"
          ? "Microphone permission denied. Allow access and try again."
          : event.error === "no-speech"
            ? "No speech detected. Please try again."
            : `Voice input failed (${event.error}).`,
      );
    };
    recognition.onend = () => {
      setListening(false);
      const transcript = finalTranscriptRef.current;
      finalTranscriptRef.current = "";
      if (transcript) void send(transcript);
    };
    recognitionRef.current = recognition;
    try {
      recognition.start();
      setListening(true);
    } catch {
      setVoiceError("Could not start voice input. Please try again.");
      setListening(false);
    }
  };

  const toggleSpeech = (id: string, text: string) => {
    if (!voiceEnabled || !speechSupported) {
      setVoiceError("Voice output is not available in this browser.");
      return;
    }
    if (speakingId === id) {
      window.speechSynthesis.cancel();
      setSpeakingId(null);
      return;
    }
    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.lang = "en-IN";
    utterance.onend = () => setSpeakingId(null);
    utterance.onerror = () => {
      setSpeakingId(null);
      setVoiceError("Voice playback failed.");
    };
    setSpeakingId(id);
    window.speechSynthesis.speak(utterance);
  };

  const removeConversation = async (id: string) => {
    try {
      await conversationApi.remove(id);
      if (activeId === id) startNewChat();
      void loadConversations();
    } catch {
      setError("Could not delete that conversation.");
    }
  };

  if (!mounted) return null;

  return (
    <>
      {/* Floating launcher — avoids the workspace bottom-nav FAB */}
      <button
        type="button"
        onClick={() => {
          setOpen(true);
          setMinimized(false);
        }}
        aria-label="Open Rayviq AI Copilot"
        className={cn(
          "fixed bottom-36 right-4 z-[70] flex h-12 w-12 items-center justify-center rounded-full border border-line bg-white p-1.5 shadow-pop transition-transform hover:scale-105 sm:bottom-6 sm:right-6 sm:h-14 sm:w-14 sm:p-2",
          open && "hidden",
        )}
      >
        <BrandLogo
          variant="mark"
          href={null}
          imgClassName="h-full w-full rounded-none object-contain"
        />
      </button>

      {open && (
        <div className="fixed inset-0 z-[70] flex justify-end">
          <div
            className="absolute inset-0 bg-ink/40 backdrop-blur-[2px]"
            onClick={() => setOpen(false)}
            aria-hidden
          />
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Rayviq AI Copilot"
            className={cn(
              "relative z-10 flex w-full flex-col overflow-hidden border-line bg-surface shadow-drawer animate-slide-in-right sm:w-[420px] sm:rounded-l-2xl sm:border-l",
              minimized ? "h-14 self-end sm:h-16" : "h-full",
            )}
          >
            {/* Header */}
            <header className="flex shrink-0 items-center gap-3 border-b border-line px-4 py-3">
              <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-surface-alt p-1">
                <BrandLogo variant="mark" href={null} imgClassName="h-full w-full rounded-none object-contain" />
              </span>
              <div className="min-w-0 flex-1">
                <p className="flex items-center gap-1.5 text-[13px] font-semibold text-ink">
                  Rayviq AI <Badge tone="cyan" className="text-[9px]">Copilot</Badge>
                </p>
                <p className="truncate text-[11px] text-ink-muted">
                  {ROLE_LABELS[effectiveRole] ?? role} · connected to your workspace
                </p>
              </div>
              {!minimized && (
                <button
                  type="button"
                  onClick={() => setView(view === "history" ? "chat" : "history")}
                  aria-label="Conversation history"
                  className="rounded-md p-1.5 text-ink-faint hover:bg-surface-alt hover:text-ink"
                >
                  <History className="h-4 w-4" />
                </button>
              )}
              <button
                type="button"
                onClick={() => setMinimized((v) => !v)}
                aria-label={minimized ? "Expand" : "Minimize"}
                className="rounded-md p-1.5 text-ink-faint hover:bg-surface-alt hover:text-ink"
              >
                <Minus className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={() => setOpen(false)}
                aria-label="Close assistant"
                className="rounded-md p-1.5 text-ink-faint hover:bg-surface-alt hover:text-ink"
              >
                <X className="h-4 w-4" />
              </button>
            </header>

            {!minimized && (
              <>
                {view === "history" ? (
                  <div className="min-h-0 flex-1 overflow-y-auto p-4">
                    <div className="mb-3 flex items-center justify-between">
                      <p className="text-[13px] font-semibold text-ink">Conversations</p>
                      <Button size="sm" variant="outline" onClick={startNewChat}>
                        <Plus className="h-3.5 w-3.5" /> New chat
                      </Button>
                    </div>
                    {conversations.length === 0 ? (
                      <p className="rounded-lg border border-dashed border-line p-4 text-center text-[12px] text-ink-muted">
                        No saved conversations yet.
                      </p>
                    ) : (
                      <ul className="space-y-2">
                        {conversations.map((conv) => (
                          <li key={conv.conversationId} className="flex items-center gap-2 rounded-lg border border-line bg-surface-alt px-3 py-2">
                            <button
                              type="button"
                              onClick={() => void openConversation(conv.conversationId)}
                              className="min-w-0 flex-1 text-left"
                            >
                              <span className="block truncate text-[12px] font-medium text-ink">{conv.title}</span>
                              <span className="text-[10px] text-ink-faint">{relativeTime(conv.updatedAt)}</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => void removeConversation(conv.conversationId)}
                              aria-label={`Delete ${conv.title}`}
                              className="rounded p-1 text-ink-faint hover:text-danger-600"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                ) : (
                  <>
                    <div className="min-h-0 flex-1 overflow-y-auto px-4 py-4">
                      {messages.length === 0 && (
                        <div className="rounded-xl border border-brand-100 bg-brand-50/50 p-4">
                          <p className="flex items-center gap-1.5 text-[13px] font-semibold text-brand-700">
                            <BrandLogo variant="mark" href={null} imgClassName="h-5 w-5 rounded-none object-contain" />
                            Welcome to Rayviq AI
                          </p>
                          <p className="mt-1 text-[12px] leading-5 text-ink-muted">
                            Ask about your workspace, service requests, engineers or how the platform works.
                          </p>
                          {!authenticated && (
                            <p className="mt-2 rounded-md bg-warning-50 px-2 py-1.5 text-[11px] text-warning-700">
                              Demo answers — sign in with your workspace account for live data.
                            </p>
                          )}
                          <div className="mt-3 flex flex-wrap gap-1.5">
                            {suggestions.map((s) => (
                              <button
                                key={s}
                                type="button"
                                onClick={() => void send(s)}
                                className="rounded-full border border-brand-200 bg-surface px-2.5 py-1 text-[11px] font-medium text-brand-700 hover:bg-brand-50"
                              >
                                {s}
                              </button>
                            ))}
                          </div>
                        </div>
                      )}

                      {messages.map((m, index) => (
                        <div key={m.id ?? `${m.at}-${index}`} className={cn("mb-3 flex", m.role === "user" ? "justify-end" : "justify-start")}>
                          <div
                            className={cn(
                              "max-w-[88%] rounded-2xl px-3 py-2.5 text-[12.5px] leading-5",
                              m.role === "user"
                                ? "rounded-br-md bg-brand-600 text-white"
                                : "rounded-bl-md bg-surface-alt text-ink-soft",
                            )}
                          >
                            <p className="whitespace-pre-wrap">{m.text}</p>
                            <div className="mt-1.5 flex items-center justify-between gap-2">
                              <span className={cn("text-[10px]", m.role === "user" ? "text-white/60" : "text-ink-faint")}>
                                {relativeTime(m.at)}
                              </span>
                              {m.role === "assistant" && (
                                <span className="flex items-center gap-1">
                                  <button
                                    type="button"
                                    onClick={() => void copy(m.text)}
                                    aria-label="Copy response"
                                    className="rounded p-0.5 text-ink-faint hover:text-brand-600"
                                  >
                                    <Copy className="h-3 w-3" />
                                  </button>
                                  {index === messages.length - 1 && (
                                    <button
                                      type="button"
                                      onClick={() => void regenerate()}
                                      aria-label="Regenerate response"
                                      className="rounded p-0.5 text-ink-faint hover:text-brand-600"
                                    >
                                      <RotateCcw className="h-3 w-3" />
                                    </button>
                                  )}
                                  {voiceEnabled && (
                                    <button
                                      type="button"
                                      onClick={() => toggleSpeech(m.id ?? `msg-${index}`, m.text)}
                                      aria-label={speakingId === m.id ? "Stop speaking" : "Speak response"}
                                      className="rounded p-0.5 text-ink-faint hover:text-brand-600"
                                    >
                                      {speakingId === (m.id ?? `msg-${index}`) ? <VolumeX className="h-3 w-3" /> : <Volume2 className="h-3 w-3" />}
                                    </button>
                                  )}
                                </span>
                              )}
                            </div>
                          </div>
                        </div>
                      ))}

                      {typing && (
                        <div className="mb-3 flex justify-start">
                          <div className="flex items-center gap-1.5 rounded-2xl rounded-bl-md bg-surface-alt px-4 py-3">
                            {[0, 1, 2].map((i) => (
                              <span
                                key={i}
                                className="h-1.5 w-1.5 animate-bounce rounded-full bg-ink-faint"
                                style={{ animationDelay: `${i * 120}ms` }}
                              />
                            ))}
                          </div>
                        </div>
                      )}
                      <div ref={endRef} />
                    </div>

                    <div className="shrink-0 border-t border-line px-3 py-3">
                      {error && (
                        <p className="mb-2 rounded-lg bg-danger-50 px-2.5 py-2 text-[11px] text-danger-700" role="alert">
                          {error}
                        </p>
                      )}
                      {voiceError && (
                        <p className="mb-2 rounded-lg bg-warning-50 px-2.5 py-2 text-[11px] text-warning-700" role="alert">
                          {voiceError}
                        </p>
                      )}
                      <div className="flex items-end gap-2">
                        <Textarea
                          aria-label="Message Rayviq AI"
                          placeholder="Ask Rayviq AI… (Enter to send, Shift+Enter for a new line)"
                          value={input}
                          rows={1}
                          onChange={(e) => setInput(e.target.value)}
                          onKeyDown={(e) => {
                            if (e.key === "Enter" && !e.shiftKey) {
                              e.preventDefault();
                              void send(input);
                            }
                          }}
                          className="max-h-28 min-h-[42px] flex-1 resize-none"
                        />
                        <Button
                          type="button"
                          size="icon"
                          variant="outline"
                          onClick={toggleListening}
                          aria-label={listening ? "Stop listening" : "Speak your question"}
                          className={cn(listening && "border-danger-300 bg-danger-50 text-danger-600")}
                        >
                          {listening ? <MicOff className="h-4 w-4" /> : <Mic className="h-4 w-4" />}
                        </Button>
                        <Button
                          type="button"
                          size="icon"
                          onClick={() => void send(input)}
                          disabled={!input.trim() || typing}
                          aria-label="Send message"
                        >
                          <Send className="h-4 w-4" />
                        </Button>
                      </div>
                      <div className="mt-2 flex items-center gap-2">
                        <button
                          type="button"
                          onClick={startNewChat}
                          className="inline-flex items-center gap-1 text-[11px] font-medium text-brand-700 hover:underline"
                        >
                          <Plus className="h-3 w-3" /> New chat
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmClear(true)}
                          className="inline-flex items-center gap-1 text-[11px] text-ink-muted hover:text-danger-600"
                        >
                          <Trash2 className="h-3 w-3" /> Clear
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setVoiceEnabled((v) => !v);
                            if (voiceEnabled && typeof window !== "undefined") window.speechSynthesis.cancel();
                          }}
                          aria-label={voiceEnabled ? "Turn voice off" : "Turn voice on"}
                          className="ml-auto inline-flex items-center gap-1 text-[11px] text-ink-muted hover:text-ink"
                        >
                          {voiceEnabled ? <Volume2 className="h-3 w-3" /> : <VolumeX className="h-3 w-3" />}
                          Voice {voiceEnabled ? "on" : "off"}
                        </button>
                      </div>
                    </div>
                  </>
                )}
              </>
            )}
          </div>
        </div>
      )}

      <ConfirmDialog
        open={confirmClear}
        onClose={() => setConfirmClear(false)}
        onConfirm={() => {
          setConfirmClear(false);
          startNewChat();
        }}
        title="Clear conversation?"
        message="This will start a new chat. Saved conversations remain in your history."
        confirmLabel="Clear chat"
      />
    </>
  );
}
