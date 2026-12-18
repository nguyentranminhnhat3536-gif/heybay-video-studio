import { spawn, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
export const REPO_ROOT = path.resolve(__dirname, '..', '..');

/**
 * Load simple KEY=VALUE entries from .env in repo root without overriding existing process.env.
 */
export function loadDotEnv(rootDir = REPO_ROOT) {
  const envPath = path.join(rootDir, '.env');
  if (!fs.existsSync(envPath)) return;
  const lines = fs.readFileSync(envPath, 'utf8').split(/\r?\n/);
  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line || line.startsWith('#')) continue;
    const eq = line.indexOf('=');
    if (eq <= 0) continue;
    const key = line.slice(0, eq).trim();
    let val = line.slice(eq + 1).trim();
    if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) {
      val = val.slice(1, -1);
    }
    if (key && process.env[key] === undefined) {
      process.env[key] = val;
    }
  }
}

export function findExecutable(name) {
  const checker = process.platform === 'win32' ? 'where' : 'which';
  const res = spawnSync(checker, [name], { encoding: 'utf8', windowsHide: true });
  if (res.status !== 0 || !res.stdout) return null;
  const first = res.stdout
    .split(/\r?\n/)
    .map((s) => s.trim())
    .find(Boolean);
  if (!first) return null;
  // Ignore Windows Store python stub that does not actually execute Python
  if (process.platform === 'win32' && /WindowsApps\\python3?\.exe$/i.test(first)) {
    return null;
  }
  return first;
}

export function runProcess(command, args = [], options = {}) {
  return new Promise((resolve, reject) => {
    const isWinCmd = process.platform === 'win32' && /\.(cmd|bat)$/i.test(String(command));
    const useShell = Boolean(options.shell) || isWinCmd;
    const finalArgs = useShell && isWinCmd && !options.shell
      ? args.map((a) => (/[\s"&|<>^()]/.test(String(a)) ? `"${String(a).replace(/"/g, '\\"')}"` : String(a)))
      : args;
    const child = spawn(command, finalArgs, {
      cwd: options.cwd || process.cwd(),
      env: options.env || process.env,
      windowsHide: true,
      shell: useShell,
    });

    let stdout = '';
    let stderr = '';

    child.stdout?.on('data', (chunk) => {
      stdout += chunk.toString();
    });
    child.stderr?.on('data', (chunk) => {
      stderr += chunk.toString();
    });

    child.on('error', (err) => {
      reject(err);
    });

    child.on('close', (code) => {
      if (code !== 0 && !options.allowNonZero) {
        const msg = stderr.trim() || stdout.trim() || `${command} exited with code ${code}`;
        const err = new Error(msg);
        err.exitCode = code;
        err.stdout = stdout;
        err.stderr = stderr;
        reject(err);
        return;
      }
      resolve({ code: code ?? 0, stdout, stderr });
    });
  });
}

export function ensureDir(dirPath) {
  fs.mkdirSync(dirPath, { recursive: true });
  return dirPath;
}

export function parseFraction(frac) {
  if (!frac || typeof frac !== 'string') return null;
  const parts = frac.split('/');
  if (parts.length === 2) {
    const num = Number(parts[0]);
    const den = Number(parts[1]);
    if (Number.isFinite(num) && Number.isFinite(den) && den !== 0) {
      return Number((num / den).toFixed(3));
    }
  }
  const n = Number(frac);
  return Number.isFinite(n) ? Number(n.toFixed(3)) : null;
}

export function computeAspectRatio(width, height) {
  if (!width || !height) return null;
  const gcd = (a, b) => (b === 0 ? a : gcd(b, a % b));
  const d = gcd(width, height);
  return `${Math.round(width / d)}:${Math.round(height / d)}`;
}

/**
 * Escape a filesystem path for FFmpeg filter arguments (e.g., ass='D\:/dir/file.ass').
 */
export function escapeFfmpegFilterPath(filePath) {
  return path
    .resolve(filePath)
    .replace(/\\/g, '/')
    .replace(/:/g, '\\:')
    .replace(/'/g, "\\'");
}

export function formatTime(seconds) {
  const s = Math.max(0, Number(seconds) || 0);
  const hrs = Math.floor(s / 3600);
  const mins = Math.floor((s % 3600) / 60);
  const secs = (s % 60).toFixed(2).padStart(5, '0');
  if (hrs > 0) {
    return `${String(hrs).padStart(2, '0')}:${String(mins).padStart(2, '0')}:${secs}`;
  }
  return `${String(mins).padStart(2, '0')}:${secs}`;
}

export function formatSrtTime(seconds) {
  const totalMs = Math.max(0, Math.round((Number(seconds) || 0) * 1000));
  const hrs = Math.floor(totalMs / 3600000);
  const mins = Math.floor((totalMs % 3600000) / 60000);
  const secs = Math.floor((totalMs % 60000) / 1000);
  const ms = totalMs % 1000;
  return `${String(hrs).padStart(2, '0')}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')},${String(ms).padStart(3, '0')}`;
}

export function formatAssTime(seconds) {
  const totalCs = Math.max(0, Math.round((Number(seconds) || 0) * 100));
  const hrs = Math.floor(totalCs / 360000);
  const mins = Math.floor((totalCs % 360000) / 6000);
  const secs = Math.floor((totalCs % 6000) / 100);
  const cs = totalCs % 100;
  return `${hrs}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}.${String(cs).padStart(2, '0')}`;
}

export function parseSrtTimestamp(ts) {
  const m = ts.trim().match(/(\d+):(\d+):(\d+)[,.](\d+)/);
  if (!m) return 0;
  const hrs = Number(m[1]);
  const mins = Number(m[2]);
  const secs = Number(m[3]);
  const frac = Number(m[4].padEnd(3, '0').slice(0, 3)) / 1000;
  return hrs * 3600 + mins * 60 + secs + frac;
}

export function parseSrt(content) {
  const blocks = content.replace(/^\uFEFF/, '').trim().split(/\r?\n\r?\n+/);
  const cues = [];
  for (const block of blocks) {
    const lines = block.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
    if (lines.length < 2) continue;
    let timeIdx = 0;
    if (/^\d+$/.test(lines[0])) timeIdx = 1;
    const timeLine = lines[timeIdx];
    if (!timeLine || !timeLine.includes('-->')) continue;
    const [startRaw, endRaw] = timeLine.split('-->');
    const text = lines.slice(timeIdx + 1).join('\n').trim();
    if (!text) continue;
    cues.push({
      start: Number(parseSrtTimestamp(startRaw).toFixed(3)),
      end: Number(parseSrtTimestamp(endRaw).toFixed(3)),
      text,
    });
  }
  return cues;
}

export function writeSrt(cues) {
  return cues
    .map((cue, idx) => `${idx + 1}\n${formatSrtTime(cue.start)} --> ${formatSrtTime(cue.end)}\n${cue.text}\n`)
    .join('\n');
}

export async function measureLoudness(filePath) {
  const { stderr } = await runProcess(
    'ffmpeg',
    ['-hide_banner', '-i', filePath, '-af', 'loudnorm=I=-14:TP=-1:LRA=11:print_format=json', '-f', 'null', '-'],
    { allowNonZero: true }
  );
  const matches = [...stderr.matchAll(/\{[\s\S]*?"input_i"[\s\S]*?\}/g)];
  if (!matches.length) return null;
  try {
    const raw = JSON.parse(matches[matches.length - 1][0]);
    return {
      integratedLufs: Number(raw.input_i),
      truePeakDbtp: Number(raw.input_tp),
      loudnessRangeLu: Number(raw.input_lra),
      threshold: Number(raw.input_thresh),
    };
  } catch {
    return null;
  }
}

export async function probeMedia(filePath, { loudness = false } = {}) {
  const absPath = path.resolve(filePath);
  if (!fs.existsSync(absPath)) {
    throw new Error(`Media file not found: ${absPath}`);
  }
  const { stdout } = await runProcess('ffprobe', [
    '-v', 'quiet',
    '-print_format', 'json',
    '-show_format',
    '-show_streams',
    absPath,
  ]);

  const raw = JSON.parse(stdout);
  const streams = raw.streams || [];
  const video = streams.find((s) => s.codec_type === 'video') || null;
  const audio = streams.find((s) => s.codec_type === 'audio') || null;
  const duration = Number(raw.format?.duration || video?.duration || audio?.duration || 0);
  const sizeBytes = Number(raw.format?.size || fs.statSync(absPath).size);

  const info = {
    path: absPath,
    filename: path.basename(absPath),
    durationSec: Number(duration.toFixed(3)),
    durationFormatted: formatTime(duration),
    sizeBytes,
    sizeMb: Number((sizeBytes / (1024 * 1024)).toFixed(2)),
    format: raw.format?.format_name || null,
    bitRateKbps: raw.format?.bit_rate ? Math.round(Number(raw.format.bit_rate) / 1000) : null,
    video: video
      ? {
          codec: video.codec_name,
          width: Number(video.width),
          height: Number(video.height),
          aspectRatio: computeAspectRatio(Number(video.width), Number(video.height)),
          fps: parseFraction(video.avg_frame_rate) || parseFraction(video.r_frame_rate),
          pixFmt: video.pix_fmt || null,
          colorTransfer: video.color_transfer || null,
        }
      : null,
    audio: audio
      ? {
          codec: audio.codec_name,
          sampleRate: Number(audio.sample_rate),
          channels: Number(audio.channels),
          channelLayout: audio.channel_layout || null,
        }
      : null,
    loudness: null,
  };

  if (loudness && info.audio) {
    info.loudness = await measureLoudness(absPath);
  }
  return info;
}

export function parseCliArgs(argv) {
  const positionals = [];
  const flags = {};
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg.startsWith('--')) {
      const eq = arg.indexOf('=');
      if (eq !== -1) {
        flags[arg.slice(2, eq)] = arg.slice(eq + 1);
      } else {
        const key = arg.slice(2);
        const next = argv[i + 1];
        if (next !== undefined && !next.startsWith('--')) {
          flags[key] = next;
          i++;
        } else {
          flags[key] = true;
        }
      }
    } else {
      positionals.push(arg);
    }
  }
  return { positionals, flags };
}
