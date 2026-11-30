#!/usr/bin/env node
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const repoRoot = path.resolve(__dirname, "..");

const results = [];

function addResult(status, name, detail) {
  results.push({ status, name, detail });
}

function checkFileExists(relativePath, label, required = true) {
  const fullPath = path.join(repoRoot, relativePath);
  if (fs.existsSync(fullPath)) {
    const stat = fs.statSync(fullPath);
    addResult("OK", label, `${relativePath} (${stat.size} bytes)`);
    return true;
  }
  addResult(required ? "FAIL" : "WARN", label, `Ausente: ${relativePath}`);
  return false;
}

function checkNodeVersion() {
  const raw = process.versions.node;
  const major = Number.parseInt(raw.split(".")[0] ?? "0", 10);
  if (Number.isFinite(major) && major >= 20) {
    addResult("OK", "Node.js", `v${raw} (>= 20)`);
  } else {
    addResult("FAIL", "Node.js", `v${raw} encontrado; requer >= 20`);
  }
}

function checkAppJson() {
  const appJsonPath = path.join(repoRoot, "app.json");
  if (!fs.existsSync(appJsonPath)) {
    addResult("FAIL", "app.json", "Arquivo app.json não encontrado");
    return;
  }

  try {
    const parsed = JSON.parse(fs.readFileSync(appJsonPath, "utf8"));
    const pkg = parsed?.expo?.android?.package;
    const version = parsed?.expo?.version;
    if (pkg === "com.savano.mediabox") {
      addResult("OK", "app.json", `package=${pkg}, version=${version ?? "?"}`);
    } else {
      addResult(
        "FAIL",
        "app.json",
        `android.package esperado 'com.savano.mediabox', encontrado '${String(pkg)}'`
      );
    }
  } catch (error) {
    addResult(
      "FAIL",
      "app.json",
      `JSON inválido: ${error instanceof Error ? error.message : String(error)}`
    );
  }
}

function checkJava() {
  const javaHome = process.env.JAVA_HOME;
  const probe = spawnSync("java", ["-version"], {
    encoding: "utf8",
    windowsHide: true,
  });

  if (probe.status === 0) {
    const output = (probe.stderr || probe.stdout || "").trim().split(/\r?\n/)[0] ?? "disponível";
    const homeInfo = javaHome ? `JAVA_HOME=${javaHome}` : "JAVA_HOME não definido (usando PATH)";
    addResult("OK", "Java / JAVA_HOME", `${output} | ${homeInfo}`);
  } else {
    addResult(
      "WARN",
      "Java / JAVA_HOME",
      javaHome
        ? `JAVA_HOME=${javaHome}, mas 'java -version' falhou`
        : "Java não encontrado no PATH e JAVA_HOME não definido (necessário apenas para build Android)"
    );
  }
}

function checkAndroidHome() {
  const androidHome = process.env.ANDROID_HOME || process.env.ANDROID_SDK_ROOT;
  if (!androidHome) {
    addResult(
      "WARN",
      "ANDROID_HOME",
      "ANDROID_HOME/ANDROID_SDK_ROOT não definido (necessário apenas para build Android)"
    );
    return;
  }

  if (fs.existsSync(androidHome)) {
    addResult("OK", "ANDROID_HOME", androidHome);
  } else {
    addResult("WARN", "ANDROID_HOME", `Diretório não encontrado: ${androidHome}`);
  }
}

function checkYtDlp() {
  const defaultWinPath = "C:\\Users\\savio\\Downloads\\Como baixar videos youtube\\yt-dlp.exe";
  const envPath = process.env.YT_DLP_PATH;
  const candidates = [envPath, defaultWinPath].filter(Boolean);

  for (const candidate of candidates) {
    if (fs.existsSync(candidate)) {
      const probe = spawnSync(candidate, ["--version"], {
        encoding: "utf8",
        windowsHide: true,
      });
      const version = (probe.stdout || "").trim();
      addResult(
        "OK",
        "yt-dlp",
        version ? `${candidate} (v${version})` : candidate
      );
      return;
    }
  }

  const whichCmd = process.platform === "win32" ? "where.exe" : "which";
  const pathProbe = spawnSync(whichCmd, ["yt-dlp"], {
    encoding: "utf8",
    windowsHide: true,
  });
  if (pathProbe.status === 0 && pathProbe.stdout.trim()) {
    const found = pathProbe.stdout.trim().split(/\r?\n/)[0];
    addResult("OK", "yt-dlp", `PATH (${found})`);
    return;
  }

  addResult(
    "WARN",
    "yt-dlp",
    "yt-dlp.exe não encontrado localmente (opcional para testes reais no desktop)"
  );
}

function main() {
  console.log("=== Media Box Doctor (somente leitura) ===");
  console.log(`Workspace: ${repoRoot}\n`);

  checkNodeVersion();
  checkAppJson();
  checkFileExists("docs/style-guide.md", "Style Guide");
  checkFileExists("assets/icon.png", "Ícone PNG");
  checkFileExists("assets/media-box.ico", "Ícone ICO");
  checkFileExists("native/android/MediaBoxYtDlpModule.kt", "Módulo Kotlin yt-dlp");
  checkFileExists("plugins/withYtDlpAndroid.js", "Plugin Expo Android");
  checkJava();
  checkAndroidHome();
  checkYtDlp();

  let okCount = 0;
  let warnCount = 0;
  let failCount = 0;

  for (const item of results) {
    if (item.status === "OK") okCount += 1;
    else if (item.status === "WARN") warnCount += 1;
    else failCount += 1;

    const tag = `[${item.status}]`.padEnd(6, " ");
    console.log(`${tag} ${item.name}: ${item.detail}`);
  }

  console.log(
    `\nResumo: ${okCount} OK, ${warnCount} WARN, ${failCount} FAIL.`
  );

  if (failCount > 0) {
    process.exitCode = 1;
  }
}

main();
