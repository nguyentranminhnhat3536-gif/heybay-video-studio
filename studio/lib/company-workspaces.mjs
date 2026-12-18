/**
 * Multi-Company Isolated VPS Workspace Manager (`heysoft` vs `heybay` — R020).
 * Manages strictly separated 3-folder workspaces, style catalogs, validation,
 * Preview-Before-Render gates (R017), real company render engines (`heysoft-editorial.mjs`
 * & `explainer.mjs`), mandatory QA gates, and UTF-8 3-folder handoff ZIP downloads.
 */
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { ensureDir, findExecutable, REPO_ROOT, runProcess } from '../../scripts/lib/media.mjs';
import { validateContent as validateExplainerContent } from '../../skills/standalone-video-editor/explainer/lib/content.mjs';
import { loadProject as loadExplainerProject, previewStatus as explainerPreviewStatus } from '../../skills/standalone-video-editor/explainer/lib/pipeline.mjs';
import { writePortableCapCutInstaller } from '../../scripts/capcut-export.mjs';
import { sanitizeSlug } from './project-store.mjs';

export const EXPLAINER_SCRIPT = path.join(
  REPO_ROOT,
  'skills',
  'standalone-video-editor',
  'scripts',
  'explainer.mjs'
);

export const COMPANIES = {
  heybay: {
    id: 'heybay',
    name: 'HeyBay',
    subtitle: 'Đại lý Vé Máy Bay Cấp 1 & Tư Vấn Hành Trình B2C',
    domain: 'heybay.vn',
    zaloDisplay: '0365 036 006',
    engine: 'explainer',
    contentFile: 'NOI-DUNG.json',
    colors: {
      primary: '#32B67A',
      accent: '#7FD8A8',
      button: '#2F9E1F',
      bgDark: '#081526',
      surface: '#0F223A',
    },
    rulesSummary: [
      'Không gian riêng cho HeyBay (CONG-TY.txt = heybay).',
      'Cấm báo giá vé cố định và cấm nói "cam kết 100%" — dùng "nhắn để báo giá hôm nay".',
      'Ảnh nền giữ màu gốc (bgOverlay: "neutral", R012); cấm emoji trên đồ họa (R009).',
      'Không đọc số điện thoại thành tiếng — hiển thị viên Zalo 0365 036 006 (R016).',
      'Bắt buộc duyệt bản xem trước (R017) trước khi render & xuất kèm dự án CapCut.',
    ],
    companyDir: path.join(REPO_ROOT, 'skills', 'sales-video-pipeline', 'companies', 'heybay'),
    wsTemplateDir: path.join(REPO_ROOT, 'workspace'),
    kitZipPath: path.join(REPO_ROOT, 'dist', 'heybay-sales-video-kit.zip'),
  },
};

export const COMPANY_IDS = Object.keys(COMPANIES);

export function getVpsDataDir(override) {
  return path.resolve(override || process.env.VPS_DATA_DIR || path.join(REPO_ROOT, 'vps-data'));
}

export function assertCompanyId(companyId) {
  const id = String(companyId || '').toLowerCase().trim();
  if (!COMPANIES[id]) {
    const err = new Error(`Công ty không hợp lệ: "${companyId}". Chỉ hỗ trợ: ${COMPANY_IDS.join(', ')}.`);
    err.statusCode = 404;
    throw err;
  }
  return id;
}

export function getCompanyWorkspaceRoot(companyId, dataDir) {
  const id = assertCompanyId(companyId);
  const root = getVpsDataDir(dataDir);
  const ws = path.resolve(root, id);
  if (!ws.startsWith(root + path.sep)) {
    throw new Error('Invalid company workspace path.');
  }
  return ws;
}

function copyMissingTree(src, dst) {
  if (!fs.existsSync(src)) return;
  ensureDir(dst);
  for (const entry of fs.readdirSync(src, { withFileTypes: true })) {
    const s = path.join(src, entry.name);
    const d = path.join(dst, entry.name);
    if (entry.isDirectory()) {
      copyMissingTree(s, d);
    } else if (!fs.existsSync(d)) {
      fs.copyFileSync(s, d);
    }
  }
}

export function ensureCompanyWorkspaces(dataDir) {
  const root = getVpsDataDir(dataDir);
  ensureDir(root);
  const qualityAndLearned = ['rules/quality-standards.md', 'rules/learned-rules.md']
    .map((f) => path.join(REPO_ROOT, f))
    .filter((p) => fs.existsSync(p))
    .map((p) => fs.readFileSync(p, 'utf8').trim())
    .join('\n\n---\n\n');

  const out = {};
  for (const id of COMPANY_IDS) {
    const cfg = COMPANIES[id];
    const ws = getCompanyWorkspaceRoot(id, root);
    ensureDir(ws);
    for (const sub of ['SOURCE', 'Cảnh trám hoặc hình ảnh minh họa', 'SẢN PHẨM', '_lam-viec', 'STYLE MẪU']) {
      ensureDir(path.join(ws, sub));
    }
    copyMissingTree(cfg.wsTemplateDir, ws);
    // Lock CONG-TY.txt strictly (R020)
    fs.writeFileSync(path.join(ws, 'CONG-TY.txt'), `${id}\n`, 'utf8');
    // Write isolated agent instruction files so Claude Code / Antigravity / Codex on VPS auto-lock to this company
    const baseMdPath = path.join(cfg.wsTemplateDir, 'CLAUDE.md');
    if (fs.existsSync(baseMdPath)) {
      const baseMd = fs.readFileSync(baseMdPath, 'utf8').trim();
      const fullMd = `${baseMd}\n\n---\n\n${qualityAndLearned}\n`;
      for (const fn of ['AGENTS.md', 'CLAUDE.md', 'GEMINI.md']) {
        fs.writeFileSync(path.join(ws, fn), fullMd, 'utf8');
      }
    }
    out[id] = ws;
  }
  return out;
}

export function readCompanyMarkdown(companyId, filename) {
  const id = assertCompanyId(companyId);
  const safe = path.basename(filename);
  const fp = path.join(COMPANIES[id].companyDir, 'company', safe);
  return fs.existsSync(fp) ? fs.readFileSync(fp, 'utf8') : '';
}

export function listCompanyStyles(companyId) {
  const id = assertCompanyId(companyId);
  const cfg = COMPANIES[id];
  const stylesRoot = path.join(cfg.companyDir, 'styles');
  if (!fs.existsSync(stylesRoot)) return [];
  const items = [];
  for (const entry of fs.readdirSync(stylesRoot, { withFileTypes: true })) {
    if (!entry.isDirectory()) continue;
    const dir = path.join(stylesRoot, entry.name);
    const styleMdPath = path.join(dir, 'STYLE.md');
    const styleMd = fs.existsSync(styleMdPath) ? fs.readFileSync(styleMdPath, 'utf8') : '';
    const titleMatch = styleMd.match(/^#\s+(.+)$/m);
    const jsonFile = fs.readdirSync(dir).find((f) => /^mau-NOI-DUNG.*\.json$/i.test(f));
    let templateSummary = null;
    if (jsonFile) {
      try {
        const parsed = JSON.parse(fs.readFileSync(path.join(dir, jsonFile), 'utf8'));
        templateSummary = {
          file: jsonFile,
          title: parsed.title || '',
          aspects: parsed.aspects || ['9:16'],
          mode: parsed.mode || parsed.theme || '',
        };
      } catch {}
    }
    const assetsDir = path.join(dir, 'assets');
    const assets = fs.existsSync(assetsDir) ? fs.readdirSync(assetsDir).filter((f) => !f.startsWith('.')) : [];
    items.push({
      id: entry.name,
      name: titleMatch ? titleMatch[1].trim() : entry.name,
      styleMd,
      template: templateSummary,
      assets,
    });
  }
  return items.sort((a, b) => a.id.localeCompare(b.id));
}

export function listCompanyDemos(companyId, dataDir) {
  const id = assertCompanyId(companyId);
  const ws = getCompanyWorkspaceRoot(id, dataDir);
  const demoDir = path.join(ws, 'STYLE MẪU');
  if (!fs.existsSync(demoDir)) return [];
  return fs
    .readdirSync(demoDir)
    .filter((f) => /\.mp4$/i.test(f))
    .sort()
    .map((filename) => {
      const abs = path.join(demoDir, filename);
      const stat = fs.statSync(abs);
      return {
        filename,
        sizeMb: Number((stat.size / (1024 * 1024)).toFixed(2)),
        url: `/api/companies/${id}/demos/${encodeURIComponent(filename)}`,
      };
    });
}

export function resolveCompanyProjectPaths(companyId, rawSlug, dataDir) {
  const id = assertCompanyId(companyId);
  const cfg = COMPANIES[id];
  const ws = getCompanyWorkspaceRoot(id, dataDir);
  const slug = sanitizeSlug(rawSlug);
  const workDir = path.resolve(ws, '_lam-viec', slug);
  const sourceDir = path.resolve(ws, 'SOURCE', slug);
  const brollDir = path.resolve(ws, 'Cảnh trám hoặc hình ảnh minh họa', slug);
  const productDir = path.resolve(ws, 'SẢN PHẨM', slug);
  const allowedBase = path.resolve(ws) + path.sep;
  for (const p of [workDir, sourceDir, brollDir, productDir]) {
    if (!p.startsWith(allowedBase)) throw new Error('Invalid project path.');
  }
  return {
    companyId: id,
    cfg,
    ws,
    slug,
    workDir,
    sourceDir,
    brollDir,
    productDir,
    assetsDir: path.join(workDir, 'assets'),
    contentPath: path.join(workDir, cfg.contentFile),
  };
}

function listRelFiles(rootDir, maxDepth = 3, curDepth = 0, base = rootDir) {
  if (!fs.existsSync(rootDir) || curDepth > maxDepth) return [];
  const out = [];
  for (const entry of fs.readdirSync(rootDir, { withFileTypes: true })) {
    if (entry.name.startsWith('.')) continue;
    const full = path.join(rootDir, entry.name);
    const rel = path.relative(base, full).replace(/\\/g, '/');
    if (entry.isDirectory()) {
      out.push({ path: rel, kind: 'dir' });
      out.push(...listRelFiles(full, maxDepth, curDepth + 1, base));
    } else {
      const st = fs.statSync(full);
      out.push({
        path: rel,
        kind: 'file',
        sizeBytes: st.size,
        sizeMb: Number((st.size / (1024 * 1024)).toFixed(2)),
        ext: path.extname(entry.name).toLowerCase(),
      });
    }
  }
  return out;
}

export function validateCompanySpec(companyId, spec, projDir) {
  const id = assertCompanyId(companyId);
  if (id === 'heysoft') {
    return validateHeySoftSpec(spec, projDir);
  }
  // HeyBay explainer validation + strict anti-HeySoft cross-contamination check (R020)
  const fakeProj = { dir: projDir, assets: path.join(projDir, 'assets') };
  const v = validateExplainerContent(spec, fakeProj);
  const errors = [...(v.errors || [])];
  const warnings = [...(v.warnings || [])];
  const rawStr = JSON.stringify(spec || {});
  if (/\b(heysoft|odoo\s*erp|heysoft\.vn)\b|#05c074|#2ee899/i.test(rawStr)) {
    errors.push('Phát hiện rò rỉ thương hiệu HEYSOFT trong dự án HeyBay (vi phạm R020).');
  }
  if (/cam\s*kết\s*100%/i.test(rawStr)) {
    errors.push('Quy định HeyBay: cấm dùng cụm "cam kết 100%".');
  }
  return { ok: errors.length === 0, errors, warnings };
}

function readApprovalAndPreviewState(paths) {
  const previewMdPath = path.join(paths.workDir, 'PREVIEW.md');
  const previewMd = fs.existsSync(previewMdPath) ? fs.readFileSync(previewMdPath, 'utf8') : '';
  const previewDir = path.join(paths.workDir, 'work', 'preview');
  const previewImages = [];
  if (fs.existsSync(previewDir)) {
    for (const f of fs.readdirSync(previewDir).sort()) {
      if (/\.(png|jpg|jpeg|webp)$/i.test(f)) {
        previewImages.push({
          filename: f,
          url: `/api/companies/${paths.companyId}/projects/${paths.slug}/files/work/${encodeURIComponent(`work/preview/${f}`)}`,
        });
      }
    }
  }

  let approved = false;
  let approvalDetail = null;
  if (paths.companyId === 'heysoft') {
    const ap = path.join(paths.workDir, 'work', 'preview-approved.json');
    if (fs.existsSync(ap)) {
      try {
        approvalDetail = JSON.parse(fs.readFileSync(ap, 'utf8'));
        approved = Boolean(approvalDetail?.approvedAt);
      } catch {}
    }
  } else {
    try {
      const p = loadExplainerProject(paths.contentPath);
      const st = explainerPreviewStatus(p.proj);
      approved = Boolean(st?.approved);
      approvalDetail = st;
    } catch {}
  }

  const qaInProduct = path.join(paths.productDir, 'QA-REPORT.md');
  const qaInWork = path.join(paths.workDir, 'QA-REPORT.md');
  const qaPath = fs.existsSync(qaInProduct) ? qaInProduct : fs.existsSync(qaInWork) ? qaInWork : null;
  const qaReportMd = qaPath ? fs.readFileSync(qaPath, 'utf8') : '';
  const qaPassed = qaReportMd ? /PASS|đạt/i.test(qaReportMd) && !/FAIL|KHÔNG ĐẠT/i.test(qaReportMd) : false;

  const captionPath = path.join(paths.productDir, 'CAPTION.txt');
  const captionTxt = fs.existsSync(captionPath) ? fs.readFileSync(captionPath, 'utf8') : '';

  const productFiles = listRelFiles(paths.productDir, 2).filter((f) => f.kind === 'file');
  const mp4s = productFiles
    .filter((f) => f.ext === '.mp4' && !f.path.includes('/'))
    .map((f) => ({
      ...f,
      url: `/api/companies/${paths.companyId}/projects/${paths.slug}/files/product/${encodeURIComponent(f.path)}`,
    }));
  const qaSheets = productFiles
    .filter((f) => /qa-sheet.*\.(png|jpg)$/i.test(f.path))
    .map((f) => ({
      ...f,
      url: `/api/companies/${paths.companyId}/projects/${paths.slug}/files/product/${encodeURIComponent(f.path)}`,
    }));
  const capcutDirs = listRelFiles(paths.productDir, 1)
    .filter((f) => f.kind === 'dir' && fs.existsSync(path.join(paths.productDir, f.path, 'draft_content.json')))
    .map((f) => f.path);

  let status = 'draft';
  if (mp4s.length && qaPassed) status = 'qa-pass';
  else if (mp4s.length) status = 'delivered';
  else if (approved) status = 'approved';
  else if (previewMd) status = 'preview-ready';

  return {
    status,
    previewReady: Boolean(previewMd),
    previewMd,
    previewImages,
    approved,
    approvalDetail,
    qaReportMd,
    qaPassed,
    captionTxt,
    deliverables: {
      mp4s,
      qaSheets,
      capcutDirs,
      allFiles: productFiles,
    },
  };
}

export function listCompanyProjects(companyId, dataDir) {
  const id = assertCompanyId(companyId);
  const ws = getCompanyWorkspaceRoot(id, dataDir);
  const workRoot = path.join(ws, '_lam-viec');
  if (!fs.existsSync(workRoot)) return [];
  const items = [];
  for (const entry of fs.readdirSync(workRoot, { withFileTypes: true })) {
    if (!entry.isDirectory()) continue;
    const paths = resolveCompanyProjectPaths(id, entry.name, dataDir);
    if (!fs.existsSync(paths.contentPath)) continue;
    let spec = null;
    try {
      spec = JSON.parse(fs.readFileSync(paths.contentPath, 'utf8'));
    } catch {}
    const state = readApprovalAndPreviewState(paths);
    const stat = fs.statSync(paths.contentPath);
    items.push({
      company: id,
      slug: paths.slug,
      title: spec?.title || paths.slug,
      aspects: spec?.aspects || ['9:16'],
      engine: paths.cfg.engine,
      status: state.status,
      previewReady: state.previewReady,
      approved: state.approved,
      qaPassed: state.qaPassed,
      mp4Count: state.deliverables.mp4s.length,
      capcutCount: state.deliverables.capcutDirs.length,
      updatedAt: stat.mtime.toISOString(),
    });
  }
  return items.sort((a, b) => (b.updatedAt || '').localeCompare(a.updatedAt || ''));
}

export function listCompanies(allowedCompanies, dataDir) {
  const allowSet = new Set(allowedCompanies || COMPANY_IDS);
  return COMPANY_IDS.filter((id) => allowSet.has(id)).map((id) => {
    const cfg = COMPANIES[id];
    const demos = listCompanyDemos(id, dataDir);
    const styles = listCompanyStyles(id).map((s) => ({ id: s.id, name: s.name, template: s.template }));
    const projects = listCompanyProjects(id, dataDir);
    return {
      id: cfg.id,
      name: cfg.name,
      subtitle: cfg.subtitle,
      domain: cfg.domain,
      zaloDisplay: cfg.zaloDisplay,
      engine: cfg.engine,
      colors: cfg.colors,
      logoUrl: `/api/companies/${id}/logo`,
      rulesSummary: cfg.rulesSummary,
      styles,
      demos,
      projectCount: projects.length,
      workspacePath: getCompanyWorkspaceRoot(id, dataDir),
      kitAvailable: fs.existsSync(cfg.kitZipPath),
    };
  });
}

export function getCompanyDetail(companyId, dataDir) {
  const id = assertCompanyId(companyId);
  const cfg = COMPANIES[id];
  return {
    id: cfg.id,
    name: cfg.name,
    subtitle: cfg.subtitle,
    domain: cfg.domain,
    zaloDisplay: cfg.zaloDisplay,
    engine: cfg.engine,
    contentFile: cfg.contentFile,
    colors: cfg.colors,
    logoUrl: `/api/companies/${id}/logo`,
    rulesSummary: cfg.rulesSummary,
    brandMd: readCompanyMarkdown(id, 'BRAND.md'),
    productsMd: readCompanyMarkdown(id, 'PRODUCTS.md'),
    teamMd: readCompanyMarkdown(id, 'TEAM.md'),
    styles: listCompanyStyles(id),
    demos: listCompanyDemos(id, dataDir),
    projects: listCompanyProjects(id, dataDir),
    workspacePath: getCompanyWorkspaceRoot(id, dataDir),
    kitAvailable: fs.existsSync(cfg.kitZipPath),
  };
}

export function createCompanyProject(companyId, body = {}, dataDir) {
  const id = assertCompanyId(companyId);
  const cfg = COMPANIES[id];
  const styles = listCompanyStyles(id);
  const requestedStyleId = String(body.styleId || styles[0]?.id || '');
  const chosenStyle = styles.find((s) => s.id === requestedStyleId) || styles[0];
  if (!chosenStyle) {
    throw new Error(`Không tìm thấy thư viện style cho công ty ${id}.`);
  }

  const rawSlug = body.slug || body.title || `${id}-${Date.now().toString(36)}`;
  const paths = resolveCompanyProjectPaths(id, rawSlug, dataDir);
  if (fs.existsSync(paths.contentPath) && !body.overwrite) {
    const err = new Error(`Dự án "${paths.slug}" đã tồn tại trong không gian ${cfg.name}.`);
    err.statusCode = 409;
    throw err;
  }

  ensureDir(paths.workDir);
  ensureDir(paths.assetsDir);
  ensureDir(paths.sourceDir);
  ensureDir(paths.brollDir);
  ensureDir(paths.productDir);

  // Copy style default assets & official company logo into self-contained project assets/
  const styleDir = path.join(cfg.companyDir, 'styles', chosenStyle.id);
  const styleAssetsDir = path.join(styleDir, 'assets');
  copyMissingTree(styleAssetsDir, paths.assetsDir);
  copyMissingTree(styleAssetsDir, paths.brollDir);

  const logoSrc = path.join(cfg.companyDir, 'company', 'logo.png');
  if (fs.existsSync(logoSrc)) {
    fs.copyFileSync(logoSrc, path.join(paths.assetsDir, 'logo.png'));
  }

  // Load starter template JSON or caller-supplied content
  let spec;
  if (body.content && typeof body.content === 'object') {
    spec = JSON.parse(JSON.stringify(body.content));
  } else {
    const tplPath = path.join(styleDir, chosenStyle.template?.file || cfg.contentFile);
    spec = JSON.parse(fs.readFileSync(tplPath, 'utf8'));
  }

  spec.slug = paths.slug;
  if (body.title) spec.title = String(body.title).trim();
  if (Array.isArray(body.aspects) && body.aspects.length) spec.aspects = body.aspects;
  if (id === 'heysoft') spec.company = 'heysoft';

  fs.writeFileSync(paths.contentPath, JSON.stringify(spec, null, 2) + '\n', 'utf8');
  return getCompanyProject(id, paths.slug, dataDir);
}

export function getCompanyProject(companyId, slug, dataDir) {
  const paths = resolveCompanyProjectPaths(companyId, slug, dataDir);
  if (!fs.existsSync(paths.contentPath)) {
    const err = new Error(`Không tìm thấy dự án "${paths.slug}" trong ${paths.cfg.name}.`);
    err.statusCode = 404;
    throw err;
  }
  const content = JSON.parse(fs.readFileSync(paths.contentPath, 'utf8'));
  const validation = validateCompanySpec(paths.companyId, content, paths.workDir);
  const state = readApprovalAndPreviewState(paths);
  const assets = listRelFiles(paths.assetsDir, 1).filter((f) => f.kind === 'file');
  const sourceFiles = listRelFiles(paths.sourceDir, 1).filter((f) => f.kind === 'file');
  const brollFiles = listRelFiles(paths.brollDir, 1).filter((f) => f.kind === 'file');
  return {
    company: paths.companyId,
    companyName: paths.cfg.name,
    engine: paths.cfg.engine,
    slug: paths.slug,
    title: content.title || paths.slug,
    contentFile: paths.cfg.contentFile,
    content,
    validation,
    ...state,
    folders: {
      source: sourceFiles,
      broll: brollFiles,
      assets,
    },
  };
}

export function saveCompanyProject(companyId, slug, content, dataDir) {
  const paths = resolveCompanyProjectPaths(companyId, slug, dataDir);
  if (!fs.existsSync(paths.contentPath)) {
    const err = new Error(`Không tìm thấy dự án "${paths.slug}" trong ${paths.cfg.name}.`);
    err.statusCode = 404;
    throw err;
  }
  if (!content || typeof content !== 'object') {
    const err = new Error('Nội dung JSON dự án không hợp lệ.');
    err.statusCode = 400;
    throw err;
  }
  const next = { ...content, slug: paths.slug };
  if (paths.companyId === 'heysoft' && next.company && next.company !== 'heysoft') {
    const err = new Error('Chặn rò rỉ công ty (R020): dự án HeySoft bắt buộc company = "heysoft".');
    err.statusCode = 400;
    throw err;
  }
  const validation = validateCompanySpec(paths.companyId, next, paths.workDir);

  // Backup previous JSON before overwrite
  const stamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
  fs.copyFileSync(paths.contentPath, `${paths.contentPath}.bak-${stamp}`);
  fs.writeFileSync(paths.contentPath, JSON.stringify(next, null, 2) + '\n', 'utf8');

  return {
    ok: validation.ok,
    validation,
    project: getCompanyProject(paths.companyId, paths.slug, dataDir),
  };
}

export function deleteCompanyProject(companyId, slug, dataDir) {
  const paths = resolveCompanyProjectPaths(companyId, slug, dataDir);
  if (!fs.existsSync(paths.workDir)) {
    const err = new Error(`Không tìm thấy dự án "${paths.slug}".`);
    err.statusCode = 404;
    throw err;
  }
  fs.rmSync(paths.workDir, { recursive: true, force: true });
  return { ok: true, deleted: paths.slug, company: paths.companyId };
}

export function saveUploadedCompanyAsset(companyId, slug, { target = 'asset', filename, buffer }, dataDir) {
  const paths = resolveCompanyProjectPaths(companyId, slug, dataDir);
  if (!fs.existsSync(paths.workDir)) {
    const err = new Error(`Không tìm thấy dự án "${paths.slug}".`);
    err.statusCode = 404;
    throw err;
  }
  const rawName = path.basename(String(filename || 'upload.bin')).replace(/[^a-zA-Z0-9._-]+/g, '-');
  const safeName = rawName || 'upload.bin';
  if (target === 'source') {
    ensureDir(paths.sourceDir);
    const dest = path.join(paths.sourceDir, safeName);
    fs.writeFileSync(dest, buffer);
    return {
      ok: true,
      target: 'source',
      filename: safeName,
      relPath: `SOURCE/${paths.slug}/${safeName}`,
      sizeBytes: buffer.length,
    };
  }
  ensureDir(paths.assetsDir);
  ensureDir(paths.brollDir);
  const assetDest = path.join(paths.assetsDir, safeName);
  const brollDest = path.join(paths.brollDir, safeName);
  fs.writeFileSync(assetDest, buffer);
  fs.writeFileSync(brollDest, buffer);
  return {
    ok: true,
    target: 'asset',
    filename: safeName,
    relPath: `assets/${safeName}`,
    brollPath: `Cảnh trám hoặc hình ảnh minh họa/${paths.slug}/${safeName}`,
    sizeBytes: buffer.length,
  };
}

function runEngineCli(scriptPath, args, { cwd, onProgress }) {
  return new Promise((resolve, reject) => {
    const child = spawn(process.execPath, [scriptPath, ...args], {
      cwd,
      env: process.env,
      windowsHide: true,
    });
    let stdout = '';
    let stderr = '';
    let pct = 12;
    const feed = (chunk, isErr) => {
      const text = chunk.toString();
      if (isErr) stderr += text;
      else stdout += text;
      const lines = text.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
      const last = lines[lines.length - 1];
      if (last && onProgress) {
        pct = Math.min(92, pct + 4);
        onProgress({ pct, message: last.slice(0, 140) });
      }
    };
    child.stdout.on('data', (d) => feed(d, false));
    child.stderr.on('data', (d) => feed(d, true));
    child.on('error', reject);
    child.on('close', (code) => {
      let parsed = null;
      const trimmed = stdout.trim();
      const firstBrace = trimmed.indexOf('{');
      if (firstBrace >= 0) {
        try {
          parsed = JSON.parse(trimmed.slice(firstBrace));
        } catch {}
      }
      if (code !== 0) {
        const msg = parsed?.error || stderr.trim().slice(-600) || stdout.trim().slice(-600) || `Engine exited with code ${code}`;
        const err = new Error(msg);
        err.exitCode = code;
        err.stdout = stdout;
        err.stderr = stderr;
        reject(err);
        return;
      }
      resolve({ ok: true, output: parsed, stdout, stderr });
    });
  });
}

function syncExplainerOutputsToProduct(paths) {
  const outSrc = path.join(paths.workDir, 'output');
  if (!fs.existsSync(outSrc)) return;
  ensureDir(paths.productDir);
  for (const entry of fs.readdirSync(outSrc, { withFileTypes: true })) {
    if (entry.name === 'lich-su') continue;
    const s = path.join(outSrc, entry.name);
    const d = path.join(paths.productDir, entry.name);
    if (entry.isDirectory()) {
      fs.rmSync(d, { recursive: true, force: true });
      fs.cpSync(s, d, { recursive: true });
      if (fs.existsSync(path.join(d, 'draft_content.json'))) {
        writePortableCapCutInstaller(d, entry.name);
      }
    } else {
      fs.copyFileSync(s, d);
    }
  }
  for (const extra of ['QA-REPORT.md', 'ALIGN-REPORT.md', 'PREVIEW.md']) {
    const s = path.join(paths.workDir, extra);
    if (fs.existsSync(s)) fs.copyFileSync(s, path.join(paths.productDir, extra));
  }
}

export async function runCompanyEngineAction(companyId, slug, action, opts = {}, dataDir, onProgress = () => {}) {
  const paths = resolveCompanyProjectPaths(companyId, slug, dataDir);
  if (!fs.existsSync(paths.contentPath)) {
    const err = new Error(`Không tìm thấy dự án "${paths.slug}".`);
    err.statusCode = 404;
    throw err;
  }

  const content = JSON.parse(fs.readFileSync(paths.contentPath, 'utf8'));
  const v = validateCompanySpec(paths.companyId, content, paths.workDir);
  if (!v.ok && ['preview', 'deliver'].includes(action)) {
    throw new Error(`Dữ liệu chưa hợp lệ: ${v.errors.join(' | ')}`);
  }

  if (paths.companyId === 'heysoft') {
    if (action === 'preview') {
      const args = ['preview', paths.contentPath];
      if (opts.stubVoice) args.push('--stub-voice');
      onProgress({ pct: 10, message: 'Đang tạo bản xem trước HEYSOFT (PREVIEW.md + storyboard)...' });
      const r = await runEngineCli(HEYSOFT_SCRIPT, args, { cwd: paths.workDir, onProgress });
      onProgress({ pct: 100, message: 'Đã tạo xong bản xem trước HEYSOFT!' });
      return { ...r, project: getCompanyProject('heysoft', paths.slug, dataDir) };
    }
    if (action === 'approve') {
      const args = ['approve', paths.contentPath];
      if (opts.note) args.push('--note', String(opts.note));
      const r = await runEngineCli(HEYSOFT_SCRIPT, args, { cwd: paths.workDir, onProgress });
      return { ...r, project: getCompanyProject('heysoft', paths.slug, dataDir) };
    }
    if (action === 'deliver') {
      const args = ['deliver', paths.contentPath, '--out-dir', paths.productDir];
      if (opts.stubVoice) args.push('--stub-voice');
      if (opts.skipPreview) args.push('--skip-preview');
      if (opts.reuseVideo) args.push('--reuse-video');
      onProgress({ pct: 8, message: 'Đang render HEYSOFT 30fps + trộn âm -14 LUFS + kiểm định QA...' });
      const r = await runEngineCli(HEYSOFT_SCRIPT, args, { cwd: paths.workDir, onProgress });
      onProgress({ pct: 100, message: 'Đã xuất HEYSOFT đạt chuẩn QA vào SẢN PHẨM!' });
      return { ...r, project: getCompanyProject('heysoft', paths.slug, dataDir) };
    }
    if (action === 'qa') {
      const targetDir = fs.existsSync(paths.productDir) && fs.readdirSync(paths.productDir).some((f) => f.endsWith('.mp4'))
        ? paths.productDir
        : path.join(paths.workDir, 'work', 'out-stage');
      const qa = auditHeySoftOutput(targetDir);
      return { ok: qa.ok, qa, project: getCompanyProject('heysoft', paths.slug, dataDir) };
    }
  } else {
    // HeyBay explainer engine
    if (action === 'preview') {
      const args = ['preview', paths.contentPath];
      if (opts.noWhisper !== false) args.push('--no-whisper');
      if (opts.aspect) args.push('--aspect', String(opts.aspect));
      if (opts.video) args.push('--video');
      if (opts.workers) args.push('--workers', String(opts.workers));
      onProgress({ pct: 10, message: 'Đang tạo bản xem trước HeyBay (PREVIEW.md + storyboard)...' });
      const r = await runEngineCli(EXPLAINER_SCRIPT, args, { cwd: paths.workDir, onProgress });
      onProgress({ pct: 100, message: 'Đã tạo xong bản xem trước HeyBay!' });
      return { ...r, project: getCompanyProject('heybay', paths.slug, dataDir) };
    }
    if (action === 'approve') {
      const args = ['approve', paths.contentPath];
      if (opts.note) args.push('--note', String(opts.note));
      const r = await runEngineCli(EXPLAINER_SCRIPT, args, { cwd: paths.workDir, onProgress });
      return { ...r, project: getCompanyProject('heybay', paths.slug, dataDir) };
    }
    if (action === 'deliver') {
      const args = ['deliver', paths.contentPath];
      if (opts.noWhisper) args.push('--no-whisper');
      if (opts.aspect) args.push('--aspect', String(opts.aspect));
      if (opts.quality) args.push('--quality', String(opts.quality));
      if (opts.workers) args.push('--workers', String(opts.workers));
      if (opts.skipPreview) args.push('--skip-preview');
      if (opts.skipQaFrames) args.push('--skip-qa-frames');
      onProgress({ pct: 8, message: 'Đang render HeyBay + trộn âm -14 LUFS + xuất CapCut...' });
      const r = await runEngineCli(EXPLAINER_SCRIPT, args, { cwd: paths.workDir, onProgress });
      syncExplainerOutputsToProduct(paths);
      onProgress({ pct: 100, message: 'Đã xuất sản phẩm HeyBay + CapCut vào SẢN PHẨM!' });
      return { ...r, project: getCompanyProject('heybay', paths.slug, dataDir) };
    }
    if (action === 'qa') {
      const args = ['qa', paths.contentPath];
      if (opts.aspect) args.push('--aspect', String(opts.aspect));
      const r = await runEngineCli(EXPLAINER_SCRIPT, args, { cwd: paths.workDir, onProgress });
      syncExplainerOutputsToProduct(paths);
      return { ...r, project: getCompanyProject('heybay', paths.slug, dataDir) };
    }
  }
  throw new Error(`Hành động không hỗ trợ: ${action}`);
}

export async function buildCompanyBundleZip(companyId, slug, dataDir) {
  const paths = resolveCompanyProjectPaths(companyId, slug, dataDir);
  if (!fs.existsSync(paths.workDir)) {
    const err = new Error(`Không tìm thấy dự án "${paths.slug}".`);
    err.statusCode = 404;
    throw err;
  }
  const stageRoot = path.join(paths.workDir, 'work', `_handoff_${paths.companyId}_${paths.slug}`);
  fs.rmSync(stageRoot, { recursive: true, force: true });
  const dstSource = ensureDir(path.join(stageRoot, 'SOURCE'));
  const dstBroll = ensureDir(path.join(stageRoot, 'Cảnh trám hoặc hình ảnh minh họa'));
  const dstProduct = ensureDir(path.join(stageRoot, 'SẢN PHẨM'));

  copyMissingTree(paths.sourceDir, dstSource);
  copyMissingTree(paths.brollDir, dstBroll);
  copyMissingTree(paths.productDir, dstProduct);

  // Ensure every CapCut folder inside SẢN PHẨM carries MO-TRONG-CAPCUT.bat
  for (const entry of fs.readdirSync(dstProduct, { withFileTypes: true })) {
    if (entry.isDirectory()) {
      const full = path.join(dstProduct, entry.name);
      if (fs.existsSync(path.join(full, 'draft_content.json')) && !fs.existsSync(path.join(full, 'MO-TRONG-CAPCUT.bat'))) {
        writePortableCapCutInstaller(full, entry.name);
      }
    }
  }

  const zipName = `BanGiao_${paths.companyId}_${paths.slug}.zip`;
  const zipPath = path.join(paths.workDir, 'work', zipName);
  fs.rmSync(zipPath, { force: true });

  if (process.platform === 'win32') {
    const ps = [
      "$ErrorActionPreference='Stop'",
      'Add-Type -AssemblyName System.IO.Compression',
      'Add-Type -AssemblyName System.IO.Compression.FileSystem',
      '[IO.Compression.ZipFile]::CreateFromDirectory($env:PACK_SRC, $env:PACK_DST, [IO.Compression.CompressionLevel]::Optimal, $false, [Text.Encoding]::UTF8)',
    ].join('; ');
    await runProcess('powershell', ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-Command', ps], {
      env: { ...process.env, PACK_SRC: stageRoot, PACK_DST: zipPath },
    });
  } else {
    const zipBin = findExecutable('zip');
    if (zipBin) {
      await runProcess(zipBin, ['-r', '-q', zipPath, '.'], { cwd: stageRoot });
    } else {
      await runProcess('python3', [
        '-c',
        'import os,sys,zipfile\nsrc,dst=sys.argv[1],sys.argv[2]\nzf=zipfile.ZipFile(dst,"w",zipfile.ZIP_DEFLATED)\nfor dp,_,fns in os.walk(src):\n for fn in fns:\n  fp=os.path.join(dp,fn)\n  zf.write(fp,os.path.relpath(fp,src))\nzf.close()',
        stageRoot,
        zipPath,
      ]);
    }
  }

  fs.rmSync(stageRoot, { recursive: true, force: true });
  return { zipPath, zipName };
}

export function resolveSafeProjectFile(companyId, slug, scope, relPath, dataDir) {
  const paths = resolveCompanyProjectPaths(companyId, slug, dataDir);
  const baseMap = {
    work: paths.workDir,
    product: paths.productDir,
    source: paths.sourceDir,
    broll: paths.brollDir,
  };
  const base = baseMap[scope];
  if (!base) {
    const err = new Error('Invalid file scope.');
    err.statusCode = 400;
    throw err;
  }
  const target = path.resolve(base, String(relPath || '').replace(/^\/+/, ''));
  if (!target.startsWith(path.resolve(base) + path.sep)) {
    const err = new Error('Forbidden path.');
    err.statusCode = 403;
    throw err;
  }
  return target;
}
