#!/usr/bin/env node
/**
 * Nurse Rachel Multi-App Multi-Port Server
 * Serves the Desktop OS and mobile applications individually on dedicated ports:
 *   - Port 7000: Nurse Rachel Platform Hub (index.html)
 *   - Port 7001: Agency Desktop Cloud OS (desktop-os.html)
 *   - Port 7002: RN Field Companion Mobile App (rn-mobile.html)
 *   - Port 7003: PCW Field & Job Portal Mobile App (pcw-mobile.html)
 *   - Port 7004: Client & Family Care Portal Mobile App (client-mobile.html)
 */
import http from "node:http";
import fs from "node:fs";
import path from "node:path";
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
  ".woff": "font/woff",
  ".woff2": "font/woff2",
  ".ttf": "font/ttf",
};

const APPS_CONFIG = [
  { port: 7000, defaultFile: "index.html", title: "Nurse Rachel Platform Hub" },
  { port: 7001, defaultFile: "desktop-os.html", title: "Agency Desktop Cloud OS" },
  { port: 7002, defaultFile: "rn-mobile.html", title: "RN Field Companion Mobile App" },
  { port: 7003, defaultFile: "pcw-mobile.html", title: "PCW Field & Job Portal Mobile App" },
  { port: 7004, defaultFile: "client-mobile.html", title: "Client & Family Care Portal Mobile App" },
];

function createServerForApp({ port, defaultFile, title }) {
  const server = http.createServer((req, res) => {
    // Add CORS headers for inter-port communication if needed
    res.setHeader("Access-Control-Allow-Origin", "*");
    res.setHeader("Access-Control-Allow-Methods", "GET, HEAD, OPTIONS");

    if (req.method === "OPTIONS") {
      res.writeHead(204);
      res.end();
      return;
    }

    try {
      const parsedUrl = new URL(req.url, `http://localhost:${port}`);
      let reqPath = decodeURIComponent(parsedUrl.pathname);

      if (reqPath === "/" || reqPath === "") {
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
  console.log("===============================================================");
  console.log("Starting Nurse Rachel Independent Application Servers...");
  console.log("===============================================================");
  const servers = [];
  for (const cfg of APPS_CONFIG) {
    const s = await createServerForApp(cfg);
    servers.push(s);
  }
  console.log("---------------------------------------------------------------");
  console.log("All 5 Nurse Rachel application servers are active and ready!");
  return servers;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  startAllServers().catch((err) => {
    console.error("Failed to start application servers:", err);
    process.exit(1);
  });
}
