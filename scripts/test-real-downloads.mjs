#!/usr/bin/env node
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const DEFAULT_YT_DLP_WIN =
  "C:\\Users\\savio\\Downloads\\Como baixar videos youtube\\yt-dlp.exe";

const TEST_TARGETS = [
  {
    platform: "YouTube",
    url: "https://www.youtube.com/watch?v=jNQXAC9IVRw",
    required: true,
    downloadFormat: "worst[ext=mp4]/worst",
  },
  {
    platform: "TikTok",
    url: "https://www.tiktok.com/@tiktok/video/7106594312292453675",
    required: false,
    downloadFormat: "worst[ext=mp4]/worst",
  },
  {
    platform: "Twitter/X",
    url: "https://x.com/X/status/1683568173930315776",
    required: false,
    downloadFormat: "worst[ext=mp4]/worst",
  },
];

function findYtDlp() {
  const candidates = [process.env.YT_DLP_PATH, DEFAULT_YT_DLP_WIN].filter(
    Boolean
  );

  for (const candidate of candidates) {
    if (fs.existsSync(candidate)) {
      return candidate;
    }
  }

  const whichCmd = process.platform === "win32" ? "where.exe" : "which";
  const probe = spawnSync(whichCmd, ["yt-dlp"], {
    encoding: "utf8",
    windowsHide: true,
  });

  if (probe.status === 0 && probe.stdout.trim()) {
    return probe.stdout.trim().split(/\r?\n/)[0];
  }

  return null;
}

function runYtDlp(binary, args, timeoutMs = 45000) {
  return spawnSync(binary, args, {
    encoding: "utf8",
    windowsHide: true,
    timeout: timeoutMs,
    maxBuffer: 16 * 1024 * 1024,
  });
}

function testTarget(binary, target, tempDir) {
  const result = {
    platform: target.platform,
    url: target.url,
    required: target.required,
    metadataStatus: "FAIL",
    downloadStatus: "SKIP",
    title: null,
    formatCount: 0,
    downloadedFile: null,
    downloadedBytes: 0,
    error: null,
  };

  // 1) Extração real de metadados
  const metaRun = runYtDlp(binary, [
    "--dump-single-json",
    "--no-playlist",
    "--no-warnings",
    "--socket-timeout",
    "15",
    target.url,
  ]);

  if (metaRun.status !== 0 || !metaRun.stdout.trim()) {
    const errLine =
      (metaRun.stderr || metaRun.error?.message || "Falha ao extrair metadados")
        .trim()
        .split(/\r?\n/)
        .slice(-2)
        .join(" | ");
    result.error = errLine;
    return result;
  }

  try {
    const json = JSON.parse(metaRun.stdout);
    result.title = typeof json.title === "string" ? json.title : "(sem título)";
    result.formatCount = Array.isArray(json.formats) ? json.formats.length : 0;
    result.metadataStatus = "PASS";
  } catch (error) {
    result.error = `JSON inválido: ${error instanceof Error ? error.message : String(error)}`;
    return result;
  }

  // 2) Download real em pasta temporária
  const platformDir = path.join(
    tempDir,
    target.platform.toLowerCase().replace(/[^a-z0-9]/g, "-")
  );
  fs.mkdirSync(platformDir, { recursive: true });
  const outputTemplate = path.join(platformDir, "%(id)s.%(ext)s");

  const dlRun = runYtDlp(
    binary,
    [
      "--no-playlist",
      "--no-warnings",
      "--socket-timeout",
      "15",
      "-f",
      target.downloadFormat,
      "-o",
      outputTemplate,
      target.url,
    ],
    60000
  );

  if (dlRun.status !== 0) {
    const errLine =
      (dlRun.stderr || dlRun.error?.message || "Falha ao baixar mídia")
        .trim()
        .split(/\r?\n/)
        .slice(-2)
        .join(" | ");
    result.downloadStatus = "FAIL";
    result.error = errLine;
    return result;
  }

  const files = fs
    .readdirSync(platformDir)
    .filter((name) => !name.endsWith(".part") && !name.endsWith(".ytdl"));

  if (files.length === 0) {
    result.downloadStatus = "FAIL";
    result.error = "yt-dlp terminou com código 0, mas nenhum arquivo foi gravado.";
    return result;
  }

  const firstFile = path.join(platformDir, files[0]);
  const stat = fs.statSync(firstFile);
  if (stat.size <= 0) {
    result.downloadStatus = "FAIL";
    result.error = `Arquivo baixado está vazio (${files[0]}).`;
    return result;
  }

  result.downloadStatus = "PASS";
  result.downloadedFile = files[0];
  result.downloadedBytes = stat.size;
  return result;
}

function main() {
  console.log("=== Media Box — Bateria Real de Downloads (yt-dlp) ===");

  const ytDlpPath = findYtDlp();
  if (!ytDlpPath) {
    console.error(
      "[FAIL] yt-dlp.exe não encontrado em C:\\Users\\savio\\Downloads\\Como baixar videos youtube\\yt-dlp.exe nem no PATH."
    );
    process.exitCode = 1;
    return;
  }

  const verProbe = runYtDlp(ytDlpPath, ["--version"], 10000);
  const version = (verProbe.stdout || "").trim() || "desconhecida";
  console.log(`Binário: ${ytDlpPath} (v${version})`);

  const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), "media-box-real-"));
  console.log(`Pasta temporária: ${tempDir}\n`);

  const reports = [];
  try {
    for (const target of TEST_TARGETS) {
      console.log(`--> Testando ${target.platform}: ${target.url}`);
      const report = testTarget(ytDlpPath, target, tempDir);
      reports.push(report);

      console.log(
        `    Metadados: [${report.metadataStatus}]` +
          (report.title ? ` "${report.title}" (${report.formatCount} formatos)` : "")
      );
      console.log(
        `    Download:  [${report.downloadStatus}]` +
          (report.downloadedFile
            ? ` ${report.downloadedFile} (${report.downloadedBytes} bytes)`
            : "")
      );
      if (report.error) {
        console.log(`    Detalhe:   ${report.error}`);
      }
      console.log("");
    }
  } finally {
    fs.rmSync(tempDir, { recursive: true, force: true });
    console.log(`Limpeza concluída: ${tempDir} removido.`);
  }

  const requiredFailed = reports.some(
    (r) => r.required && (r.metadataStatus !== "PASS" || r.downloadStatus !== "PASS")
  );
  const passedCount = reports.filter(
    (r) => r.metadataStatus === "PASS" && r.downloadStatus === "PASS"
  ).length;

  console.log(
    `\nResumo final: ${passedCount}/${reports.length} plataformas com metadados + download real OK.`
  );

  if (requiredFailed) {
    process.exitCode = 1;
  }
}

main();
