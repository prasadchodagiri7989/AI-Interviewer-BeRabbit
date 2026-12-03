export interface InterviewQuestion {
  _id: string;
  question: string;
  category: string;
  difficulty: string;
  branch: string;
  degree: string;
  expectedKeyPoints: string[];
  followUpHint?: string;
}

export interface TranscriptEntry {
  id: string;
  role: "assistant" | "user";
  text: string;
  timestamp: string;
  questionIndex?: number;
  note?: string;
}

export interface EvaluationReport {
  overallScore: number;
  recommendation: string;
  summary: string;
  dimensions: {
    technical: number;
    communication: number;
    problemSolving: number;
    confidence: number;
  };
  strengths: string[];
  improvements: string[];
  questionFeedback: Array<{
    question: string;
    score: number;
    feedback: string;
  }>;
}
