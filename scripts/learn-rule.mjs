#!/usr/bin/env node
/**
 * Step 6 — Critique-to-Skill Evolution CLI.
 * Persists a verified user critique into rules/learned-rules.md and syncs ALL AI adapters automatically.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseCliArgs, REPO_ROOT } from './lib/media.mjs';
import { syncAll } from './sync-agents.mjs';

function nextRuleId(content) {
  const ids = [...content.matchAll(/### \[R(\d+)\]/g)].map((m) => Number(m[1]));
  const max = ids.length ? Math.max(...ids) : 0;
  return `R${String(max + 1).padStart(3, '0')}`;
}

export function learnRule({ id, title, critique, rule, check, supersedes } = {}) {
  if (!title || !critique || !rule || !check) {
    throw new Error(
      'Missing required fields. Provide --title "..." --critique "..." --rule "..." --check "..." [--id R007] [--supersedes R003]'
    );
  }

  const rulesPath = path.join(REPO_ROOT, 'rules', 'learned-rules.md');
  let content = fs.readFileSync(rulesPath, 'utf8').replace(/\r\n/g, '\n');

  const ruleId = String(id || nextRuleId(content)).trim();
  if (content.includes(`### [${ruleId}]`)) {
    throw new Error(`Rule ID [${ruleId}] already exists in rules/learned-rules.md. Pick a new ID or omit --id to auto-increment.`);
  }

  if (supersedes) {
    const oldId = String(supersedes).trim();
    const oldPattern = new RegExp(`(### \\[${oldId.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\][^\\n]*)`);
    if (oldPattern.test(content)) {
      content = content.replace(oldPattern, `$1 [SUPERSEDED by ${ruleId}]`);
    }
  }

  const entry =
    `\n### [${ruleId}] ${String(title).trim()}\n` +
    `- **Critique / Snag**: ${String(critique).trim()}\n` +
    `- **Rule / Fix**: ${String(rule).trim()}\n` +
    `- **Check / Impact**: ${String(check).trim()}\n` +
    (supersedes ? `- **Supersedes**: \`${String(supersedes).trim()}\`\n` : '');

  content = content.trimEnd() + '\n' + entry;
  fs.writeFileSync(rulesPath, content, 'utf8');

  const syncResult = syncAll({ checkOnly: false });
  return {
    ok: true,
    ruleId,
    title: String(title).trim(),
    supersedes: supersedes || null,
    rulesPath,
    syncedFiles: syncResult.updated.length,
  };
}

function main() {
  const { flags } = parseCliArgs(process.argv.slice(2));
  if (flags.help || flags.h) {
    console.log(`
Step 6 — Learn Rule & Sync All AI Models

Usage:
  npm run learn -- --title "..." --critique "..." --rule "..." --check "..." [--id R007] [--supersedes R003]
`);
    process.exit(0);
  }

  try {
    const res = learnRule({
      id: flags.id,
      title: flags.title,
      critique: flags.critique,
      rule: flags.rule,
      check: flags.check,
      supersedes: flags.supersedes,
    });
    console.log(JSON.stringify(res, null, 2));
  } catch (err) {
    console.error(`Error: ${err.message}`);
    process.exit(1);
  }
}

if (process.argv[1] && path.resolve(process.argv[1]) === path.resolve(fileURLToPath(import.meta.url))) {
  main();
}
