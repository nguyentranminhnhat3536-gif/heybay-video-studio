/**
 * Universal Multi-AI Provider Connector (zero external dependencies).
 * Supports BOTH:
 *   1. Official Subscription Account CLIs (OAuth-logged-in): Claude Code CLI, Google Gemini CLI, OpenAI Codex CLI
 *   2. Direct API Providers: OpenAI, Anthropic Claude, Google Gemini, OpenRouter (300+ models),
 *      Groq, DeepSeek, Ollama / LM Studio / Custom OpenAI-compatible servers, and Offline Demo mode.
 */
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { findExecutable, loadDotEnv, REPO_ROOT } from '../../scripts/lib/media.mjs';

loadDotEnv(REPO_ROOT);

const CONFIG_PATH = path.join(REPO_ROOT, '.studio-config.json');

export function parseCustomHeaders(raw) {
  if (!raw) return {};
  if (typeof raw === 'object' && !Array.isArray(raw)) {
    const out = {};
    for (const [k, v] of Object.entries(raw)) {
      const key = String(k || '').trim();
      const val = String(v ?? '').trim();
      if (key && val) out[key] = val;
    }
    return out;
  }
  const out = {};
  for (const line of String(raw).split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed) continue;
    const idx = trimmed.indexOf(':');
    if (idx <= 0) continue;
    const key = trimmed.slice(0, idx).trim();
    const val = trimmed.slice(idx + 1).trim();
    if (key && val) out[key] = val;
  }
  return out;
}

export function maskCustomHeadersForPublic(raw) {
  if (!raw) return '';
  const sensitiveRe = /^(authorization|x-api-key|api-key|cookie)$/i;
  return String(raw)
    .split(/\r?\n/)
    .map((line) => {
      const trimmed = line.trim();
      if (!trimmed) return '';
      const idx = trimmed.indexOf(':');
      if (idx <= 0) return trimmed;
      const key = trimmed.slice(0, idx).trim();
      const val = trimmed.slice(idx + 1).trim();
      if (sensitiveRe.test(key) && val.length > 4) {
        return `${key}: •••${val.slice(-4)}`;
      }
      return `${key}: ${val}`;
    })
    .filter(Boolean)
    .join('\n');
}

export function detectCliTool(name) {
  if (process.platform === 'win32') {
    return findExecutable(`${name}.cmd`) || findExecutable(`${name}.exe`) || findExecutable(name);
  }
  return findExecutable(name);
}

export const PROVIDER_PRESETS = {
  'claude-cli': {
    id: 'claude-cli',
    label: 'Tài khoản Claude Pro/Max (Claude Code CLI — Không cần API Key)',
    protocol: 'cli',
    cliBinary: 'claude',
    baseUrl: '',
    defaultModel: 'sonnet',
    envKey: '',
    suggestedModels: ['sonnet', 'opus', 'haiku'],
    installHint: 'npm i -g @anthropic-ai/claude-code && claude login',
  },
  'gemini-cli': {
    id: 'gemini-cli',
    label: 'Tài khoản Google / Gemini (Gemini CLI — Miễn phí OAuth Google)',
    protocol: 'cli',
    cliBinary: 'gemini',
    baseUrl: '',
    defaultModel: 'gemini-2.5-flash',
    envKey: '',
    suggestedModels: ['gemini-2.5-flash', 'gemini-2.5-pro'],
    installHint: 'npm i -g @google/gemini-cli && gemini',
  },
  'codex-cli': {
    id: 'codex-cli',
    label: 'Tài khoản ChatGPT Plus/Pro (OpenAI Codex CLI — OAuth ChatGPT)',
    protocol: 'cli',
    cliBinary: 'codex',
    baseUrl: '',
    defaultModel: 'o4-mini',
    envKey: '',
    suggestedModels: ['o4-mini', 'gpt-4.1', 'gpt-5'],
    installHint: 'npm i -g @openai/codex && codex login',
  },
  openai: {
    id: 'openai',
    label: 'OpenAI API (GPT-4.1 / GPT-4o / o3-mini)',
    protocol: 'openai',
    baseUrl: 'https://api.openai.com/v1',
    defaultModel: 'gpt-4.1-mini',
    envKey: 'OPENAI_API_KEY',
    suggestedModels: ['gpt-4.1', 'gpt-4.1-mini', 'gpt-4o', 'gpt-4o-mini'],
  },
  anthropic: {
    id: 'anthropic',
    label: 'Anthropic Claude API / Managed Gateway (Sonnet / Opus / Haiku)',
    protocol: 'anthropic',
    baseUrl: 'https://api.anthropic.com/v1',
    defaultModel: 'claude-sonnet-4-6',
    envKey: 'ANTHROPIC_API_KEY',
    suggestedModels: [
      'claude-sonnet-4-6',
      'claude-sonnet-5-5',
      'claude-opus-4-6',
      'claude-haiku-4-5',
      'claude-sonnet-4-5',
      'claude-opus-4-1',
    ],
  },
  gemini: {
    id: 'gemini',
    label: 'Google Gemini API (2.5 Flash / 2.5 Pro)',
    protocol: 'gemini',
    baseUrl: 'https://generativelanguage.googleapis.com/v1beta',
    defaultModel: 'gemini-2.5-flash',
    envKey: 'GEMINI_API_KEY',
    suggestedModels: ['gemini-2.5-flash', 'gemini-2.5-pro', 'gemini-2.0-flash'],
  },
  openrouter: {
    id: 'openrouter',
    label: 'OpenRouter API (300+ Models — Claude, GPT, Gemini, DeepSeek, Qwen)',
    protocol: 'openai',
    baseUrl: 'https://openrouter.ai/api/v1',
    defaultModel: 'google/gemini-2.5-flash',
    envKey: 'OPENROUTER_API_KEY',
    suggestedModels: [
      'google/gemini-2.5-flash',
      'anthropic/claude-sonnet-4.5',
      'openai/gpt-4.1-mini',
      'deepseek/deepseek-chat-v3-0324',
      'qwen/qwen3-32b',
    ],
  },
  groq: {
    id: 'groq',
    label: 'Groq API (Siêu nhanh — Llama 3.3 / Qwen / Kimi)',
    protocol: 'openai',
    baseUrl: 'https://api.groq.com/openai/v1',
    defaultModel: 'llama-3.3-70b-versatile',
    envKey: 'GROQ_API_KEY',
    suggestedModels: ['llama-3.3-70b-versatile', 'qwen/qwen3-32b', 'moonshotai/kimi-k2-instruct'],
  },
  deepseek: {
    id: 'deepseek',
    label: 'DeepSeek API (V3 / Reasoner)',
    protocol: 'openai',
    baseUrl: 'https://api.deepseek.com/v1',
    defaultModel: 'deepseek-chat',
    envKey: 'DEEPSEEK_API_KEY',
    suggestedModels: ['deepseek-chat', 'deepseek-reasoner'],
  },
  ollama: {
    id: 'ollama',
    label: 'Ollama / LM Studio Local (100% Miễn phí trên máy/VPS)',
    protocol: 'openai',
    baseUrl: 'http://127.0.0.1:11434/v1',
    defaultModel: 'qwen2.5:14b',
    envKey: 'LOCAL_LLM_API_KEY',
    suggestedModels: ['qwen2.5:14b', 'llama3.1:8b', 'gemma3:12b', 'deepseek-r1:14b'],
  },
  custom: {
    id: 'custom',
    label: 'Custom OpenAI-Compatible Endpoint (Proxy / vLLM / LiteLLM)',
    protocol: 'openai',
    baseUrl: 'http://127.0.0.1:4000/v1',
    defaultModel: 'gpt-4o-mini',
    envKey: 'CUSTOM_LLM_API_KEY',
    suggestedModels: [],
  },
  demo: {
    id: 'demo',
    label: 'Offline Template Generator (Chạy thử không cần mạng/Key)',
    protocol: 'demo',
    baseUrl: '',
    defaultModel: 'offline-structured-v1',
    envKey: '',
    suggestedModels: ['offline-structured-v1'],
  },
};

function autoDetectProvider(saved) {
  if (saved.activeProvider && PROVIDER_PRESETS[saved.activeProvider]) return saved.activeProvider;
  for (const id of ['gemini', 'anthropic', 'openai', 'openrouter', 'groq', 'deepseek']) {
    const envKey = PROVIDER_PRESETS[id].envKey;
    if (saved.providers?.[id]?.apiKey || (envKey && process.env[envKey])) return id;
  }
  for (const id of ['claude-cli', 'gemini-cli', 'codex-cli']) {
    if (detectCliTool(PROVIDER_PRESETS[id].cliBinary)) return id;
  }
  return 'demo';
}

export function loadStudioConfig() {
  let saved = {};
  if (fs.existsSync(CONFIG_PATH)) {
    try {
      saved = JSON.parse(fs.readFileSync(CONFIG_PATH, 'utf8'));
    } catch {
      saved = {};
    }
  }
  const activeProvider = saved.activeProvider || autoDetectProvider(saved);
  const providers = {};
  for (const [id, preset] of Object.entries(PROVIDER_PRESETS)) {
    const s = saved.providers?.[id] || {};
    const envVal = preset.envKey ? process.env[preset.envKey] || '' : '';
    const cliPath = preset.cliBinary ? detectCliTool(preset.cliBinary) : null;
    const defaultHeaders = id === 'anthropic' ? process.env.ANTHROPIC_CUSTOM_HEADERS || '' : '';
    providers[id] = {
      id,
      label: preset.label,
      protocol: preset.protocol,
      cliBinary: preset.cliBinary || null,
      cliInstalled: Boolean(cliPath),
      cliPath: cliPath || null,
      installHint: preset.installHint || '',
      baseUrl: s.baseUrl || preset.baseUrl,
      model: s.model || preset.defaultModel,
      apiKey: s.apiKey || envVal || '',
      customHeaders: s.customHeaders !== undefined ? s.customHeaders : defaultHeaders,
      hasKey: Boolean(cliPath || s.apiKey || envVal || id === 'ollama' || id === 'demo'),
      suggestedModels: preset.suggestedModels,
    };
  }
  return {
    activeProvider,
    brand: {
      name: saved.brand?.name || 'HEYBAY TRAVEL',
      subtitle: saved.brand?.subtitle || 'Heyday Global • Đại lý vé cấp 1',
      hotline: saved.brand?.hotline || '036 503 6006',
      website: saved.brand?.website || 'heybay.vn • TP.HCM & Quảng Ngãi',
      primaryColor: saved.brand?.primaryColor || '#00B884',
      bgColor: saved.brand?.bgColor || '#081526',
    },
    providers,
  };
}

export function saveStudioConfig(patch) {
  const current = fs.existsSync(CONFIG_PATH) ? JSON.parse(fs.readFileSync(CONFIG_PATH, 'utf8')) : {};
  const next = {
    activeProvider: patch.activeProvider || current.activeProvider || autoDetectProvider(current),
    brand: { ...(current.brand || {}), ...(patch.brand || {}) },
    providers: { ...(current.providers || {}) },
  };
  if (patch.providers && typeof patch.providers === 'object') {
    for (const [id, val] of Object.entries(patch.providers)) {
      if (!PROVIDER_PRESETS[id]) continue;
      const prev = next.providers[id] || {};
      const updated = {
        baseUrl: val.baseUrl !== undefined ? String(val.baseUrl).trim() : prev.baseUrl,
        model: val.model !== undefined ? String(val.model).trim() : prev.model,
        customHeaders:
          val.customHeaders !== undefined
            ? String(val.customHeaders).trim()
            : prev.customHeaders || '',
      };
      if (val.apiKey !== undefined && !String(val.apiKey).startsWith('•••')) {
        updated.apiKey = String(val.apiKey).trim();
      } else if (prev.apiKey) {
        updated.apiKey = prev.apiKey;
      }
      next.providers[id] = updated;
    }
  }
  fs.writeFileSync(CONFIG_PATH, JSON.stringify(next, null, 2) + '\n', 'utf8');
  return getPublicConfig();
}

export function getPublicConfig() {
  const full = loadStudioConfig();
  const maskedProviders = {};
  for (const [id, p] of Object.entries(full.providers)) {
    maskedProviders[id] = {
      ...p,
      apiKey: p.apiKey ? `•••${p.apiKey.slice(-4)}` : '',
      customHeaders: maskCustomHeadersForPublic(p.customHeaders || ''),
    };
  }
  return {
    activeProvider: full.activeProvider,
    brand: full.brand,
    providers: maskedProviders,
  };
}

function readSharedRulesContext() {
  const parts = [];
  for (const rel of ['rules/quality-standards.md', 'rules/learned-rules.md']) {
    const p = path.join(REPO_ROOT, rel);
    if (fs.existsSync(p)) parts.push(fs.readFileSync(p, 'utf8'));
  }
  return parts.join('\n\n---\n\n');
}

function extractJsonBlock(text) {
  const raw = String(text || '').trim();
  const fenced = raw.match(/```(?:json)?\s*([\s\S]*?)```/i);
  const candidate = fenced ? fenced[1].trim() : raw;
  const firstBrace = candidate.indexOf('{');
  const lastBrace = candidate.lastIndexOf('}');
  if (firstBrace !== -1 && lastBrace > firstBrace) {
    return JSON.parse(candidate.slice(firstBrace, lastBrace + 1));
  }
  return JSON.parse(candidate);
}

function runCliWithStdin(binPath, args, stdinText, timeoutMs = 120000) {
  return new Promise((resolve, reject) => {
    const isWinCmd = process.platform === 'win32' && /\.(cmd|bat)$/i.test(binPath);
    const child = isWinCmd
      ? spawn('cmd.exe', ['/d', '/s', '/c', binPath, ...args], {
          cwd: REPO_ROOT,
          windowsHide: true,
          stdio: ['pipe', 'pipe', 'pipe'],
        })
      : spawn(binPath, args, {
          cwd: REPO_ROOT,
          windowsHide: true,
          stdio: ['pipe', 'pipe', 'pipe'],
        });

    let stdout = '';
    let stderr = '';
    const timer = setTimeout(() => {
      child.kill();
      reject(new Error(`CLI timed out after ${timeoutMs / 1000}s`));
    }, timeoutMs);

    child.stdout.on('data', (c) => (stdout += c.toString('utf8')));
    child.stderr.on('data', (c) => (stderr += c.toString('utf8')));
    child.on('error', (err) => {
      clearTimeout(timer);
      reject(err);
    });
    child.on('close', (code) => {
      clearTimeout(timer);
      if (code !== 0) {
        const msg = [stdout.trim(), stderr.trim()].filter(Boolean).join('\n') || `CLI exited with code ${code}`;
        reject(new Error(msg));
      } else {
        resolve(stdout.trim());
      }
    });

    child.stdin.write(stdinText, 'utf8');
    child.stdin.end();
  });
}

async function callAccountCli({ provider, systemPrompt, userPrompt }) {
  const binPath = detectCliTool(provider.cliBinary);
  if (!binPath) {
    throw new Error(
      `Chưa cài ${provider.cliBinary} CLI trên máy. Chạy lệnh: \`${provider.installHint}\` rồi bấm Test kết nối lại.`
    );
  }
  const combinedPrompt = `${systemPrompt}\n\n=== USER REQUEST ===\n${userPrompt}\n\nIMPORTANT: Return ONLY raw valid JSON with no markdown commentary outside the JSON.`;

  let args;
  if (provider.id === 'claude-cli') {
    args = ['-p', '--output-format', 'text', '--no-session-persistence', '--tools', ''];
    if (provider.model) args.push('--model', provider.model);
  } else if (provider.id === 'gemini-cli') {
    args = ['-p', ''];
    if (provider.model) args.push('-m', provider.model);
  } else if (provider.id === 'codex-cli') {
    args = ['exec', '-'];
    if (provider.model) args.push('--model', provider.model);
  } else {
    throw new Error(`Unsupported CLI provider: ${provider.id}`);
  }

  const content = await runCliWithStdin(binPath, args, combinedPrompt);
  return { provider: provider.id, model: provider.model, content };
}

async function callProviderRaw({ providerId, systemPrompt, userPrompt, jsonMode = true }) {
  const cfg = loadStudioConfig();
  const pid = providerId || cfg.activeProvider;
  const p = cfg.providers[pid];
  if (!p) throw new Error(`Unknown AI provider: ${pid}`);

  if (p.protocol === 'demo') {
    return { provider: pid, model: p.model, content: null, isDemo: true };
  }

  if (p.protocol === 'cli') {
    return callAccountCli({ provider: p, systemPrompt, userPrompt });
  }

  if (p.protocol === 'openai') {
    if (!p.apiKey && pid !== 'ollama' && pid !== 'custom') {
      throw new Error(`Chưa nhập API Key cho ${p.label}. Mở mục "Kết nối AI" để thêm key hoặc chọn Claude/Gemini/Codex CLI.`);
    }
    const base = p.baseUrl.replace(/\/$/, '');
    const endpoint = base.endsWith('/chat/completions') ? base : `${base}/chat/completions`;
    const headers = { ...parseCustomHeaders(p.customHeaders), 'Content-Type': 'application/json' };
    if (p.apiKey && !headers.Authorization) headers.Authorization = `Bearer ${p.apiKey}`;
    if (pid === 'openrouter') {
      headers['HTTP-Referer'] = 'https://github.com/ai-video-editor-kit';
      headers['X-Title'] = 'AI Video Studio';
    }
    const body = {
      model: p.model,
      temperature: 0.45,
      messages: [
        { role: 'system', content: systemPrompt },
        { role: 'user', content: userPrompt },
      ],
    };
    if (jsonMode && pid !== 'ollama') {
      body.response_format = { type: 'json_object' };
    }
    const res = await fetch(endpoint, { method: 'POST', headers, body: JSON.stringify(body) });
    if (!res.ok) {
      const text = await res.text();
      const err = new Error(`${p.label} lỗi (${res.status}): ${text.slice(0, 400)}`);
      err.status = res.status;
      err.rawError = text;
      throw err;
    }
    const data = await res.json();
    const content = data.choices?.[0]?.message?.content || '';
    return { provider: pid, model: p.model, content };
  }

  if (p.protocol === 'anthropic') {
    if (!p.apiKey) {
      throw new Error(`Chưa nhập ANTHROPIC_API_KEY (hoặc chuyển sang "Tài khoản Claude Pro/Max (CLI)" để dùng gói Claude sẵn có!).`);
    }
    const base = p.baseUrl.replace(/\/$/, '');
    const endpoint = base.endsWith('/messages') ? base : `${base}/messages`;
    const headers = {
      'x-api-key': p.apiKey,
      'anthropic-version': '2023-06-01',
      ...parseCustomHeaders(p.customHeaders),
      'Content-Type': 'application/json',
    };
    const res = await fetch(endpoint, {
      method: 'POST',
      headers,
      body: JSON.stringify({
        model: p.model,
        max_tokens: 4096,
        temperature: 0.45,
        system: systemPrompt,
        messages: [{ role: 'user', content: userPrompt }],
      }),
    });
    if (!res.ok) {
      const text = await res.text();
      let msg = text.slice(0, 400);
      try {
        const parsed = JSON.parse(text);
        if (parsed?.error?.message) msg = parsed.error.message;
      } catch {}
      const err = new Error(`Claude lỗi (${res.status}): ${msg}`);
      err.status = res.status;
      err.rawError = text;
      throw err;
    }
    const data = await res.json();
    const content = (data.content || []).map((c) => c.text || '').join('\n');
    return { provider: pid, model: p.model, content };
  }

  if (p.protocol === 'gemini') {
    if (!p.apiKey) {
      throw new Error(`Chưa nhập GEMINI_API_KEY (hoặc dùng "Tài khoản Google / Gemini CLI" miễn phí!).`);
    }
    const endpoint = `${p.baseUrl.replace(/\/$/, '')}/models/${encodeURIComponent(p.model)}:generateContent?key=${encodeURIComponent(p.apiKey)}`;
    const body = {
      systemInstruction: { parts: [{ text: systemPrompt }] },
      contents: [{ role: 'user', parts: [{ text: userPrompt }] }],
      generationConfig: {
        temperature: 0.45,
        ...(jsonMode ? { responseMimeType: 'application/json' } : {}),
      },
    };
    const res = await fetch(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });
    if (!res.ok) {
      throw new Error(`Gemini lỗi (${res.status}): ${(await res.text()).slice(0, 400)}`);
    }
    const data = await res.json();
    const content = data.candidates?.[0]?.content?.parts?.map((x) => x.text || '').join('\n') || '';
    return { provider: pid, model: p.model, content };
  }

  throw new Error(`Unsupported protocol: ${p.protocol}`);
}

export async function fetchProviderModels(providerId) {
  const cfg = loadStudioConfig();
  const pid = providerId || cfg.activeProvider;
  const p = cfg.providers[pid];
  if (!p) throw new Error(`Unknown AI provider: ${pid}`);

  if (p.protocol === 'demo' || p.protocol === 'cli') {
    const models = p.suggestedModels || [];
    return { ok: true, provider: pid, count: models.length, models };
  }

  if (p.protocol !== 'anthropic' && p.protocol !== 'openai') {
    const models = p.suggestedModels || [];
    return { ok: true, provider: pid, count: models.length, models };
  }

  const base = p.baseUrl.replace(/\/$/, '').replace(/\/(messages|chat\/completions)$/, '');
  const endpoint = `${base}/models`;
  const headers =
    p.protocol === 'anthropic'
      ? {
          'x-api-key': p.apiKey,
          'anthropic-version': '2023-06-01',
          ...parseCustomHeaders(p.customHeaders),
        }
      : {
          ...(p.apiKey ? { Authorization: `Bearer ${p.apiKey}` } : {}),
          ...parseCustomHeaders(p.customHeaders),
        };

  const res = await fetch(endpoint, { method: 'GET', headers });
  if (!res.ok) {
    throw new Error(`Không tải được /models (${res.status}): ${(await res.text()).slice(0, 300)}`);
  }
  const data = await res.json();
  const list = Array.isArray(data.data) ? data.data : Array.isArray(data.models) ? data.models : [];
  const models = [...new Set(list.map((m) => (typeof m === 'string' ? m : m?.id || m?.name)).filter(Boolean))];
  return { ok: true, provider: pid, endpoint, count: models.length, models };
}

export function importClaudeCodeSettings() {
  const claudeDir = path.join(os.homedir(), '.claude');
  const settingsPath = path.join(claudeDir, 'settings.json');
  if (!fs.existsSync(settingsPath)) {
    throw new Error(`Không tìm thấy file cấu hình Claude Code tại ${settingsPath}`);
  }
  const parsed = JSON.parse(fs.readFileSync(settingsPath, 'utf8'));
  const env = parsed.env || {};
  const baseUrl = String(env.ANTHROPIC_BASE_URL || 'https://api.anthropic.com/v1').trim();
  const apiKey = String(env.ANTHROPIC_AUTH_TOKEN || env.ANTHROPIC_API_KEY || '').trim();
  const model = String(env.ANTHROPIC_MODEL || 'claude-sonnet-4-6').trim();
  let customHeaders = String(env.ANTHROPIC_CUSTOM_HEADERS || '').trim();

  const deviceIdPath = path.join(claudeDir, 'zunef-device-id');
  if (!/x-device-id:/i.test(customHeaders) && fs.existsSync(deviceIdPath)) {
    const devId = fs.readFileSync(deviceIdPath, 'utf8').trim();
    if (devId) {
      customHeaders = [customHeaders, `X-Device-Id: ${devId}`].filter(Boolean).join('\n');
    }
  }

  const config = saveStudioConfig({
    activeProvider: 'anthropic',
    providers: {
      anthropic: { baseUrl, apiKey, model, customHeaders },
    },
  });
  return {
    ok: true,
    config,
    imported: { baseUrl, model, hasKey: Boolean(apiKey), hasCustomHeaders: Boolean(customHeaders) },
  };
}

export async function testProviderConnection(providerId) {
  const cfg = loadStudioConfig();
  const pid = providerId || cfg.activeProvider;
  if (pid === 'demo') {
    return { ok: true, provider: 'demo', model: 'offline-structured-v1', reply: 'Offline Template Generator sẵn sàng.' };
  }
  try {
    const res = await callProviderRaw({
      providerId: pid,
      systemPrompt: 'Reply strictly with valid JSON: {"status":"ok","message":"connected"}',
      userPrompt: 'Ping connection test.',
      jsonMode: true,
    });
    return { ok: true, provider: res.provider, model: res.model, reply: res.content.slice(0, 180) };
  } catch (err) {
    if (err.status === 429) {
      try {
        const m = await fetchProviderModels(pid);
        return {
          ok: true,
          quotaLimited: true,
          provider: pid,
          model: cfg.providers[pid]?.model || '',
          modelCount: m.count,
          reply: `Gateway & API Key hợp lệ (tải được ${m.count} model), nhưng gói hiện đang tạm hết hạn mức 5 giờ (429): ${err.message}`,
        };
      } catch {
        throw err;
      }
    }
    throw err;
  }
}

function buildOfflineDemoPlan({ topic, brand, language = 'vi', durationSec = 60 }) {
  const isVi = language === 'vi';
  const cleanTopic = String(topic || (isVi ? 'Mẹo bay suôn sẻ không bị trễ chuyến' : 'Smart Travel Checklist')).trim();
  const bName = brand?.name || 'HEYBAY TRAVEL';
  const hotline = brand?.hotline || '036 503 6006';
  const website = brand?.website || 'heybay.vn';

  return {
    title: cleanTopic,
    hookRationale: isVi
      ? 'Mở trực tiếp bằng rủi ro khách hay gặp trong 3 giây đầu để giữ chân người xem.'
      : 'Opens with an immediate pain-point hook in the first 3 seconds.',
    socialCaption: isVi
      ? `⚠️ ${cleanTopic.toUpperCase()}\n\nLưu ngay 3 điểm quan trọng để chuyến đi sắp tới luôn suôn sẻ!\n✅ 1. Kiểm tra kỹ điều kiện trước giờ bay\n✅ 2. Chuẩn bị sẵn giấy tờ & hành lý đúng chuẩn\n✅ 3. Liên hệ đại lý hỗ trợ ngay khi cần đổi lịch\n\n📞 Hotline: ${hotline}\n🌐 ${website}`
      : `⚠️ ${cleanTopic}\n\nSave this quick 3-step checklist before your next trip!\n📞 ${hotline} • ${website}`,
    scenes: [
      {
        id: 'scene-1',
        type: 'hero-alert',
        badge: isVi ? '⚠ LƯU Ý QUAN TRỌNG' : '⚠ ESSENTIAL GUIDE',
        badgeTone: 'red',
        headline: cleanTopic.toUpperCase(),
        subtext: isVi ? `3 điểm bắt buộc cần nhớ • ${bName}` : `3 must-know rules • ${bName}`,
        narration: isVi
          ? `${cleanTopic}! Đừng bỏ qua 3 lưu ý quan trọng sau đây để tránh gặp rắc rối không đáng có nhé.`
          : `${cleanTopic}! Don't miss these 3 essential rules before you go.`,
        caption: isVi
          ? `${cleanTopic}!\n3 lưu ý quan trọng ai cũng cần nhớ.`
          : `${cleanTopic}!\n3 essential rules to save right now.`,
        cards: [],
        durationSec: Math.round(durationSec * 0.16),
      },
      {
        id: 'scene-2',
        type: 'compare',
        badge: isVi ? 'ĐIỂM 01 / 03' : 'RULE 01 / 03',
        badgeTone: 'red',
        headline: isVi ? 'TRÁNH SAI LẦM PHỔ BIẾN' : 'AVOID THE #1 MISTAKE',
        narration: isVi
          ? 'Thứ nhất, tránh xử lý sát giờ khiến bạn bị động. Hãy kiểm tra trước ít nhất 24 giờ và chuẩn bị phương án đúng quy định.'
          : 'First, avoid last-minute surprises by checking official requirements 24 hours ahead.',
        caption: isVi
          ? '1. Kiểm tra quy định trước 24 giờ\nđể luôn chủ động và an toàn.'
          : '1. Verify requirements 24h ahead\nto stay completely prepared.',
        cards: [
          {
            tone: 'red',
            tag: isVi ? '✕ KHÔNG NÊN' : '✕ AVOID',
            title: isVi ? 'CHỦ QUAN ĐỂ SÁT GIỜ' : 'LAST-MINUTE GUESSING',
            desc: isVi ? 'Dễ phát sinh phí phạt, lỡ lịch hoặc bị giữ lại kiểm tra.' : 'Leads to avoidable fees and delays.',
          },
          {
            tone: 'green',
            tag: isVi ? '✓ NÊN LÀM' : '✓ DO THIS',
            title: isVi ? 'KIỂM TRA TRƯỚC 24 GIỜ' : 'PREPARE 24H EARLY',
            desc: isVi ? 'Chủ động xác nhận thông tin rõ ràng để đi thẳng cực nhanh.' : 'Confirm details early for a smooth trip.',
          },
        ],
        durationSec: Math.round(durationSec * 0.24),
      },
      {
        id: 'scene-3',
        type: 'checklist',
        badge: isVi ? 'ĐIỂM 02 & 03 / 03' : 'RULES 02 & 03',
        badgeTone: 'amber',
        headline: isVi ? 'CHECKLIST XỬ LÝ NHANH' : 'QUICK ACTION CHECKLIST',
        narration: isVi
          ? 'Thứ hai, luôn giữ giấy tờ và thông tin đặt chỗ sẵn trên điện thoại. Thứ ba, nếu có thay đổi đột xuất, hãy liên hệ ngay đầu mối hỗ trợ uy tín để xử lý kịp thời.'
          : 'Second, keep confirmations handy on your phone. Third, contact your support team early if plans change.',
        caption: isVi
          ? '2–3. Chuẩn bị sẵn thông tin & liên hệ\nđầu mối hỗ trợ ngay khi cần đổi lịch.'
          : '2–3. Keep docs ready & contact support\nearly whenever plans shift.',
        cards: [
          {
            tone: 'amber',
            icon: '!',
            title: isVi ? 'LƯU SẴN THÔNG TIN QUAN TRỌNG' : 'KEEP KEY INFO READY',
            desc: isVi ? 'Lưu mã đặt chỗ, giấy tờ định danh và kiểm tra lại tên chính xác.' : 'Save booking code and ID documents offline.',
          },
          {
            tone: 'green',
            icon: '✓',
            title: isVi ? 'XÁC NHẬN QUY ĐỊNH MỚI NHẤT' : 'VERIFY LATEST POLICY',
            desc: isVi ? 'Cập nhật thay đổi từ hãng để không mất thời gian tại quầy.' : 'Stay updated with latest airline rules.',
          },
          {
            tone: 'green',
            icon: '★',
            title: isVi ? 'NHỜ ĐẠI LÝ HỖ TRỢ TRỌN GÓI' : 'GET FULL AGENT SUPPORT',
            desc: isVi ? 'Xử lý nhanh đổi vé, thêm hành lý, chọn chỗ và hoàn hủy.' : 'Fast help with changes, baggage & seating.',
          },
        ],
        durationSec: Math.round(durationSec * 0.36),
      },
      {
        id: 'scene-4',
        type: 'cta',
        badge: isVi ? '📌 LƯU NGAY VIDEO NÀY' : '📌 SAVE FOR LATER',
        badgeTone: 'green',
        headline: bName,
        subtext: brand?.subtitle || '',
        narration: isVi
          ? `Lưu ngay video này cho chuyến đi sắp tới. Cần hỗ trợ trọn gói, nhắn ngay cho ${bName} qua hotline ${hotline} nhé!`
          : `Save this video for your next trip, and message ${bName} at ${hotline} for full support!`,
        caption: isVi
          ? `Lưu ngay video • Nhắn ${bName}\nHotline: ${hotline}`
          : `Save this • Message ${bName}\nHotline: ${hotline}`,
        cards: [
          {
            tone: 'green',
            title: isVi ? 'Hỗ trợ tư vấn & đặt vé trọn gói' : 'Full booking & travel support',
            desc: `${hotline} • ${website}`,
          },
        ],
        durationSec: Math.round(durationSec * 0.24),
      },
    ],
  };
}

export async function generateScriptWithAI({ topic, brief, brand, language = 'vi', durationSec = 60, aspect = '9:16', providerId }) {
  const rules = readSharedRulesContext();
  const systemPrompt = `You are a world-class short-form video scriptwriter and motion graphics director working inside AI Video Studio.
Follow these house quality standards and learned rules strictly:
${rules}

You MUST return ONLY a valid JSON object matching this exact schema:
{
  "title": "Short compelling video title",
  "hookRationale": "Why the first 3 seconds hook the viewer",
  "socialCaption": "Ready-to-post Facebook/TikTok caption with emojis, bullet points, and brand CTA",
  "scenes": [
    {
      "id": "scene-1",
      "type": "hero-alert | compare | meters | checklist | cta",
      "badge": "Short uppercase pill badge",
      "badgeTone": "red | green | amber",
      "headline": "Short bold punchy headline (max 2 lines)",
      "subtext": "Optional short subtitle / source tag",
      "narration": "Natural spoken voiceover text in target language",
      "caption": "Clean 2-line display caption matching narration",
      "cards": [
        { "tone": "red | green | amber", "icon": "✕ | ✓ | !", "tag": "Optional short badge", "title": "Card title", "desc": "Short 1-sentence description", "barPct": 65 }
      ],
      "formula": "Optional highlight bar text for meters scene",
      "limitLabel": "Optional label for meters scene",
      "limitValue": "Optional value for meters scene",
      "durationSec": 10
    }
  ]
}
Keep 4 to 5 crisp visual scenes totaling ~${durationSec} seconds. Never fabricate legal/regulatory facts.`;

  const userPrompt = `Create a complete structured video script & storyboard:
- Topic: ${topic}
- Extra Brief / Notes: ${brief || '(none)'}
- Brand: ${brand?.name || 'HEYBAY TRAVEL'} (${brand?.subtitle || ''}) | Hotline: ${brand?.hotline || ''} | Website: ${brand?.website || ''}
- Language: ${language === 'vi' ? 'Vietnamese' : 'English'}
- Format: ${aspect}, Target duration: ~${durationSec}s`;

  const res = await callProviderRaw({ providerId, systemPrompt, userPrompt, jsonMode: true });
  if (res.isDemo) {
    return {
      provider: res.provider,
      model: res.model,
      plan: buildOfflineDemoPlan({ topic, brand, language, durationSec }),
    };
  }
  const plan = extractJsonBlock(res.content);
  if (!Array.isArray(plan.scenes) || plan.scenes.length === 0) {
    throw new Error('AI response did not include valid `scenes` array.');
  }
  return { provider: res.provider, model: res.model, plan };
}

export async function reviseProjectWithAI({ project, critique, providerId }) {
  const res = await chatEditProjectWithAI({
    project,
    history: [],
    message: `Chê bản nháp (Bước 5): ${critique}`,
    providerId,
  });
  return {
    provider: res.provider,
    model: res.model,
    revision: {
      revisionSummary: res.reply,
      suggestedLearnedRule: res.suggestedLearnedRule,
      updatedProject: res.updatedProject,
    },
  };
}

/**
 * Conversational Video Editor Copilot (Left Chat <-> Right Live Preview).
 * Handles creating new scripts, editing scenes/text/colors/audio, answering questions,
 * and distilling Step 6 learned rules from user critiques.
 */
export async function chatEditProjectWithAI({ project, history = [], message, providerId }) {
  const rules = readSharedRulesContext();
  const systemPrompt = `You are the conversational AI Video Director & Editor inside AI Video Studio (Left pane = Chat, Right pane = Live Video Preview).
Respond in the user's language (Vietnamese if they write Vietnamese). Be concise, crisp, and practical.
Always respect these editing standards and learned rules:
${rules}

You MUST return ONLY a valid JSON object with this exact shape:
{
  "reply": "Clear concise response to the user explaining what you drafted or changed on the live preview (or answering their question). Mention key scenes/changes in bullet points.",
  "changed": true,
  "suggestedAction": null,
  "suggestedLearnedRule": null,
  "updatedProject": {
    "title": "...",
    "status": "draft",
    "aspect": "9:16",
    "brand": { ... },
    "audio": { ... },
    "hookRationale": "...",
    "socialCaption": "...",
    "scenes": [
      {
        "id": "scene-1",
        "type": "hero-alert | compare | meters | checklist | cta",
        "badge": "...",
        "badgeTone": "red | green | amber",
        "headline": "...",
        "subtext": "...",
        "narration": "...",
        "caption": "...",
        "limitLabel": "...",
        "limitValue": "...",
        "formula": "...",
        "cards": [{ "tone": "red|green|amber", "icon": "✓|✕|!", "tag": "...", "title": "...", "desc": "...", "barPct": 65 }],
        "overlays": [{ "id": "ov-1", "kind": "sticker|arrow", "text": "CHÚ Ý", "tone": "red|amber|green|cyan", "x": 620, "y": 320, "scale": 1, "rotate": 0, "opacity": 1 }],
        "animation": "slide-up | pop | zoom-in | slide-left | fade | none",
        "transition": "none | dissolve | black | slide | zoom | flash",
        "transitionDur": 0.35,
        "mirror": false,
        "speed": 1,
        "durationSec": 10
      }
    ],
    "adjustments": {
      "filter": "none | clear | cinema | warm | vivid | mono",
      "brightness": 0,
      "contrast": 0,
      "saturation": 0,
      "temp": 0,
      "vignette": 0
    },
    "markers": [{ "id": "mk-1", "timeSec": 0, "label": "Hook" }]
  }
}

Rules for your JSON output:
- If the user asks to create a NEW video script/topic, populate \`updatedProject\` with 4–5 crisp visual scenes, set \`status: "draft"\` (Step 3 approval gate!), keep Vietnamese diacritics 100% accurate, avoid cheesy emoji clutter inside motion-graphic headlines, and explain the draft in \`reply\`.
- If the user asks to tweak the current video (change colors, apply LUT filters/adjustments like cinema/warm/mono, set transitions like slide/zoom/black, mirror/speed a scene, add arrow/sticker overlays, change font Be Vietnam Pro/Montserrat/Anton, change voiceEngine piper-vi-female/piper-vi-male, captionStyle karaoke/box/clean-yellow, shorten script, adjust BGM volume/ducking/fade-out, change aspect ratio 9:16 vs 16:9), preserve untouched scenes/fields and apply ONLY the requested edits into \`updatedProject\`.
- If the user just asks a question or says "hi" without requesting an edit, set \`changed: false\` and \`updatedProject: null\`.
- \`suggestedAction\` can be null or one of: "approve", "generate-voice", "render-mp4", "export-capcut".
- If the user gives a reusable craft critique (Step 5), optionally include \`suggestedLearnedRule: { "title": "...", "critique": "...", "rule": "...", "check": "..." }\` so they can save it with 1 click (Step 6).`;

  const compactProject = {
    title: project.title,
    status: project.status,
    aspect: project.aspect,
    language: project.language,
    brand: project.brand,
    audio: project.audio,
    adjustments: project.adjustments,
    markers: project.markers,
    socialCaption: project.socialCaption,
    scenes: project.scenes.map(({ layout, ...sc }) => sc),
  };

  const recentChat = history
    .slice(-6)
    .map((m) => `${m.role === 'user' ? 'USER' : 'AI'}: ${m.text}`)
    .join('\n');

  const userPrompt = `CURRENT PROJECT STATE (shown in Live Preview right now):\n${JSON.stringify(compactProject, null, 2)}\n\nRECENT CHAT:\n${recentChat || '(new session)'}\n\nNEW USER MESSAGE:\n${message}`;

  const res = await callProviderRaw({ providerId, systemPrompt, userPrompt, jsonMode: true });

  if (res.isDemo) {
    const lower = message.toLowerCase();
    if (/tạo video|làm video|viết kịch bản|chủ đề|script/i.test(lower)) {
      const topic = message.replace(/^(hãy|giúp tôi|tạo video|làm video|viết kịch bản)\s*(về|chủ đề)?\s*/i, '').trim() || message;
      const plan = buildOfflineDemoPlan({ topic, brand: project.brand, language: project.language, durationSec: 60 });
      return {
        provider: res.provider,
        model: res.model,
        reply: `Tôi đã dựng bản nháp **${plan.scenes.length} cảnh (~60s)** cho chủ đề "${plan.title}" ngay trên khung Preview bên phải! *(Đang ở chế độ Offline Demo — bấm chọn **Tài khoản Claude CLI / Gemini / OpenAI** ở góc trên để AI viết sâu và chi tiết hơn nữa!)*`,
        changed: true,
        suggestedAction: 'approve',
        suggestedLearnedRule: null,
        updatedProject: { ...compactProject, ...plan, status: 'draft' },
      };
    }
    if (/duyệt|ok|approve/i.test(lower)) {
      return {
        provider: res.provider,
        model: res.model,
        reply: 'Đã chuyển trạng thái dự án sang **✓ Đã duyệt (Bước 3)**. Bạn có thể bấm **🔊 Tạo Voice**, **📦 Xuất CapCut Tách Lớp**, hoặc **🎬 Render MP4** ngay ở thanh trên!',
        changed: true,
        suggestedAction: 'render-mp4',
        suggestedLearnedRule: null,
        updatedProject: { ...compactProject, status: 'approved' },
      };
    }
    return {
      provider: res.provider,
      model: res.model,
      reply: `Tôi đang ở chế độ **Offline Demo**. Hãy bấm vào nút chọn model AI ở góc trên để kích hoạt **Tài khoản Claude Pro/Max (CLI)** đang cài sẵn trên máy bạn (hoặc Gemini/OpenAI/OpenRouter) — lúc đó bạn chat yêu cầu sửa bất kỳ chi tiết nào (màu chữ, lời thoại, rút ngắn cảnh, đổi nhạc) tôi sẽ sửa trực tiếp trên khung Preview ngay lập tức!`,
      changed: false,
      suggestedAction: null,
      suggestedLearnedRule: null,
      updatedProject: null,
    };
  }

  const parsed = extractJsonBlock(res.content);
  return {
    provider: res.provider,
    model: res.model,
    reply: String(parsed.reply || 'Đã cập nhật bản xem trước bên phải!'),
    changed: Boolean(parsed.changed && parsed.updatedProject),
    suggestedAction: parsed.suggestedAction || null,
    suggestedLearnedRule: parsed.suggestedLearnedRule || null,
    updatedProject: parsed.updatedProject || null,
  };
}
