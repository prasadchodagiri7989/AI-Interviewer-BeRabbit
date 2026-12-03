import React from "react";
import {
  Bot,
  Lightbulb,
  Loader2,
  Mic,
  RotateCcw,
  SkipForward,
  SlidersHorizontal,
  Square,
  Volume2,
  VolumeX,
} from "lucide-react";
import type { InterviewQuestion } from "../types";

interface AIInterviewerPanelProps {
  persona: string;
  thinking: boolean;
  isSpeaking: boolean;
  isListening: boolean;
  isMuted: boolean;
  speechRate: number;
  currentIdx: number;
  totalQuestions: number;
  currentQ?: InterviewQuestion;
  showHint: boolean;
  canRepeat: boolean;
  onToggleMute: () => void;
  onRepeat: () => void;
  onStopSpeaking: () => void;
  onSkipQuestion: () => void;
  onCycleRate: () => void;
  onToggleHint: () => void;
}

export const AIInterviewerPanel: React.FC<AIInterviewerPanelProps> = ({
  persona,
  thinking,
  isSpeaking,
  isListening,
  isMuted,
  speechRate,
  currentIdx,
  totalQuestions,
  currentQ,
  showHint,
  canRepeat,
  onToggleMute,
  onRepeat,
  onStopSpeaking,
  onSkipQuestion,
  onCycleRate,
  onToggleHint,
}) => {
  const progressPct = Math.round(((currentIdx + 1) / Math.max(totalQuestions, 1)) * 100);

  const statusConfig = thinking
    ? {
        label: "Processing your answer…",
        badgeClass: "bg-indigo-500/15 text-indigo-300 border-indigo-400/30",
        ringClass: "ring-4 ring-indigo-400/40",
        auraClass: "bg-indigo-500/25",
      }
    : isSpeaking
    ? {
        label: "Speaking aloud",
        badgeClass: "bg-sky-500/15 text-sky-300 border-sky-400/35",
        ringClass: "ring-4 ring-sky-400/50",
        auraClass: "bg-sky-500/30",
      }
    : isListening
    ? {
        label: "Listening to your microphone…",
        badgeClass: "bg-emerald-500/15 text-emerald-300 border-emerald-400/35",
        ringClass: "ring-4 ring-emerald-400/45",
        auraClass: "bg-emerald-500/25",
      }
    : {
        label: "Ready for your answer",
        badgeClass: "bg-white/[0.06] text-slate-300 border-white/15",
        ringClass: "ring-2 ring-white/15",
        auraClass: "bg-transparent",
      };

  return (
    <div className="lg:col-span-5 flex flex-col gap-4">
      <section
        aria-label="AI Interviewer Status and Controls"
        className="glass-panel rounded-3xl p-6 flex flex-col items-center text-center relative overflow-hidden"
      >
        {/* Subtle inner top glow */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -top-24 left-1/2 -translate-x-1/2 h-48 w-72 rounded-full bg-sky-500/15 blur-3xl"
        />

        {/* AI Orb */}
        <div className="relative my-5">
          {(isSpeaking || isListening || thinking) && (
            <div
              aria-hidden="true"
              className={`absolute -inset-2 rounded-full ${statusConfig.auraClass} animate-pulse-ring blur-sm`}
            />
          )}
          <div
            className={`h-28 w-28 rounded-full bg-gradient-to-br from-sky-500 via-blue-600 to-indigo-600 flex items-center justify-center shadow-[0_16px_40px_-8px_rgba(56,189,248,0.55)] relative z-10 transition-all duration-300 ${statusConfig.ringClass}`}
          >
            <div
              aria-hidden="true"
              className="absolute inset-1 rounded-full bg-gradient-to-b from-white/25 to-transparent pointer-events-none"
            />
            {thinking ? (
              <Loader2 className="h-11 w-11 text-white animate-spin relative z-10" />
            ) : isListening ? (
              <Mic className="h-11 w-11 text-white relative z-10" />
            ) : (
              <Bot className="h-11 w-11 text-white relative z-10" />
            )}
          </div>
        </div>

        <h2 className="font-bold text-lg tracking-tight text-white">{persona}</h2>

        {/* Live State Badge */}
        <div
          role="status"
          aria-live="polite"
          className={`mt-2 inline-flex items-center gap-2 px-3 py-1 rounded-full text-xs font-medium border ${statusConfig.badgeClass}`}
        >
          {isSpeaking && (
            <span className="inline-flex items-center gap-0.5 h-3" aria-hidden="true">
              <span className="w-0.5 h-2.5 bg-sky-300 rounded-full animate-voice-bar" />
              <span
                className="w-0.5 h-3 bg-sky-200 rounded-full animate-voice-bar"
                style={{ animationDelay: "150ms" }}
              />
              <span
                className="w-0.5 h-2 bg-sky-300 rounded-full animate-voice-bar"
                style={{ animationDelay: "300ms" }}
              />
            </span>
          )}
          {isListening && (
            <span className="h-2 w-2 rounded-full bg-emerald-400 animate-pulse" aria-hidden="true" />
          )}
          <span>{statusConfig.label}</span>
        </div>

        {/* Progress Bar */}
        <div className="w-full mt-6 space-y-2">
          <div className="flex justify-between text-xs text-slate-300/80 font-medium">
            <span>
              Question {currentIdx + 1} of {totalQuestions}
            </span>
            <span className="font-mono text-sky-300">{progressPct}%</span>
          </div>
          <div
            role="progressbar"
            aria-valuenow={progressPct}
            aria-valuemin={0}
            aria-valuemax={100}
            aria-label="Interview progress"
            className="h-2 rounded-full bg-white/[0.07] border border-white/[0.06] overflow-hidden"
          >
            <div
              className="h-full rounded-full bg-gradient-to-r from-sky-400 via-blue-500 to-indigo-500 transition-all duration-500 shadow-[0_0_12px_rgba(56,189,248,0.6)]"
              style={{ width: `${progressPct}%` }}
            />
          </div>
        </div>

        {/* Voice Controls */}
        <div className="flex flex-wrap items-center justify-center gap-2 mt-6">
          <button
            type="button"
            onClick={onToggleMute}
            aria-pressed={isMuted}
            className="glass-btn inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-medium text-slate-100 focus:outline-none focus-visible:ring-2 focus-visible:ring-sky-400"
          >
            {isMuted ? (
              <>
                <VolumeX className="h-3.5 w-3.5 text-rose-400" /> Muted
              </>
            ) : (
              <>
                <Volume2 className="h-3.5 w-3.5 text-emerald-400" /> Voice On
              </>
            )}
          </button>

          {isSpeaking ? (
            <button
              type="button"
              onClick={onStopSpeaking}
              className="glass-btn inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-medium text-rose-200 border-rose-400/30 hover:bg-rose-500/15 focus:outline-none focus-visible:ring-2 focus-visible:ring-rose-400"
            >
              <Square className="h-3 w-3 fill-current" /> Stop
            </button>
          ) : (
            <button
              type="button"
              onClick={onRepeat}
              disabled={!canRepeat || isMuted}
              className="glass-btn inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-medium text-slate-100 disabled:opacity-40 focus:outline-none focus-visible:ring-2 focus-visible:ring-sky-400"
            >
              <RotateCcw className="h-3.5 w-3.5" /> Repeat
            </button>
          )}

          <button
            type="button"
            onClick={onSkipQuestion}
            disabled={currentIdx + 1 >= totalQuestions || thinking}
            className="glass-btn inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-medium text-slate-100 disabled:opacity-40 focus:outline-none focus-visible:ring-2 focus-visible:ring-sky-400"
          >
            <SkipForward className="h-3.5 w-3.5" /> Next Q
          </button>

          <button
            type="button"
            onClick={onCycleRate}
            title="Cycle speech playback speed"
            className="glass-btn inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-medium text-slate-100 focus:outline-none focus-visible:ring-2 focus-visible:ring-sky-400"
          >
            <SlidersHorizontal className="h-3.5 w-3.5 text-sky-300" /> {speechRate}x
          </button>
        </div>
      </section>

      {/* Active Question Reference Card */}
      {currentQ && (
        <section
          aria-label="Current Interview Question"
          className="glass-panel rounded-3xl p-5 space-y-3"
        >
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-semibold text-sky-300 uppercase tracking-wider">
              Current Topic · {currentQ.category}
            </span>
            <button
              type="button"
              onClick={onToggleHint}
              aria-expanded={showHint}
              className="inline-flex items-center gap-1 text-xs font-medium text-amber-300 hover:text-amber-200 transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-amber-400 rounded px-1.5 py-0.5"
            >
              <Lightbulb className="h-3.5 w-3.5" />
              {showHint ? "Hide Hint" : "Show Key Points"}
            </button>
          </div>
          <p className="text-sm text-slate-100 font-medium leading-relaxed">{currentQ.question}</p>
          {showHint && currentQ.expectedKeyPoints?.length > 0 && (
            <div className="p-3.5 rounded-2xl bg-amber-500/10 border border-amber-400/20 text-xs text-amber-100/90 leading-relaxed">
              <span className="font-semibold text-amber-300">Key points to cover: </span>
              {currentQ.expectedKeyPoints.join(" · ")}
            </div>
          )}
        </section>
      )}
    </div>
  );
};
