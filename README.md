# NinjaLens for PoE 2

![NinjaLens for PoE 2](web/assets/og-card.png)

[![Website](https://img.shields.io/badge/Website-ninja.xspectrum.dev-d89b44.svg)](https://ninja.xspectrum.dev/)
[![License: MIT](https://img.shields.io/badge/License-MIT-10b981.svg)](LICENSE)
[![Version](https://img.shields.io/badge/Version-v1.6.1-1d262f.svg)](extension/manifest.json)
[![Manifest V3](https://img.shields.io/badge/Manifest-V3-3f4d5a.svg)](extension/manifest.json)

> **Live Website & Interactive Workbench:** [https://ninja.xspectrum.dev](https://ninja.xspectrum.dev/)

A 100% client-side browser extension for **Path of Exile 2** that upgrades `poe.ninja` with native-styled build intelligence, Weapon Set filtering, Stat & Resistance What-If simulation, instant Stash Regex, build cost estimates, side-by-side comparison, and 12-language UI support.

## Features

- **Weapon Set I / II / III Skill Badges & Filter Bar:** Automatically decodes the embedded PoB 2 code on every `poe.ninja` character page (`< 2ms`, zero extra API calls) to display muted `ALL` / `OFF` badges alongside in-game colored `Set I` (Red), `Set II` (Green), and `Set III` (Blue) badges, Weapon Slot (`W1` / `Swap`), per-skill Spirit reservation, and instant filter pills.
- **Stat & Resistance Breakdown + What-If Simulator:** Compact Resistance (`Fire`, `Cold`, `Light`, `Chaos` / `CI`) and Attribute (`STR`, `DEX`, `INT`) strip directly inside `#equipment` with top-source hover tooltips, plus an interactive per-slot breakdown modal separating gear mods from socketed Runes and letting you uncheck any slot(s) to preview stat & resistance loss live.
- **Equipment Summary, Anoint Recipe & Build Cost:** Displays Estimated Build Cost (`Divine` + `Exalted`), Amulet Anoint Notable with exact 3-bottle Liquid Emotion recipe, aggregated Socketed Runes / Soul Cores, Passive Tree Weapon Set split, and an interactive **Shopping Checklist** with 1-click `pathofexile.com/trade2` search links.
- **1-Click Copy Everything & Stash Regex:** Hover copy buttons on every Active Skill and Support Gem, `Copy Group`, `Copy All Gems`, and ready-to-paste PoE 2 **Stash Regex**.
- **Pin as My Build & Live Build Diff:** Pin your character on `poe.ninja` (or paste a PoB 2 import code in the extension popup) to see owned/missing dots on `#skills` and full Diff breakdowns (Uniques, Gems, Anoint, Runes) on any build.
- **Side-by-Side Build Compare (up to 4 builds):** Add builds to the Compare Tray and open a side-by-side comparison table.
- **Saved Filter Presets & Recently Viewed History:** Bookmark filtered `poe.ninja` build searches and review your last 15 visited characters with editable personal notes.
- **Dual-Currency Economy Enhancer:** Live `1 Divine = X Exalted | Y Chaos` rates and inline converted price pills on `/poe2/economy` tables (cached politely for 45 minutes in `chrome.storage.local`).
- **12-Language UI with Auto-Detect:** English, Deutsch, Español, Français, 日本語, 한국어, Português (Brasil), Русский, ไทย, Türkçe, 简体中文, and 繁體中文 — selectable live from the custom dropdown switcher in both the Popup and Floating Dock.
- **Polite GitHub Release Notifier:** Checks once every 24 hours against public GitHub Releases and surfaces a clean download link only when a newer version is available.

## Browser Support

| Browser | Engine | Manifest | Package |
| --- | --- | --- | --- |
| Google Chrome | Chromium | MV3 | `ninjalens-poe2-v1.6.1-chromium.zip` |
| Microsoft Edge | Chromium | MV3 | `ninjalens-poe2-v1.6.1-chromium.zip` |
| Brave / Opera / Vivaldi / Arc | Chromium | MV3 | `ninjalens-poe2-v1.6.1-chromium.zip` |
| Mozilla Firefox (113+) | Gecko | MV3 | `ninjalens-poe2-v1.6.1-firefox.zip` |

## Installation

### Chromium (Chrome / Edge / Brave / Arc) — Load Unpacked

1. Download and extract `ninjalens-poe2-v1.6.1-chromium.zip` from [GitHub Releases](https://github.com/nousx/ninjalens-poe2/releases) (or use the `extension/` folder from this repo).
2. Open `chrome://extensions` (or `edge://extensions` / `brave://extensions`).
3. Enable **Developer mode** in the top-right corner.
4. Click **Load unpacked** and select the extracted folder (containing `manifest.json`).
5. Visit any `https://poe.ninja/poe2/builds/...` or `https://poe.ninja/poe2/economy/...` page.

### Firefox (113+)

1. Download `ninjalens-poe2-v1.6.1-firefox.zip` from [GitHub Releases](https://github.com/nousx/ninjalens-poe2/releases).
2. For temporary testing: open `about:debugging#/runtime/this-firefox`, click **Load Temporary Add-on...**, and select the `.zip` file (or extracted `manifest.json`).
3. For persistent installation without AMO signing, use Firefox Developer Edition / Nightly with `xpinstall.signatures.required = false`, or install the signed build once published on AMO.

## Build Packages Locally

Requires Node.js 18+ (zero npm dependencies):

```bash
node scripts/build-zips.mjs
```

Outputs:
- `dist/ninjalens-poe2-v1.6.1-chromium.zip`
- `dist/ninjalens-poe2-v1.6.1-firefox.zip`

## Privacy & Permissions

- Only requests `storage` permission and host access to `https://poe.ninja/*`.
- Never reads `pathofexile.com` cookies or account sessions (Trade buttons simply open a new browser tab).
- Zero analytics, zero tracking, zero external backend servers.
- Optional 24-hour update check calls the public read-only GitHub Releases API (`api.github.com`) without sending any user data.

## คู่มือติดตั้งแบบย่อ (ภาษาไทย)

1. ดาวน์โหลดและแตกไฟล์ `ninjalens-poe2-v1.6.1-chromium.zip` จากหน้า Releases (หรือใช้โฟลเดอร์ `extension/` ในโปรเจกต์นี้)
2. เปิดหน้า `chrome://extensions` (หรือ `edge://extensions` / `brave://extensions`) แล้วเปิดโหมด **Developer mode** มุมขวาบน
3. กด **Load unpacked** แล้วเลือกโฟลเดอร์ที่มีไฟล์ `manifest.json`
4. เปิดหน้า `https://poe.ninja/poe2/builds` หรือ `https://poe.ninja/poe2/economy` ใช้งานได้ทันที โดยรองรับภาษาไทยอัตโนมัติและสลับได้ครบ 12 ภาษาจากทั้ง Popup และ Floating Dock

---

Powered by [SpecTruM](https://xspectrum.dev/) (`xspectrum.dev`) &bull; Released under the [MIT License](LICENSE).
