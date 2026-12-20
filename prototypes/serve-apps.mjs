#!/usr/bin/env node
/**
 * Personal Care Agency OS Multi-App Multi-Port Server
 * Serves the Desktop OS and mobile applications individually on dedicated ports:
 *   - Port 7000: Personal Care Agency OS Platform Hub (index.html)
 *   - Port 7001: Agency Desktop Cloud OS (desktop-os.html)
 *   - Port 7002: RN Field Companion Mobile App (rn-mobile.html)
 *   - Port 7003: PCW Field & Job Portal Mobile App (pcw-mobile.html)
 *   - Port 7004: Client & Family Care Portal Mobile App (client-mobile.html)
 */
import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import { spawn } from "node:child_process";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PROTOTYPES_DIR = __dirname;

const MIME_TYPES = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".mjs": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".gif": "image/gif",
  ".svg": "image/svg+xml",
  ".ico": "image/x-icon",
  ".pdf": "application/pdf",
  ".woff": "font/woff",
  ".woff2": "font/woff2",
  ".ttf": "font/ttf",
};

const APPS_CONFIG = [
  { port: 7000, defaultFile: "index.html", title: "Personal Care Agency OS Platform Hub & Unified Router" },
  { port: 7001, defaultFile: "desktop-os.html", title: "Agency Desktop Cloud OS" },
  { port: 7002, defaultFile: "rn-mobile.html", title: "RN Field Companion Mobile App" },
  { port: 7003, defaultFile: "pcw-mobile.html", title: "PCW Field & Job Portal Mobile App" },
  { port: 7004, defaultFile: "client-mobile.html", title: "Client & Family Care Portal Mobile App" },
];

/** Clean path routes supported on unified port (:7000) or any application port */
const ROUTE_MAP = {
  "/agency": "desktop-os.html",
  "/rn": "rn-mobile.html",
  "/pcw": "pcw-mobile.html",
  "/client": "client-mobile.html",
  "/mobile": "mobile-companion.html",
  "/app": "mobile-companion.html",
  "/companion": "mobile-companion.html",
  "/hub": "index.html",
  "/dark": "stitch-clinical-dark/index.html",
  "/clinical-dark": "stitch-clinical-dark/index.html",
};

/** Proxy /api/* requests to FastAPI modular backend daemon (Port 7005) */
function proxyToBackend(req, res) {
  const backendPort = process.env.NURSE_RACHEL_API_PORT || 7005;
  const options = {
    hostname: "127.0.0.1",
    port: backendPort,
    path: req.url,
    method: req.method,
    headers: {
      ...req.headers,
      host: `127.0.0.1:${backendPort}`,
    },
  };

  const proxyReq = http.request(options, (backendRes) => {
    res.writeHead(backendRes.statusCode, backendRes.headers);
    backendRes.pipe(res);
  });

  proxyReq.on("error", (err) => {
    res.writeHead(503, { "Content-Type": "application/json; charset=utf-8" });
    res.end(JSON.stringify({
      error: "Backend daemon unavailable",
      detail: err.message,
      port: backendPort,
      offline: true,
    }));
  });

  req.pipe(proxyReq);
}

/** Proxy /agent-api/* requests to the live Nurse Rachel Agent Engine stack (Port 3002) */
function proxyToAgentEngine(req, res) {
  const targetRaw = process.env.AGENT_STACK_URL || "http://127.0.0.1:3002";
  const target = new URL(targetRaw);
  const rewrittenPath = req.url.replace(/^\/agent-api/, "") || "/";
  const options = {
    hostname: target.hostname,
    port: target.port || (target.protocol === "https:" ? 443 : 80),
    path: rewrittenPath,
    method: req.method,
    timeout: 360000,
    headers: {
      ...req.headers,
      host: target.host,
    },
  };

  const proxyReq = http.request(options, (agentRes) => {
    res.writeHead(agentRes.statusCode, agentRes.headers);
    agentRes.pipe(res);
  });

  proxyReq.on("timeout", () => {
    proxyReq.destroy(new Error("Agent Engine proxy timeout after 360s"));
  });

  proxyReq.on("error", (err) => {
    if (!res.headersSent) {
      res.writeHead(503, { "Content-Type": "application/json; charset=utf-8" });
      res.end(JSON.stringify({
        error: "Agent Engine unavailable",
        detail: err.message,
        target: targetRaw,
        offline: true,
      }));
    }
  });

  req.pipe(proxyReq);
}

function createServerForApp({ port, defaultFile, title }) {
  const server = http.createServer((req, res) => {
    // Add CORS headers for inter-port communication if needed
    res.setHeader("Access-Control-Allow-Origin", "*");
    res.setHeader("Access-Control-Allow-Methods", "GET, HEAD, POST, PUT, DELETE, OPTIONS");
    res.setHeader("Access-Control-Allow-Headers", "*");

    if (req.method === "OPTIONS") {
      res.writeHead(204);
      res.end();
      return;
    }

    try {
      const parsedUrl = new URL(req.url, `http://localhost:${port}`);
      let reqPath = decodeURIComponent(parsedUrl.pathname);

      // Proxy Agent Engine requests directly to Nurse Rachel Agent stack (:3002)
      if (reqPath.startsWith("/agent-api/")) {
        proxyToAgentEngine(req, res);
        return;
      }

      // Proxy API requests directly to modular FastAPI backend daemon
      if (reqPath.startsWith("/api/")) {
        proxyToBackend(req, res);
        return;
      }

      // Check clean unified routes first (e.g. /agency -> desktop-os.html)
      const cleanPath = reqPath.replace(/\/+$/, "");
      if (cleanPath === "/nurse-rachel") {
        res.writeHead(302, { Location: "/agency?module=nurse-rachel-ai" });
        res.end();
        return;
      }
      if (ROUTE_MAP[cleanPath]) {
        reqPath = `/${ROUTE_MAP[cleanPath]}`;
      } else if (reqPath === "/" || reqPath === "") {
        reqPath = `/${defaultFile}`;
      }

      const safePath = path.normalize(reqPath).replace(/^(\.\.[\/\\])+/, "");
      let filePath = path.join(PROTOTYPES_DIR, safePath);

      if (!fs.existsSync(filePath)) {
        res.writeHead(404, { "Content-Type": "text/plain; charset=utf-8" });
        res.end(`404 Not Found: ${reqPath} on ${title} (:${port})`);
        return;
      }

      const stat = fs.statSync(filePath);
      if (stat.isDirectory()) {
        filePath = path.join(filePath, "index.html");
        if (!fs.existsSync(filePath)) {
          res.writeHead(404, { "Content-Type": "text/plain; charset=utf-8" });
          res.end(`404 Directory Index Not Found on ${title} (:${port})`);
          return;
        }
      }

      const ext = path.extname(filePath).toLowerCase();
      const contentType = MIME_TYPES[ext] || "application/octet-stream";

      res.writeHead(200, {
        "Content-Type": contentType,
        "Cache-Control": "no-cache, no-store, must-revalidate",
        "X-Nurse-Rachel-App": title,
        "X-Nurse-Rachel-Port": String(port),
      });

      const stream = fs.createReadStream(filePath);
      stream.pipe(res);
    } catch (err) {
      res.writeHead(500, { "Content-Type": "text/plain; charset=utf-8" });
      res.end(`500 Internal Server Error: ${err.message}`);
    }
  });

  return new Promise((resolve, reject) => {
    server.listen(port, "127.0.0.1", () => {
      console.log(`[OK] ${title.padEnd(42)} listening on http://127.0.0.1:${port}/`);
      resolve(server);
    });
    server.on("error", (err) => {
      console.error(`[ERROR] Port ${port} (${title}):`, err.message);
      reject(err);
    });
  });
}

export async function startAllServers() {
  const isSinglePort = process.argv.includes("--single-port") || process.argv.includes("-s");
  console.log("===============================================================");
  if (isSinglePort) {
    console.log("Starting Personal Care Agency OS Unified Single-Port Application Server...");
  } else {
    console.log("Starting Personal Care Agency OS Independent Application Servers...");
  }
  console.log("===============================================================");

  const configsToStart = isSinglePort ? [APPS_CONFIG[0]] : APPS_CONFIG;
  const servers = [];
  for (const cfg of configsToStart) {
    const s = await createServerForApp(cfg);
    servers.push(s);
  }

  // Check and spawn FastAPI backend daemon on Port 7005 if needed
  const backendPort = 7005;
  try {
    const isUp = await new Promise((res) => {
      const ping = http.get(`http://127.0.0.1:${backendPort}/api/health`, () => res(true));
      ping.on("error", () => res(false));
      ping.setTimeout(400, () => { ping.destroy(); res(false); });
    });
    if (!isUp) {
      console.log(`[INIT] Spawning FastAPI backend daemon on Port ${backendPort}...`);
      const backendProc = spawn("uv", ["run", "python", "-m", "clinical_core.api.server"], {
        cwd: path.resolve(PROTOTYPES_DIR, ".."),
        stdio: "inherit",
        env: { ...process.env, NURSE_RACHEL_API_PORT: String(backendPort) }
      });
      process.on("exit", () => backendProc.kill());
    } else {
      console.log(`[OK] Modular Backend already active on http://127.0.0.1:${backendPort}/`);
    }
  } catch (err) {
    console.warn("[WARN] Could not auto-spawn Python backend:", err.message);
  }

  console.log("---------------------------------------------------------------");
  if (isSinglePort) {
    console.log("Unified Personal Care Agency OS Server ready on http://127.0.0.1:7000/ !");
    console.log("Routes: /hub, /agency, /rn, /pcw, /client");
  } else {
    console.log("All 5 Personal Care Agency OS application servers are active and ready!");
    console.log("Unified routes also available on http://127.0.0.1:7000/: /hub, /agency, /rn, /pcw, /client");
  }
  return servers;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  startAllServers().catch((err) => {
    console.error("Failed to start application servers:", err);
    process.exit(1);
  });
}
