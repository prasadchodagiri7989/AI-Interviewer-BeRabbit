import { defineConfig, type Plugin } from "vite";
import react from "@vitejs/plugin-react";
import { handleHealth, handleChat, handleEvaluate } from "./interviewHandler.mjs";

function aiInterviewerApiPlugin(): Plugin {
  return {
    name: "ai-interviewer-api",
    configureServer(server) {
      server.middlewares.use(async (req, res, next) => {
        const url = req.url?.split("?")[0];
        if (!url || !url.startsWith("/api/interview")) return next();

        res.setHeader("Content-Type", "application/json");

        if (req.method === "GET" && url === "/api/interview/health") {
          const data = await handleHealth();
          res.end(JSON.stringify(data));
          return;
        }

        if (req.method === "POST" && (url === "/api/interview/chat" || url === "/api/interview/evaluate")) {
          const chunks: Buffer[] = [];
          req.on("data", (c) => chunks.push(c));
          req.on("end", async () => {
            try {
              const raw = Buffer.concat(chunks).toString("utf8");
              const body = raw ? JSON.parse(raw) : {};
              const data =
                url === "/api/interview/chat"
                  ? await handleChat(body)
                  : await handleEvaluate(body);
              res.statusCode = 200;
              res.end(JSON.stringify({ success: true, data }));
            } catch (err: any) {
              res.statusCode = err?.statusCode || 500;
              res.end(JSON.stringify({ success: false, message: err?.message || "Server error" }));
            }
          });
          return;
        }

        next();
      });
    },
  };
}

export default defineConfig({
  server: {
    host: "::",
    port: 8083,
    proxy: {
      "/api": {
        target: "http://localhost:5000",
        changeOrigin: true,
      },
    },
  },
  plugins: [react(), aiInterviewerApiPlugin()],
});
