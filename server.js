const http = require("http");
const fs = require("fs");
const path = require("path");

const PORT = Number(process.env.PORT) || 3000;
const ROOT_DIR = __dirname;
const DATA_FILE = path.join(ROOT_DIR, "data", "menfess.json");

const MIME_TYPES = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "application/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".svg": "image/svg+xml",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".png": "image/png",
  ".ico": "image/x-icon",
};

const ALLOWED_CATEGORIES = new Set([
  "Menfess Rahasia",
  "Pesan",
  "Apresiasi",
  "Curhat",
]);

function readMenfess() {
  try {
    const raw = fs.readFileSync(DATA_FILE, "utf-8");
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function writeMenfess(list) {
  fs.mkdirSync(path.dirname(DATA_FILE), { recursive: true });
  fs.writeFileSync(DATA_FILE, JSON.stringify(list, null, 2), "utf-8");
}

function formatNow() {
  const months = ["Jan", "Feb", "Mar", "Apr", "Mei", "Jun", "Jul", "Agu", "Sep", "Okt", "Nov", "Des"];
  const now = new Date();
  const hh = String(now.getHours()).padStart(2, "0");
  const mm = String(now.getMinutes()).padStart(2, "0");
  return `${now.getDate()} ${months[now.getMonth()]} ${now.getFullYear()}, ${hh}.${mm}`;
}

function sendJson(res, statusCode, payload) {
  res.writeHead(statusCode, {
    "Content-Type": "application/json; charset=utf-8",
    "Access-Control-Allow-Origin": "*",
    "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type",
  });
  res.end(JSON.stringify(payload));
}

function collectBody(req, maxBytes = 16 * 1024) {
  return new Promise((resolve, reject) => {
    let body = "";
    req.on("data", (chunk) => {
      body += chunk;
      if (body.length > maxBytes) {
        reject(new Error("Payload too large"));
        req.destroy();
      }
    });
    req.on("end", () => resolve(body));
    req.on("error", reject);
  });
}

const REDIRECT_HTML = {
  "/index.html": "/",
  "/about.html": "/about/",
  "/jadwal.html": "/schedules/",
};

const CLEAN_ROUTES = {
  "/": "/index.html",
  "/home": "/index.html",
  "/about": "/about/index.html",
  "/schedules": "/schedules/index.html",
  "/schedule": "/schedules/index.html",
  "/jadwal": "/schedules/index.html",
};

function serveStaticFile(reqPath, res) {
  const normalizedReq = reqPath.length > 1 ? reqPath.replace(/\/+$/, "") : reqPath;
  if (REDIRECT_HTML[normalizedReq]) {
    res.writeHead(302, { Location: REDIRECT_HTML[normalizedReq] });
    res.end();
    return;
  }
  const cleanPath = CLEAN_ROUTES[normalizedReq] || normalizedReq;
  const resolved = path.normalize(path.join(ROOT_DIR, cleanPath));

  // Prevent path traversal outside ROOT_DIR
  if (!resolved.startsWith(ROOT_DIR) || resolved.startsWith(path.join(ROOT_DIR, "data"))) {
    res.writeHead(403, { "Content-Type": "text/plain; charset=utf-8" });
    res.end("Forbidden");
    return;
  }

  fs.readFile(resolved, (err, content) => {
    if (err) {
      res.writeHead(404, { "Content-Type": "text/plain; charset=utf-8" });
      res.end("Not Found");
      return;
    }
    const ext = path.extname(resolved).toLowerCase();
    res.writeHead(200, { "Content-Type": MIME_TYPES[ext] || "application/octet-stream" });
    res.end(content);
  });
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, `http://${req.headers.host || "localhost"}`);

  if (req.method === "OPTIONS") {
    sendJson(res, 204, {});
    return;
  }

  if (url.pathname === "/api/health" && req.method === "GET") {
    sendJson(res, 200, { ok: true, class: "X RPL B" });
    return;
  }

  if (url.pathname === "/api/menfess" && req.method === "GET") {
    sendJson(res, 200, { items: readMenfess() });
    return;
  }

  if (url.pathname === "/api/menfess" && req.method === "POST") {
    try {
      const raw = await collectBody(req);
      const data = JSON.parse(raw || "{}");
      const text = typeof data.text === "string" ? data.text.trim() : "";

      if (!text || text.length > 400) {
        sendJson(res, 400, { error: "Pesan wajib diisi (maksimal 400 karakter)." });
        return;
      }

      const name = typeof data.name === "string" && data.name.trim()
        ? data.name.trim().slice(0, 40)
        : "Anonim";

      const category = ALLOWED_CATEGORIES.has(data.category)
        ? data.category
        : "Pesan";

      const newItem = {
        id: Date.now(),
        name,
        category,
        text,
        date: formatNow(),
      };

      const list = readMenfess();
      list.unshift(newItem);
      writeMenfess(list);

      sendJson(res, 201, { item: newItem, items: list });
    } catch {
      sendJson(res, 400, { error: "Format request tidak valid." });
    }
    return;
  }

  if (req.method === "GET" || req.method === "HEAD") {
    serveStaticFile(url.pathname, res);
    return;
  }

  res.writeHead(405, { "Content-Type": "text/plain; charset=utf-8" });
  res.end("Method Not Allowed");
});

server.listen(PORT, () => {
  console.log(`X RPL B server running at http://localhost:${PORT}`);
});
