#!/usr/bin/env node
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { findExecutable, loadDotEnv, parseCliArgs, REPO_ROOT, runProcess } from './lib/media.mjs';

loadDotEnv(REPO_ROOT);

export function detectWhisperCpp() {
  const binCandidates = [
    process.env.WHISPER_CPP_PATH,
    process.env.HYPERFRAMES_WHISPER_PATH,
    path.join(os.homedir(), '.gemini', 'tools', 'whisper-cpp', 'Release', process.platform === 'win32' ? 'whisper-cli.exe' : 'whisper-cli'),
    path.join(os.homedir(), '.gemini', 'tools', 'whisper-cpp', process.platform === 'win32' ? 'whisper-cli.exe' : 'whisper-cli'),
    path.join(REPO_ROOT, '.cache', 'whisper', process.platform === 'win32' ? 'whisper-cli.exe' : 'whisper-cli'),
    findExecutable('whisper-cli'),
  ].filter(Boolean);

  const bin = binCandidates.find((p) => fs.existsSync(p)) || null;

  const modelCandidates = [
    process.env.WHISPER_CPP_MODEL,
    path.join(os.homedir(), '.gemini', 'tools', 'whisper-cpp', 'ggml-small-q5_1.bin'),
    path.join(os.homedir(), '.gemini', 'tools', 'whisper-cpp', 'ggml-small.bin'),
    path.join(os.homedir(), '.gemini', 'tools', 'whisper-cpp', 'ggml-base.bin'),
    path.join(REPO_ROOT, '.cache', 'whisper', 'ggml-small-q5_1.bin'),
    path.join(REPO_ROOT, '.cache', 'whisper', 'ggml-base.bin'),
  ].filter(Boolean);

  const model = modelCandidates.find((p) => fs.existsSync(p)) || null;
  return { bin, model, ready: Boolean(bin && model) };
}

export function isCapCutRunning() {
  try {
    if (process.platform === 'win32') {
      const r = spawnSync('tasklist', ['/FI', 'IMAGENAME eq CapCut.exe', '/NH'], { encoding: 'utf8', windowsHide: true });
      return /CapCut\.exe/i.test(r.stdout || '');
    }
    if (process.platform === 'darwin') {
      const r = spawnSync('pgrep', ['-x', 'CapCut'], { encoding: 'utf8' });
      return r.status === 0;
    }
  } catch {}
  return false;
}

export function detectCapCutDesktop() {
  if (process.platform === 'win32') {
    const localApp = process.env.LOCALAPPDATA || path.join(os.homedir(), 'AppData', 'Local');
    const exe = path.join(localApp, 'CapCut', 'Apps', 'CapCut.exe');
    const drafts = path.join(localApp, 'CapCut', 'User Data', 'Projects', 'com.lveditor.draft');
    return {
      installed: fs.existsSync(exe) || fs.existsSync(drafts),
      exe: fs.existsSync(exe) ? exe : null,
      draftsDir: fs.existsSync(drafts) ? drafts : null,
      running: isCapCutRunning(),
    };
  }
  if (process.platform === 'darwin') {
    const app = '/Applications/CapCut.app';
    const drafts = path.join(os.homedir(), 'Movies', 'CapCut', 'User Data', 'Projects', 'com.lveditor.draft');
    return {
      installed: fs.existsSync(app) || fs.existsSync(drafts),
      exe: fs.existsSync(app) ? app : null,
      draftsDir: fs.existsSync(drafts) ? drafts : null,
      running: isCapCutRunning(),
    };
  }
  return { installed: false, exe: null, draftsDir: null, running: false };
}

function findPlaywrightChromeLinux() {
  if (process.platform !== 'linux') return null;
  const pwRoot = path.join(os.homedir(), '.cache', 'ms-playwright');
  if (!fs.existsSync(pwRoot)) return null;
  try {
    const dirs = fs.readdirSync(pwRoot).filter((d) => d.startsWith('chromium-')).sort().reverse();
    for (const d of dirs) {
      const bin = path.join(pwRoot, d, 'chrome-linux', 'chrome');
      if (fs.existsSync(bin)) return bin;
    }
  } catch {}
  return null;
}

function detectBrowser() {
  for (const envVar of ['CHROME_PATH', 'PUPPETEER_EXECUTABLE_PATH', 'CHROME_BIN']) {
    const p = process.env[envVar];
    if (p && fs.existsSync(p)) return p;
  }

  const candidates =
    process.platform === 'win32'
      ? [
          'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
          'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe',
          path.join(os.homedir(), 'AppData\\Local\\Google\\Chrome\\Application\\chrome.exe'),
          'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
          'C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe',
        ]
      : process.platform === 'darwin'
        ? [
            '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
            '/Applications/Chromium.app/Contents/MacOS/Chromium',
            '/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge',
          ]
        : ['/usr/local/bin/chromium', '/usr/bin/chromium', '/usr/bin/chromium-browser', '/usr/bin/google-chrome', 'google-chrome', 'chromium', 'chromium-browser'];

  for (const c of candidates) {
    if (c.includes(path.sep) || c.includes('/')) {
      if (fs.existsSync(c)) return c;
    } else {
      const found = findExecutable(c);
      if (found) return found;
    }
  }
  return findPlaywrightChromeLinux();
}

async function getVersionLine(cmd, args = ['--version']) {
  try {
    const res = await runProcess(cmd, args, { allowNonZero: true });
    const out = (res.stdout || res.stderr || '').trim().split(/\r?\n/)[0];
    return out || null;
  } catch {
    return null;
  }
}

export async function runDoctor() {
  const nodeMajor = Number(process.versions.node.split('.')[0]);
  const ffmpegPath = findExecutable('ffmpeg');
  const ffprobePath = findExecutable('ffprobe');
  const gitPath = findExecutable('git');
  const uvPath = findExecutable('uv') || findExecutable('uvx');
  const pythonPath = findExecutable('python3') || findExecutable('python');
  const whisperCpp = detectWhisperCpp();
  const whisperPy = findExecutable('whisper');
  const whisperLocal = whisperCpp.ready ? `${whisperCpp.bin} (${path.basename(whisperCpp.model)})` : whisperPy;
  const capcutInfo = detectCapCutDesktop();
  const browserPath = detectBrowser();

  const ffmpegVersion = ffmpegPath ? await getVersionLine(ffmpegPath, ['-version']) : null;
  const totalRamGb = Number((os.totalmem() / (1024 ** 3)).toFixed(1));
  const freeRamGb = Number((os.freemem() / (1024 ** 3)).toFixed(1));
  const recommendedHyperframesWorkers = totalRamGb <= 8.5 || freeRamGb < 2.0 ? 1 : Math.min(4, Math.max(2, Math.floor(os.cpus().length / 4)));

  const apiProviders = {
    groq: Boolean(process.env.GROQ_API_KEY),
    openai: Boolean(process.env.OPENAI_API_KEY),
    gemini: Boolean(process.env.GEMINI_API_KEY),
    elevenlabs: Boolean(process.env.ELEVENLABS_API_KEY),
  };
  const configuredApiProviders = Object.entries(apiProviders)
    .filter(([, enabled]) => enabled)
    .map(([name]) => name);

  const checks = [
    {
      name: 'Node.js',
      ok: nodeMajor >= 20,
      required: true,
      detail: `v${process.versions.node}${nodeMajor < 22 ? ' (HyperFrames recommends >= 22)' : ''}`,
    },
    {
      name: 'FFmpeg',
      ok: Boolean(ffmpegPath),
      required: true,
      detail: ffmpegVersion || 'Not found — install FFmpeg (winget install Gyan.FFmpeg / brew install ffmpeg)',
      path: ffmpegPath,
    },
    {
      name: 'FFprobe',
      ok: Boolean(ffprobePath),
      required: true,
      detail: ffprobePath ? 'Available' : 'Not found (ships with FFmpeg)',
      path: ffprobePath,
    },
    {
      name: 'Browser (HyperFrames)',
      ok: Boolean(browserPath),
      required: false,
      detail: browserPath || 'Chrome/Chromium/Edge not detected (needed for npx hyperframes render)',
    },
    {
      name: 'Git',
      ok: Boolean(gitPath),
      required: false,
      detail: gitPath || 'Not found',
    },
    {
      name: 'Python / uv (optional)',
      ok: Boolean(pythonPath || uvPath),
      required: false,
      detail: pythonPath || uvPath || 'Not installed (optional — core CLI runs on pure Node.js + FFmpeg)',
    },
    {
      name: 'Transcription Providers',
      ok: Boolean(whisperLocal || configuredApiProviders.length > 0),
      required: false,
      detail:
        [
          whisperLocal ? `local:${whisperLocal}` : null,
          configuredApiProviders.length ? `api:${configuredApiProviders.join(',')}` : null,
        ]
          .filter(Boolean)
          .join(' | ') ||
        'No local Whisper or API key configured yet (still supports existing .srt/.vtt or add GROQ_API_KEY / OPENAI_API_KEY / GEMINI_API_KEY / ELEVENLABS_API_KEY in .env)',
    },
    {
      name: 'CapCut Desktop',
      ok: capcutInfo.installed,
      required: false,
      detail: capcutInfo.installed
        ? `${capcutInfo.draftsDir || capcutInfo.exe}${capcutInfo.running ? ' (RUNNING — close CapCut before writing drafts!)' : ' (Ready · Closed)'}`
        : 'Not detected (portable CapCut folders can still be exported & zipped)',
    },
    {
      name: 'Memory & HyperFrames Workers',
      ok: totalRamGb >= 4,
      required: false,
      detail: `${totalRamGb} GB total (${freeRamGb} GB free) -> recommended --workers ${recommendedHyperframesWorkers}`,
    },
  ];

  const coreReady = checks.filter((c) => c.required).every((c) => c.ok);

  return {
    ok: coreReady,
    platform: `${process.platform} ${process.arch}`,
    cpuCores: os.cpus().length,
    totalRamGb,
    freeRamGb,
    recommendedHyperframesWorkers,
    capcut: capcutInfo,
    transcription: {
      whisperCpp,
      localWhisper: whisperLocal,
      apiProviders,
      ready: Boolean(whisperCpp.ready || whisperPy || configuredApiProviders.length > 0),
    },
    checks,
  };
}

async function main() {
  const { flags } = parseCliArgs(process.argv.slice(2));
  const report = await runDoctor();

  if (flags.json) {
    console.log(JSON.stringify(report, null, 2));
  } else {
    console.log('\nAI Video Editor Kit — Environment Doctor\n');
    for (const c of report.checks) {
      const icon = c.ok ? '[OK]  ' : c.required ? '[FAIL]' : '[INFO]';
      console.log(`  ${icon} ${c.name.padEnd(28)} ${c.detail}`);
    }
    console.log(`\nStatus: ${report.ok ? 'CORE READY' : 'MISSING REQUIRED DEPENDENCIES'}`);
    console.log(`Recommended HyperFrames flags: --workers ${report.recommendedHyperframesWorkers}\n`);
  }

  process.exit(report.ok ? 0 : 1);
}

if (process.argv[1] && path.resolve(process.argv[1]) === path.resolve(fileURLToPath(import.meta.url))) {
  main().catch((err) => {
    console.error(err.message);
    process.exit(1);
  });
}
