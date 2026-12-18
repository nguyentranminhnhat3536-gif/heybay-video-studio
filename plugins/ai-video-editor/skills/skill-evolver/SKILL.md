---
name: skill-evolver
description: Step 6 of the AI video editing workflow — distill specific user critiques from Step 5 into atomic, testable rules in rules/learned-rules.md and immediately sync them to ALL AI models (Claude, Gemini/Antigravity, Codex, Cursor, Windsurf, Copilot, Cline, and the universal web prompt).
---

# Skill Evolver (Step 6 — Đóng gói thành Skill)

> **"Skill ghi đúng điều đã chê — Duyệt bản nháp rồi mới cắt."**

Whenever the user corrects an edit in Step 5 and approves the fix, capture the exact lesson once so **every AI model** in this repository automatically avoids that mistake forever.

## When to Trigger

- After completing a Step 5 revision that revealed a reusable preference or craft rule (e.g., music vibe, subtitle placement, pacing preference, brand rule, banned effect).
- When the user explicitly says *"lưu thành skill"*, *"nhớ lỗi này cho lần sau"*, *"package this into the skill"*, or *"save this rule"*.
- Do **NOT** save one-off video-specific typos (e.g., "fix timestamp 0:14 on video #3"). Only promote reusable editorial, visual, or technical rules.

## Quality Standard for Every Learned Rule

Every entry MUST contain 3 concrete, verifiable parts (zero vague platitudes):
1. **Critique / Snag**: The exact real-world mistake observed by the user.
2. **Rule / Fix**: The unambiguous action or parameter every AI model must follow.
3. **Check / Impact**: How the agent verifies compliance before delivery.

If a new rule replaces or refines an older rule, pass `--supersedes <OLD-ID>` so rules stay clean, sharp, and contradiction-free.

## Command

```bash
npm run learn -- \
  --id "R007" \
  --title "Keep Vietnamese diacritics legible on vertical captions" \
  --critique "Tight line-height clipped Vietnamese accent marks on 2-line Reels captions." \
  --rule "Use Noto Sans / Be Vietnam Pro / Arial with adequate line spacing and max 2 lines inside y=200..1580." \
  --check "Inspect contact-sheet.png to verify zero clipped diacritics or UI overlap."
```

Optional: supersede an obsolete rule:
```bash
npm run learn -- \
  --id "R008" \
  --supersedes "R003" \
  --title "Brand-specific upbeat BGM rule" \
  --critique "..." \
  --rule "..." \
  --check "..."
```

## What `npm run learn` Does Automatically

1. Appends the structured rule to `rules/learned-rules.md` (and marks any superseded rule clearly).
2. Runs `npm run sync` (`scripts/sync-agents.mjs`), propagating the updated memory across:
   - `CLAUDE.md` & `.claude/skills/` (Claude Code / Claude Desktop)
   - `GEMINI.md` & `.agents/skills/` (Antigravity / Gemini CLI / Codex / Cursor / OpenCode)
   - `.cursor/rules/ai-video-editor.mdc` (Cursor)
   - `.windsurf/rules/ai-video-editor.md` (Windsurf)
   - `.github/copilot-instructions.md` (GitHub Copilot)
   - `.clinerules/ai-video-editor.md` (Cline / Roo Code)
   - `plugins/ai-video-editor/` (Plugin bundle)
   - `prompts/UNIVERSAL_SYSTEM_PROMPT.md` (ChatGPT / Gemini / Claude / DeepSeek / Qwen web chats)
3. Verifies zero sync drift across all targets.
