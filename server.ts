import express from "express";
import * as dotenv from "dotenv";
dotenv.config();
import path from "path";
import { fileURLToPath } from "url";
import helmet from "helmet";
import { rateLimit } from "express-rate-limit";
import { spawn, type ChildProcess } from "child_process";
import { createProxyMiddleware } from "http-proxy-middleware";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// --- Configuration ---
const PORT = parseInt(process.env.PORT || "3000", 10);
const IS_PROD = process.env.NODE_ENV === "production";

// --- Spawn Python FastAPI Backend ---
let pyProcess: ChildProcess | null = null;
let shuttingDown = false;

function startPythonBackend() {
  console.log("[Server] Starting Python FastAPI Backend on port 8000...");

  const pythonCmd = process.platform === "win32" ? "python" : "python3";

  pyProcess = spawn(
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

  pyProcess.stdout?.on("data", (data) => {
    console.log(`[FastAPI] ${data.toString().trim()}`);
  });

  pyProcess.stderr?.on("data", (data) => {
    console.error(`[FastAPI Error] ${data.toString().trim()}`);
  });

  pyProcess.on("close", (code) => {
    console.log(`[FastAPI] Process exited with code ${code}`);
    pyProcess = null;
    // If the backend died unexpectedly (we weren't shutting down), exit so
    // the orchestrator (docker / systemd / nodemon) can restart us.
    if (!shuttingDown) {
      console.error("[Server] FastAPI exited unexpectedly — bringing down Node too");
      process.exit(1);
    }
  });
}

/**
 * Graceful shutdown: kill the Python child, then exit Node.
 *
 * FIX: the previous code only ran `pyProcess.kill()` inside a `process.on('exit')`
 * handler, which doesn't fire for SIGINT/SIGTERM unless explicitly handled.
 * Result: orphaned uvicorn process every Ctrl-C.
 */
function shutdown(signal: NodeJS.Signals | "exit") {
  if (shuttingDown) return;
  shuttingDown = true;
  console.log(`[Server] Received ${signal}, shutting down…`);

  if (pyProcess && pyProcess.exitCode === null) {
    pyProcess.kill("SIGTERM");
    // Force-kill if uvicorn doesn't stop within 5s.
    setTimeout(() => {
      if (pyProcess && pyProcess.exitCode === null) {
        console.warn("[Server] FastAPI didn't exit in 5s, sending SIGKILL");
        pyProcess.kill("SIGKILL");
      }
    }, 5000).unref();
  }

  // Give in-flight HTTP requests up to 10s to finish, then hard-exit.
  setTimeout(() => process.exit(0), 10_000).unref();
}

(["SIGINT", "SIGTERM", "SIGHUP"] as const).forEach((sig) => {
  process.on(sig, () => shutdown(sig));
});
process.on("exit", () => shutdown("exit"));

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
                "blob:", // canvas.toDataURL → blob: for compressed previews
                "https://picsum.photos",
                "https://images.openbeautyfacts.org",
                "https://static.openbeautyfacts.org",
              ],
              // The Express server proxies /api to the Python backend, so 'self'
              // is sufficient. API_TARGET_URL is added only when the backend
              // lives on a different origin (e.g. when SPAWN_PYTHON_BACKEND=false
              // and the SPA hits the Cloud Run URL directly).
              "connect-src": [
                "'self'",
                ...(process.env.API_TARGET_URL ? [process.env.API_TARGET_URL] : []),
              ],
              "script-src": ["'self'"],
              // Tailwind v4 emits a static CSS bundle but Radix UI components
              // inject style attributes at runtime → 'unsafe-inline' for styles
              // is unavoidable without nonces.
              "style-src": ["'self'", "'unsafe-inline'", "https://fonts.googleapis.com"],
              "font-src": ["'self'", "data:", "https://fonts.gstatic.com"],
              "worker-src": ["'self'", "blob:"],
              "manifest-src": ["'self'"],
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
      // Google Fonts CSS lives on fonts.googleapis.com but @font-face URLs
      // resolve to fonts.gstatic.com — COEP=require-corp would block them.
      crossOriginEmbedderPolicy: false,
      // The service worker fetches our own assets only; same-origin is fine.
      crossOriginResourcePolicy: { policy: "same-site" },
      referrerPolicy: { policy: "strict-origin-when-cross-origin" },
    }),
  );

  // Tight Permissions-Policy — disable APIs we don't use to shrink attack
  // surface (especially around payment / FLoC / sensors).
  app.use((_req, res, next) => {
    res.setHeader(
      "Permissions-Policy",
      [
        "accelerometer=()",
        "autoplay=(self)",
        "camera=(self)", // Photo scanner needs camera
        "geolocation=()",
        "gyroscope=()",
        "magnetometer=()",
        "microphone=()",
        "payment=()",
        "usb=()",
        "interest-cohort=()", // Opt out of FLoC
      ].join(", "),
    );
    next();
  });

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

  // 4. Body Parsing — only for non-proxied routes (proxy handles its own body
  // parsing). 100 KB is plenty for any JSON the Node-side static SPA needs;
  // photo uploads go through the proxy as raw multipart streams.
  app.use(express.json({ limit: "100kb" }));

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
