import express from "express";
import * as dotenv from "dotenv";
dotenv.config();
import path from "path";
import { fileURLToPath } from "url";
import helmet from "helmet";
import { rateLimit } from "express-rate-limit";
import { spawn } from "child_process";
import { createProxyMiddleware } from "http-proxy-middleware";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// --- Configuration ---
const PORT = parseInt(process.env.PORT || "3000", 10);
const IS_PROD = process.env.NODE_ENV === "production";

// --- Spawn Python FastAPI Backend ---
function startPythonBackend() {
  console.log("[Server] Starting Python FastAPI Backend on port 8000...");

  const pythonCmd = process.platform === "win32" ? "python" : "python3";

  const pyProcess = spawn(
    pythonCmd,
    [
      "-m",
      "uvicorn",
      "backend.main:app",
      "--host",
      "127.0.0.1",
      "--port",
      "8000",
    ],
    { stdio: "pipe", env: process.env },
  );

  pyProcess.stdout.on("data", (data) => {
    console.log(`[FastAPI] ${data.toString().trim()}`);
  });

  pyProcess.stderr.on("data", (data) => {
    console.error(`[FastAPI Error] ${data.toString().trim()}`);
  });

  pyProcess.on("close", (code) => {
    console.log(`[FastAPI] Process exited with code ${code}`);
  });

  process.on("exit", () => {
    pyProcess.kill();
  });
}

// --- Server Setup ---
async function startServer() {
  if (process.env.SPAWN_PYTHON_BACKEND !== "false") {
    startPythonBackend();
  } else {
    console.log(
      "[Server] Python Backend spawning is disabled (SPAWN_PYTHON_BACKEND=false). Assuming it's running externally.",
    );
  }

  const app = express();

  // 0. Trust Proxy (required for accurate IP-based rate limiting behind Cloud Run / Nginx)
  app.set("trust proxy", 1);

  // 1. Security Headers (Helmet)
  app.use(
    helmet({
      contentSecurityPolicy: !IS_PROD
        ? false // Dev: CSP disabled so Vite HMR works without restrictions
        : {
            directives: {
              ...helmet.contentSecurityPolicy.getDefaultDirectives(),
              "img-src": [
                "'self'",
                "data:",
                "https://picsum.photos",
                "https://images.openbeautyfacts.org",
                "https://static.openbeautyfacts.org",
              ],
              "connect-src": [
                "'self'",
                process.env.API_TARGET_URL || "http://backend:8000",
              ],
              // FIX #15: 'unsafe-inline' removed from script-src.
              // Vite production builds output static .js bundles — no inline scripts required.
              // In dev mode CSP is entirely disabled (see above), so Vite HMR is unaffected.
              "script-src": ["'self'"],
              // 'unsafe-inline' kept for style-src: required for Tailwind's runtime class injection.
              "style-src": ["'self'", "'unsafe-inline'"],
              "font-src": ["'self'", "data:"],
              "object-src": ["'none'"],
              "base-uri": ["'self'"],
              "form-action": ["'self'"],
              "frame-ancestors": ["'none'"],
              "upgrade-insecure-requests": [],
            },
          },
      hsts: !IS_PROD
        ? false
        : {
            maxAge: 31536000,
            includeSubDomains: true,
            preload: true,
          },
    }),
  );

  // ---------------------------------------------------------------------------
  // 2. Rate Limiters — MUST be registered BEFORE the proxy middleware.
  //
  // FIX #6: Previously apiLimiter was registered AFTER createProxyMiddleware.
  // Express processes middleware in registration order: the proxy intercepted
  // every /api request and forwarded it to the backend before the limiter could
  // run, making rate limiting completely ineffective.
  //
  // Correct order: rate limiter → proxy → backend.
  // ---------------------------------------------------------------------------

  // General limiter: 60 req / 15 min per IP for all API routes
  const apiLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: 60,
    standardHeaders: "draft-7",
    legacyHeaders: false,
    message: { error: "Too many requests, please try again later." },
    // Skip health-check probes so they are never rate-limited
    skip: (req) =>
      req.path === "/health" ||
      req.path === "/health/ready" ||
      req.path === "/api/v1/health" ||
      req.path === "/api/v1/health/ready",
  });

  // Heavy limiter: 20 req / 15 min per IP for expensive AI / OCR endpoints
  const heavyLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: 20,
    standardHeaders: "draft-7",
    legacyHeaders: false,
    message: {
      error: "Too many analysis requests. Please wait before trying again.",
    },
  });

  // Apply general limiter to all /api/* routes
  app.use("/api", apiLimiter);

  // Apply strict limiter to computationally expensive routes
  // These run IN ADDITION to the general limiter (most restrictive wins)
  app.use("/api/v1/analyze/photo", heavyLimiter);
  app.use("/api/v1/analyze/text", heavyLimiter);
  // FIX: Spirit endpoint is /api/v1/spirit/chat, NOT /api/v1/analyze/spirit
  app.use("/api/v1/spirit/chat", heavyLimiter);
  app.use("/api/v1/analyze/shelf", heavyLimiter);
  app.use("/api/v1/analyze/routine", heavyLimiter);

  // ---------------------------------------------------------------------------
  // 3. Proxy to Python FastAPI — registered AFTER rate limiters so throttled
  //    requests are rejected at the Express layer, never reaching the backend.
  //
  //    Note: proxy middleware must come before express.json() — it handles
  //    multipart/form-data (photo uploads) as raw streams internally.
  // ---------------------------------------------------------------------------
  app.use(
    "/api",
    createProxyMiddleware({
      target: process.env.API_TARGET_URL || "http://127.0.0.1:8000",
      changeOrigin: true,
    }),
  );

  // 4. Body Parsing — only for non-proxied routes (proxy handles its own body parsing)
  app.use(express.json({ limit: "5mb" }));

  // 5. Static Serving / Vite Dev Server
  if (!IS_PROD) {
    const viteModule = await import("vite");
    const vite = await viteModule.createServer({
      server: {
        middlewareMode: true,
        hmr: false,
      },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), "dist");
    app.use(express.static(distPath));
    // SPA fallback: all unknown routes serve index.html (client-side routing)
    app.get("*", (_req, res) => {
      res.sendFile(path.join(distPath, "index.html"));
    });
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(
      `[Server] Running on http://localhost:${PORT} [${IS_PROD ? "PROD" : "DEV"}]`,
    );
  });
}

startServer().catch((err) => {
  console.error("[Server] Fatal Start Error:", err);
  process.exit(1);
});
