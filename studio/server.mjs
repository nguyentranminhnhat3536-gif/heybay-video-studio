#!/usr/bin/env node
/**
 * AI Video Studio — Universal Multi-AI Web App Server (Zero External Dependencies).
 * Runs locally (`npm run studio` -> http://127.0.0.1:3456) or on any VPS
 * (`HOST=0.0.0.0 PORT=3456 STUDIO_ACCESS_TOKEN=secret npm run studio`).
 */
import crypto from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { ensureDir, loadDotEnv, REPO_ROOT, runProcess } from '../scripts/lib/media.mjs';
import { runDoctor } from '../scripts/doctor.mjs';
import { learnRule } from '../scripts/learn-rule.mjs';
import { cmdCut, cmdDetectSilences } from '../scripts/video-kit.mjs';
import {
  chatEditProjectWithAI,
  fetchProviderModels,
  generateScriptWithAI,
  getPublicConfig,
  importClaudeCodeSettings,
  reviseProjectWithAI,
  saveStudioConfig,
  testProviderConnection,
} from './lib/ai-providers.mjs';
import {
  ensureStarterProject,
  listProjects,
  loadProject,
  resolveProjectDir,
  sanitizeSlug,
  saveProject,
} from './lib/project-store.mjs';
import {
  ensureDefaultAudioStems,
  exportStudioCapCutLayered,
  generateVoiceoverForProject,
  renderStudioMp4,
} from './lib/renderer.mjs';
import {
  assertCompanyId,
  buildCompanyBundleZip,
  COMPANIES,
  COMPANY_IDS,
  createCompanyProject,
  deleteCompanyProject,
  ensureCompanyWorkspaces,
  getCompanyDetail,
  getCompanyProject,
  getCompanyWorkspaceRoot,
  getVpsDataDir,
  listCompanies,
  listCompanyProjects,
  resolveSafeProjectFile,
  runCompanyEngineAction,
  saveCompanyProject,
  saveUploadedCompanyAsset,
  validateCompanySpec,
} from './lib/company-workspaces.mjs';

loadDotEnv(REPO_ROOT);

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const PUBLIC_DIR = path.join(__dirname, 'public');

const HOST = process.env.HOST || '127.0.0.1';
const PORT = Number(process.env.PORT || 3456);

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.md': 'text/markdown; charset=utf-8',
  '.txt': 'text/plain; charset=utf-8',
  '.zip': 'application/zip',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.svg': 'image/svg+xml',
  '.mp4': 'video/mp4',
  '.webm': 'video/webm',
  '.wav': 'audio/wav',
  '.mp3': 'audio/mpeg',
  '.m4a': 'audio/mp4',
  '.srt': 'text/plain; charset=utf-8',
};

// In-memory async job tracker with FIFO heavy-render serialization (protects VPS RAM!)
const jobs = new Map();
let renderChain = Promise.resolve();

function createJob(type, slug, runner, { company = null, serialize = false } = {}) {
  const id = crypto.randomUUID().slice(0, 12);
  const job = {
    id,
    type,
    slug,
    company,
    status: serialize ? 'queued' : 'running',
    pct: serialize ? 1 : 2,
    message: serialize ? 'Đang xếp hàng xử lý trên VPS...' : 'Đang khởi động...',
    startedAt: new Date().toISOString(),
    finishedAt: null,
    result: null,
    error: null,
  };
  jobs.set(id, job);

  const exec = () => {
    job.status = 'running';
    job.pct = Math.max(job.pct, 3);
    return Promise.resolve()
      .then(() =>
        runner((update) => {
          if (update.pct !== undefined) job.pct = update.pct;
          if (update.message) job.message = update.message;
        })
      )
      .then((result) => {
        job.status = 'done';
        job.pct = 100;
        job.result = result;
        job.finishedAt = new Date().toISOString();
      })
      .catch((err) => {
        job.status = 'failed';
        job.error = err.message || String(err);
        job.finishedAt = new Date().toISOString();
      });
  };

  if (serialize) {
    renderChain = renderChain.then(exec, exec);
  } else {
    exec();
  }

  return job;
}

function sendJson(res, status, data) {
  const body = JSON.stringify(data);
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Content-Length': Buffer.byteLength(body),
    'Cache-Control': 'no-store',
  });
  res.end(body);
}

function readJsonBody(req, maxBytes = 25 * 1024 * 1024) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let size = 0;
    req.on('data', (chunk) => {
      size += chunk.length;
      if (size > maxBytes) {
        reject(new Error('Payload exceeds limit.'));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => {
      const raw = Buffer.concat(chunks).toString('utf8');
      if (!raw.trim()) return resolve({});
      try {
        resolve(JSON.parse(raw));
      } catch (err) {
        reject(new Error(`Invalid JSON body: ${err.message}`));
      }
    });
    req.on('error', reject);
  });
}

function serveFile(req, res, filePath) {
  if (!fs.existsSync(filePath) || fs.statSync(filePath).isDirectory()) {
    res.writeHead(404);
    res.end('Not found');
    return;
  }
  const ext = path.extname(filePath).toLowerCase();
  const contentType = MIME[ext] || 'application/octet-stream';
  const stat = fs.statSync(filePath);

  // Support HTTP Range headers for smooth HTML5 video/audio scrubbing!
  const range = req.headers.range;
  if (range) {
    const m = range.match(/bytes=(\d*)-(\d*)/);
    if (m) {
      const start = m[1] ? Number(m[1]) : 0;
      const end = m[2] ? Math.min(Number(m[2]), stat.size - 1) : stat.size - 1;
      if (start <= end && start < stat.size) {
        res.writeHead(206, {
          'Content-Range': `bytes ${start}-${end}/${stat.size}`,
          'Accept-Ranges': 'bytes',
          'Content-Length': end - start + 1,
          'Content-Type': contentType,
        });
        fs.createReadStream(filePath, { start, end }).pipe(res);
        return;
      }
    }
  }

  res.writeHead(200, {
    'Content-Type': contentType,
    'Content-Length': stat.size,
    'Accept-Ranges': 'bytes',
    'Cache-Control': ext === '.html' || ext === '.js' || ext === '.css' ? 'no-store' : 'public, max-age=60',
  });
  fs.createReadStream(filePath).pipe(res);
}

function readRawBody(req, maxBytes = 250 * 1024 * 1024) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let size = 0;
    req.on('data', (chunk) => {
      size += chunk.length;
      if (size > maxBytes) {
        reject(new Error('Upload payload exceeds limit.'));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => resolve(Buffer.concat(chunks)));
    req.on('error', reject);
  });
}

function extractBearerToken(req, urlObj) {
  const authHeader = String(req.headers.authorization || '').trim();
  if (authHeader.toLowerCase().startsWith('bearer ')) return authHeader.slice(7).trim();
  const xTok = String(req.headers['x-studio-token'] || req.headers['x-access-token'] || '').trim();
  if (xTok) return xTok;
  return String(urlObj.searchParams.get('token') || '').trim();
}

function resolveAuth(req, urlObj, tokens) {
  const anyEnabled = Boolean(tokens.admin || tokens.heysoft || tokens.heybay);
  if (!anyEnabled) {
    return { ok: true, role: 'admin', companies: [...COMPANY_IDS], authEnabled: false };
  }
  const supplied = extractBearerToken(req, urlObj);
  if (!supplied) return { ok: false, authEnabled: true };
  if (tokens.admin && supplied === tokens.admin) {
    return { ok: true, role: 'admin', companies: [...COMPANY_IDS], authEnabled: true };
  }
  if (tokens.heysoft && supplied === tokens.heysoft) {
    return { ok: true, role: 'company', companies: ['heysoft'], authEnabled: true };
  }
  if (tokens.heybay && supplied === tokens.heybay) {
    return { ok: true, role: 'company', companies: ['heybay'], authEnabled: true };
  }
  return { ok: false, authEnabled: true };
}

export function createStudioServer(options = {}) {
  const dataDir = getVpsDataDir(options.dataDir);
  const tokens = {
    admin: options.accessToken !== undefined ? String(options.accessToken) : String(process.env.STUDIO_ACCESS_TOKEN || ''),
    heysoft: options.heysoftToken !== undefined ? String(options.heysoftToken) : String(process.env.HEYSOFT_ACCESS_TOKEN || ''),
    heybay: options.heybayToken !== undefined ? String(options.heybayToken) : String(process.env.HEYBAY_ACCESS_TOKEN || ''),
  };

  ensureStarterProject();
  ensureCompanyWorkspaces(dataDir);

  return http.createServer(async (req, res) => {
    const urlObj = new URL(req.url, `http://${req.headers.host || 'localhost'}`);
    const pathname = decodeURIComponent(urlObj.pathname);
    const method = req.method || 'GET';

    try {
      // Public liveness probe for Docker / Nginx / VPS healthchecks (exposes no private data)
      if (pathname === '/api/health' && method === 'GET') {
        return sendJson(res, 200, {
          ok: true,
          service: 'ai-video-studio-vps',
          version: '2.0.0',
          companies: COMPANY_IDS,
          authEnabled: Boolean(tokens.admin || tokens.heysoft || tokens.heybay),
        });
      }

      // Scoped Multi-Company VPS Access Token Guard on /api/*
      const auth = resolveAuth(req, urlObj, tokens);
      if (pathname.startsWith('/api/') && !auth.ok) {
        return sendJson(res, 401, {
          ok: false,
          error: 'Unauthorized (STUDIO_ACCESS_TOKEN, HEYSOFT_ACCESS_TOKEN, or HEYBAY_ACCESS_TOKEN required).',
        });
      }

      if (pathname === '/api/auth/whoami' && method === 'GET') {
        return sendJson(res, 200, {
          ok: true,
          role: auth.role,
          companies: auth.companies,
          authEnabled: auth.authEnabled,
        });
      }

      // =========================================================================
      // MULTI-COMPANY ISOLATED WORKSPACES API (HEYSOFT vs HEYBAY — R020)
      // =========================================================================
      if (pathname === '/api/companies' && method === 'GET') {
        return sendJson(res, 200, {
          ok: true,
          role: auth.role,
          companies: listCompanies(auth.companies, dataDir),
        });
      }

      const kitMatch = pathname.match(/^\/api\/kits\/(heysoft|heybay)\/download$/);
      if (kitMatch && method === 'GET') {
        const companyId = assertCompanyId(kitMatch[1]);
        if (!auth.companies.includes(companyId)) {
          return sendJson(res, 403, { ok: false, error: `Token không có quyền truy cập gói của ${companyId} (R020).` });
        }
        const zipPath = COMPANIES[companyId].kitZipPath;
        if (!fs.existsSync(zipPath)) {
          return sendJson(res, 404, { ok: false, error: `Chưa đóng gói ${path.basename(zipPath)}. Chạy npm run pack:sales trên server.` });
        }
        const st = fs.statSync(zipPath);
        res.writeHead(200, {
          'Content-Type': 'application/zip',
          'Content-Disposition': `attachment; filename="${path.basename(zipPath)}"`,
          'Content-Length': st.size,
          'Cache-Control': 'no-store',
        });
        fs.createReadStream(zipPath).pipe(res);
        return;
      }

      const compMatch = pathname.match(/^\/api\/companies\/([^/]+)(?:\/(.*))?$/);
      if (compMatch) {
        const companyId = assertCompanyId(compMatch[1]);
        const rest = compMatch[2] || '';
        if (!auth.companies.includes(companyId)) {
          return sendJson(res, 403, {
            ok: false,
            error: `Chặn truy cập chéo công ty (R020): token hiện tại chỉ được phép truy cập ${auth.companies.join(', ')}.`,
          });
        }

        if (!rest && method === 'GET') {
          return sendJson(res, 200, { ok: true, company: getCompanyDetail(companyId, dataDir) });
        }

        if (rest === 'logo' && method === 'GET') {
          const logoPath = path.join(COMPANIES[companyId].companyDir, 'company', 'logo.png');
          return serveFile(req, res, logoPath);
        }

        const demoMatch = rest.match(/^demos\/(.+)$/);
        if (demoMatch && method === 'GET') {
          const ws = getCompanyWorkspaceRoot(companyId, dataDir);
          const demoRoot = path.resolve(ws, 'STYLE MẪU');
          const filePath = path.resolve(demoRoot, path.basename(demoMatch[1]));
          if (!filePath.startsWith(demoRoot + path.sep)) {
            return sendJson(res, 403, { ok: false, error: 'Forbidden path' });
          }
          return serveFile(req, res, filePath);
        }

        if (rest === 'projects' && method === 'GET') {
          return sendJson(res, 200, {
            ok: true,
            company: companyId,
            projects: listCompanyProjects(companyId, dataDir),
          });
        }

        if (rest === 'projects' && method === 'POST') {
          const body = await readJsonBody(req);
          const created = createCompanyProject(companyId, body, dataDir);
          return sendJson(res, 201, { ok: true, project: created });
        }

        const cProjMatch = rest.match(/^projects\/([^/]+)(?:\/(.*))?$/);
        if (cProjMatch) {
          const slug = sanitizeSlug(cProjMatch[1]);
          const pSub = cProjMatch[2] || '';

          if (!pSub && method === 'GET') {
            return sendJson(res, 200, { ok: true, project: getCompanyProject(companyId, slug, dataDir) });
          }
          if (!pSub && method === 'PUT') {
            const body = await readJsonBody(req);
            const payload = body.content && typeof body.content === 'object' ? body.content : body;
            const saved = saveCompanyProject(companyId, slug, payload, dataDir);
            return sendJson(res, 200, saved);
          }
          if (!pSub && method === 'DELETE') {
            return sendJson(res, 200, deleteCompanyProject(companyId, slug, dataDir));
          }
          if (pSub === 'validate' && method === 'POST') {
            const body = await readJsonBody(req);
            const existing = getCompanyProject(companyId, slug, dataDir);
            const spec = body.content && typeof body.content === 'object' ? body.content : existing.content;
            const ws = getCompanyWorkspaceRoot(companyId, dataDir);
            const v = validateCompanySpec(companyId, spec, path.join(ws, '_lam-viec', slug));
            return sendJson(res, 200, { ok: v.ok, validation: v });
          }
          if (pSub === 'upload' && method === 'POST') {
            const ct = String(req.headers['content-type'] || '').toLowerCase();
            let filename = String(req.headers['x-filename'] || urlObj.searchParams.get('filename') || 'upload.bin');
            let target = String(req.headers['x-target'] || urlObj.searchParams.get('target') || 'asset');
            let buf;
            if (ct.includes('application/json')) {
              const body = await readJsonBody(req, 120 * 1024 * 1024);
              filename = String(body.filename || filename);
              target = String(body.target || target);
              const b64 = String(body.dataUrl || body.base64 || '').replace(/^data:[^;]+;base64,/, '');
              if (!b64) return sendJson(res, 400, { ok: false, error: 'Missing base64 or dataUrl payload.' });
              buf = Buffer.from(b64, 'base64');
            } else {
              buf = await readRawBody(req);
            }
            const saved = saveUploadedCompanyAsset(companyId, slug, { target, filename, buffer: buf }, dataDir);
            return sendJson(res, 200, saved);
          }
          if (pSub === 'preview' && method === 'POST') {
            const body = await readJsonBody(req);
            const job = createJob(
              `${companyId}-preview`,
              slug,
              (onProgress) => runCompanyEngineAction(companyId, slug, 'preview', body, dataDir, onProgress),
              { company: companyId, serialize: true }
            );
            return sendJson(res, 202, { ok: true, job });
          }
          if (pSub === 'approve' && method === 'POST') {
            const body = await readJsonBody(req);
            const resApprove = await runCompanyEngineAction(companyId, slug, 'approve', body, dataDir);
            return sendJson(res, 200, resApprove);
          }
          if (pSub === 'deliver' && method === 'POST') {
            const body = await readJsonBody(req);
            const job = createJob(
              `${companyId}-deliver`,
              slug,
              (onProgress) => runCompanyEngineAction(companyId, slug, 'deliver', body, dataDir, onProgress),
              { company: companyId, serialize: true }
            );
            return sendJson(res, 202, { ok: true, job });
          }
          if (pSub === 'qa' && method === 'POST') {
            const body = await readJsonBody(req);
            const resQa = await runCompanyEngineAction(companyId, slug, 'qa', body, dataDir);
            return sendJson(res, 200, resQa);
          }
          if (pSub === 'download-bundle' && method === 'GET') {
            const { zipPath, zipName } = await buildCompanyBundleZip(companyId, slug, dataDir);
            const st = fs.statSync(zipPath);
            res.writeHead(200, {
              'Content-Type': 'application/zip',
              'Content-Disposition': `attachment; filename="${zipName}"`,
              'Content-Length': st.size,
              'Cache-Control': 'no-store',
            });
            fs.createReadStream(zipPath).pipe(res);
            return;
          }
          const fileMatch = pSub.match(/^files\/(work|product|source|broll)\/(.+)$/);
          if (fileMatch && method === 'GET') {
            const abs = resolveSafeProjectFile(companyId, slug, fileMatch[1], fileMatch[2], dataDir);
            return serveFile(req, res, abs);
          }
        }
        return sendJson(res, 404, { ok: false, error: `Unknown company endpoint: ${pathname}` });
      }

      // Company-scoped tokens can only access /api/companies/:own, /api/jobs (filtered), /api/auth/whoami, /api/doctor
      if (auth.role === 'company' && pathname.startsWith('/api/') && !pathname.startsWith('/api/jobs') && pathname !== '/api/doctor') {
        return sendJson(res, 403, { ok: false, error: 'Admin STUDIO_ACCESS_TOKEN required for global Studio NLE endpoints.' });
      }

      // --- SYSTEM & MULTI-AI CONFIG API ---
      if (pathname === '/api/doctor' && method === 'GET') {
        return sendJson(res, 200, await runDoctor());
      }

      if (pathname === '/api/config' && method === 'GET') {
        return sendJson(res, 200, { ok: true, config: getPublicConfig() });
      }

      if (pathname === '/api/config' && method === 'POST') {
        const body = await readJsonBody(req);
        const updated = saveStudioConfig(body);
        return sendJson(res, 200, { ok: true, config: updated });
      }

      if (pathname === '/api/config/test' && method === 'POST') {
        const body = await readJsonBody(req);
        const out = await testProviderConnection(body.providerId);
        return sendJson(res, 200, out);
      }

      if (pathname === '/api/config/models' && method === 'POST') {
        const body = await readJsonBody(req);
        const out = await fetchProviderModels(body.providerId);
        return sendJson(res, 200, out);
      }

      if (pathname === '/api/config/import-claude-settings' && method === 'POST') {
        const out = importClaudeCodeSettings();
        return sendJson(res, 200, out);
      }

      if (pathname === '/api/rules' && method === 'GET') {
        const learnedPath = path.join(REPO_ROOT, 'rules', 'learned-rules.md');
        const content = fs.existsSync(learnedPath) ? fs.readFileSync(learnedPath, 'utf8') : '';
        return sendJson(res, 200, { ok: true, content });
      }

      if (pathname === '/api/rules/learn' && method === 'POST') {
        const body = await readJsonBody(req);
        const out = learnRule(body);
        return sendJson(res, 200, out);
      }

      // --- JOBS API (company-isolated when scoped token is used) ---
      if (pathname === '/api/jobs' && method === 'GET') {
        const list = [...jobs.values()]
          .filter((j) => auth.role === 'admin' || (j.company && auth.companies.includes(j.company)))
          .reverse()
          .slice(0, 30);
        return sendJson(res, 200, { ok: true, jobs: list });
      }

      const jobMatch = pathname.match(/^\/api\/jobs\/([a-zA-Z0-9-]+)$/);
      if (jobMatch && method === 'GET') {
        const job = jobs.get(jobMatch[1]);
        if (!job) return sendJson(res, 404, { ok: false, error: 'Job not found' });
        if (auth.role !== 'admin' && (!job.company || !auth.companies.includes(job.company))) {
          return sendJson(res, 403, { ok: false, error: 'Forbidden job access across companies (R020).' });
        }
        return sendJson(res, 200, { ok: true, job });
      }

      // --- PROJECTS CRUD ---
      if (pathname === '/api/projects' && method === 'GET') {
        return sendJson(res, 200, { ok: true, projects: listProjects() });
      }

      if (pathname === '/api/projects' && method === 'POST') {
        const body = await readJsonBody(req);
        const slug = sanitizeSlug(body.slug || body.title || `project-${Date.now()}`);
        const cfg = getPublicConfig();
        const created = saveProject(
          {
            slug,
            title: body.title || slug,
            aspect: body.aspect || '9:16',
            language: body.language || 'vi',
            brand: body.brand || cfg.brand,
            scenes: body.scenes || [
              {
                id: 'scene-1',
                type: 'hero-alert',
                badge: '⚠ ĐIỂM CHÍNH',
                badgeTone: 'red',
                headline: body.title || 'TIÊU ĐỀ VIDEO MỚI',
                subtext: cfg.brand?.name || 'HEYBAY TRAVEL',
                narration: 'Nhập lời thoại mở đầu hoặc bấm AI Viết Kịch Bản để tạo tự động.',
                caption: 'Nhập lời thoại hoặc để AI tự viết kịch bản!',
                cards: [],
                durationSec: 6,
              },
            ],
          },
          slug
        );
        return sendJson(res, 201, { ok: true, project: created });
      }

      // --- PROJECT-SCOPED ROUTES ---
      const projMatch = pathname.match(/^\/api\/projects\/([^/]+)(?:\/(.*))?$/);
      if (projMatch) {
        const slug = sanitizeSlug(projMatch[1]);
        const sub = projMatch[2] || '';

        if (!sub && method === 'GET') {
          const project = loadProject(slug);
          if (!project) return sendJson(res, 404, { ok: false, error: `Project not found: ${slug}` });
          return sendJson(res, 200, { ok: true, project });
        }

        if (!sub && method === 'PUT') {
          const body = await readJsonBody(req);
          const saved = saveProject({ ...body, slug }, slug);
          return sendJson(res, 200, { ok: true, project: saved });
        }

        if (!sub && method === 'DELETE') {
          const all = listProjects();
          if (all.length <= 1) {
            return sendJson(res, 400, { ok: false, error: 'Không thể xóa dự án duy nhất đang có.' });
          }
          const { dir } = resolveProjectDir(slug);
          if (!fs.existsSync(dir)) return sendJson(res, 404, { ok: false, error: 'Project not found' });
          fs.rmSync(dir, { recursive: true, force: true });
          return sendJson(res, 200, { ok: true, deletedSlug: slug, projects: listProjects() });
        }

        if (sub === 'duplicate' && method === 'POST') {
          const project = loadProject(slug);
          if (!project) return sendJson(res, 404, { ok: false, error: 'Project not found' });
          const body = await readJsonBody(req);
          const newSlug = sanitizeSlug(body.slug || `${slug}-copy-${Date.now().toString(36).slice(-4)}`);
          const srcDir = resolveProjectDir(slug).dir;
          const dstDir = resolveProjectDir(newSlug).dir;
          if (fs.existsSync(srcDir) && srcDir !== dstDir) {
            fs.cpSync(srcDir, dstDir, { recursive: true, force: true });
          }
          const cloned = saveProject(
            {
              ...project,
              slug: newSlug,
              title: body.title || `${project.title} (Bản sao)`,
              status: 'draft',
              artifacts: {},
            },
            newSlug
          );
          return sendJson(res, 201, { ok: true, project: cloned, projects: listProjects() });
        }

        // Conversational AI Chat (Left Chat <-> Right Live Preview)
        if (sub === 'chat' && method === 'POST') {
          const project = loadProject(slug);
          if (!project) return sendJson(res, 404, { ok: false, error: 'Project not found' });
          const body = await readJsonBody(req);
          const message = String(body.message || '').trim();
          if (!message) return sendJson(res, 400, { ok: false, error: 'Empty chat message.' });

          const history = Array.isArray(project.chatHistory) ? project.chatHistory : [];
          const resAi = await chatEditProjectWithAI({
            project,
            history,
            message,
            providerId: body.providerId,
          });

          const userMsg = {
            id: crypto.randomUUID().slice(0, 8),
            role: 'user',
            text: message,
            timestamp: new Date().toISOString(),
          };
          const aiMsg = {
            id: crypto.randomUUID().slice(0, 8),
            role: 'assistant',
            text: resAi.reply,
            provider: resAi.provider,
            model: resAi.model,
            changed: resAi.changed,
            suggestedAction: resAi.suggestedAction,
            suggestedLearnedRule: resAi.suggestedLearnedRule,
            timestamp: new Date().toISOString(),
          };

          let nextData = { ...project, chatHistory: [...history, userMsg, aiMsg] };
          if (resAi.changed && resAi.updatedProject) {
            const { chatHistory: _ch, previousSnapshot: _ps, ...snapshot } = project;
            const oldLayoutById = new Map(project.scenes.map((s) => [s.id, s.layout]));
            const mergedScenes = (resAi.updatedProject.scenes || project.scenes).map((sc) => ({
              ...sc,
              layout: sc.layout || oldLayoutById.get(sc.id) || undefined,
            }));
            nextData = {
              ...nextData,
              ...resAi.updatedProject,
              brand: { ...project.brand, ...(resAi.updatedProject.brand || {}) },
              audio: { ...project.audio, ...(resAi.updatedProject.audio || {}) },
              backdrop: { ...project.backdrop, ...(resAi.updatedProject.backdrop || {}) },
              scenes: mergedScenes,
              previousSnapshot: snapshot,
            };
          }

          const saved = saveProject(nextData, slug);
          return sendJson(res, 200, {
            ok: true,
            provider: resAi.provider,
            model: resAi.model,
            changed: resAi.changed,
            message: aiMsg,
            project: saved,
          });
        }

        if (sub === 'chat' && method === 'DELETE') {
          const project = loadProject(slug);
          if (!project) return sendJson(res, 404, { ok: false, error: 'Project not found' });
          const saved = saveProject({ ...project, chatHistory: [] }, slug);
          return sendJson(res, 200, { ok: true, project: saved });
        }

        if (sub === 'undo' && method === 'POST') {
          const project = loadProject(slug);
          if (!project) return sendJson(res, 404, { ok: false, error: 'Project not found' });
          if (!project.previousSnapshot) {
            return sendJson(res, 400, { ok: false, error: 'Không có bản trước để hoàn tác.' });
          }
          const restored = saveProject(
            {
              ...project.previousSnapshot,
              chatHistory: project.chatHistory,
              previousSnapshot: null,
            },
            slug
          );
          return sendJson(res, 200, { ok: true, project: restored });
        }

        // Step 1-3: AI Generate Script & Storyboard
        if (sub === 'ai-script' && method === 'POST') {
          const project = loadProject(slug);
          if (!project) return sendJson(res, 404, { ok: false, error: 'Project not found' });
          const body = await readJsonBody(req);
          const { provider, model, plan } = await generateScriptWithAI({
            topic: body.topic || project.title,
            brief: body.brief || '',
            brand: body.brand || project.brand,
            language: body.language || project.language,
            durationSec: Number(body.durationSec || 60),
            aspect: body.aspect || project.aspect,
            providerId: body.providerId,
          });
          const updated = saveProject(
            {
              ...project,
              title: plan.title || project.title,
              status: 'draft', // Always reset to draft so Step 3 Approval Gate stays clear!
              aspect: body.aspect || project.aspect,
              language: body.language || project.language,
              hookRationale: plan.hookRationale || '',
              socialCaption: plan.socialCaption || '',
              scenes: plan.scenes,
            },
            slug
          );
          return sendJson(res, 200, { ok: true, provider, model, project: updated });
        }

        // Step 5: AI Concrete Critique -> Revision Plan & Optional Apply
        if (sub === 'ai-revise' && method === 'POST') {
          const project = loadProject(slug);
          if (!project) return sendJson(res, 404, { ok: false, error: 'Project not found' });
          const body = await readJsonBody(req);
          if (!body.critique) return sendJson(res, 400, { ok: false, error: 'Missing critique text.' });
          const { provider, model, revision } = await reviseProjectWithAI({
            project,
            critique: body.critique,
            providerId: body.providerId,
          });
          let nextProject = project;
          if (body.apply && revision.updatedProject) {
            nextProject = saveProject(
              {
                ...project,
                ...revision.updatedProject,
                brand: { ...project.brand, ...(revision.updatedProject.brand || {}) },
                audio: { ...project.audio, ...(revision.updatedProject.audio || {}) },
              },
              slug
            );
          }
          return sendJson(res, 200, { ok: true, provider, model, revision, project: nextProject });
        }

        // Upload custom backdrop image / voiceover / BGM (base64 JSON payload -> zero multipart dependency!)
        if (sub === 'upload' && method === 'POST') {
          const project = loadProject(slug);
          if (!project) return sendJson(res, 404, { ok: false, error: 'Project not found' });
          const body = await readJsonBody(req, 60 * 1024 * 1024);
          const { kind, filename, dataBase64 } = body;
          if (!kind || !filename || !dataBase64) {
            return sendJson(res, 400, { ok: false, error: 'Requires kind (backdrop|voice|bgm), filename, and dataBase64.' });
          }
          const { dir } = resolveProjectDir(slug);
          const rawDir = ensureDir(path.join(dir, 'raw'));
          const ext = path.extname(filename).toLowerCase().replace(/[^.a-z0-9]/g, '') || '.bin';
          const safeName = `${sanitizeSlug(kind)}-${Date.now()}${ext}`;
          const destAbs = path.join(rawDir, safeName);
          const cleanB64 = String(dataBase64).replace(/^data:[^;]+;base64,/, '');
          fs.writeFileSync(destAbs, Buffer.from(cleanB64, 'base64'));
          let relPath = `raw/${safeName}`;

          // Normalize browser-recorded WebM/OGG/M4A voice or BGM into broadcast-ready 48kHz stereo WAV for CapCut & HyperFrames!
          if ((kind === 'voice' || kind === 'bgm') && /\.(webm|ogg|m4a|aac|opus)$/i.test(ext)) {
            const wavName = safeName.replace(/\.[^.]+$/, '.wav');
            const wavAbs = path.join(rawDir, wavName);
            await runProcess('ffmpeg', ['-y', '-i', destAbs, '-vn', '-ar', '48000', '-ac', '2', wavAbs]);
            relPath = `raw/${wavName}`;
          }

          const patch = { ...project };
          if (kind === 'backdrop') {
            const isVid = /\.(mp4|webm|mov|mkv)$/i.test(ext);
            patch.backdrop = isVid
              ? { ...project.backdrop, video: relPath }
              : { ...project.backdrop, image: relPath, video: '' };
          } else if (kind === 'backdrop-video') {
            patch.backdrop = { ...project.backdrop, video: relPath };
          } else if ((kind === 'scene-bg' || kind === 'scene-video') && body.sceneIdx !== undefined && patch.scenes[Number(body.sceneIdx)]) {
            const isVid = kind === 'scene-video' || /\.(mp4|webm|mov|mkv)$/i.test(ext);
            patch.scenes = patch.scenes.map((s, i) =>
              i === Number(body.sceneIdx)
                ? isVid
                  ? { ...s, bgVideo: relPath }
                  : { ...s, bgImage: relPath, bgVideo: '' }
                : s
            );
          } else if (kind === 'overlay-image' && body.sceneIdx !== undefined && patch.scenes[Number(body.sceneIdx)]) {
            const idx = Number(body.sceneIdx);
            const ovs = [...(patch.scenes[idx].overlays || [])];
            ovs.push({
              id: `ov-${Date.now().toString(36)}`,
              kind: 'image',
              src: relPath,
              text: '',
              tone: 'cyan',
              x: patch.aspect === '16:9' ? 1420 : 720,
              y: patch.aspect === '16:9' ? 420 : 520,
              scale: 1,
              rotate: 0,
              opacity: 1,
            });
            patch.scenes = patch.scenes.map((s, i) => (i === idx ? { ...s, overlays: ovs } : s));
          } else if (kind === 'voice') {
            patch.audio = { ...project.audio, voiceMode: 'upload', voiceFile: relPath };
          } else if (kind === 'bgm') {
            patch.audio = { ...project.audio, bgmEnabled: true, bgmFile: relPath };
          }
          const saved = saveProject(patch, slug);
          return sendJson(res, 200, { ok: true, relPath, project: saved });
        }

        // Import Talking-Head / Raw Video & Auto-Cut Silences
        if (sub === 'import-footage' && method === 'POST') {
          const project = loadProject(slug);
          if (!project) return sendJson(res, 404, { ok: false, error: 'Project not found' });
          const body = await readJsonBody(req, 120 * 1024 * 1024);
          if (!body.filename || !body.dataBase64) {
            return sendJson(res, 400, { ok: false, error: 'Requires filename and dataBase64.' });
          }
          const { dir } = resolveProjectDir(slug);
          const rawDir = ensureDir(path.join(dir, 'raw'));
          const workDir = ensureDir(path.join(dir, 'work'));
          const ext = path.extname(body.filename).toLowerCase().replace(/[^.a-z0-9]/g, '') || '.mp4';
          const rawPath = path.join(rawDir, `footage-${Date.now()}${ext}`);
          fs.writeFileSync(rawPath, Buffer.from(String(body.dataBase64).replace(/^data:[^;]+;base64,/, ''), 'base64'));

          const job = createJob('import-footage', slug, async (onProgress) => {
            onProgress({ pct: 20, message: 'Đang quét khoảng lặng & đoạn nói vấp...' });
            const edlPath = path.join(workDir, 'auto-silence-edl.json');
            const det = await cmdDetectSilences([rawPath], { out: edlPath });
            const edl = JSON.parse(fs.readFileSync(edlPath, 'utf8'));
            edl.status = 'approved';
            fs.writeFileSync(edlPath, JSON.stringify(edl, null, 2), 'utf8');

            onProgress({ pct: 60, message: `Đang cắt gọt ${det.silenceCount || 0} khoảng lặng bằng FFmpeg...` });
            const cleanName = `clean-footage-${Date.now()}.mp4`;
            const cleanAbs = path.join(workDir, cleanName);
            const cutRes = await cmdCut([rawPath], { edl: edlPath, out: cleanAbs });
            const relClean = `work/${cleanName}`;

            const next = { ...project };
            if (body.sceneIdx !== undefined && next.scenes[Number(body.sceneIdx)]) {
              const sIdx = Number(body.sceneIdx);
              next.scenes = next.scenes.map((s, i) =>
                i === sIdx ? { ...s, bgVideo: relClean, durationSec: Math.max(2, Number(cutRes.actualDurationSec.toFixed(2))) } : s
              );
            } else {
              next.backdrop = { ...next.backdrop, video: relClean };
              if (body.useAudio !== false) {
                const wavName = `footage-voice-${Date.now()}.wav`;
                await runProcess('ffmpeg', ['-y', '-i', cleanAbs, '-vn', '-ar', '48000', '-ac', '2', path.join(workDir, wavName)]);
                next.audio = { ...next.audio, voiceMode: 'upload', voiceFile: `work/${wavName}` };
              }
            }
            const saved = saveProject(next, slug);
            onProgress({ pct: 100, message: `Xong! Đã cắt gọn còn ${cutRes.actualDurationSec}s.` });
            return { ok: true, trimmedDurationSec: cutRes.actualDurationSec, silenceCount: det.silenceCount || 0, project: saved };
          });
          return sendJson(res, 202, { ok: true, job });
        }

        // Stream default built-in Lo-fi BGM on demand (so Play works even before first Render!)
        if (sub === 'default-bgm.wav' && method === 'GET') {
          const project = loadProject(slug);
          if (!project) return sendJson(res, 404, { ok: false, error: 'Project not found' });
          const { dir } = resolveProjectDir(slug);
          const { bgmPath } = ensureDefaultAudioStems(dir, Math.max(15, project.totalDurationSec || 45));
          return serveFile(req, res, bgmPath);
        }

        // Fast Single-Scene Voice Regeneration (2s)
        const scVoiceMatch = sub.match(/^scenes\/(\d+)\/generate-voice$/);
        if (scVoiceMatch && method === 'POST') {
          const project = loadProject(slug);
          if (!project) return sendJson(res, 404, { ok: false, error: 'Project not found' });
          const onlySceneIdx = Number(scVoiceMatch[1]);
          const job = createJob('voice-scene', slug, (onProgress) =>
            generateVoiceoverForProject(project, onProgress, { onlySceneIdx })
          );
          return sendJson(res, 202, { ok: true, job });
        }

        // Generate TTS Voiceover Job
        if (sub === 'generate-voice' && method === 'POST') {
          const project = loadProject(slug);
          if (!project) return sendJson(res, 404, { ok: false, error: 'Project not found' });
          const job = createJob('voice', slug, (onProgress) => generateVoiceoverForProject(project, onProgress));
          return sendJson(res, 202, { ok: true, job });
        }

        // Render MP4 Job (Full HD Standard | Fast 720p Draft | Single-Scene 5s Preview)
        if (sub === 'render-mp4' && method === 'POST') {
          const project = loadProject(slug);
          if (!project) return sendJson(res, 404, { ok: false, error: 'Project not found' });
          const body = await readJsonBody(req);
          const isScenePreview = body.sceneIndex !== undefined && body.sceneIndex !== null;
          if (!isScenePreview && project.status !== 'approved' && !body.force) {
            return sendJson(res, 409, {
              ok: false,
              error: 'Cổng duyệt Bước 3: Hãy bấm "Duyệt bản nháp" trước khi Xuất MP4 toàn bộ (hoặc dùng "Xem thử cảnh này").',
            });
          }
          const job = createJob('render-mp4', slug, (onProgress) =>
            renderStudioMp4(project, {
              quality: body.quality || 'standard',
              resolution: body.resolution || null,
              fps: body.fps || null,
              sceneIndex: isScenePreview ? Number(body.sceneIndex) : null,
              onProgress,
            })
          );
          return sendJson(res, 202, { ok: true, job });
        }

        // Export Layered CapCut Project Job
        if (sub === 'export-capcut' && method === 'POST') {
          const project = loadProject(slug);
          if (!project) return sendJson(res, 404, { ok: false, error: 'Project not found' });
          const body = await readJsonBody(req);
          const job = createJob('export-capcut', slug, (onProgress) =>
            exportStudioCapCutLayered(project, { installCapCut: Boolean(body.installCapCut), onProgress })
          );
          return sendJson(res, 202, { ok: true, job });
        }

        // Download Layered CapCut Project as portable .zip
        if (sub === 'download-capcut' && method === 'GET') {
          const project = loadProject(slug);
          if (!project) return sendJson(res, 404, { ok: false, error: 'Project not found' });
          const { dir } = resolveProjectDir(slug);
          const outputDir = path.resolve(dir, 'output');
          const rawCapCut = String(project.artifacts?.capcutDir || `${slug}_CapCut_Layered`);
          const folderName = rawCapCut.split(/[\\/]/).filter(Boolean).pop() || `${slug}_CapCut_Layered`;
          const capcutAbsDir = path.resolve(outputDir, folderName);
          if (!capcutAbsDir.startsWith(outputDir + path.sep) || !fs.existsSync(capcutAbsDir)) {
            return sendJson(res, 404, { ok: false, error: 'Chưa có dự án CapCut tách lớp. Hãy bấm "Xuất CapCut Tách Lớp" trước.' });
          }
          const zipPath = path.resolve(outputDir, `${folderName}.zip`);
          if (!zipPath.startsWith(outputDir + path.sep)) {
            return sendJson(res, 403, { ok: false, error: 'Forbidden path' });
          }
          if (process.platform === 'win32') {
            await runProcess('powershell', [
              '-NoProfile',
              '-Command',
              `Compress-Archive -Path '${capcutAbsDir.replace(/'/g, "''")}' -DestinationPath '${zipPath.replace(/'/g, "''")}' -Force`,
            ]);
          } else {
            await runProcess('python3', [
              '-c',
              'import os,sys,zipfile\nsrc,dst=sys.argv[1],sys.argv[2]\nroot=os.path.basename(src)\nzf=zipfile.ZipFile(dst,"w",zipfile.ZIP_DEFLATED)\nfor dp,_,fns in os.walk(src):\n for fn in fns:\n  fp=os.path.join(dp,fn)\n  zf.write(fp,os.path.join(root,os.path.relpath(fp,src)))\nzf.close()',
              capcutAbsDir,
              zipPath,
            ]);
          }
          const stat = fs.statSync(zipPath);
          res.writeHead(200, {
            'Content-Type': 'application/zip',
            'Content-Disposition': `attachment; filename="${folderName}.zip"`,
            'Content-Length': stat.size,
            'Cache-Control': 'no-store',
          });
          fs.createReadStream(zipPath).pipe(res);
          return;
        }

        // Serve project media assets cleanly (backdrop, voice, bgm, rendered MP4, QA contact sheet)
        if (sub.startsWith('files/') && method === 'GET') {
          const rel = sub.slice('files/'.length);
          const { dir } = resolveProjectDir(slug);
          const target = path.resolve(dir, rel);
          if (!target.startsWith(path.resolve(dir) + path.sep)) {
            return sendJson(res, 403, { ok: false, error: 'Forbidden path' });
          }
          return serveFile(req, res, target);
        }
      }

      // --- MULTI-COMPANY PORTAL ROUTES (/portal, /heysoft, /heybay) ---
      if (['/portal', '/portal/', '/heysoft', '/heysoft/', '/heybay', '/heybay/'].includes(pathname)) {
        return serveFile(req, res, path.join(PUBLIC_DIR, 'portal.html'));
      }

      // --- STATIC STUDIO FRONTEND ---
      let staticRel = pathname === '/' ? 'index.html' : pathname.replace(/^\/+/, '');
      const targetStatic = path.resolve(PUBLIC_DIR, staticRel);
      if (!targetStatic.startsWith(path.resolve(PUBLIC_DIR))) {
        res.writeHead(403);
        return res.end('Forbidden');
      }
      return serveFile(req, res, targetStatic);
    } catch (err) {
      const code = Number(err?.statusCode) || 500;
      return sendJson(res, code, { ok: false, error: err.message || String(err) });
    }
  });
}

if (process.argv[1] && path.resolve(process.argv[1]) === path.resolve(__filename)) {
  const server = createStudioServer();
  server.listen(PORT, HOST, () => {
    console.log(`\n  AI Video Studio VPS Server running at http://${HOST}:${PORT}`);
    console.log(`  Portal Đa Công Ty (R020): http://${HOST}:${PORT}/portal  |  /heysoft  |  /heybay`);
    console.log(`  Workspace Data Dir: ${getVpsDataDir()}`);
    if (process.env.STUDIO_ACCESS_TOKEN || process.env.HEYSOFT_ACCESS_TOKEN || process.env.HEYBAY_ACCESS_TOKEN) {
      console.log('  VPS Security: Scoped Access Tokens enabled (Admin / HeySoft / HeyBay)');
    }
    console.log('  Press Ctrl+C to stop.\n');
  });
}
