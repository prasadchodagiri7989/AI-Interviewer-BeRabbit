import { useState, useEffect, useRef, useCallback } from "react";
import {
  Bot,
  Mic,
  MicOff,
  Volume2,
  VolumeX,
  Send,
  Play,
  SkipForward,
  RotateCcw,
  Download,
  Sparkles,
  CheckCircle2,
  Clock,
  Lightbulb,
  FileText,
  Award,
  AlertCircle,
  Loader2,
  SlidersHorizontal,
  Square,
  ShieldCheck,
  User,
} from "lucide-react";
import type { InterviewQuestion, TranscriptEntry, EvaluationReport } from "./types";
import { useSpeechSync } from "./hooks/useSpeechSync";
import { TranscriptBubble } from "./components/KaraokeTranscript";

const DEGREES = ["B.Tech", "Degree", "M.Tech", "MCA", "Diploma"];
const BRANCHES = ["Computer Science", "IT", "BCA", "ECE", "Data Science", "AI & ML"];
const CATEGORIES = ["all", "Technical", "System Design", "Behavioral", "HR", "Project", "Aptitude"];
const PERSONAS = ["Friendly Mentor", "Strict FAANG Engineer", "HR & Culture Lead"];

const FALLBACK_QUESTIONS: InterviewQuestion[] = [
  {
    _id: "fallback-1",
    question: "Tell me about a project you built recently and the toughest technical challenge you solved in it.",
    category: "Project",
    difficulty: "intermediate",
    branch: "All",
    degree: "All",
    expectedKeyPoints: ["Problem statement", "Architecture", "Trade-offs"],
  },
  {
    _id: "fallback-2",
    question: "Explain how time and space complexity affect algorithm choices, with a concrete example.",
    category: "Technical",
    difficulty: "beginner",
    branch: "All",
    degree: "All",
    expectedKeyPoints: ["Big-O", "HashMap vs Array", "Trade-off"],
  },
];

type Stage = "lobby" | "interview" | "report";

export default function App() {
  const [stage, setStage] = useState<Stage>("lobby");

  const urlParams = new URLSearchParams(window.location.search);
  const interviewId = urlParams.get("interviewId");

  // Lobby config
  const [candidateName, setCandidateName] = useState(urlParams.get("name") || "Aanya Sharma");
  const [degree, setDegree] = useState(urlParams.get("degree") || "B.Tech");
  const [branch, setBranch] = useState(urlParams.get("branch") || "Computer Science");
  const [category, setCategory] = useState("all");
  const [persona, setPersona] = useState(PERSONAS[0]);
  const [customMock, setCustomMock] = useState<{
    title: string;
    company: string;
    role: string;
    difficulty: string;
    rounds: number;
    randomizeQuestions: boolean;
  } | null>(null);
  const [hasServerKey, setHasServerKey] = useState(true);
  const [healthChecked, setHealthChecked] = useState(false);

  // Admin-created questions
  const [questions, setQuestions] = useState<InterviewQuestion[]>([]);
  const [loadingQs, setLoadingQs] = useState(true);

  // Live interview state
  const [currentIdx, setCurrentIdx] = useState(0);
  const [transcript, setTranscript] = useState<TranscriptEntry[]>([]);
  const [inputText, setInputText] = useState("");
  const [interimText, setInterimText] = useState("");
  const [isListening, setIsListening] = useState(false);
  const [isMuted, setIsMuted] = useState(false);
  const [speechRate, setSpeechRate] = useState(1.0);
  const [thinking, setThinking] = useState(false);
  const [showHint, setShowHint] = useState(false);
  const [elapsedSec, setElapsedSec] = useState(0);
  const [errorMsg, setErrorMsg] = useState("");

  // Evaluation state
  const [evaluating, setEvaluating] = useState(false);
  const [report, setReport] = useState<EvaluationReport | null>(null);

  const recognitionRef = useRef<any>(null);
  const transcriptEndRef = useRef<HTMLDivElement>(null);

  const {
    isSpeaking,
    activeMessageId,
    activeWordIndex,
    hasWordBoundaries,
    speak,
    cancel: cancelSpeech,
  } = useSpeechSync();

  // Check AI interviewer server health
  useEffect(() => {
    fetch("/api/interview/health")
      .then((r) => r.json())
      .then((d) => setHasServerKey(Boolean(d?.hasServerKey)))
      .catch(() => setHasServerKey(false))
      .finally(() => setHealthChecked(true));
  }, []);

  // Load custom mock interview OR admin-created questions from BeRabbit backend
  useEffect(() => {
    setLoadingQs(true);
    if (interviewId) {
      fetch(`/api/mock-interviews/${encodeURIComponent(interviewId)}`)
        .then((r) => r.json())
        .then((res) => {
          const m = res?.data;
          if (m) {
            setCustomMock({
              title: m.title,
              company: m.company,
              role: m.role,
              difficulty: m.difficulty,
              rounds: m.rounds,
              randomizeQuestions: m.randomizeQuestions,
            });
            if (m.persona) setPersona(m.persona);
            setQuestions(m.questions?.length > 0 ? m.questions : FALLBACK_QUESTIONS);
          } else {
            setQuestions(FALLBACK_QUESTIONS);
          }
        })
        .catch(() => setQuestions(FALLBACK_QUESTIONS))
        .finally(() => setLoadingQs(false));
      return;
    }

    const params = new URLSearchParams();
    if (degree) params.set("degree", degree);
    if (branch) params.set("branch", branch);
    if (category && category !== "all") params.set("category", category);

    fetch(`/api/interview-questions?${params.toString()}`)
      .then((r) => r.json())
      .then((res) => {
        const list = res?.data ?? [];
        setQuestions(list.length > 0 ? list : FALLBACK_QUESTIONS);
      })
      .catch(() => setQuestions(FALLBACK_QUESTIONS))
      .finally(() => setLoadingQs(false));
  }, [interviewId, degree, branch, category]);

  // Interview timer
  useEffect(() => {
    if (stage !== "interview") return;
    const t = setInterval(() => setElapsedSec((s) => s + 1), 1000);
    return () => clearInterval(t);
  }, [stage]);

  // Scroll transcript to bottom when new messages or interim speech arrive
  useEffect(() => {
    transcriptEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [transcript.length, interimText, thinking]);

  // Speech-to-Text
  const toggleMic = () => {
    const SpeechRec = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
    if (!SpeechRec) {
      setErrorMsg("Voice recognition is not supported in this browser. Please type your answer below.");
      return;
    }

    if (isListening) {
      recognitionRef.current?.stop();
      setIsListening(false);
      return;
    }

    // Interrupt AI speech cleanly if user starts speaking
    if (isSpeaking) cancelSpeech();

    setErrorMsg("");
    const rec = new SpeechRec();
    rec.lang = "en-US";
    rec.continuous = true;
    rec.interimResults = true;

    rec.onresult = (event: any) => {
      let finalChunk = "";
      let interimChunk = "";
      for (let i = event.resultIndex; i < event.results.length; i++) {
        const res = event.results[i];
        if (res.isFinal) finalChunk += res[0].transcript + " ";
        else interimChunk += res[0].transcript;
      }
      if (finalChunk) {
        setInputText((prev) => (prev ? `${prev} ${finalChunk.trim()}` : finalChunk.trim()));
      }
      setInterimText(interimChunk);
    };

    rec.onerror = (e: any) => {
      setErrorMsg(`Mic error: ${e.error}`);
      setIsListening(false);
    };
    rec.onend = () => {
      setIsListening(false);
      setInterimText("");
    };

    recognitionRef.current = rec;
    rec.start();
    setIsListening(true);
  };

  const callChatApi = async (history: TranscriptEntry[], userMessage: string, qIndex: number) => {
    setThinking(true);
    setErrorMsg("");
    try {
      const resp = await fetch("/api/interview/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          candidateName,
          degree,
          branch,
          persona,
          questions,
          currentIndex: qIndex,
          history: history.map((h) => ({ role: h.role, text: h.text })),
          userMessage,
        }),
      });
      const json = await resp.json();
      if (!resp.ok || !json.success) {
        throw new Error(json.message || "Failed to reach BeRabbit AI Interviewer server.");
      }

      const { reply, moveToNext, feedbackNote } = json.data;
      const aiMsg: TranscriptEntry = {
        id: `ai-${Date.now()}`,
        role: "assistant",
        text: reply,
        timestamp: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
        questionIndex: qIndex,
        note: feedbackNote,
      };
      setTranscript((prev) => [...prev, aiMsg]);
      speak(reply, aiMsg.id, { rate: speechRate, muted: isMuted });

      if (moveToNext && qIndex + 1 < questions.length) {
        setCurrentIdx(qIndex + 1);
        setShowHint(false);
      }
    } catch (err: any) {
      setErrorMsg(err?.message || "Unable to connect to the AI interviewer service.");
    } finally {
      setThinking(false);
    }
  };

  const startInterview = async () => {
    if (healthChecked && !hasServerKey) {
      setErrorMsg(
        "The AI interviewer service is not configured yet. Please set GEMINI_API_KEY in the server .env file."
      );
      return;
    }
    cancelSpeech();
    setStage("interview");
    setTranscript([]);
    setCurrentIdx(0);
    setElapsedSec(0);
    setReport(null);
    setErrorMsg("");
    await callChatApi([], "", 0);
  };

  const handleSendAnswer = async () => {
    const text = inputText.trim();
    if (!text || thinking) return;

    if (isListening) {
      recognitionRef.current?.stop();
      setIsListening(false);
    }
    cancelSpeech();

    const userMsg: TranscriptEntry = {
      id: `user-${Date.now()}`,
      role: "user",
      text,
      timestamp: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
      questionIndex: currentIdx,
    };
    const nextHistory = [...transcript, userMsg];
    setTranscript(nextHistory);
    setInputText("");
    setInterimText("");

    await callChatApi(nextHistory, text, currentIdx);
  };

  const handleSkipQuestion = async () => {
    if (currentIdx + 1 >= questions.length || thinking) return;
    cancelSpeech();
    const nextIdx = currentIdx + 1;
    setCurrentIdx(nextIdx);
    setShowHint(false);
    const qText = questions[nextIdx].question;
    const aiMsg: TranscriptEntry = {
      id: `ai-skip-${Date.now()}`,
      role: "assistant",
      text: `Let's move to the next question. ${qText}`,
      timestamp: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
      questionIndex: nextIdx,
    };
    setTranscript((prev) => [...prev, aiMsg]);
    speak(aiMsg.text, aiMsg.id, { rate: speechRate, muted: isMuted });
  };

  const handleReplayMessage = useCallback(
    (entry: TranscriptEntry) => {
      if (isMuted) setIsMuted(false);
      speak(entry.text, entry.id, { rate: speechRate, muted: false });
    },
    [isMuted, speak, speechRate]
  );

  const endAndEvaluate = async () => {
    cancelSpeech();
    if (isListening) recognitionRef.current?.stop();
    setStage("report");
    setEvaluating(true);
    setErrorMsg("");

    try {
      const resp = await fetch("/api/interview/evaluate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          candidateName,
          degree,
          branch,
          history: transcript.map((t) => ({ role: t.role, text: t.text })),
          questions,
        }),
      });
      const json = await resp.json();
      if (!resp.ok || !json.success) throw new Error(json.message || "Evaluation failed");
      setReport(json.data);
    } catch (err: any) {
      setErrorMsg(err?.message || "Evaluation failed.");
    } finally {
      setEvaluating(false);
    }
  };

  const downloadTranscriptReport = () => {
    const lines = [
      `BeRabbit AI Interview Report`,
      `Candidate: ${candidateName} (${degree} · ${branch})`,
      `Date: ${new Date().toLocaleString()}`,
      `Duration: ${Math.floor(elapsedSec / 60)}m ${elapsedSec % 60}s`,
      "",
      report ? `Overall Score: ${report.overallScore}/100 (${report.recommendation})` : "",
      report ? `Summary: ${report.summary}` : "",
      "",
      "=== TRANSCRIPT ===",
      ...transcript.map(
        (t) => `[${t.timestamp}] ${t.role === "assistant" ? "AI Interviewer" : candidateName}: ${t.text}`
      ),
    ];
    const blob = new Blob([lines.join("\n")], { type: "text/plain;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `berabbit-interview-${candidateName.toLowerCase().replace(/\s+/g, "-")}.txt`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const formatTime = (s: number) =>
    `${String(Math.floor(s / 60)).padStart(2, "0")}:${String(s % 60).padStart(2, "0")}`;
  const currentQ = questions[currentIdx];

  const aiStatusLabel = thinking
    ? "Analyzing response…"
    : isSpeaking
    ? "Speaking aloud"
    : isListening
    ? "Listening to your microphone"
    : "Ready for your answer";

  return (
    <div className="min-h-screen relative overflow-x-hidden flex flex-col text-slate-100">
      {/* ── Ambient Liquid Glass Background ─────────────────────────────────── */}
      <div className="fixed inset-0 -z-10 pointer-events-none overflow-hidden bg-[#050814]" aria-hidden="true">
        <div
          className="absolute -top-36 -left-32 w-[34rem] h-[34rem] rounded-full opacity-25 blur-[120px] animate-ambient"
          style={{ background: "radial-gradient(circle, rgba(56,189,248,0.65) 0%, rgba(56,189,248,0) 70%)" }}
        />
        <div
          className="absolute top-1/3 -right-32 w-[36rem] h-[36rem] rounded-full opacity-20 blur-[130px] animate-ambient"
          style={{
            background: "radial-gradient(circle, rgba(139,92,246,0.65) 0%, rgba(139,92,246,0) 70%)",
            animationDelay: "-6s",
          }}
        />
        <div
          className="absolute -bottom-40 left-1/3 w-[32rem] h-[32rem] rounded-full opacity-20 blur-[120px] animate-ambient"
          style={{
            background: "radial-gradient(circle, rgba(59,130,246,0.55) 0%, rgba(59,130,246,0) 70%)",
            animationDelay: "-12s",
          }}
        />
      </div>

      {/* ── Top Glass Navigation Bar ────────────────────────────────────────── */}
      <header className="sticky top-0 z-40 border-b border-white/10 bg-[#070b19]/65 backdrop-blur-2xl">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="h-9 w-9 shrink-0 rounded-xl bg-gradient-to-br from-sky-400 via-blue-500 to-indigo-600 flex items-center justify-center shadow-[0_0_24px_rgba(56,189,248,0.35)] ring-1 ring-white/25">
              <Bot className="h-5 w-5 text-white" />
            </div>
            <div className="flex items-center gap-2.5 min-w-0">
              <span className="font-bold text-base tracking-tight truncate">BeRabbit AI Interviewer</span>
              <span className="hidden sm:inline-flex items-center gap-1 text-[11px] font-medium px-2.5 py-0.5 rounded-full bg-sky-400/10 text-sky-300 border border-sky-400/20">
                <Sparkles className="h-3 w-3" /> Studio
              </span>
            </div>
          </div>

          {stage === "lobby" && healthChecked && (
            <div
              className={`hidden sm:inline-flex items-center gap-1.5 text-xs px-3 py-1.5 rounded-full border ${
                hasServerKey
                  ? "bg-emerald-500/10 border-emerald-400/25 text-emerald-300"
                  : "bg-amber-500/10 border-amber-400/25 text-amber-300"
              }`}
            >
              <ShieldCheck className="h-3.5 w-3.5" />
              {hasServerKey ? "AI Engine Connected" : "Server Key Missing"}
            </div>
          )}

          {stage === "interview" && (
            <div className="flex items-center gap-2.5 shrink-0">
              <div className="flex items-center gap-1.5 text-xs font-mono glass-card px-3 py-1.5 rounded-xl text-slate-200">
                <Clock className="h-3.5 w-3.5 text-sky-400" />
                <span>{formatTime(elapsedSec)}</span>
              </div>
              <button
                type="button"
                onClick={endAndEvaluate}
                className="px-3.5 py-1.5 rounded-xl bg-rose-500/85 hover:bg-rose-500 border border-rose-300/25 text-xs font-semibold text-white shadow-[0_4px_18px_rgba(244,63,94,0.3)] transition active:scale-[0.98]"
              >
                End &amp; Evaluate
              </button>
            </div>
          )}

          {stage === "report" && (
            <button
              type="button"
              onClick={() => {
                cancelSpeech();
                setStage("lobby");
              }}
              className="glass-btn inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl text-xs font-semibold text-slate-100"
            >
              <RotateCcw className="h-3.5 w-3.5" /> New Interview
            </button>
          )}
        </div>
      </header>

      {/* ── STAGE 1: LOBBY ──────────────────────────────────────────────────── */}
      {stage === "lobby" && (
        <main className="max-w-6xl mx-auto w-full px-4 sm:px-6 py-8 sm:py-12 grid lg:grid-cols-12 gap-6 lg:gap-8">
          <div className="lg:col-span-7 space-y-6">
            <div className="space-y-3">
              <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-sky-300 bg-sky-400/10 border border-sky-400/20 px-3 py-1 rounded-full backdrop-blur-md">
                <Sparkles className="h-3.5 w-3.5" />
                {customMock
                  ? `${customMock.company} · ${customMock.rounds} Rounds · ${customMock.difficulty}`
                  : "Voice + Synchronized Transcript + AI Scorecard"}
              </div>
              <h1 className="text-3xl sm:text-4xl font-extrabold tracking-tight bg-gradient-to-b from-white to-slate-300 bg-clip-text text-transparent">
                {customMock ? customMock.title : "Mock Interview Studio"}
              </h1>
              <p className="text-slate-400 text-sm sm:text-base leading-relaxed max-w-2xl">
                Practice with an AI interviewer that speaks naturally, highlights every word in real time,
                listens via your microphone, and delivers a structured hiring scorecard.
              </p>
            </div>

            <div className="glass-panel rounded-3xl p-5 sm:p-7 space-y-5">
              <div className="grid sm:grid-cols-2 gap-4">
                <div>
                  <label htmlFor="candidate-name" className="block text-xs font-semibold text-slate-300 mb-1.5">
                    Candidate Name
                  </label>
                  <div className="relative">
                    <User className="h-4 w-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      id="candidate-name"
                      value={candidateName}
                      onChange={(e) => setCandidateName(e.target.value)}
                      className="glass-input w-full h-11 rounded-xl pl-9 pr-3 text-sm text-white"
                      placeholder="Enter your name"
                    />
                  </div>
                </div>
                <div>
                  <label htmlFor="persona-select" className="block text-xs font-semibold text-slate-300 mb-1.5">
                    Interviewer Persona
                  </label>
                  <select
                    id="persona-select"
                    value={persona}
                    onChange={(e) => setPersona(e.target.value)}
                    className="glass-input w-full h-11 rounded-xl px-3 text-sm text-white"
                  >
                    {PERSONAS.map((p) => (
                      <option key={p} value={p} className="bg-slate-900">
                        {p}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid sm:grid-cols-3 gap-4">
                <div>
                  <label htmlFor="degree-select" className="block text-xs font-semibold text-slate-300 mb-1.5">
                    Degree
                  </label>
                  <select
                    id="degree-select"
                    value={degree}
                    onChange={(e) => setDegree(e.target.value)}
                    className="glass-input w-full h-11 rounded-xl px-3 text-sm text-white"
                  >
                    {DEGREES.map((d) => (
                      <option key={d} value={d} className="bg-slate-900">
                        {d}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label htmlFor="branch-select" className="block text-xs font-semibold text-slate-300 mb-1.5">
                    Branch
                  </label>
                  <select
                    id="branch-select"
                    value={branch}
                    onChange={(e) => setBranch(e.target.value)}
                    className="glass-input w-full h-11 rounded-xl px-3 text-sm text-white"
                  >
                    {BRANCHES.map((b) => (
                      <option key={b} value={b} className="bg-slate-900">
                        {b}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label htmlFor="category-select" className="block text-xs font-semibold text-slate-300 mb-1.5">
                    Question Category
                  </label>
                  <select
                    id="category-select"
                    value={category}
                    onChange={(e) => setCategory(e.target.value)}
                    className="glass-input w-full h-11 rounded-xl px-3 text-sm text-white"
                  >
                    {CATEGORIES.map((c) => (
                      <option key={c} value={c} className="bg-slate-900">
                        {c === "all" ? "All Categories" : c}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {healthChecked && !hasServerKey && (
                <div
                  role="alert"
                  className="flex items-start gap-2.5 text-xs text-amber-200 bg-amber-500/10 border border-amber-400/25 px-3.5 py-3 rounded-2xl"
                >
                  <AlertCircle className="h-4 w-4 shrink-0 mt-0.5 text-amber-300" />
                  <span>
                    Server AI key is not configured yet. Please ensure <code className="font-mono text-amber-100">GEMINI_API_KEY</code> is set in the backend <code className="font-mono text-amber-100">.env</code> file.
                  </span>
                </div>
              )}

              {errorMsg && (
                <div
                  role="alert"
                  className="flex items-start gap-2.5 text-xs text-rose-200 bg-rose-500/15 border border-rose-400/30 px-3.5 py-3 rounded-2xl"
                >
                  <AlertCircle className="h-4 w-4 shrink-0 mt-0.5 text-rose-300" />
                  <span>{errorMsg}</span>
                </div>
              )}

              <button
                type="button"
                onClick={startInterview}
                disabled={loadingQs}
                className="w-full h-12 rounded-2xl bg-gradient-to-r from-sky-500 via-blue-600 to-indigo-600 hover:from-sky-400 hover:via-blue-500 hover:to-indigo-500 border border-white/20 font-semibold text-sm text-white flex items-center justify-center gap-2 shadow-[0_12px_32px_rgba(56,189,248,0.28)] transition active:scale-[0.99] disabled:opacity-50"
              >
                <Play className="h-4 w-4 fill-current" />
                <span>Start Voice Interview ({questions.length} Questions)</span>
              </button>
            </div>
          </div>

          {/* Admin-created Question Bank Preview */}
          <div className="lg:col-span-5 glass-panel rounded-3xl p-5 sm:p-6 flex flex-col">
            <div className="flex items-center justify-between mb-4">
              <div>
                <h2 className="font-bold text-base text-white">Question Queue</h2>
                <p className="text-xs text-slate-400">Synced from BeRabbit Portal</p>
              </div>
              <span className="text-xs px-2.5 py-1 rounded-full glass-card text-sky-300 font-semibold">
                {questions.length} ready
              </span>
            </div>

            {loadingQs ? (
              <div className="flex-1 flex items-center justify-center py-12 text-slate-400 text-sm gap-2">
                <Loader2 className="h-4 w-4 animate-spin text-sky-400" /> Loading questions…
              </div>
            ) : (
              <div className="space-y-2.5 overflow-y-auto max-h-[420px] pr-1 glass-scroll">
                {questions.map((q, idx) => (
                  <div
                    key={q._id}
                    className="p-3.5 rounded-2xl glass-card space-y-1.5 hover:border-white/20 transition"
                  >
                    <div className="flex flex-wrap items-center gap-2 text-[11px]">
                      <span className="font-bold text-sky-300">Q{idx + 1}</span>
                      <span className="px-2 py-0.5 rounded-md bg-white/5 border border-white/10 text-slate-200">
                        {q.category}
                      </span>
                      <span className="px-2 py-0.5 rounded-md bg-white/5 border border-white/10 text-slate-400 capitalize">
                        {q.difficulty}
                      </span>
                    </div>
                    <p className="text-xs text-slate-200 leading-relaxed">{q.question}</p>
                  </div>
                ))}
              </div>
            )}
          </div>
        </main>
      )}

      {/* ── STAGE 2: LIVE INTERVIEW ROOM ────────────────────────────────────── */}
      {stage === "interview" && (
        <main className="max-w-7xl mx-auto w-full px-4 sm:px-6 py-5 sm:py-6 flex-1 grid lg:grid-cols-12 gap-5 lg:gap-6">
          {/* Left: AI Avatar Orb & Controls */}
          <div className="lg:col-span-5 flex flex-col gap-4">
            <div className="glass-panel rounded-3xl p-6 flex flex-col items-center text-center relative overflow-hidden">
              {/* Subtle internal top glow */}
              <div
                className={`absolute inset-x-0 -top-24 h-48 rounded-full blur-3xl pointer-events-none transition-opacity duration-500 ${
                  isSpeaking
                    ? "bg-sky-400/25 opacity-100"
                    : isListening
                    ? "bg-emerald-400/20 opacity-100"
                    : thinking
                    ? "bg-indigo-400/20 opacity-100"
                    : "bg-blue-500/10 opacity-60"
                }`}
                aria-hidden="true"
              />

              {/* AI Orb */}
              <div className="relative my-5">
                {isSpeaking && (
                  <>
                    <div className="absolute -inset-3 rounded-full bg-sky-400/25 animate-pulse-ring" />
                    <div
                      className="absolute -inset-6 rounded-full border border-sky-400/25 animate-pulse-ring"
                      style={{ animationDelay: "0.4s" }}
                    />
                  </>
                )}
                {isListening && (
                  <div className="absolute -inset-3 rounded-full bg-emerald-400/25 animate-pulse-ring" />
                )}
                {thinking && (
                  <div className="absolute -inset-2 rounded-full border-2 border-transparent border-t-sky-400 border-r-indigo-400 animate-spin" />
                )}

                <div
                  className={`h-28 w-28 rounded-full flex items-center justify-center relative z-10 transition-all duration-300 border border-white/25 shadow-2xl ${
                    isSpeaking
                      ? "bg-gradient-to-br from-sky-400 via-blue-500 to-indigo-600 ring-4 ring-sky-400/40 shadow-[0_0_45px_rgba(56,189,248,0.45)]"
                      : isListening
                      ? "bg-gradient-to-br from-emerald-500 via-teal-600 to-cyan-700 ring-4 ring-emerald-400/35 shadow-[0_0_40px_rgba(16,185,129,0.35)]"
                      : thinking
                      ? "bg-gradient-to-br from-indigo-500 via-purple-600 to-blue-700 ring-2 ring-indigo-300/30"
                      : "bg-gradient-to-br from-blue-600/90 to-indigo-700/90"
                  }`}
                >
                  {thinking ? (
                    <Loader2 className="h-11 w-11 text-white animate-spin" />
                  ) : isListening ? (
                    <Mic className="h-11 w-11 text-white" />
                  ) : (
                    <Bot className="h-12 w-12 text-white" />
                  )}
                </div>
              </div>

              <h2 className="font-bold text-lg text-white">{persona}</h2>

              {/* Accessible Live Status Pill */}
              <div
                aria-live="polite"
                className={`mt-1.5 inline-flex items-center gap-2 px-3 py-1 rounded-full text-xs font-medium border transition-colors ${
                  isSpeaking
                    ? "bg-sky-400/15 border-sky-400/30 text-sky-200"
                    : isListening
                    ? "bg-emerald-400/15 border-emerald-400/30 text-emerald-200"
                    : thinking
                    ? "bg-indigo-400/15 border-indigo-400/30 text-indigo-200"
                    : "bg-white/5 border-white/10 text-slate-300"
                }`}
              >
                {isSpeaking && (
                  <span className="inline-flex items-center gap-0.5 h-3" aria-hidden="true">
                    <span className="w-0.5 h-3 bg-sky-300 rounded-full animate-voice-bar" />
                    <span
                      className="w-0.5 h-3 bg-sky-300 rounded-full animate-voice-bar"
                      style={{ animationDelay: "0.2s" }}
                    />
                    <span
                      className="w-0.5 h-3 bg-sky-300 rounded-full animate-voice-bar"
                      style={{ animationDelay: "0.4s" }}
                    />
                  </span>
                )}
                <span>{aiStatusLabel}</span>
              </div>

              {/* Progress */}
              <div className="w-full mt-6 space-y-2">
                <div className="flex justify-between text-xs text-slate-300">
                  <span>
                    Question {currentIdx + 1} of {questions.length}
                  </span>
                  <span className="font-mono text-sky-300">
                    {Math.round(((currentIdx + 1) / Math.max(questions.length, 1)) * 100)}%
                  </span>
                </div>
                <div className="h-2 rounded-full bg-white/10 overflow-hidden p-0.5">
                  <div
                    className="h-full rounded-full bg-gradient-to-r from-sky-400 to-indigo-500 transition-all duration-300"
                    style={{ width: `${((currentIdx + 1) / Math.max(questions.length, 1)) * 100}%` }}
                  />
                </div>
              </div>

              {/* Voice Controls */}
              <div className="flex flex-wrap items-center justify-center gap-2 mt-6">
                <button
                  type="button"
                  onClick={() => {
                    if (!isMuted) cancelSpeech();
                    setIsMuted((m) => !m);
                  }}
                  aria-label={isMuted ? "Unmute AI voice" : "Mute AI voice"}
                  className="glass-btn inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-medium text-slate-100"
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
                    onClick={cancelSpeech}
                    aria-label="Stop AI speaking"
                    className="glass-btn inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-medium text-rose-300 border-rose-400/25"
                  >
                    <Square className="h-3 w-3 fill-current" /> Stop
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => {
                      const lastAi = [...transcript].reverse().find((t) => t.role === "assistant");
                      if (lastAi) handleReplayMessage(lastAi);
                    }}
                    disabled={!transcript.some((t) => t.role === "assistant")}
                    aria-label="Repeat last AI response"
                    className="glass-btn inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-medium text-slate-100 disabled:opacity-40"
                  >
                    <RotateCcw className="h-3.5 w-3.5" /> Repeat
                  </button>
                )}

                <button
                  type="button"
                  onClick={handleSkipQuestion}
                  disabled={currentIdx + 1 >= questions.length || thinking}
                  aria-label="Skip to next question"
                  className="glass-btn inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-medium text-slate-100 disabled:opacity-40"
                >
                  <SkipForward className="h-3.5 w-3.5" /> Next Q
                </button>

                <button
                  type="button"
                  onClick={() => setSpeechRate((r) => (r === 1.0 ? 1.15 : r === 1.15 ? 0.9 : 1.0))}
                  aria-label={`Change speech speed, current ${speechRate}x`}
                  className="glass-btn inline-flex items-center gap-1 px-3 py-2 rounded-xl text-xs font-medium text-slate-100"
                >
                  <SlidersHorizontal className="h-3.5 w-3.5 text-sky-300" /> {speechRate}x
                </button>
              </div>
            </div>

            {/* Active Question Reference Card */}
            {currentQ && (
              <div className="glass-panel rounded-3xl p-5 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-sky-300 uppercase tracking-wider">
                    Current Topic · {currentQ.category}
                  </span>
                  <button
                    type="button"
                    onClick={() => setShowHint((h) => !h)}
                    className="inline-flex items-center gap-1 text-xs text-amber-300 hover:text-amber-200 transition"
                  >
                    <Lightbulb className="h-3.5 w-3.5" /> {showHint ? "Hide Hint" : "Show Key Points"}
                  </button>
                </div>
                <p className="text-sm text-slate-100 font-medium leading-relaxed">{currentQ.question}</p>
                {showHint && currentQ.expectedKeyPoints?.length > 0 && (
                  <div className="p-3 rounded-2xl bg-amber-500/10 border border-amber-400/20 text-xs text-amber-200">
                    Key points to cover: {currentQ.expectedKeyPoints.join(" · ")}
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Right: Live Karaoke Transcript & Mic/Text Input */}
          <div className="lg:col-span-7 glass-panel rounded-3xl flex flex-col min-h-[460px] lg:h-[calc(100vh-8rem)] overflow-hidden">
            <div className="px-5 py-3.5 border-b border-white/10 flex items-center justify-between bg-white/[0.02]">
              <div className="flex items-center gap-2 text-sm font-semibold text-white">
                <FileText className="h-4 w-4 text-sky-400" />
                <span>Live Transcript</span>
                {isSpeaking && (
                  <span className="text-[11px] font-normal text-sky-300/90 hidden sm:inline">
                    · Real-time voice sync
                  </span>
                )}
              </div>
              <button
                type="button"
                onClick={downloadTranscriptReport}
                className="glass-btn inline-flex items-center gap-1.5 text-xs text-slate-200 px-3 py-1.5 rounded-xl"
              >
                <Download className="h-3.5 w-3.5" /> Export
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-4 glass-scroll">
              {transcript.map((item) => {
                const isSpeakingThis = isSpeaking && activeMessageId === item.id;
                return (
                  <TranscriptBubble
                    key={item.id}
                    entry={item}
                    candidateName={candidateName}
                    isSpeakingThis={isSpeakingThis}
                    activeWordIndex={isSpeakingThis ? activeWordIndex : -1}
                    hasWordBoundaries={isSpeakingThis ? hasWordBoundaries : false}
                    onReplay={handleReplayMessage}
                  />
                );
              })}

              {interimText && (
                <div className="flex flex-col items-end opacity-80">
                  <div className="max-w-[85%] rounded-2xl px-4 py-2.5 text-sm bg-sky-500/25 border border-sky-400/30 text-sky-100 italic">
                    {interimText}…
                  </div>
                </div>
              )}

              {thinking && (
                <div className="flex items-center gap-2 text-xs text-sky-300 px-1">
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  <span>Interviewer is formulating a response…</span>
                </div>
              )}
              <div ref={transcriptEndRef} />
            </div>

            {errorMsg && (
              <div
                role="alert"
                className="mx-4 sm:mx-5 mb-2 text-xs text-rose-200 bg-rose-500/15 border border-rose-400/30 px-3.5 py-2.5 rounded-xl flex items-center gap-2"
              >
                <AlertCircle className="h-4 w-4 shrink-0 text-rose-300" />
                <span>{errorMsg}</span>
              </div>
            )}

            <div className="p-3.5 sm:p-4 border-t border-white/10 bg-white/[0.02] flex items-end gap-2.5">
              <button
                type="button"
                onClick={toggleMic}
                aria-label={isListening ? "Stop microphone" : "Speak answer with microphone"}
                title={isListening ? "Stop microphone" : "Speak answer"}
                className={`h-11 w-11 rounded-xl flex items-center justify-center shrink-0 transition border ${
                  isListening
                    ? "bg-rose-500/90 border-rose-300/40 text-white animate-pulse shadow-[0_0_24px_rgba(244,63,94,0.45)]"
                    : "glass-btn text-slate-200"
                }`}
              >
                {isListening ? <MicOff className="h-5 w-5" /> : <Mic className="h-5 w-5" />}
              </button>
              <textarea
                rows={2}
                value={inputText}
                onChange={(e) => setInputText(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && !e.shiftKey) {
                    e.preventDefault();
                    handleSendAnswer();
                  }
                }}
                aria-label="Your interview answer"
                placeholder="Speak using the mic or type your answer… (Enter to send)"
                className="glass-input flex-1 rounded-xl px-3.5 py-2.5 text-sm text-white resize-none"
              />
              <button
                type="button"
                disabled={!inputText.trim() || thinking}
                onClick={handleSendAnswer}
                className="h-11 px-4 rounded-xl bg-gradient-to-r from-sky-500 to-indigo-600 hover:from-sky-400 hover:to-indigo-500 border border-white/20 text-white font-semibold text-sm flex items-center gap-1.5 shrink-0 shadow-[0_6px_20px_rgba(56,189,248,0.28)] transition active:scale-[0.98] disabled:opacity-40"
              >
                <Send className="h-4 w-4" />
                <span className="hidden sm:inline">Send</span>
              </button>
            </div>
          </div>
        </main>
      )}

      {/* ── STAGE 3: EVALUATION SCORECARD ───────────────────────────────────── */}
      {stage === "report" && (
        <main className="max-w-5xl mx-auto w-full px-4 sm:px-6 py-8 sm:py-10 space-y-6">
          {evaluating ? (
            <div className="glass-panel rounded-3xl p-12 sm:p-16 text-center space-y-3">
              <Loader2 className="h-10 w-10 animate-spin text-sky-400 mx-auto" />
              <h2 className="text-xl font-bold text-white">Evaluating Your Interview…</h2>
              <p className="text-sm text-slate-400">
                Reviewing your full transcript and scoring each response across key dimensions.
              </p>
            </div>
          ) : report ? (
            <>
              <div className="glass-panel rounded-3xl p-6 sm:p-8 flex flex-col sm:flex-row sm:items-center justify-between gap-6">
                <div className="space-y-2.5">
                  <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-300 bg-emerald-500/15 border border-emerald-400/25 px-3 py-1 rounded-full">
                    <Award className="h-3.5 w-3.5" /> {report.recommendation}
                  </div>
                  <h1 className="text-2xl sm:text-3xl font-bold text-white">
                    {candidateName} · Interview Scorecard
                  </h1>
                  <p className="text-sm text-slate-300 max-w-2xl leading-relaxed">{report.summary}</p>
                </div>
                <div className="shrink-0 text-center glass-card rounded-2xl px-7 py-5 border-sky-400/25">
                  <div className="text-xs text-slate-400 font-medium">Overall Score</div>
                  <div className="text-4xl font-extrabold bg-gradient-to-b from-sky-300 to-blue-500 bg-clip-text text-transparent mt-1">
                    {report.overallScore}
                  </div>
                  <div className="text-xs text-slate-500 mt-0.5">out of 100</div>
                </div>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
                {Object.entries(report.dimensions || {}).map(([k, v]) => (
                  <div key={k} className="glass-panel rounded-2xl p-4 space-y-2">
                    <div className="text-xs text-slate-400 capitalize">
                      {k.replace(/([A-Z])/g, " $1")}
                    </div>
                    <div className="text-2xl font-bold text-white">{v}%</div>
                    <div className="h-1.5 rounded-full bg-white/10 overflow-hidden">
                      <div
                        className="h-full rounded-full bg-gradient-to-r from-sky-400 to-indigo-500"
                        style={{ width: `${Math.min(100, Math.max(0, Number(v) || 0))}%` }}
                      />
                    </div>
                  </div>
                ))}
              </div>

              <div className="grid md:grid-cols-2 gap-6">
                <div className="glass-panel rounded-3xl p-6 space-y-3">
                  <h3 className="font-bold text-emerald-300">Strengths</h3>
                  <ul className="space-y-2.5 text-sm text-slate-200">
                    {(report.strengths || []).map((s, i) => (
                      <li key={i} className="flex items-start gap-2.5">
                        <CheckCircle2 className="h-4 w-4 text-emerald-400 shrink-0 mt-0.5" />
                        <span>{s}</span>
                      </li>
                    ))}
                  </ul>
                </div>
                <div className="glass-panel rounded-3xl p-6 space-y-3">
                  <h3 className="font-bold text-amber-300">Areas to Improve</h3>
                  <ul className="space-y-2.5 text-sm text-slate-200">
                    {(report.improvements || []).map((s, i) => (
                      <li key={i} className="flex items-start gap-2.5">
                        <Lightbulb className="h-4 w-4 text-amber-400 shrink-0 mt-0.5" />
                        <span>{s}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              </div>

              {(report.questionFeedback?.length ?? 0) > 0 && (
                <div className="glass-panel rounded-3xl p-6 space-y-4">
                  <h3 className="font-bold text-white">Question-by-Question Breakdown</h3>
                  <div className="space-y-3">
                    {report.questionFeedback.map((qf, i) => (
                      <div key={i} className="p-4 rounded-2xl glass-card space-y-1.5">
                        <div className="flex items-center justify-between gap-3">
                          <span className="text-sm font-semibold text-slate-100">{qf.question}</span>
                          <span className="text-xs font-bold px-2.5 py-1 rounded-full bg-sky-500/15 border border-sky-400/25 text-sky-300 shrink-0">
                            {qf.score}/10
                          </span>
                        </div>
                        <p className="text-xs text-slate-400 leading-relaxed">{qf.feedback}</p>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              <div className="flex justify-end">
                <button
                  type="button"
                  onClick={downloadTranscriptReport}
                  className="inline-flex items-center gap-2 px-5 py-2.5 rounded-2xl bg-gradient-to-r from-sky-500 to-indigo-600 hover:from-sky-400 hover:to-indigo-500 border border-white/20 text-sm font-semibold text-white shadow-[0_8px_24px_rgba(56,189,248,0.28)] transition active:scale-[0.98]"
                >
                  <Download className="h-4 w-4" /> Download Full Report &amp; Transcript
                </button>
              </div>
            </>
          ) : (
            <div className="glass-panel rounded-3xl p-8 text-center space-y-4">
              <p className="text-sm text-rose-300">{errorMsg || "Could not generate report."}</p>
              <button
                type="button"
                onClick={downloadTranscriptReport}
                className="glass-btn px-4 py-2 rounded-xl text-xs font-semibold text-slate-100"
              >
                Download Raw Transcript
              </button>
            </div>
          )}
        </main>
      )}
    </div>
  );
}
