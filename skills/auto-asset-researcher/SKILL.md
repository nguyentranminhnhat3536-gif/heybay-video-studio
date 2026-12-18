---
name: auto-asset-researcher
description: Automatically research verified domain facts, extract exact brand colors/USPs from a company website, capture clean ad-free visual proof screenshots, and source commercial-free natural-color B-roll & filler cutaway images whenever the user does not provide raw footage or media assets.
---

# Auto Asset Researcher (Tự Động Research Tài Nguyên Khi User Không Cung Cấp)

Use this skill whenever the user asks to create a video from **only a topic, idea, or brief** — without providing raw footage, B-roll images, brand hex codes, or proof screenshots (for example when `SOURCE/<video>/` and `Cảnh trám hoặc hình ảnh minh họa/` are empty).

## Non-Negotiable Rules

1. **Zero Fabricated Facts or Prices**: Never invent airline rules, legal articles, statistics, or specific ticket prices. Verify every claim on official websites (airlines, government portals, reputable news) and cite visited URLs.
2. **Respect Anti-Bot & Copyright**: Never bypass CAPTCHAs. Only download commercial-free licensed B-roll (`Unsplash`, `Pexels`, `Pixabay`, `Wikimedia Commons`) — never scrape watermarked stock photos or third-party competitor videos.
3. **Natural-Color B-Roll + Brand Accents Only (`R012`)**: Keep background B-roll photos in their **original natural colors** (NO full-screen green/brand tint washing over photos). Apply extracted brand HEX codes strictly to UI borders, glowing rounded cards, typography, progress bars, and CTA pills.
4. **Stop at Draft Approval Gate (`R001`)**: Always present `DRAFT-PLAN.md` + visual contact sheet of sourced B-roll and glowing proof cards for user approval before rendering final MP4s or writing to CapCut.

## 4-Step Automated Research Pipeline

### Step 1 — Brand Identity Audit (Isolated by Company: `heybay` vs `heysoft`)
- Check `CONG-TY.txt` (`skills/sales-video-pipeline/COMPANIES.md`) and read `skills/sales-video-pipeline/companies/<cong-ty>/company/BRAND.md` first (never mix HeyBay and HeySoft profiles).
- If missing or outdated, browse the locked company's official website (`https://heybay.vn` for `heybay` or `https://heysoft.vn` for `heysoft`) via browser tool/subagent, inspect computed CSS (`getComputedStyle`) to extract exact **Primary, Secondary/Accent, Dark Surface, and CTA HEX codes**, fonts (`Be Vietnam Pro`, `Montserrat`), logo, hotline, and core USPs, and save a desktop homepage screenshot (`ref-brand-homepage.png`).

### Step 2 — Fact Verification & Real Proof Screenshot Capture ("Hình Ảnh Minh Chứng")
- Browse official/authoritative sources for the target topic (e.g., Vietnam Airlines *Conditions of Carriage*, *Cancel Segment Conditions*, CAAV announcements, official travel guides).
- Capture clean desktop screenshots of the exact proof sentences (dismiss cookie banners, crop out sidebars, ads, and chat widgets).
- Style each proof screenshot as a **transparent PNG card**:
  - Rounded corners (`border-radius: 28px`)
  - Outer brand-colored Glow (`#32B67A` Emerald for normal points, `#F59E0B` Amber for climax/critical point)
  - Subtle highlight box framing the exact verified sentence
  - Save into `work/proof-cards/proof-*-glow.png` AND copy into `Cảnh trám hoặc hình ảnh minh họa/<video>/Hinh_Minh_Chung_BoGoc_Glow_PNG/`.

### Step 3 — Royalty-Free B-Roll & Filler Cutaway ("Cảnh Trám") Sourcing
- Browse **Unsplash** (`unsplash.com`) or **Pexels** (`pexels.com`) to download 6–10 high-resolution, commercial-free photos matching each beat of the script (avoid foreign-brand logos, readable foreign text, identifiable stranger faces, or clashing colors).
- Save untouched downloaded originals in `Cảnh trám hoặc hình ảnh minh họa/<video>/Goc/` (never overwrite; `SOURCE/` is reserved for the salesperson's own footage). Before downloading, show the salesperson the candidate list (thumbnail sheet + source pages + license) and download only the approved images.
- Crop cleanly to `1080x1920` (9:16) and/or `1920x1080` (16:9) in **natural colors** (zero brand wash) and render smooth Ken Burns moving clips (`+1.2s` trim handles) into `Cảnh trám hoặc hình ảnh minh họa/<video>/`.

### Step 4 — Stage & Gate Approval
- Record every source URL, photo credit/license, and exact beat timestamp in `projects/<slug>/DRAFT-PLAN.md` and `work/broll-manifest.json`.
- Generate a visual contact sheet (`work/broll-preview-sheet.png`) showing both natural B-roll plates and rounded glowing proof cards.
- **STOP and wait for user approval** before rendering `9:16` / `16:9` MP4s and multi-track CapCut Desktop projects (`MO-TRONG-CAPCUT.bat`).
