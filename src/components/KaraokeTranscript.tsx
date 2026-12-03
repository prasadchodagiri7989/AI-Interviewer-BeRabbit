import React, { useEffect, useMemo, useRef } from "react";
import { RotateCcw, Volume2 } from "lucide-react";
import { tokenizeText } from "../hooks/useSpeechSync";
import type { TranscriptEntry } from "../types";

interface TranscriptBubbleProps {
  entry: TranscriptEntry;
  candidateName: string;
  isSpeakingThis: boolean;
  activeWordIndex: number;
  hasWordBoundaries: boolean;
  onReplay: (entry: TranscriptEntry) => void;
}

export const TranscriptBubble = React.memo(function TranscriptBubble({
  entry,
  candidateName,
  isSpeakingThis,
  activeWordIndex,
  hasWordBoundaries,
  onReplay,
}: TranscriptBubbleProps) {
  const tokens = useMemo(() => tokenizeText(entry.text), [entry.text]);
  const activeWordRef = useRef<HTMLSpanElement | null>(null);

  // Smoothly keep the currently spoken word visible without jittering on every word on the same line.
  useEffect(() => {
    if (!isSpeakingThis || !hasWordBoundaries || activeWordIndex < 0) return;
    const el = activeWordRef.current;
    if (!el) return;

    const prefersReducedMotion =
      typeof window !== "undefined" &&
      window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;

    el.scrollIntoView({
      behavior: prefersReducedMotion ? "auto" : "smooth",
      block: "nearest",
      inline: "nearest",
    });
  }, [isSpeakingThis, hasWordBoundaries, activeWordIndex]);

  const isAssistant = entry.role === "assistant";

  return (
    <div className={`flex flex-col ${isAssistant ? "items-start" : "items-end"}`}>
      <div className="flex items-center gap-2 text-[11px] text-slate-400 mb-1.5 px-1">
        <span className="font-semibold text-slate-200">
          {isAssistant ? "BeRabbit AI" : candidateName}
        </span>
        <span className="text-slate-500">{entry.timestamp}</span>
        {isSpeakingThis && (
          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-sky-500/15 border border-sky-400/30 text-sky-300 text-[10px] font-medium">
            <Volume2 className="h-2.5 w-2.5 animate-pulse" />
            Speaking
          </span>
        )}
      </div>

      <div
        className={`group relative max-w-[90%] sm:max-w-[85%] rounded-2xl px-4 py-3.5 text-sm leading-relaxed transition-all duration-200 ${
          isAssistant
            ? `glass-card rounded-tl-sm text-slate-100 ${
                isSpeakingThis
                  ? "border-sky-400/40 shadow-[0_0_28px_rgba(56,189,248,0.14)]"
                  : "hover:border-white/20"
              }`
            : "bg-gradient-to-br from-sky-500/85 to-indigo-600/85 border border-sky-300/25 text-white rounded-tr-sm shadow-[0_8px_24px_rgba(14,165,233,0.18)]"
        }`}
      >
        {isAssistant && isSpeakingThis && hasWordBoundaries ? (
          <p className="leading-[1.75] tracking-[0.005em]">
            {tokens.map((token, idx) => {
              if (!token.isWord) {
                return <React.Fragment key={idx}>{token.text}</React.Fragment>;
              }

              const stateClass =
                token.wordIndex === activeWordIndex
                  ? "active"
                  : token.wordIndex < activeWordIndex
                  ? "completed"
                  : "upcoming";

              return (
                <span
                  key={idx}
                  ref={token.wordIndex === activeWordIndex ? activeWordRef : undefined}
                  className={`transcript-word ${stateClass}`}
                >
                  {token.text}
                </span>
              );
            })}
          </p>
        ) : (
          <p className="leading-[1.7]">{entry.text}</p>
        )}

        {isAssistant && (
          <button
            type="button"
            onClick={() => onReplay(entry)}
            aria-label="Replay AI response"
            title="Replay this response"
            className="mt-2 inline-flex items-center gap-1 text-[11px] text-slate-400 hover:text-sky-300 transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-sky-400/60 rounded px-1.5 py-0.5 -ml-1.5"
          >
            <RotateCcw className="h-3 w-3" />
            <span>Replay</span>
          </button>
        )}
      </div>

      {entry.note && (
        <span className="text-[11px] text-emerald-300/90 mt-1.5 px-2 py-0.5 rounded-full bg-emerald-500/10 border border-emerald-400/20">
          Note: {entry.note}
        </span>
      )}
    </div>
  );
});
