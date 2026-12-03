import express from "express";
import cors from "cors";
import dotenv from "dotenv";
import { handleHealth, handleChat, handleEvaluate } from "./interviewHandler.mjs";

dotenv.config();

const app = express();
const PORT = process.env.PORT || 5005;

app.use(cors());
app.use(express.json({ limit: "2mb" }));

app.get("/api/interview/health", async (_req, res) => {
  res.json(await handleHealth());
});

app.post("/api/interview/chat", async (req, res) => {
  try {
    const data = await handleChat(req.body);
    res.json({ success: true, data });
  } catch (err) {
    res.status(err?.statusCode || 500).json({ success: false, message: err?.message || "Server error" });
  }
});

app.post("/api/interview/evaluate", async (req, res) => {
  try {
    const data = await handleEvaluate(req.body);
    res.json({ success: true, data });
  } catch (err) {
    res.status(err?.statusCode || 500).json({ success: false, message: err?.message || "Server error" });
  }
});

app.listen(PORT, () => {
  console.log(`BeRabbit AI Interviewer server running on http://localhost:${PORT}`);
});
