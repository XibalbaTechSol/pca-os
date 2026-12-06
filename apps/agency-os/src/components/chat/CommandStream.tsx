import { ArrowUp, Bot, Mic, MicOff, Sparkles, User } from "lucide-react";
import React, { useEffect, useRef } from "react";
import OpenUIRenderer from "@/components/openui/OpenUIRenderer";
import { useVoiceDictation } from "@/hooks/useVoiceDictation";
import type { OpenUIActionHandlers } from "@/lib/openui-actions";
import { parseOpenUISegments } from "@/lib/openui-parser";
import { useAgencyStore } from "@/store/agencyStore";

interface CommandStreamProps {
  actionHandlers: OpenUIActionHandlers;
}

const QUICK_CHIPS = [
  "Walk me through a Prior Auth for a client",
  "Open F-82009 HIPAA ROI PDF for live e-signature",
  "Draft a HIPAA Email to an MCO Care Manager",
  "Open SRFax HIPAA Fax queue & cover sheet",
  "Show VoIP calls, SMS & Telehealth script",
  "Show live EVV shifts & Milwaukee geofence map",
  "Scrub 837P Medicaid claims & payer mix",
  "Run DHS 105.17 DQA compliance readiness check",
];

export default function CommandStream({ actionHandlers }: CommandStreamProps) {
  const {
    messages,
    composerText,
    setComposerText,
    chatBusy,
    sendChat,
    useHermes,
    setUseHermes,
    saveArtifact,
  } = useAgencyStore();
  const bottomRef = useRef<HTMLDivElement | null>(null);
  const voice = useVoiceDictation((spoken) =>
    setComposerText(composerText ? `${composerText} ${spoken}` : spoken),
  );

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, chatBusy]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    void sendChat();
  };

  return (
    <div className="mx-auto flex h-full max-w-4xl flex-col px-4 py-4 lg:px-6">
      {/* Mode bar */}
      <div className="mb-3 flex items-center justify-between rounded-2xl bg-zinc-900 px-4 py-2.5">
        <div className="flex items-center gap-2">
          <Sparkles className="h-4 w-4 text-[#00bbff]" />
          <span className="text-sm font-semibold text-zinc-100">
            Nurse Rachel AI · GAIA OpenUI Command Stream
          </span>
        </div>
        <label className="flex cursor-pointer items-center gap-2 text-xs text-zinc-400">
          <input
            type="checkbox"
            checked={useHermes}
            onChange={(e) => setUseHermes(e.target.checked)}
            className="accent-[#00bbff]"
          />
          <span>Route via Hermes LLM (fallback: Live SQLite OpenUI)</span>
        </label>
      </div>

      {/* Messages */}
      <div className="flex-1 space-y-5 overflow-y-auto pr-1">
        {messages.map((msg) => {
          if (msg.role === "user") {
            return (
              <div key={msg.id} className="flex justify-end">
                <div className="flex max-w-[82%] items-start gap-2.5 rounded-2xl bg-white/8 px-4 py-3 text-sm text-zinc-100">
                  <span className="leading-relaxed">{msg.content}</span>
                  <User className="mt-0.5 h-4 w-4 shrink-0 text-zinc-400" />
                </div>
              </div>
            );
          }

          const segments = parseOpenUISegments(msg.content, false);
          return (
            <div key={msg.id} className="space-y-2">
              <div className="flex items-center gap-2 text-xs text-zinc-500">
                <Bot className="h-3.5 w-3.5 text-[#00bbff]" />
                <span>Nurse Rachel AI</span>
                {msg.source && (
                  <span className="rounded-md bg-zinc-900 px-1.5 py-0.5 font-mono text-[10px] text-zinc-400">
                    {msg.source}
                  </span>
                )}
              </div>

              {segments.map((seg) =>
                seg.type === "openui" ? (
                  /* Per GAIA styling contract: OpenUI renders OUTSIDE bubble wrappers */
                  <OpenUIRenderer
                    key={`${msg.id}-${seg.offset}`}
                    code={seg.content}
                    isStreaming={!seg.isComplete}
                    actionHandlers={actionHandlers}
                    onSaveArtifact={(code) =>
                      void saveArtifact("Pinned AI Component", code, msg.content.slice(0, 120))
                    }
                  />
                ) : (
                  <div
                    key={`${msg.id}-${seg.offset}`}
                    className="whitespace-pre-wrap text-sm leading-relaxed text-zinc-200"
                  >
                    {seg.content}
                  </div>
                ),
              )}
            </div>
          );
        })}

        {chatBusy && (
          <div className="flex items-center gap-2 text-xs text-zinc-400">
            <span className="h-2 w-2 animate-ping rounded-full bg-[#00bbff]" />
            Synthesizing live OpenUI components from agency database...
          </div>
        )}
        <div ref={bottomRef} />
      </div>

      {/* Quick Prompt Chips */}
      <div className="mt-3 flex flex-wrap gap-1.5 pb-2">
        {QUICK_CHIPS.map((chip) => (
          <button
            key={chip}
            type="button"
            onClick={() => void sendChat(chip)}
            className="rounded-xl bg-zinc-800 px-3 py-1.5 text-xs text-zinc-300 transition hover:bg-zinc-700 hover:text-[#00bbff]"
          >
            {chip}
          </button>
        ))}
      </div>

      {/* GAIA Composer */}
      <form
        onSubmit={handleSubmit}
        className="flex items-center gap-2 rounded-2xl bg-zinc-800 p-2 pl-4 focus-within:ring-1 focus-within:ring-[#00bbff]"
      >
        <input
          type="text"
          value={composerText}
          onChange={(e) => setComposerText(e.target.value)}
          placeholder="Ask Nurse Rachel AI anything — Prior Auth walkthrough, PDF e-Sign, EVV, 837P Billing, DQA Audit..."
          className="flex-1 bg-transparent py-1.5 text-sm text-zinc-100 placeholder-zinc-500 outline-none"
        />
        <button
          type="button"
          onClick={voice.toggle}
          title={voice.listening ? "Stop voice dictation" : "Dictate command"}
          className={`flex h-9 w-9 items-center justify-center rounded-xl transition ${
            voice.listening
              ? "bg-rose-500/20 text-rose-400"
              : "bg-zinc-900 text-zinc-400 hover:text-[#00bbff]"
          }`}
        >
          {voice.listening ? <MicOff className="h-4 w-4 animate-pulse" /> : <Mic className="h-4 w-4" />}
        </button>
        <button
          type="submit"
          disabled={chatBusy || !composerText.trim()}
          className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#00bbff] text-black transition hover:bg-[#33c9ff] disabled:opacity-40"
        >
          <ArrowUp className="h-4 w-4" />
        </button>
      </form>
    </div>
  );
}
