#!/usr/bin/env node
/**
 * Zero-dependency stdio MCP Server for AI Video Editor Kit.
 * Works with Claude Desktop, Cursor, Windsurf, Antigravity, Cline, Cherry Studio, LM Studio, and any MCP client.
 */
import readline from 'node:readline';
import { runDoctor } from '../scripts/doctor.mjs';
import {
  cmdAnalyzeRef,
  cmdCaption,
  cmdContactSheet,
  cmdCut,
  cmdDetectSilences,
  cmdExport,
  cmdExportCapCut,
  cmdExtractAudio,
  cmdInitProject,
  cmdMatchColor,
  cmdMixAudio,
  cmdProbe,
  cmdSelectTakes,
  cmdStudioCapCut,
  cmdStudioList,
  cmdStudioRender,
  cmdStudioShow,
  cmdStudioVoice,
  cmdSyncMulticam,
  cmdTranscribe,
} from '../scripts/video-kit.mjs';
import { learnRule } from '../scripts/learn-rule.mjs';

const SERVER_INFO = {
  name: 'ai-video-editor-kit',
  version: '1.0.0',
};

const TOOLS = [
  {
    name: 'doctor',
    description: 'Check local environment readiness (Node.js, FFmpeg, FFprobe, Chrome for HyperFrames, transcription providers, RAM).',
    inputSchema: { type: 'object', properties: {} },
  },
  {
    name: 'init_project',
    description: 'Initialize an isolated video editing workspace under projects/<slug>/ without modifying original files.',
    inputSchema: {
      type: 'object',
      required: ['slug'],
      properties: {
        slug: { type: 'string', description: 'Short project slug (e.g. lecture-ep01)' },
        source: { type: 'string', description: 'Optional path to source video' },
        ref: { type: 'string', description: 'Optional path to reference video' },
        link: { type: 'boolean', description: 'Reference source path instead of copying into raw/' },
      },
    },
  },
  {
    name: 'probe_video',
    description: 'Probe exact duration, resolution, aspect ratio, fps, codecs, audio streams, and optional LUFS loudness.',
    inputSchema: {
      type: 'object',
      required: ['path'],
      properties: {
        path: { type: 'string', description: 'Path to video or audio file' },
        loudness: { type: 'boolean', description: 'Also measure EBU R128 integrated LUFS and true peak' },
      },
    },
  },
  {
    name: 'extract_audio',
    description: 'Extract audio track from video as 16kHz mono WAV or MP3.',
    inputSchema: {
      type: 'object',
      required: ['path'],
      properties: {
        path: { type: 'string' },
        out: { type: 'string' },
        format: { type: 'string', enum: ['wav', 'mp3'] },
      },
    },
  },
  {
    name: 'transcribe_media',
    description: 'Transcribe video/audio or import SRT into canonical transcript.json + .srt using auto or chosen provider.',
    inputSchema: {
      type: 'object',
      required: ['path'],
      properties: {
        path: { type: 'string' },
        provider: {
          type: 'string',
          enum: ['auto', 'whisper-cpp', 'srt', 'groq', 'openai', 'gemini', 'elevenlabs', 'whisper-local', 'hyperframes'],
        },
        lang: { type: 'string', description: 'Language code (auto, vi, en, ...)' },
        vocab: { type: 'string', description: 'Comma-separated proper nouns (e.g. "Sang, Repio, Heybay") to prevent mishearing' },
        outDir: { type: 'string' },
      },
    },
  },
  {
    name: 'detect_silences',
    description: 'Analyze dead-air pauses and produce a reviewable draft EDL JSON (does not cut video).',
    inputSchema: {
      type: 'object',
      required: ['path'],
      properties: {
        path: { type: 'string' },
        noise: { type: 'string', description: 'Silence threshold, e.g. -32dB' },
        minSilence: { type: 'number', description: 'Min pause seconds (default 0.55)' },
        pad: { type: 'number', description: 'Natural breath padding seconds (default 0.16)' },
        out: { type: 'string', description: 'Optional path to save draft edl.json' },
      },
    },
  },
  {
    name: 'analyze_reference',
    description: 'Step 4: Reverse-engineer a reference video into scene count, cut pacing, contact-sheet PNG, keyframes, and REFERENCE-STYLE.md.',
    inputSchema: {
      type: 'object',
      required: ['path'],
      properties: {
        path: { type: 'string' },
        outDir: { type: 'string' },
        threshold: { type: 'number', description: 'Scene cut sensitivity 0.1-0.9 (default 0.35)' },
        tiles: { type: 'string', description: 'Contact sheet grid, e.g. 4x4' },
      },
    },
  },
  {
    name: 'cut_video',
    description: 'Execute frame-aligned cuts from an approved EDL JSON (enforces Step 3 approval gate unless dryRun or force).',
    inputSchema: {
      type: 'object',
      required: ['path', 'edl', 'out'],
      properties: {
        path: { type: 'string' },
        edl: { type: 'string', description: 'Path to edl.json' },
        out: { type: 'string', description: 'Output MP4 path' },
        dryRun: { type: 'boolean' },
        force: { type: 'boolean' },
        crf: { type: 'number' },
      },
    },
  },
  {
    name: 'mix_audio',
    description: 'Step 5 audio polish: voice cleanup, royalty-free BGM mixing, sidechain ducking under voice, 1.5s fade-out, optional SFX cues, and LUFS normalization.',
    inputSchema: {
      type: 'object',
      required: ['path', 'out'],
      properties: {
        path: { type: 'string' },
        out: { type: 'string' },
        bgm: { type: 'string' },
        bgmVolume: { type: 'number' },
        duck: { type: 'boolean' },
        fadeIn: { type: 'number' },
        fadeOut: { type: 'number' },
        lufs: { type: 'number' },
        sfx: { type: 'string', description: 'Optional path to sfx.json cue sheet' },
        dryRun: { type: 'boolean' },
      },
    },
  },
  {
    name: 'burn_captions',
    description: 'Burn safe-zone-compliant subtitles from SRT into video.',
    inputSchema: {
      type: 'object',
      required: ['path', 'srt', 'out'],
      properties: {
        path: { type: 'string' },
        srt: { type: 'string' },
        out: { type: 'string' },
        style: { type: 'string', enum: ['reels', 'minimal', 'bold'] },
        font: { type: 'string' },
        dryRun: { type: 'boolean' },
      },
    },
  },
  {
    name: 'export_video',
    description: 'Export platform-ready MP4 (reels, shorts, tiktok, youtube, draft) with reframing and automated ffprobe verification.',
    inputSchema: {
      type: 'object',
      required: ['path', 'out'],
      properties: {
        path: { type: 'string' },
        out: { type: 'string' },
        preset: { type: 'string', enum: ['reels', 'shorts', 'tiktok', 'youtube', 'draft'] },
        fit: { type: 'string', enum: ['crop', 'pad', 'blur'] },
        dryRun: { type: 'boolean' },
      },
    },
  },
  {
    name: 'export_capcut_project',
    description: 'Generate a self-contained portable CapCut Desktop (PC) project folder with separate editable tracks (video/multi-layer PNG overlays, native text headlines & subtitles, voiceover, BGM with fade-in/out, and SFX).',
    inputSchema: {
      type: 'object',
      required: ['out'],
      properties: {
        name: { type: 'string', description: 'Project display name in CapCut' },
        video: { type: 'string', description: 'Optional path to visual video MP4' },
        edl: { type: 'string', description: 'Optional path to approved edl.json for non-destructive cut segments on Main Video' },
        secondaryVideo: { type: 'string', description: 'Optional 2nd camera MP4 synced via sync_multicam' },
        secondaryOffsetSec: { type: 'number', description: 'Audio/clap sync offset in seconds for 2nd camera' },
        layers: { type: 'string', description: 'Optional path to layered elements JSON for multi-track clickable PNG/title overlays' },
        voice: { type: 'string', description: 'Optional separate voiceover audio track' },
        bgm: { type: 'string', description: 'Optional separate BGM audio track' },
        bgmVolume: { type: 'number', description: 'BGM linear volume (default 0.16)' },
        fadeIn: { type: 'number', description: 'BGM fade-in seconds (default 0.8)' },
        fadeOut: { type: 'number', description: 'BGM fade-out seconds (default 1.5)' },
        sfx: { type: 'string', description: 'Optional path to sfx.json cue sheet' },
        srt: { type: 'string', description: 'Optional path to .srt for editable native CapCut subtitle track' },
        out: { type: 'string', description: 'Output folder path for the portable CapCut project' },
        installCapCut: { type: 'boolean', description: 'Also copy directly into local CapCut Desktop drafts folder (requires CapCut closed)' },
      },
    },
  },
  {
    name: 'render_contact_sheet',
    description: 'Generate a chronological QA thumbnail grid PNG to inspect framing, safe zones, and transitions.',
    inputSchema: {
      type: 'object',
      required: ['path', 'out'],
      properties: {
        path: { type: 'string' },
        out: { type: 'string' },
        tiles: { type: 'string', description: 'Grid size e.g. 3x2' },
        width: { type: 'number' },
      },
    },
  },
  {
    name: 'sync_multicam',
    description: 'Sync 2 camera recordings via clap transient & audio envelope cross-correlation (returns offsetSec).',
    inputSchema: {
      type: 'object',
      required: ['camA', 'camB'],
      properties: {
        camA: { type: 'string' },
        camB: { type: 'string' },
        window: { type: 'number', description: 'Seconds from start to analyze (default 35)' },
      },
    },
  },
  {
    name: 'select_takes',
    description: 'Detect silences + repeated/stumbled retakes ("2-second pause" workflow) and output reviewable CUT-LIST.md + edl.json.',
    inputSchema: {
      type: 'object',
      required: ['path', 'out'],
      properties: {
        path: { type: 'string' },
        out: { type: 'string' },
        transcript: { type: 'string' },
        lang: { type: 'string' },
        vocab: { type: 'string' },
        approve: { type: 'boolean' },
      },
    },
  },
  {
    name: 'match_color',
    description: 'Match camera exposure & color temperature against a reference camera without blowing out highlights.',
    inputSchema: {
      type: 'object',
      required: ['path', 'ref', 'out'],
      properties: {
        path: { type: 'string' },
        ref: { type: 'string' },
        out: { type: 'string' },
        dryRun: { type: 'boolean' },
      },
    },
  },
  {
    name: 'studio_projects',
    description: 'Headless Studio control (no web server required): list, inspect, voice, render MP4, or export layered CapCut for Studio projects.',
    inputSchema: {
      type: 'object',
      required: ['action'],
      properties: {
        action: { type: 'string', enum: ['list', 'show', 'voice', 'render', 'capcut'] },
        slug: { type: 'string' },
        quality: { type: 'string', enum: ['draft', 'standard'] },
        installCapCut: { type: 'boolean' },
        force: { type: 'boolean' },
      },
    },
  },
  {
    name: 'learn_rule',
    description: 'Step 6: Save a confirmed user critique as a permanent rule in rules/learned-rules.md and sync all AI model adapters.',
    inputSchema: {
      type: 'object',
      required: ['title', 'critique', 'rule', 'check'],
      properties: {
        id: { type: 'string', description: 'Optional rule ID like R007 (auto-incremented if omitted)' },
        title: { type: 'string' },
        critique: { type: 'string' },
        rule: { type: 'string' },
        check: { type: 'string' },
        supersedes: { type: 'string', description: 'Optional older rule ID replaced by this rule' },
      },
    },
  },
];

async function executeTool(name, args = {}) {
  switch (name) {
    case 'doctor':
      return runDoctor();
    case 'init_project':
      return cmdInitProject([args.slug], { source: args.source, ref: args.ref, link: args.link });
    case 'probe_video':
      return cmdProbe([args.path], { loudness: args.loudness });
    case 'extract_audio':
      return cmdExtractAudio([args.path], { out: args.out, format: args.format });
    case 'transcribe_media':
      return cmdTranscribe([args.path], { provider: args.provider, lang: args.lang, vocab: args.vocab, 'out-dir': args.outDir });
    case 'detect_silences':
      return cmdDetectSilences([args.path], {
        noise: args.noise,
        'min-silence': args.minSilence,
        pad: args.pad,
        out: args.out,
      });
    case 'analyze_reference':
      return cmdAnalyzeRef([args.path], {
        'out-dir': args.outDir,
        threshold: args.threshold,
        tiles: args.tiles,
      });
    case 'cut_video':
      return cmdCut([args.path], {
        edl: args.edl,
        out: args.out,
        'dry-run': args.dryRun,
        force: args.force,
        crf: args.crf,
      });
    case 'mix_audio':
      return cmdMixAudio([args.path], {
        out: args.out,
        bgm: args.bgm,
        'bgm-volume': args.bgmVolume,
        duck: args.duck,
        'fade-in': args.fadeIn,
        'fade-out': args.fadeOut,
        lufs: args.lufs,
        sfx: args.sfx,
        'dry-run': args.dryRun,
      });
    case 'burn_captions':
      return cmdCaption([args.path], {
        srt: args.srt,
        out: args.out,
        style: args.style,
        font: args.font,
        'dry-run': args.dryRun,
      });
    case 'export_video':
      return cmdExport([args.path], {
        out: args.out,
        preset: args.preset,
        fit: args.fit,
        'dry-run': args.dryRun,
      });
    case 'export_capcut_project':
      return cmdExportCapCut([], {
        name: args.name,
        video: args.video,
        edl: args.edl,
        'secondary-video': args.secondaryVideo,
        'secondary-offset': args.secondaryOffsetSec,
        layers: args.layers,
        voice: args.voice,
        bgm: args.bgm,
        'bgm-volume': args.bgmVolume,
        'fade-in': args.fadeIn,
        'fade-out': args.fadeOut,
        sfx: args.sfx,
        srt: args.srt,
        out: args.out,
        'install-capcut': args.installCapCut,
      });
    case 'sync_multicam':
      return cmdSyncMulticam([args.camA, args.camB], { window: args.window });
    case 'select_takes':
      return cmdSelectTakes([args.path], {
        out: args.out,
        transcript: args.transcript,
        lang: args.lang,
        vocab: args.vocab,
        approve: args.approve,
      });
    case 'match_color':
      return cmdMatchColor([args.path], { ref: args.ref, out: args.out, 'dry-run': args.dryRun });
    case 'studio_projects': {
      if (args.action === 'list') return cmdStudioList();
      if (args.action === 'show') return cmdStudioShow([args.slug]);
      if (args.action === 'voice') return cmdStudioVoice([args.slug], {});
      if (args.action === 'render') return cmdStudioRender([args.slug], { quality: args.quality, force: args.force });
      if (args.action === 'capcut') return cmdStudioCapCut([args.slug], { 'install-capcut': args.installCapCut });
      throw new Error(`Unsupported studio_projects action: ${args.action}`);
    }
    case 'render_contact_sheet':
      return cmdContactSheet([args.path], {
        out: args.out,
        tiles: args.tiles,
        width: args.width,
      });
    case 'learn_rule':
      return learnRule(args);
    default:
      throw new Error(`Unknown MCP tool: ${name}`);
  }
}

function send(msg) {
  process.stdout.write(JSON.stringify(msg) + '\n');
}

async function handleMessage(msg) {
  const { id, method, params } = msg;
  if (!method) return;

  // Notifications have no id and expect no reply
  if (method === 'notifications/initialized' || method === 'notifications/cancelled') {
    return;
  }

  try {
    if (method === 'initialize') {
      const requestedVersion = params?.protocolVersion || '2025-03-26';
      send({
        jsonrpc: '2.0',
        id,
        result: {
          protocolVersion: requestedVersion,
          capabilities: { tools: {} },
          serverInfo: SERVER_INFO,
        },
      });
      return;
    }

    if (method === 'ping') {
      send({ jsonrpc: '2.0', id, result: {} });
      return;
    }

    if (method === 'tools/list') {
      send({ jsonrpc: '2.0', id, result: { tools: TOOLS } });
      return;
    }

    if (method === 'tools/call') {
      const toolName = params?.name;
      const toolArgs = params?.arguments || {};
      try {
        const result = await executeTool(toolName, toolArgs);
        send({
          jsonrpc: '2.0',
          id,
          result: {
            content: [{ type: 'text', text: JSON.stringify(result, null, 2) }],
          },
        });
      } catch (err) {
        send({
          jsonrpc: '2.0',
          id,
          result: {
            isError: true,
            content: [{ type: 'text', text: JSON.stringify({ ok: false, error: err.message }, null, 2) }],
          },
        });
      }
      return;
    }

    if (id !== undefined) {
      send({
        jsonrpc: '2.0',
        id,
        error: { code: -32601, message: `Method not found: ${method}` },
      });
    }
  } catch (err) {
    if (id !== undefined) {
      send({
        jsonrpc: '2.0',
        id,
        error: { code: -32603, message: err.message },
      });
    }
  }
}

const rl = readline.createInterface({ input: process.stdin, crlfDelay: Infinity });
rl.on('line', (line) => {
  const trimmed = line.trim();
  if (!trimmed) return;
  try {
    const parsed = JSON.parse(trimmed);
    handleMessage(parsed);
  } catch (err) {
    send({ jsonrpc: '2.0', id: null, error: { code: -32700, message: `Parse error: ${err.message}` } });
  }
});
