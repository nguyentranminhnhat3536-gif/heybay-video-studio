#!/usr/bin/env node
/**
 * Khởi tạo 2 không gian làm việc tách biệt tuyệt đối trên VPS (`heysoft` & `heybay` — R020):
 *   <VPS_DATA_DIR>/heysoft/{CONG-TY.txt, STYLE MẪU, SOURCE, Cảnh trám hoặc hình ảnh minh họa, _lam-viec, SẢN PHẨM}
 *   <VPS_DATA_DIR>/heybay/{CONG-TY.txt, STYLE MẪU, SOURCE, Cảnh trám hoặc hình ảnh minh họa, _lam-viec, SẢN PHẨM}
 */
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { ensureCompanyWorkspaces, getVpsDataDir } from '../studio/lib/company-workspaces.mjs';

const args = process.argv.slice(2);
const idx = args.indexOf('--data-dir');
const override = idx >= 0 && args[idx + 1] ? args[idx + 1] : undefined;

const root = getVpsDataDir(override);
const workspaces = ensureCompanyWorkspaces(root);

if (process.argv[1] && path.resolve(process.argv[1]) === path.resolve(fileURLToPath(import.meta.url))) {
  console.log(JSON.stringify({ ok: true, dataDir: root, workspaces }, null, 2));
}
