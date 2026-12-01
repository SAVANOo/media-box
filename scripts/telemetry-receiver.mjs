#!/usr/bin/env node
/**
 * Receptor local opcional para telemetria sanitizada do Media Box (MB-28).
 * Rode atrás de um túnel HTTPS (ex.: Cloudflare Tunnel) ao fazer debug no PC.
 */
import http from "node:http";

const PORT = Number(process.env.PORT ?? 4789);
const TELEMETRY_KEY = process.env.TELEMETRY_KEY ?? "";
const MAX_BODY_BYTES = 64 * 1024;
const seenEventIds = new Set();

function writeJson(res, statusCode, body) {
  res.writeHead(statusCode, {
    "Content-Type": "application/json",
    "X-Content-Type-Options": "nosniff",
    "X-Frame-Options": "DENY",
  });
  res.end(JSON.stringify(body));
}

const server = http.createServer((req, res) => {
  if (req.method !== "POST" || req.url !== "/telemetry") {
    writeJson(res, 404, { error: "Not found" });
    return;
  }

  if (TELEMETRY_KEY && req.headers["x-mediabox-key"] !== TELEMETRY_KEY) {
    writeJson(res, 401, { error: "Unauthorized" });
    return;
  }

  let receivedBytes = 0;
  const chunks = [];
  req.on("data", (chunk) => {
    receivedBytes += chunk.length;
    if (receivedBytes > MAX_BODY_BYTES) {
      req.destroy();
      return;
    }
    chunks.push(chunk);
  });

  req.on("end", () => {
    if (receivedBytes > MAX_BODY_BYTES) {
      writeJson(res, 413, { error: "Payload too large" });
      return;
    }

    try {
      const parsed = JSON.parse(Buffer.concat(chunks).toString("utf8"));
      if (!parsed || !Array.isArray(parsed.events) || parsed.events.length > 50) {
        writeJson(res, 400, { error: "Invalid telemetry batch" });
        return;
      }

      let accepted = 0;
      for (const ev of parsed.events) {
        if (
          typeof ev?.eventId !== "string" ||
          typeof ev?.message !== "string" ||
          (ev.kind !== "experience" && ev.kind !== "error")
        ) {
          writeJson(res, 400, { error: "Invalid telemetry item" });
          return;
        }
        if (!seenEventIds.has(ev.eventId)) {
          seenEventIds.add(ev.eventId);
          if (seenEventIds.size > 5000) {
            const first = seenEventIds.values().next().value;
            seenEventIds.delete(first);
          }
          accepted += 1;
          console.log(
            `[${ev.timestamp}] [${ev.kind}] [${ev.platform ?? "app"}] ${ev.event}: ${ev.message}`
          );
        }
      }

      writeJson(res, 200, { ok: true, accepted });
    } catch {
      writeJson(res, 400, { error: "Malformed JSON" });
    }
  });
});

server.listen(PORT, "127.0.0.1", () => {
  console.log(`Media Box telemetry receiver ouvindo em http://127.0.0.1:${PORT}/telemetry`);
});
