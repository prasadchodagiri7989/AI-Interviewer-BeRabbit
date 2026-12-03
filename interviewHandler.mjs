import dotenv from "dotenv";
dotenv.config();

const DEFAULT_MODEL = process.env.GEMINI_MODEL || "gemini-2.5-flash";
const FALLBACK_MODELS = ["gemini-2.5-flash", "gemini-2.0-flash", "gemini-1.5-flash"];

function sanitizeErrorMessage(msg) {
  if (!msg || typeof msg !== "string") return "AI service request failed.";
  return msg
    .replace(/key=[^&\s]+/gi, "key=[REDACTED]")
    .replace(/AIza[0-9A-Za-z_-]{20,}/g, "[REDACTED_API_KEY]");
}

export async function callGemini({ systemPrompt, contents, jsonMode = true }) {
  const key = process.env.GEMINI_API_KEY?.trim();
  if (!key) {
    const err = new Error(
      "AI API key is not configured on the server. Please set GEMINI_API_KEY in the server .env file."
    );
    err.statusCode = 503;
    throw err;
  }

  const modelsToTry = [DEFAULT_MODEL, ...FALLBACK_MODELS.filter((m) => m !== DEFAULT_MODEL)];
  let lastError = null;

  for (const model of modelsToTry) {
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(key)}`;
    const body = {
      systemInstruction: { parts: [{ text: systemPrompt }] },
      contents,
      generationConfig: {
        temperature: 0.65,
        ...(jsonMode ? { responseMimeType: "application/json" } : {}),
      },
    };

    const resp = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });

    const data = await resp.json();
    if (!resp.ok) {
      const errMsg = sanitizeErrorMessage(data?.error?.message || `Gemini API error (${resp.status})`);
      lastError = new Error(errMsg);
      if (resp.status === 404) continue; // try next model
      throw lastError;
    }

    const text = data?.candidates?.[0]?.content?.parts?.[0]?.text || "";
    if (!jsonMode) return text;
    try {
      return JSON.parse(text);
    } catch {
      return { reply: text, moveToNext: false };
    }
  }

  throw lastError || new Error("Gemini API call failed.");
}

export async function handleHealth() {
  return {
    ok: true,
    hasServerKey: Boolean(process.env.GEMINI_API_KEY?.trim()),
    model: DEFAULT_MODEL,
  };
}

export async function handleChat(body) {
  const {
    candidateName = "Candidate",
    degree = "B.Tech",
    branch = "Computer Science",
    persona = "Friendly Mentor",
    questions = [],
    currentIndex = 0,
    history = [],
    userMessage = "",
  } = body || {};

  const currentQ = questions[currentIndex];
  const nextQ = questions[currentIndex + 1];

  const systemPrompt = `You are BeRabbit AI Interviewer, a ${persona} conducting a live voice-enabled placement interview for ${candidateName} (${degree}, ${branch}).
Keep every spoken response natural, warm, concise (2-4 sentences max), and free of markdown/bullet symbols because it will be read aloud via Text-to-Speech.

Current Admin Question (#${currentIndex + 1} of ${questions.length}):
"${currentQ?.question || "Tell me about yourself and your technical strengths."}"
Category: ${currentQ?.category || "Technical"} | Difficulty: ${currentQ?.difficulty || "intermediate"}
Expected Key Points: ${(currentQ?.expectedKeyPoints || []).join(", ") || "Clarity, depth, examples"}
Follow-up Hint: ${currentQ?.followUpHint || "Ask one practical follow-up if the answer is too brief."}

Next Question in queue: ${nextQ ? `"${nextQ.question}"` : "NONE (this is the final question)"}

Instructions:
1. If history is empty, greet ${candidateName} briefly and ask Question #1 clearly.
2. If the candidate just answered:
   - Give 1 sentence of constructive, specific acknowledgment.
   - If their answer was very brief or missed key points AND you haven't asked a follow-up on this question yet, ask ONE focused follow-up and set "moveToNext": false.
   - Otherwise, if there is a Next Question, smoothly transition and ask the Next Question aloud, and set "moveToNext": true.
   - If there is NO Next Question and the current question is sufficiently answered, thank them warmly, summarize that the interview is wrapping up, and set "moveToNext": true.

Return strict JSON:
{
  "reply": "Your spoken response here",
  "moveToNext": boolean,
  "feedbackNote": "Short 1-line internal evaluation note on their last answer"
}`;

  const contents = [
    ...history.map((h) => ({
      role: h.role === "assistant" ? "model" : "user",
      parts: [{ text: h.text }],
    })),
    ...(userMessage
      ? [{ role: "user", parts: [{ text: userMessage }] }]
      : [{ role: "user", parts: [{ text: "Start the interview now." }] }]),
  ];

  return callGemini({ systemPrompt, contents, jsonMode: true });
}

export async function handleEvaluate(body) {
  const {
    candidateName = "Candidate",
    degree = "B.Tech",
    branch = "Computer Science",
    history = [],
    questions = [],
  } = body || {};

  const systemPrompt = `You are a senior technical hiring panelist evaluating a completed placement interview for ${candidateName} (${degree}, ${branch}).
Analyze the full transcript against the interview questions and return a strict JSON evaluation report:
{
  "overallScore": number (0-100),
  "recommendation": "Strong Hire" | "Hire" | "Borderline" | "Needs Practice",
  "summary": "2-3 sentence executive summary",
  "dimensions": {
    "technical": number (0-100),
    "communication": number (0-100),
    "problemSolving": number (0-100),
    "confidence": number (0-100)
  },
  "strengths": ["string", "string", "string"],
  "improvements": ["string", "string", "string"],
  "questionFeedback": [
    { "question": "string", "score": number (0-10), "feedback": "string" }
  ]
}`;

  const transcriptText = history
    .map((m) => `${m.role === "assistant" ? "Interviewer" : candidateName}: ${m.text}`)
    .join("\n");

  const promptText = `Interview Questions:\n${questions.map((q, i) => `${i + 1}. ${q.question}`).join("\n")}\n\nTranscript:\n${transcriptText}`;

  return callGemini({
    systemPrompt,
    contents: [{ role: "user", parts: [{ text: promptText }] }],
    jsonMode: true,
  });
}
