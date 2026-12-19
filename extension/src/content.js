// NinjaLens for PoE 2 - Main Content Script
// 100% client-side, zero extra PoB API calls, isolated Shadow DOM UI
(function () {
  "use strict";

  const Icons = globalThis.NinjaLensIcons;
  const I18n = globalThis.NinjaLensI18n;
  const Pob = globalThis.NinjaLensPob;
  const t = (key, vars) => (I18n ? I18n.t(key, vars) : key);

  const DEFAULT_SETTINGS = {
    weaponSets: true,
    copyButtons: true,
    equipStrip: true,
    diffDots: true,
    dualCurrency: true,
    floatingDock: true,
  };

  const state = {
    settings: { ...DEFAULT_SETTINGS },
    myBuild: null,
    compareList: [],
    presets: [],
    history: [],
    checklists: {},
    economy: null,
    currentBuild: null,
    currentPobSig: "",
    activeSkillFilter: "all",
    drawerOpen: false,
    drawerTab: "diff",
    langMenuOpen: false,
    langFocusIdx: 0,
    updateInfo: null,
    modalMode: null, // null | 'shopping' | 'compare' | 'stats'
    statsExcludedSlots: new Set(),
    statsHighlightCol: null,
    lastUrl: location.href,
  };

  function resetStatsModalState() {
    state.statsExcludedSlots = new Set();
    state.statsHighlightCol = null;
  }

  let dockRoot = null;
  let equipStripRoot = null;
  let presetBarRoot = null;
  let econBarRoot = null;
  let tooltipRoot = null;
  let activeTipTarget = null;
  let tipHideTimer = null;
  let toastTimer = null;
  let rerunTimer = null;

  // ---------------------------------------------------------------------------
  // Local Bundled Variable Fonts: Geist (Latin) + Anuphan (Thai) + Geist Mono
  // ---------------------------------------------------------------------------
  function buildFontFaceCss() {
    if (!chrome?.runtime?.getURL) return "";
    const thaiRange = "U+02D7, U+0303, U+0331, U+0E01-0E5B, U+200C-200D, U+25CC";
    const latinRange =
      "U+0000-00FF, U+0131, U+0152-0153, U+02BB-02BC, U+02C6, U+02DA, U+02DC, U+0304, U+0308, U+0329, U+2000-206F, U+20AC, U+2122, U+2191, U+2193, U+2212, U+2215, U+FEFF, U+FFFD";
    return `
      @font-face {
        font-family: "Geist";
        font-style: normal;
        font-weight: 400 700;
        font-display: swap;
        src: url("${chrome.runtime.getURL("fonts/geist-latin.woff2")}") format("woff2");
        unicode-range: ${latinRange};
      }
      @font-face {
        font-family: "Anuphan";
        font-style: normal;
        font-weight: 400 700;
        font-display: swap;
        src: url("${chrome.runtime.getURL("fonts/anuphan-thai.woff2")}") format("woff2");
        unicode-range: ${thaiRange};
      }
      @font-face {
        font-family: "Geist Mono";
        font-style: normal;
        font-weight: 400 700;
        font-display: swap;
        src: url("${chrome.runtime.getURL("fonts/geist-mono-latin.woff2")}") format("woff2");
        unicode-range: ${latinRange};
      }
    `;
  }

  const FONT_FACE_CSS = buildFontFaceCss();

  function injectFontsOnce() {
    if (!FONT_FACE_CSS || document.getElementById("ninjalens-font-css")) return;
    const style = document.createElement("style");
    style.id = "ninjalens-font-css";
    style.textContent = FONT_FACE_CSS;
    (document.head || document.documentElement).appendChild(style);
  }

  // ---------------------------------------------------------------------------
  // Custom Cool-Slate Floating Tooltip (replaces ugly native title tips)
  // ---------------------------------------------------------------------------
  function ensureTooltipHost() {
    let host = document.getElementById("ninjalens-tooltip-host");
    if (!host) {
      host = document.createElement("div");
      host.id = "ninjalens-tooltip-host";
      document.body.appendChild(host);
      tooltipRoot = host.attachShadow({ mode: "open" });
      tooltipRoot.innerHTML = `
        <style>
          ${FONT_FACE_CSS}
          :host { all: initial; }
          * {
      box-sizing: border-box;
      border-radius: 0;
      scrollbar-width: thin;
      scrollbar-color: #354350 #131a20;
    }
    *::-webkit-scrollbar {
      width: 6px;
      height: 6px;
    }
    *::-webkit-scrollbar-track {
      background: #131a20;
      border-left: 1px solid #2b3641;
    }
    *::-webkit-scrollbar-thumb {
      background: #354350;
      border-radius: 0;
    }
    *::-webkit-scrollbar-thumb:hover {
      background: #4d5f70;
    }
    *::-webkit-scrollbar-corner {
      background: #131a20;
    }
          #nl-tip {
            position: fixed;
            left: -9999px;
            top: -9999px;
            z-index: 2147483647;
            pointer-events: none;
            max-width: 340px;
            padding: 7px 10px;
            background: #131a20;
            border: 1px solid #3f4d5a;
            border-left: 2px solid #10b981;
            color: #e5e8eb;
            font-family: "Geist", "Anuphan", -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif;
            font-size: 11.5px;
            line-height: 1.5;
            letter-spacing: 0;
            box-shadow: 0 12px 32px rgba(7, 11, 15, 0.85);
            opacity: 0;
            transform: translateY(3px);
            transition: opacity 0.1s ease, transform 0.1s ease;
          }
          #nl-tip.is-show {
            opacity: 1;
            transform: translateY(0);
          }
          #nl-tip[data-tone="spirit"] { border-left-color: #eab308; }
          #nl-tip[data-tone="gold"] { border-left-color: #f0cb75; }
          #nl-tip[data-tone="red"] { border-left-color: #ef4444; }
          #nl-tip[data-tone="green"] { border-left-color: #22c55e; }
          #nl-tip[data-tone="blue"] { border-left-color: #3b82f6; }
          #nl-tip[data-tone="violet"] { border-left-color: #a855f7; }
          #nl-tip[data-tone="cyan"] { border-left-color: #38bdf8; }
          .nl-tip-main {
            font-weight: 600;
            color: #e5e8eb;
            word-break: break-word;
          }
          .nl-tip-sub {
            margin-top: 3px;
            font-family: "Geist Mono", "Anuphan", ui-monospace, monospace;
            font-size: 10.5px;
            color: #9aa5b1;
            word-break: break-word;
            white-space: pre-line;
          }
        </style>
        <div id="nl-tip"><div class="nl-tip-main"></div><div class="nl-tip-sub"></div></div>
      `;
    } else if (!tooltipRoot) {
      tooltipRoot = host.shadowRoot;
    }
    return tooltipRoot;
  }

  function positionTooltipForEl(el) {
    const tip = tooltipRoot?.getElementById("nl-tip");
    if (!tip || !el) return;
    const rect = el.getBoundingClientRect();
    const tw = tip.offsetWidth || 180;
    const th = tip.offsetHeight || 34;
    const pad = 8;

    let left = rect.left + rect.width / 2 - tw / 2;
    left = Math.max(pad, Math.min(window.innerWidth - tw - pad, left));

    let top = rect.top - th - 8;
    if (top < pad) {
      top = rect.bottom + 8;
    }
    if (top + th > window.innerHeight - pad) {
      top = Math.max(pad, window.innerHeight - th - pad);
    }

    tip.style.left = `${Math.round(left)}px`;
    tip.style.top = `${Math.round(top)}px`;
  }

  function showCustomTooltip(el) {
    if (!el) return;
    const text = el.getAttribute("data-nl-tip");
    if (!text) return;
    clearTimeout(tipHideTimer);
    ensureTooltipHost();
    const tip = tooltipRoot?.getElementById("nl-tip");
    if (!tip) return;
    const sub = el.getAttribute("data-nl-tip-sub") || "";
    const tone = el.getAttribute("data-nl-tip-tone") || "";
    tip.setAttribute("data-tone", tone);
    tip.querySelector(".nl-tip-main").textContent = text;
    const subEl = tip.querySelector(".nl-tip-sub");
    subEl.textContent = sub;
    subEl.style.display = sub ? "block" : "none";
    activeTipTarget = el;
    tip.classList.add("is-show");
    positionTooltipForEl(el);
  }

  function hideCustomTooltip() {
    clearTimeout(tipHideTimer);
    tipHideTimer = setTimeout(() => {
      const tip = tooltipRoot?.getElementById("nl-tip");
      if (tip) tip.classList.remove("is-show");
      activeTipTarget = null;
    }, 35);
  }

  function bindTooltipDelegation(root) {
    if (!root || root.__nlTipBound) return;
    root.__nlTipBound = true;
    root.addEventListener(
      "mouseover",
      (ev) => {
        const target = ev.target?.closest?.("[data-nl-tip]");
        if (target) {
          if (target !== activeTipTarget) showCustomTooltip(target);
        } else if (activeTipTarget && (root === document || root.contains(activeTipTarget))) {
          hideCustomTooltip();
        }
      },
      true
    );
    root.addEventListener(
      "mouseout",
      (ev) => {
        if (!activeTipTarget) return;
        const from = ev.target?.closest?.("[data-nl-tip]");
        const to = ev.relatedTarget?.closest?.("[data-nl-tip]");
        if (from && from !== to) hideCustomTooltip();
      },
      true
    );
    root.addEventListener("mousedown", () => hideCustomTooltip(), true);
  }

  // ---------------------------------------------------------------------------
  // Utilities
  // ---------------------------------------------------------------------------
  function esc(str) {
    return String(str ?? "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function normKey(str) {
    return String(str || "")
      .toLowerCase()
      .replace(/['’`]/g, "")
      .replace(/\s+/g, " ")
      .trim();
  }

  async function copyText(text, label) {
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      const ta = document.createElement("textarea");
      ta.value = text;
      ta.style.position = "fixed";
      ta.style.opacity = "0";
      document.body.appendChild(ta);
      ta.select();
      document.execCommand("copy");
      ta.remove();
    }
    showToast(label ? t("common.copied", { label }) : t("common.copiedDefault"));
  }

  function formatDivEx(divVal, rates) {
    if (typeof divVal !== "number" || !Number.isFinite(divVal) || divVal <= 0) return "";
    const exRate = rates?.exalted || 220;
    const exVal = divVal * exRate;
    if (divVal >= 1) {
      const dStr = divVal >= 100 ? Math.round(divVal).toLocaleString() : divVal.toFixed(1).replace(/\.0$/, "");
      return `${dStr} Div`;
    }
    if (exVal >= 1) {
      return `${Math.round(exVal)} Ex`;
    }
    return `${exVal.toFixed(1)} Ex`;
  }

  function formatDual(divVal, rates) {
    if (typeof divVal !== "number" || !Number.isFinite(divVal) || divVal <= 0) return "-";
    const exRate = rates?.exalted || 220;
    const exVal = Math.round(divVal * exRate);
    if (divVal >= 1) {
      const dStr = divVal >= 100 ? Math.round(divVal).toLocaleString() : divVal.toFixed(1).replace(/\.0$/, "");
      return `${dStr} Div (${exVal.toLocaleString()} Ex)`;
    }
    return `${exVal.toLocaleString()} Ex (${divVal.toFixed(2)} Div)`;
  }

  function lookupPriceDiv(itemName) {
    if (!state.economy || !state.economy.pricesDiv || !itemName) return null;
    const entry = state.economy.pricesDiv[normKey(itemName)];
    return entry && typeof entry.div === "number" ? entry.div : null;
  }

  function getAnointDetails(notableName) {
    if (!notableName) return null;
    const db = globalThis.NINJALENS_ANOINTS || {};
    const fullMap = globalThis.NINJALENS_EMOTION_FULL || {};
    let rec = db[notableName];
    if (!rec) {
      const target = normKey(notableName);
      for (const [k, v] of Object.entries(db)) {
        if (normKey(k) === target) {
          rec = v;
          break;
        }
      }
    }
    if (!rec) return { name: notableName, emotions: [], fullEmotions: [], costDiv: null, stats: "" };
    const fullEmotions = rec.e.map((short) => fullMap[short] || `Liquid ${short}`);
    let costDiv = 0;
    let pricedCount = 0;
    for (const full of fullEmotions) {
      const p = lookupPriceDiv(full);
      if (p !== null) {
        costDiv += p;
        pricedCount++;
      }
    }
    return {
      name: notableName,
      emotions: rec.e,
      fullEmotions,
      costDiv: pricedCount === fullEmotions.length ? costDiv : null,
      stats: rec.s || "",
    };
  }

  function computeBuildCost(build) {
    if (!build || !state.economy) return { totalDiv: 0, items: [], ready: false };
    const pricedItems = [];

    // Uniques
    for (const u of build.uniques || []) {
      const p = lookupPriceDiv(u.name);
      if (p !== null && p > 0) {
        pricedItems.push({
          kind: "Unique",
          name: u.name,
          baseType: u.baseType,
          slot: u.slot,
          qty: 1,
          unitDiv: p,
          totalDiv: p,
          isUnique: true,
        });
      }
    }

    // Runes / Soul Cores / Idols
    for (const [rName, qty] of Object.entries(build.runeCounts || {})) {
      const p = lookupPriceDiv(rName);
      if (p !== null && p > 0) {
        pricedItems.push({
          kind: "Augment",
          name: rName,
          baseType: rName,
          slot: "Socketed",
          qty,
          unitDiv: p,
          totalDiv: p * qty,
          isUnique: false,
        });
      }
    }

    // Lineage Supports / priced gems
    for (const gName of build.allGemNames || []) {
      const p = lookupPriceDiv(gName);
      if (p !== null && p >= 0.02) {
        pricedItems.push({
          kind: "Gem",
          name: gName,
          baseType: gName,
          slot: "Skill Gem",
          qty: 1,
          unitDiv: p,
          totalDiv: p,
          isUnique: false,
        });
      }
    }

    // Anoint cost
    for (const an of build.anoints || []) {
      const det = getAnointDetails(an);
      if (det && det.costDiv !== null && det.costDiv > 0) {
        pricedItems.push({
          kind: "Anoint",
          name: `Anoint: ${det.name}`,
          baseType: det.fullEmotions[0] || det.name,
          slot: det.fullEmotions.join(" + "),
          qty: 1,
          unitDiv: det.costDiv,
          totalDiv: det.costDiv,
          isUnique: false,
        });
      }
    }

    pricedItems.sort((a, b) => b.totalDiv - a.totalDiv);
    const totalDiv = pricedItems.reduce((acc, it) => acc + it.totalDiv, 0);
    return { totalDiv, items: pricedItems, ready: true };
  }

  function computeDiff(targetBuild, myBuild) {
    if (!targetBuild || !myBuild) return null;
    const myGems = new Set((myBuild.allGemNames || []).map(normKey));
    const myUniques = new Set((myBuild.uniques || []).map((u) => normKey(u.name)));
    const myRunes = new Set(Object.keys(myBuild.runeCounts || {}).map(normKey));
    const myAnoints = new Set((myBuild.anoints || []).map(normKey));

    const missingUniques = (targetBuild.uniques || []).filter((u) => !myUniques.has(normKey(u.name)));
    const sharedUniques = (targetBuild.uniques || []).filter((u) => myUniques.has(normKey(u.name)));
    const missingGems = (targetBuild.allGemNames || []).filter((g) => !myGems.has(normKey(g)));
    const sharedGems = (targetBuild.allGemNames || []).filter((g) => myGems.has(normKey(g)));
    const missingRunes = Object.entries(targetBuild.runeCounts || {})
      .filter(([r]) => !myRunes.has(normKey(r)))
      .map(([name, qty]) => ({ name, qty }));
    const differentAnoints = (targetBuild.anoints || []).filter((a) => !myAnoints.has(normKey(a)));

    return {
      missingUniques,
      sharedUniques,
      missingGems,
      sharedGems,
      missingRunes,
      differentAnoints,
      myGemSet: myGems,
    };
  }

  function isCharacterPage(url = location.href) {
    return (
      /\/poe2\/builds\/[^/]+\/character\//i.test(url) ||
      /\/poe2\/profile\/[^/]+(?:\/[^/]+)?\/character\/[^/?#]+/i.test(url) ||
      /\/poe2\/pob\/(?!upload(?:\/|$|\?)|create(?:\/|$|\?)|new(?:\/|$|\?))[^/?#]+/i.test(url)
    );
  }

  function findPobInput() {
    const inputs = Array.from(document.querySelectorAll("input"));
    const isPobVal = (v) => /^e[NJA][A-Za-z0-9+/_=-]{120,}$/.test((v || "").trim());
    return (
      inputs.find((i) => /path of building/i.test(i.getAttribute("aria-label") || "") && isPobVal(i.value)) ||
      inputs.find((i) => isPobVal(i.value)) ||
      null
    );
  }

  function isBuildsListPage(url = location.href) {
    return /\/poe2\/builds(\/|$|\?)/i.test(url) && !isCharacterPage(url);
  }

  function isEconomyPage(url = location.href) {
    return /\/poe2\/economy(\/|$|\?)/i.test(url);
  }

  function extractDomSpirit() {
    try {
      // Check poe.ninja character stats panel for an explicit "Spirit" stat row
      const nodes = document.querySelectorAll("dt, th, span, div");
      for (const el of nodes) {
        if (el.children.length > 0) continue;
        if ((el.textContent || "").trim() !== "Spirit") continue;
        const sib = el.nextElementSibling;
        if (sib) {
          const m = (sib.textContent || "").replace(/,/g, "").match(/^(\d{1,4})$/);
          if (m) return parseInt(m[1], 10);
        }
        const parent = el.parentElement;
        if (parent) {
          const txt = (parent.textContent || "").replace(/,/g, "").trim();
          const m = txt.match(/^Spirit\s*(\d{1,4})$/i) || txt.match(/^(\d{1,4})\s*Spirit$/i);
          if (m) return parseInt(m[1], 10);
        }
      }
    } catch {
      // ignore
    }
    return null;
  }

  function resolveDisplaySpirit(rawDomSpirit, sp) {
    const spiritUsed =
      sp && sp.setReserved && Math.max(sp.setReserved.s1, sp.setReserved.s2, sp.setReserved.s3) > 0
        ? Math.max(sp.setReserved.s1, sp.setReserved.s2, sp.setReserved.s3)
        : sp && typeof sp.reserved === "number" && sp.reserved > 0
        ? sp.reserved
        : null;
    // Ignore poe.ninja headless-PoB artifact where DOM shows 0 or 1 Spirit (or less than active reservation) when campaign+gear estimate is higher
    const domSpirit =
      rawDomSpirit !== null &&
      !(
        sp &&
        !sp.noSpirit &&
        ((rawDomSpirit <= 1 && sp.estTotal >= 30) ||
          (spiritUsed !== null && rawDomSpirit < spiritUsed && sp.estTotal >= spiritUsed))
      )
        ? rawDomSpirit
        : null;
    const spiritTotal = domSpirit !== null ? domSpirit : sp ? sp.estTotal : null;
    return { domSpirit, spiritTotal, spiritUsed };
  }

  function extractCharacterMetaFromUrl() {
    try {
      const u = new URL(location.href);
      const parts = u.pathname.split("/").filter(Boolean);
      const profIdx = parts.indexOf("profile");
      const charIdx = parts.indexOf("character");
      const pobIdx = parts.indexOf("pob");

      let account = "";
      let character = "";

      if (profIdx >= 0 && charIdx > profIdx) {
        // /poe2/profile/<account>/<league>/character/<character> or /poe2/profile/<account>/character/<character>
        account = parts[profIdx + 1] ? decodeURIComponent(parts[profIdx + 1]) : "";
        character = parts[charIdx + 1] ? decodeURIComponent(parts[charIdx + 1]) : "";
      } else if (charIdx >= 0) {
        // /poe2/builds/<league>/character/<account>/<character>
        account = parts[charIdx + 1] ? decodeURIComponent(parts[charIdx + 1]) : "";
        character = parts[charIdx + 2] ? decodeURIComponent(parts[charIdx + 2]) : "";
      } else if (pobIdx >= 0 && parts[pobIdx + 1]) {
        // /poe2/pob/<id>
        const pobId = decodeURIComponent(parts[pobIdx + 1]);
        account = "pob";
        character = `PoB #${pobId}`;
      }

      if (!character) {
        const h1Text = (document.querySelector("h1")?.textContent || "").trim();
        if (h1Text) character = h1Text;
      }

      return {
        account,
        character,
        league: Pob.inferLeagueFromUrl(location.href),
        url: location.href,
      };
    } catch {
      return { account: "", character: "", league: "Conquerors of Wraeclast", url: location.href };
    }
  }

  function buildPresetLabelFromUrl(urlStr) {
    try {
      const u = new URL(urlStr);
      const tags = [];
      const keys = ["class", "skills", "items", "keystones", "weapon", "allskills", "anointed"];
      for (const k of keys) {
        const v = u.searchParams.get(k);
        if (v) tags.push(v.split(",").slice(0, 2).join(", "));
      }
      if (tags.length) return tags.join(" • ").slice(0, 68);
      return `PoE 2 Builds (${Pob.inferLeagueFromUrl(urlStr)})`;
    } catch {
      return t("common.savedFilterDefault");
    }
  }

  // ---------------------------------------------------------------------------
  // Storage & Economy Messaging
  // ---------------------------------------------------------------------------
  async function loadStorage() {
    const res = await chrome.storage.local.get([
      "nl_settings",
      "nl_my_build",
      "nl_compare",
      "nl_presets",
      "nl_history",
      "nl_checklists",
    ]);
    const rawSettings = res.nl_settings && typeof res.nl_settings === "object" ? res.nl_settings : {};
    let lang = rawSettings.language;
    let needPersistLang = false;
    if (!I18n || !I18n.isSupported(lang)) {
      lang = I18n ? I18n.detectBrowserLang() : "en";
      needPersistLang = true;
    }
    state.settings = { ...DEFAULT_SETTINGS, ...rawSettings, language: lang };
    if (I18n) I18n.setLang(lang);
    if (needPersistLang) {
      await chrome.storage.local.set({ nl_settings: state.settings });
    }
    state.myBuild = res.nl_my_build || null;
    state.compareList = Array.isArray(res.nl_compare) ? res.nl_compare : [];
    state.presets = Array.isArray(res.nl_presets) ? res.nl_presets : [];
    state.history = Array.isArray(res.nl_history) ? res.nl_history : [];
    state.checklists = res.nl_checklists || {};
  }

  function rerenderAllInjectedUi() {
    if (state.currentBuild && isCharacterPage()) {
      enhanceSkillsSection(state.currentBuild);
      renderEquipmentStrip(state.currentBuild);
    }
    if (isBuildsListPage()) renderSearchPresetBar();
    if (isEconomyPage()) enhanceEconomyPage();
    renderDock();
  }

  async function switchLanguage(lang) {
    state.langMenuOpen = false;
    const resolved = I18n ? I18n.setLang(lang) : lang;
    state.settings = { ...state.settings, language: resolved };
    await chrome.storage.local.set({ nl_settings: state.settings });
    rerenderAllInjectedUi();
  }

  function requestUpdateCheck() {
    try {
      chrome.runtime.sendMessage({ type: "CHECK_UPDATE", force: false }, (resp) => {
        if (chrome.runtime.lastError || !resp || !resp.ok) return;
        state.updateInfo = resp;
        if (resp.hasUpdate) renderDock();
      });
    } catch {
      // silent fallback
    }
  }

  function requestEconomy(league, force = false) {
    return new Promise((resolve) => {
      try {
        chrome.runtime.sendMessage(
          { type: "GET_ECONOMY", league: league || Pob.inferLeagueFromUrl(location.href), force },
          (resp) => {
            if (chrome.runtime.lastError || !resp || !resp.ok) {
              resolve(null);
              return;
            }
            state.economy = resp.data;
            resolve(resp.data);
          }
        );
      } catch {
        resolve(null);
      }
    });
  }

  async function recordHistory(build) {
    if (!build || !build.character) return;
    const key = `${normKey(build.account)}/${normKey(build.character)}`;
    const existing = state.history.find((h) => h.key === key);
    const cost = computeBuildCost(build);
    const entry = {
      key,
      character: build.character,
      account: build.account,
      ascendancy: build.ascendancy,
      level: build.level,
      league: build.league,
      url: build.url,
      anoint: build.anoints?.[0] || "",
      mainSkill: build.skillGroups?.[0]?.activeSkill || "",
      costDiv: cost.ready ? cost.totalDiv : existing?.costDiv || null,
      note: existing?.note || "",
      visitedAt: Date.now(),
    };
    const next = [entry, ...state.history.filter((h) => h.key !== key)].slice(0, 15);
    state.history = next;
    await chrome.storage.local.set({ nl_history: next });
  }

  // ---------------------------------------------------------------------------
  // Toast Notification (inside Dock Shadow DOM)
  // ---------------------------------------------------------------------------
  function showToast(message) {
    ensureDockHost();
    const toast = dockRoot?.getElementById("nl-toast");
    if (!toast) return;
    toast.innerHTML = `${Icons.iconSvg("check", 14)} <span>${esc(message)}</span>`;
    toast.classList.add("is-visible");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
      toast.classList.remove("is-visible");
    }, 2100);
  }

  // ---------------------------------------------------------------------------
  // 1. Skills Section Enhancer (Weapon Set I/II/III + Filter + 1-Click Copy + Diff)
  // ---------------------------------------------------------------------------
  function cleanGemLabel(raw) {
    return String(raw || "")
      .replace(/\s*\(trigger\)\s*/gi, "")
      .replace(/\s+\d+\s*\/\s*\d+\s*$/g, "")
      .replace(/\s+\d+\s*$/g, "")
      .trim();
  }

  function findSkillCardElements(skillsSection) {
    // Each skill group card contains one or more [data-tooltip-trigger="true"] gem rows
    const triggers = Array.from(skillsSection.querySelectorAll('[data-tooltip-trigger="true"]'));
    const cardSet = new Set();
    for (const tr of triggers) {
      if (tr.parentElement) cardSet.add(tr.parentElement);
    }
    return Array.from(cardSet).filter((card) => {
      const gemTriggers = card.querySelectorAll(':scope > [data-tooltip-trigger="true"]');
      return gemTriggers.length >= 1;
    });
  }

  function extractCardGemNames(card) {
    const rows = Array.from(card.querySelectorAll(':scope > [data-tooltip-trigger="true"]'));
    return rows.map((row) => {
      const img = row.querySelector("img[alt]");
      if (img && img.getAttribute("alt")) return cleanGemLabel(img.getAttribute("alt"));
      const span = row.querySelector("span");
      return cleanGemLabel(span ? span.textContent : row.textContent);
    });
  }

  function matchCardToSkillGroup(cardGemNames, skillGroups, usedIndices) {
    if (!cardGemNames.length || !skillGroups.length) return null;
    const firstNorm = normKey(cardGemNames[0]);
    const cardSet = new Set(cardGemNames.map(normKey));

    let bestIdx = -1;
    let bestScore = -1;

    skillGroups.forEach((sg, idx) => {
      if (usedIndices.has(idx)) return;
      const sgGems = sg.gems.map((g) => normKey(g.name));
      if (!sgGems.length) return;
      let score = 0;
      if (sgGems[0] === firstNorm) score += 100;
      else if (sgGems.includes(firstNorm)) score += 45;
      else return;

      for (const g of sgGems) {
        if (cardSet.has(g)) score += 10;
      }
      score -= Math.abs(sgGems.length - cardGemNames.length) * 3;
      if (score > bestScore) {
        bestScore = score;
        bestIdx = idx;
      }
    });

    if (bestIdx >= 0) {
      usedIndices.add(bestIdx);
      return skillGroups[bestIdx];
    }
    return null;
  }

  function applySkillFilter(skillsSection, filterKey) {
    state.activeSkillFilter = filterKey;
    skillsSection.querySelectorAll(".nl-filter-btn").forEach((btn) => {
      btn.classList.toggle("is-active", btn.getAttribute("data-nl-filter") === filterKey);
    });

    const cards = skillsSection.querySelectorAll("[data-nl-card='1']");
    cards.forEach((card) => {
      const wrapper = card.closest(".flex.items-center") || card.parentElement || card;
      const s1 = card.getAttribute("data-nl-s1") === "1";
      const s2 = card.getAttribute("data-nl-s2") === "1";
      const s3 = card.getAttribute("data-nl-s3") === "1";
      const en = card.getAttribute("data-nl-enabled") === "1";

      let visible = true;
      if (filterKey === "s1") visible = en && s1;
      else if (filterKey === "s2") visible = en && s2;
      else if (filterKey === "s3") visible = en && s3;
      else if (filterKey === "off") visible = !en || (!s1 && !s2 && !s3);

      wrapper.classList.toggle("nl-skill-hidden", !visible);
    });
  }

  function enhanceSkillsSection(build) {
    const anchor = document.querySelector("a#skills");
    const section = anchor?.closest("section");
    if (!section) return;

    const cards = findSkillCardElements(section);
    if (!cards.length) return;

    const diff = state.settings.diffDots && state.myBuild ? computeDiff(build, state.myBuild) : null;
    const usedIndices = new Set();
    const counts = { all: 0, s1: 0, s2: 0, s3: 0, off: 0 };

    // Remove previous filter bar to rebuild cleanly with fresh counts
    section.querySelectorAll(".nl-skills-bar").forEach((el) => el.remove());

    cards.forEach((card) => {
      // Reset previously injected elements inside this card
      card.querySelectorAll(".nl-skill-card-head, .nl-gem-actions, .nl-diff-dot").forEach((el) => el.remove());

      const cardGemNames = extractCardGemNames(card);
      const sg = matchCardToSkillGroup(cardGemNames, build.skillGroups, usedIndices);

      const en = sg ? sg.enabled : true;
      const s1 = sg ? sg.set1 : true;
      const s2 = sg ? sg.set2 : true;
      const s3 = sg ? sg.set3 : false;

      card.setAttribute("data-nl-card", "1");
      card.setAttribute("data-nl-enabled", en ? "1" : "0");
      card.setAttribute("data-nl-s1", s1 ? "1" : "0");
      card.setAttribute("data-nl-s2", s2 ? "1" : "0");
      card.setAttribute("data-nl-s3", s3 ? "1" : "0");

      counts.all++;
      if (!en || (!s1 && !s2 && !(build.usesSet3 && s3))) counts.off++;
      else {
        if (s1) counts.s1++;
        if (s2) counts.s2++;
        if (build.usesSet3 && s3) counts.s3++;
      }

      // Inject Card Header (In-game Colored Weapon Set Segmented Badge + Spirit Cost + Slot + Regex + Copy Group)
      if (state.settings.weaponSets || state.settings.copyButtons) {
        const head = document.createElement("div");
        head.className = "nl-skill-card-head";

        const left = document.createElement("div");
        left.className = "nl-badge-row";

        if (state.settings.weaponSets && sg) {
          const ws = Pob.formatWeaponSetLabel(sg, build.usesSet3);
          const group = document.createElement("span");

          if (ws.key === "all") {
            group.className = "nl-ws-group nl-ws-compact nl-ws-all";
            group.innerHTML = `${Icons.iconSvg("swords", 10)} <span>ALL</span>`;
            const allSetsList = ws.sets.join(" \u00b7 ");
            group.setAttribute("data-nl-tip", t("skills.wsAllTip"));
            group.setAttribute(
              "data-nl-tip-sub",
              sg.slot
                ? t("skills.wsAllSubSlot", { slot: sg.slot, sets: allSetsList })
                : t("skills.wsAllSub", { sets: allSetsList })
            );
            group.setAttribute("data-nl-tip-tone", "");
          } else if (!sg.enabled || ws.sets.length === 0) {
            group.className = "nl-ws-group nl-ws-compact nl-ws-off";
            group.innerHTML = `${Icons.iconSvg("swords", 10)} <span>OFF</span>`;
            group.setAttribute("data-nl-tip", t("skills.wsOffTip"));
            group.setAttribute(
              "data-nl-tip-sub",
              sg.slot ? t("skills.wsOffSubSlot", { slot: sg.slot }) : t("skills.wsOffSub")
            );
            group.setAttribute("data-nl-tip-tone", "");
          } else {
            group.className = "nl-ws-group";
            let segsHtml = "";
            if (sg.set1) segsHtml += `<span class="nl-ws-seg nl-ws-seg-1">I</span>`;
            if (sg.set2) segsHtml += `<span class="nl-ws-seg nl-ws-seg-2">II</span>`;
            if (build.usesSet3 && sg.set3) segsHtml += `<span class="nl-ws-seg nl-ws-seg-3">III</span>`;

            group.innerHTML = `<span class="nl-ws-prefix">${Icons.iconSvg("swords", 10)} SET</span>${segsHtml}`;
            const legend = build.usesSet3 ? t("skills.wsLegend3") : t("skills.wsLegend2");
            const wsTipSub = sg.slot
              ? t("skills.wsLegendSlot", { slot: sg.slot, legend })
              : legend;
            group.setAttribute("data-nl-tip", t("skills.wsRestrictedTip", { sets: ws.text }));
            group.setAttribute("data-nl-tip-sub", wsTipSub);
            group.setAttribute(
              "data-nl-tip-tone",
              ws.key === "s1" ? "red" : ws.key === "s2" ? "green" : ws.key === "s3" ? "blue" : ""
            );
          }
          left.appendChild(group);

          // Spirit reservation badge for persistent Spirit skills (e.g. Herald of Ash: 30 Spirit)
          const spCost =
            sg.spiritCost ||
            Pob.computeSkillGroupSpirit({
              gems: cardGemNames.map((n) => ({ name: n, level: 20, enabled: true })),
            });
          if (spCost && spCost.total > 0) {
            const spBadge = document.createElement("span");
            spBadge.className = "nl-spirit-badge";
            spBadge.innerHTML = `${Icons.iconSvg("flame", 10)} <span>${spCost.total}${spCost.isPerMinion ? t("skills.spiritPerEach") : ""} SPIRIT</span>`;
            spBadge.setAttribute(
              "data-nl-tip",
              spCost.isPerMinion
                ? t("skills.spiritTipMinion", { total: spCost.total })
                : t("skills.spiritTip", { total: spCost.total })
            );
            spBadge.setAttribute("data-nl-tip-sub", spCost.breakdown);
            spBadge.setAttribute("data-nl-tip-tone", "spirit");
            left.appendChild(spBadge);
          }

          if (sg.slot) {
            const slotBadge = document.createElement("span");
            slotBadge.className = "nl-slot-badge";
            slotBadge.textContent = Pob.formatSlotShort(sg.slot);
            slotBadge.setAttribute("data-nl-tip", t("skills.grantedBy", { slot: sg.slot }));
            left.appendChild(slotBadge);
          }
        }

        head.appendChild(left);

        if (state.settings.copyButtons) {
          // Per-card Support Gem Stash Regex button
          const supRegex = Pob.buildGroupSupportRegex(sg, cardGemNames);
          if (supRegex) {
            const rightBtns = document.createElement("div");
            rightBtns.className = "nl-badge-row";

            const regexBtn = document.createElement("button");
            regexBtn.type = "button";
            regexBtn.className = "nl-group-copy-btn";
            regexBtn.innerHTML = `${Icons.iconSvg("regex", 11)} <span>${esc(t("skills.regex"))}</span>`;
            regexBtn.setAttribute(
              "data-nl-tip",
              cardGemNames.length > 1 ? t("skills.regexTipSupport") : t("skills.regexTipGem")
            );
            regexBtn.setAttribute("data-nl-tip-sub", supRegex);
            regexBtn.setAttribute("data-nl-tip-tone", "cyan");
            regexBtn.addEventListener("click", (ev) => {
              ev.preventDefault();
              ev.stopPropagation();
              copyText(
                supRegex,
                t("common.supportRegexLabel", { skill: cardGemNames[0] || t("common.skill") })
              );
            });
            rightBtns.appendChild(regexBtn);
            head.appendChild(rightBtns);
          }
        }

        card.insertBefore(head, card.firstChild);
      }

      // Enhance every gem row inside the card (Copy button + Trade button + Diff dot)
      const gemRows = Array.from(card.querySelectorAll(':scope > [data-tooltip-trigger="true"]'));
      gemRows.forEach((row, rIdx) => {
        const gemName = cardGemNames[rIdx];
        if (!gemName) return;

        const innerFlex = row.firstElementChild || row;
        const nameSpan = innerFlex.querySelector("span");

        // Diff square indicator
        if (diff && nameSpan) {
          const hasGem = diff.myGemSet.has(normKey(gemName));
          const dot = document.createElement("span");
          dot.className = `nl-diff-dot ${hasGem ? "is-have" : "is-miss"}`;
          dot.setAttribute(
            "data-nl-tip",
            hasGem ? t("skills.diffHave") : t("skills.diffMiss")
          );
          dot.setAttribute("data-nl-tip-sub", state.myBuild.character || t("common.myBuild"));
          dot.setAttribute("data-nl-tip-tone", hasGem ? "green" : "red");
          nameSpan.parentElement?.insertBefore(dot, nameSpan);
        }

        // Inline Copy & Trade buttons
        if (state.settings.copyButtons) {
          const actions = document.createElement("span");
          actions.className = "nl-gem-actions";

          const btnCopy = document.createElement("button");
          btnCopy.type = "button";
          btnCopy.className = "nl-icon-btn";
          btnCopy.setAttribute("data-nl-tip", t("skills.copyGemTip", { name: gemName }));
          btnCopy.setAttribute("data-nl-tip-sub", t("skills.copyGemSub"));
          btnCopy.innerHTML = Icons.iconSvg("copy", 12);
          btnCopy.addEventListener("click", (ev) => {
            ev.preventDefault();
            ev.stopPropagation();
            copyText(gemName, gemName);
            btnCopy.classList.add("is-copied");
            btnCopy.innerHTML = Icons.iconSvg("check", 12);
            setTimeout(() => {
              btnCopy.classList.remove("is-copied");
              btnCopy.innerHTML = Icons.iconSvg("copy", 12);
            }, 1200);
          });
          actions.appendChild(btnCopy);

          const tradeA = document.createElement("a");
          tradeA.className = "nl-icon-btn";
          tradeA.href = Pob.buildTrade2Url({
            league: build.league,
            name: gemName,
            baseType: gemName,
            isUnique: false,
          });
          tradeA.target = "_blank";
          tradeA.rel = "noreferrer";
          tradeA.setAttribute("data-nl-tip", t("skills.tradeGemTip", { name: gemName }));
          tradeA.setAttribute("data-nl-tip-sub", build.league);
          tradeA.setAttribute("data-nl-tip-tone", "gold");
          tradeA.innerHTML = Icons.iconSvg("external", 11);
          tradeA.addEventListener("click", (ev) => ev.stopPropagation());
          actions.appendChild(tradeA);

          innerFlex.appendChild(actions);
        }
      });
    });

    // Inject Filter & Quick Copy Bar at the top of #skills body
    if (state.settings.weaponSets || state.settings.copyButtons) {
      const bodyDiv = section.querySelector(":scope > div") || section;
      const bar = document.createElement("div");
      bar.className = "nl-skills-bar";

      const left = document.createElement("div");
      left.className = "nl-skills-bar-left";

      const brand = document.createElement("span");
      brand.className = "nl-brand-pill";
      brand.innerHTML = `${Icons.iconSvg("swords", 13)} <span>${esc(t("skills.weaponSets"))}</span>`;
      left.appendChild(brand);

      if (state.settings.weaponSets) {
        const filters = [
          { key: "all", label: t("skills.filterAll"), count: counts.all, dot: "" },
          { key: "s1", label: "Set I", count: counts.s1, dot: "nl-ws-dot-s1" },
          { key: "s2", label: "Set II", count: counts.s2, dot: "nl-ws-dot-s2" },
        ];
        if (build.usesSet3) {
          filters.push({ key: "s3", label: "Set III", count: counts.s3, dot: "nl-ws-dot-s3" });
        }
        if (counts.off > 0) {
          filters.push({ key: "off", label: t("skills.filterOff"), count: counts.off, dot: "nl-ws-dot-off" });
        }

        for (const f of filters) {
          const btn = document.createElement("button");
          btn.type = "button";
          btn.className = `nl-filter-btn ${state.activeSkillFilter === f.key ? "is-active" : ""}`;
          btn.setAttribute("data-nl-filter", f.key);
          btn.innerHTML = `${f.dot ? `<span class="nl-ws-dot ${f.dot}"></span>` : ""}<span>${esc(f.label)}</span><span class="nl-filter-count">${f.count}</span>`;
          btn.addEventListener("click", () => applySkillFilter(section, f.key));
          left.appendChild(btn);
        }

        // Per-set Spirit summary badge right on the skills bar
        const sr = build.spirit?.setReserved;
        if (sr && (sr.s1 > 0 || sr.s2 > 0 || sr.s3 > 0)) {
          const spPill = document.createElement("span");
          spPill.className = "nl-bar-spirit";
          const same12 = sr.s1 === sr.s2 && (!build.usesSet3 || sr.s1 === sr.s3);
          const spLabel = same12
            ? `Spirit: ${sr.s1}`
            : `Spirit: I ${sr.s1} \u00b7 II ${sr.s2}${build.usesSet3 ? ` \u00b7 III ${sr.s3}` : ""}`;
          spPill.innerHTML = `${Icons.iconSvg("flame", 11)} <span>${esc(spLabel)}</span>`;
          const spMax = build.spirit?.estTotal ? t("skills.barSpiritPool", { total: build.spirit.estTotal }) : "";
          spPill.setAttribute("data-nl-tip", t("skills.barSpiritTip"));
          spPill.setAttribute(
            "data-nl-tip-sub",
            `Set I: ${sr.s1} \u00b7 Set II: ${sr.s2}${build.usesSet3 ? ` \u00b7 Set III: ${sr.s3}` : ""}${spMax ? `\n${spMax}` : ""}`
          );
          spPill.setAttribute("data-nl-tip-tone", "spirit");
          left.appendChild(spPill);
        }
      }

      const right = document.createElement("div");
      right.className = "nl-skills-bar-right";

      if (state.settings.copyButtons) {
        const btnAll = document.createElement("button");
        btnAll.type = "button";
        btnAll.className = "nl-action-btn";
        btnAll.innerHTML = `${Icons.iconSvg("copy", 12)} <span>${esc(t("skills.copyAllGems"))}</span>`;
        btnAll.setAttribute("data-nl-tip", t("skills.copyAllGemsTip"));
        btnAll.addEventListener("click", () => {
          copyText(Pob.formatAllGemsCopyText(build), t("common.allSkillGroups"));
        });
        right.appendChild(btnAll);

        const btnRegex = document.createElement("button");
        btnRegex.type = "button";
        btnRegex.className = "nl-action-btn";
        btnRegex.innerHTML = `${Icons.iconSvg("regex", 12)} <span>${esc(t("skills.stashRegex"))}</span>`;
        const allRx = Pob.buildGemStashRegex(build.skillGroups);
        btnRegex.setAttribute("data-nl-tip", t("skills.stashRegexTip"));
        btnRegex.setAttribute("data-nl-tip-sub", allRx);
        btnRegex.setAttribute("data-nl-tip-tone", "cyan");
        btnRegex.addEventListener("click", () => {
          copyText(allRx, t("common.gemStashRegex"));
        });
        right.appendChild(btnRegex);
      }

      bar.append(left, right);
      bodyDiv.insertBefore(bar, bodyDiv.firstChild);
      applySkillFilter(section, state.activeSkillFilter);
    }
  }

  // ---------------------------------------------------------------------------
  // 2. Shadow DOM Equipment Intelligence Strip (Native poe.ninja Cool-Slate + Emerald)
  // ---------------------------------------------------------------------------
  const SHADOW_SHARED_CSS = `
    ${FONT_FACE_CSS}
    :host {
      all: initial;
      font-family: "Geist", "Anuphan", -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif;
      color: #e5e8eb;
      line-height: 1.48;
      letter-spacing: 0;
      -webkit-font-smoothing: antialiased;
    }
    * {
      box-sizing: border-box;
      border-radius: 0;
      scrollbar-width: thin;
      scrollbar-color: #354350 #131a20;
    }
    *::-webkit-scrollbar {
      width: 6px;
      height: 6px;
    }
    *::-webkit-scrollbar-track {
      background: #131a20;
      border-left: 1px solid #2b3641;
    }
    *::-webkit-scrollbar-thumb {
      background: #354350;
      border-radius: 0;
    }
    *::-webkit-scrollbar-thumb:hover {
      background: #4d5f70;
    }
    *::-webkit-scrollbar-corner {
      background: #131a20;
    }
    .nl-mono {
      font-family: "Geist Mono", "Anuphan", ui-monospace, monospace;
      font-variant-numeric: tabular-nums;
    }
    .nl-card {
      background: #19222b;
      border: 1px solid #3f4d5a;
      border-radius: 0;
      margin-top: 12px;
      overflow: hidden;
    }
    .nl-head {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      justify-content: space-between;
      gap: 8px 12px;
      padding: 10px 14px;
      background: #1d262f;
      border-bottom: 1px solid #2b3641;
    }
    .nl-title-wrap {
      display: flex;
      align-items: center;
      gap: 10px;
      flex-wrap: wrap;
      min-width: 0;
    }
    .nl-title {
      font-size: 11.5px;
      font-weight: 700;
      letter-spacing: 0.04em;
      text-transform: uppercase;
      line-height: 1.45;
      color: #e5e8eb;
      display: inline-flex;
      align-items: center;
      gap: 6px;
      white-space: nowrap;
    }
    .nl-divider {
      width: 1px;
      height: 14px;
      background: #2b3641;
      flex-shrink: 0;
    }
    .nl-metric {
      display: inline-flex;
      align-items: baseline;
      gap: 5px;
      font-size: 12px;
      white-space: nowrap;
      cursor: default;
    }
    .nl-metric-label {
      font-size: 11px;
      font-weight: 500;
      color: #9aa5b1;
    }
    .nl-metric-info {
      display: inline-flex;
      align-items: center;
      color: #768390;
      align-self: center;
      transition: color 0.12s ease;
    }
    .nl-metric:hover .nl-metric-info {
      color: #cad1d8;
    }
    .nl-metric-val {
      font-family: "Geist Mono", "Anuphan", ui-monospace, monospace;
      font-variant-numeric: tabular-nums;
      font-weight: 700;
      color: #e5e8eb;
    }
    .nl-metric-gold {
      color: #f0cb75;
    }
    .nl-metric-spirit {
      color: #f5c451;
    }
    .nl-metric-sub {
      font-family: "Geist Mono", "Anuphan", ui-monospace, monospace;
      font-variant-numeric: tabular-nums;
      font-size: 11px;
      color: #9aa5b1;
    }
    .nl-ws-i { color: #f87171; font-weight: 600; }
    .nl-ws-ii { color: #4ade80; font-weight: 600; }
    .nl-cost-pill {
      display: inline-flex;
      align-items: center;
      gap: 6px;
      padding: 3px 9px;
      border-radius: 0;
      font-family: "Geist Mono", "Anuphan", ui-monospace, monospace;
      font-variant-numeric: tabular-nums;
      font-size: 11.5px;
      font-weight: 600;
      background: #221d11;
      border: 1px solid #52431d;
      border-left: 2px solid #eab308;
      color: #f0cb75;
      white-space: nowrap;
    }
    .nl-actions {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 6px;
    }
    .nl-btn {
      display: inline-flex;
      align-items: center;
      gap: 6px;
      padding: 5px 11px;
      border-radius: 0;
      font-family: inherit;
      font-size: 11.5px;
      font-weight: 500;
      line-height: 1.45;
      letter-spacing: 0;
      border: 1px solid #3f4d5a;
      background: #242e38;
      color: #cad1d8;
      cursor: pointer;
      text-decoration: none;
      white-space: nowrap;
      transition: background-color 0.12s ease, border-color 0.12s ease, color 0.12s ease;
    }
    .nl-btn:hover {
      border-color: #4d5f70;
      color: #e5e8eb;
      background: #2f3b46;
    }
    .nl-btn-gold {
      background: #0f2f25;
      border: 1px solid #10b981;
      border-left: 2px solid #10b981;
      color: #a7f3d0;
      font-weight: 600;
    }
    .nl-btn-gold:hover {
      background: #143f32;
      border-color: #34d399;
      color: #ecfdf5;
    }
    .nl-btn-emerald {
      background: #12291f;
      border-color: #22c55e;
      border-left: 2px solid #22c55e;
      color: #86efac;
    }
    .nl-btn-emerald:hover {
      background: #173829;
      border-color: #4ade80;
      color: #ecfdf5;
    }
    /* Seamless 1px hairline Bento Grid */
    .nl-grid {
      display: grid;
      grid-template-columns: minmax(240px, 1.18fr) minmax(250px, 1.18fr) minmax(220px, 1.04fr);
      gap: 1px;
      background: #2b3641;
    }
    @media (max-width: 780px) {
      .nl-grid {
        grid-template-columns: 1fr;
      }
    }
    .nl-tile {
      background: #19222b;
      border: none;
      border-radius: 0;
      padding: 13px 15px;
      display: flex;
      flex-direction: column;
      gap: 10px;
      min-width: 0;
    }
    .nl-tile-box {
      background: #1d262f;
      border: 1px solid #2b3641;
      border-radius: 0;
      padding: 11px 12px;
      display: flex;
      flex-direction: column;
      gap: 8px;
      min-width: 0;
    }
    .nl-tile-label {
      font-size: 10px;
      font-weight: 600;
      text-transform: uppercase;
      letter-spacing: 0.03em;
      line-height: 1.45;
      color: #9aa5b1;
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 8px;
      padding-bottom: 8px;
      border-bottom: 1px solid #2b3641;
      white-space: nowrap;
    }
    .nl-tile-label-left {
      display: inline-flex;
      align-items: center;
      gap: 6px;
      min-width: 0;
      overflow: hidden;
      text-overflow: ellipsis;
    }
    .nl-tile-count {
      font-family: "Geist Mono", "Anuphan", ui-monospace, monospace;
      font-variant-numeric: tabular-nums;
      font-size: 10px;
      color: #cad1d8;
      background: #131a20;
      border: 1px solid #2b3641;
      padding: 1px 6px;
      flex-shrink: 0;
    }
    .nl-anoint-head {
      display: flex;
      align-items: flex-start;
      justify-content: space-between;
      gap: 8px;
    }
    .nl-anoint-name {
      color: #d8b4fe;
      font-size: 13px;
      font-weight: 600;
      letter-spacing: -0.01em;
      line-height: 1.35;
      min-width: 0;
      word-break: break-word;
    }
    .nl-emotion-list {
      display: flex;
      flex-direction: column;
      gap: 0;
    }
    .nl-emotion-row {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 8px;
      padding: 5px 0;
      border-bottom: 1px solid #242e38;
      font-size: 12px;
      min-width: 0;
    }
    .nl-emotion-row:last-child {
      border-bottom: none;
      padding-bottom: 0;
    }
    .nl-emotion-row:first-child {
      padding-top: 2px;
    }
    .nl-emotion-left {
      display: inline-flex;
      align-items: center;
      gap: 8px;
      min-width: 0;
      flex: 1;
    }
    .nl-emotion-icon {
      width: 20px;
      height: 20px;
      object-fit: contain;
      flex-shrink: 0;
      background: #131a20;
      border: 1px solid #2b3641;
      padding: 1px;
    }
    .nl-emotion-name {
      color: #e5e8eb;
      font-weight: 500;
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
      min-width: 0;
    }
    .nl-anoint-stats {
      font-size: 11.5px;
      color: #9aa5b1;
      line-height: 1.5;
      padding-top: 7px;
      border-top: 1px solid #2b3641;
      display: flex;
      flex-direction: column;
      gap: 2px;
    }
    .nl-chip-list {
      display: flex;
      flex-wrap: wrap;
      gap: 5px;
    }
    .nl-chip {
      display: inline-flex;
      align-items: center;
      gap: 5px;
      padding: 3px 8px;
      border-radius: 0;
      font-size: 11px;
      font-weight: 500;
      line-height: 1.45;
      letter-spacing: 0;
      background: #242e38;
      border: 1px solid #3f4d5a;
      color: #cad1d8;
      white-space: nowrap;
    }
    .nl-chip:hover {
      border-color: #4d5f70;
      color: #e5e8eb;
    }
    .nl-chip-cyan {
      background: #112838;
      border: 1px solid #1e4f6e;
      border-left: 2px solid #0ea5e9;
      color: #7dd3fc;
    }
    .nl-chip-purple {
      background: #211b30;
      border: 1px solid #4c3a75;
      border-left: 2px solid #a855f7;
      color: #d8b4fe;
    }
    .nl-chip-gold {
      background: #221d11;
      border: 1px solid #52431d;
      border-left: 2px solid #e88c4f;
      color: #f3d2b3;
    }
    .nl-chip-mini-btn {
      background: none;
      border: none;
      color: #768390;
      cursor: pointer;
      padding: 2px;
      display: inline-flex;
      align-items: center;
      justify-content: center;
      text-decoration: none;
      transition: color 0.12s ease;
    }
    .nl-chip-mini-btn:hover { color: #e5e8eb; }
    .nl-price-tag {
      font-family: "Geist Mono", "Anuphan", ui-monospace, monospace;
      font-variant-numeric: tabular-nums;
      font-size: 11px;
      font-weight: 600;
      color: #f0cb75;
      white-space: nowrap;
    }
    .nl-price-ex {
      color: #d6ba78;
    }
    .nl-unique-name {
      color: #e88c4f !important;
    }
    .nl-muted {
      font-size: 11.5px;
      color: #9aa5b1;
    }
    .nl-row-list {
      display: flex;
      flex-direction: column;
    }
    .nl-top-item {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 10px;
      font-size: 12px;
      padding: 5px 4px;
      border-bottom: 1px solid #2b3641;
      transition: background-color 0.1s ease;
      min-width: 0;
    }
    .nl-top-item:hover {
      background: #242e38;
    }
    .nl-top-item:last-child { border-bottom: none; }
    .nl-row-left {
      display: flex;
      align-items: center;
      gap: 8px;
      min-width: 0;
      flex: 1;
    }
    .nl-qty {
      font-family: "Geist Mono", "Anuphan", ui-monospace, monospace;
      font-variant-numeric: tabular-nums;
      font-size: 10.5px;
      font-weight: 600;
      color: #7dd3fc;
      background: #112838;
      border: 1px solid #1e4f6e;
      border-left: 2px solid #0ea5e9;
      padding: 1px 5px;
      min-width: 26px;
      text-align: center;
      flex-shrink: 0;
    }
    .nl-top-name {
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
      color: #e5e8eb;
      font-weight: 500;
      min-width: 0;
    }
    .nl-top-right {
      display: inline-flex;
      align-items: center;
      gap: 6px;
      flex-shrink: 0;
      white-space: nowrap;
    }
    .nl-card-foot {
      background: #131a20;
      border-top: 1px solid #2b3641;
      padding: 7px 14px;
      font-size: 11px;
      color: #8c99a6;
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 10px;
      flex-wrap: wrap;
      line-height: 1.45;
    }
    .nl-card-foot-note {
      display: inline-flex;
      align-items: center;
      gap: 6px;
      min-width: 0;
    }
    /* Compact Stat & Resistance Strip inside #equipment card */
    .nl-stat-bar {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      justify-content: space-between;
      gap: 8px 12px;
      padding: 8px 14px;
      background: #172029;
      border-top: 1px solid #2b3641;
    }
    .nl-stat-bar-left {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 8px;
      min-width: 0;
    }
    .nl-stat-label {
      display: inline-flex;
      align-items: center;
      gap: 5px;
      font-size: 10.5px;
      font-weight: 700;
      letter-spacing: 0.04em;
      text-transform: uppercase;
      color: #9aa5b1;
      white-space: nowrap;
    }
    .nl-stat-pills {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 5px;
    }
    .nl-stat-pill {
      display: inline-flex;
      align-items: center;
      gap: 5px;
      padding: 3px 8px;
      border-radius: 0;
      border: 1px solid #2b3641;
      background: #1d262f;
      color: #e5e8eb;
      font-family: inherit;
      font-size: 11px;
      line-height: 1.35;
      cursor: pointer;
      white-space: nowrap;
      transition: background-color 0.12s ease, border-color 0.12s ease;
    }
    .nl-stat-pill:hover {
      background: #242e38;
      border-color: #10b981;
    }
    .nl-stat-dot {
      display: inline-block;
      width: 6px;
      height: 6px;
      border-radius: 0;
      flex-shrink: 0;
      background: #768390;
    }
    .nl-stat-dot.is-ok { background: #10b981; }
    .nl-stat-dot.is-warn { background: #f59e0b; }
    .nl-stat-dot.is-ci { background: #a855f7; }
    .nl-stat-k {
      font-size: 10px;
      font-weight: 700;
      letter-spacing: 0.03em;
      text-transform: uppercase;
    }
    .nl-stat-v {
      font-family: "Geist Mono", "Anuphan", ui-monospace, monospace;
      font-variant-numeric: tabular-nums;
      font-size: 11.5px;
      font-weight: 700;
      color: #e5e8eb;
    }
    .nl-stat-over {
      font-family: "Geist Mono", "Anuphan", ui-monospace, monospace;
      font-variant-numeric: tabular-nums;
      font-size: 10px;
      color: #768390;
    }
    .nl-c-fire { color: #f87171; }
    .nl-c-cold { color: #60a5fa; }
    .nl-c-lightning { color: #facc15; }
    .nl-c-chaos { color: #c084fc; }
    .nl-c-str { color: #f87171; }
    .nl-c-dex { color: #4ade80; }
    .nl-c-int { color: #60a5fa; }
    .nl-c-spirit { color: #f5c451; }
  `;

  const STAT_KEYS_ORDER = ["fire", "cold", "lightning", "chaos", "str", "dex", "int", "spirit"];

  function getStatMeta(key) {
    switch (key) {
      case "fire":
        return { key, label: t("stats.colFire"), fullLabel: "Fire Resistance", isPct: true, cls: "nl-c-fire", tone: "red" };
      case "cold":
        return { key, label: t("stats.colCold"), fullLabel: "Cold Resistance", isPct: true, cls: "nl-c-cold", tone: "blue" };
      case "lightning":
        return { key, label: t("stats.colLight"), fullLabel: "Lightning Resistance", isPct: true, cls: "nl-c-lightning", tone: "spirit" };
      case "chaos":
        return { key, label: t("stats.colChaos"), fullLabel: "Chaos Resistance", isPct: true, cls: "nl-c-chaos", tone: "violet" };
      case "str":
        return { key, label: t("stats.colStr"), fullLabel: "Strength", isPct: false, cls: "nl-c-str", tone: "red" };
      case "dex":
        return { key, label: t("stats.colDex"), fullLabel: "Dexterity", isPct: false, cls: "nl-c-dex", tone: "green" };
      case "int":
        return { key, label: t("stats.colInt"), fullLabel: "Intelligence", isPct: false, cls: "nl-c-int", tone: "blue" };
      case "spirit":
        return { key, label: t("stats.colSpirit"), fullLabel: "Spirit", isPct: false, cls: "nl-c-spirit", tone: "spirit" };
      default:
        return { key, label: key, fullLabel: key, isPct: false, cls: "", tone: "" };
    }
  }

  function fmtSignedStat(val, isPct = false) {
    const n = Math.round(Number(val) || 0);
    const suf = isPct ? "%" : "";
    if (n > 0) return `+${n}${suf}`;
    return `${n}${suf}`;
  }

  function formatStatSlotBadge(slot) {
    const s = String(slot || "").trim();
    const low = s.toLowerCase();
    if (low === "weapon 1") return "W1";
    if (low === "weapon 2") return "W2";
    if (low === "body armour") return "Body";
    if (low === "helmet") return "Helm";
    if (low.startsWith("jewel")) return "Jewel";
    return s;
  }

  function getBuildStatBreakdown(build) {
    if (!build) return null;
    if (build.statBreakdown) return build.statBreakdown;
    return Pob.computeStatBreakdown(build.equipped || [], {}, build.spirit || null);
  }

  function buildStatPillTooltipSub(sb, statKey, isPct) {
    const list = (sb?.byStat?.[statKey] || []).slice(0, 5);
    const lines = list.length
      ? list.map((src) => {
          const valStr = fmtSignedStat(src.value, isPct);
          const runeTag =
            src.runeValue !== 0
              ? src.runeValue === src.value
                ? " [Rune]"
                : ` [Rune ${fmtSignedStat(src.runeValue, isPct)}]`
              : "";
          return `${formatStatSlotBadge(src.slot)} (${src.name}): ${valStr}${runeTag}`;
        })
      : [t("stats.noSources")];
    lines.push(t("stats.pillClickHint"));
    return lines.join("\n");
  }

  function renderStatBarHtml(build) {
    const sb = getBuildStatBreakdown(build);
    if (!sb) return "";

    const resPills = ["fire", "cold", "lightning", "chaos"]
      .map((k) => {
        const meta = getStatMeta(k);
        const r = sb.pob?.res?.[k];
        const gearVal = sb.gearTotal[k] || 0;
        let dotCls = "";
        let valTxt = "";
        let overHtml = "";
        let tipMain = "";

        if (k === "chaos" && sb.isCI) {
          dotCls = "is-ci";
          valTxt = "CI";
          tipMain = t("stats.pillTipCi");
        } else if (r && r.eff !== null) {
          const isCapped = k === "chaos" ? r.eff >= 50 : r.eff >= r.cap;
          dotCls = isCapped ? "is-ok" : "is-warn";
          valTxt = `${r.eff}%`;
          if (r.overCap > 0) {
            overHtml = `<span class="nl-stat-over">+${r.overCap}</span>`;
          }
          const overPart = r.overCap > 0 ? `, +${r.overCap}%` : "";
          tipMain = t("stats.pillTipPob", { label: meta.fullLabel, eff: r.eff, cap: r.cap, over: overPart });
        } else {
          valTxt = fmtSignedStat(gearVal, true);
          tipMain = t("stats.pillTipGear", { label: meta.fullLabel, gear: valTxt });
        }

        const tipSub = buildStatPillTooltipSub(sb, k, true);
        return `<button type="button" class="nl-stat-pill" data-open-stat="${k}" data-nl-tip="${esc(tipMain)}" data-nl-tip-sub="${esc(tipSub)}" data-nl-tip-tone="${meta.tone}">
          <span class="nl-stat-dot ${dotCls}"></span>
          <span class="nl-stat-k ${meta.cls}">${esc(meta.label)}</span>
          <span class="nl-stat-v">${esc(valTxt)}</span>
          ${overHtml}
        </button>`;
      })
      .join("");

    const attrPills = ["str", "dex", "int"]
      .map((k) => {
        const meta = getStatMeta(k);
        const pobVal = sb.pob?.attr?.[k];
        const gearVal = sb.gearTotal[k] || 0;
        const valTxt = pobVal !== null && pobVal !== undefined ? String(pobVal) : fmtSignedStat(gearVal, false);
        const tipMain =
          pobVal !== null && pobVal !== undefined
            ? t("stats.pillTipAttr", { label: meta.fullLabel, total: pobVal, gear: fmtSignedStat(gearVal, false) })
            : t("stats.pillTipGear", { label: meta.fullLabel, gear: fmtSignedStat(gearVal, false) });
        const tipSub = buildStatPillTooltipSub(sb, k, false);
        return `<button type="button" class="nl-stat-pill" data-open-stat="${k}" data-nl-tip="${esc(tipMain)}" data-nl-tip-sub="${esc(tipSub)}" data-nl-tip-tone="${meta.tone}">
          <span class="nl-stat-k ${meta.cls}">${esc(meta.label)}</span>
          <span class="nl-stat-v">${esc(valTxt)}</span>
        </button>`;
      })
      .join("");

    return `
      <div class="nl-stat-bar">
        <div class="nl-stat-bar-left">
          <span class="nl-stat-label">${Icons.iconSvg("shield", 12)} ${esc(t("stats.barLabel"))}</span>
          <div class="nl-stat-pills">
            ${resPills}
            <span class="nl-divider"></span>
            ${attrPills}
          </div>
        </div>
        <button type="button" class="nl-btn" id="nl-open-stats" data-nl-tip="${esc(t("stats.openBreakdownTip"))}">
          ${Icons.iconSvg("barChart", 12)} ${esc(t("stats.breakdownBtn"))}
        </button>
      </div>
    `;
  }

  function renderEquipmentStrip(build) {
    const existingHost = document.getElementById("ninjalens-equip-strip-host");
    if (!state.settings.equipStrip) {
      if (existingHost) existingHost.remove();
      return;
    }

    const equipAnchor = document.querySelector("a#equipment");
    const equipSection = equipAnchor?.closest("section");
    if (!equipSection) return;
    const equipBody = equipSection.querySelector(":scope > div") || equipSection;

    let host = existingHost;
    if (!host) {
      host = document.createElement("div");
      host.id = "ninjalens-equip-strip-host";
      host.style.marginTop = "14px";
      equipBody.appendChild(host);
      equipStripRoot = host.attachShadow({ mode: "open" });
      bindTooltipDelegation(equipStripRoot);
    } else if (!equipStripRoot) {
      equipStripRoot = host.shadowRoot || host.attachShadow({ mode: "open" });
      bindTooltipDelegation(equipStripRoot);
    }

    const cost = computeBuildCost(build);
    const rates = state.economy?.rates;
    const isPinned =
      state.myBuild &&
      normKey(state.myBuild.character) === normKey(build.character) &&
      normKey(state.myBuild.account) === normKey(build.account);
    const inCompare = state.compareList.some(
      (b) => normKey(b.character) === normKey(build.character) && normKey(b.account) === normKey(build.account)
    );

    // Anoint tile HTML - full Liquid Emotion names + official bottle icons + per-bottle prices
    let anointHtml = `<div class="nl-muted">${esc(t("equip.noAnoint"))}</div>`;
    if (build.anoints && build.anoints.length) {
      const det = getAnointDetails(build.anoints[0]);
      const costStr = det.costDiv !== null ? formatDivEx(det.costDiv, rates) : "";
      const iconMap = globalThis.NINJALENS_EMOTION_ICONS || {};
      const emotionsHtml = det.fullEmotions.length
        ? `<div class="nl-emotion-list">${det.fullEmotions
            .map((full) => {
              const econEntry = state.economy?.pricesDiv?.[normKey(full)] || null;
              const imgUrl = econEntry?.image || iconMap[full] || "";
              const unitDiv = econEntry && typeof econEntry.div === "number" ? econEntry.div : null;
              const pStr = unitDiv !== null ? formatDivEx(unitDiv, rates) : "";
              const tUrl = Pob.buildTrade2Url({ league: build.league, name: full, baseType: full, isUnique: false });
              return `<div class="nl-emotion-row">
                <span class="nl-emotion-left">
                  ${imgUrl ? `<img class="nl-emotion-icon" src="${esc(imgUrl)}" alt="" loading="lazy" />` : ""}
                  <span class="nl-emotion-name" data-nl-tip="${esc(full)}" data-nl-tip-tone="violet">${esc(full)}</span>
                </span>
                <span class="nl-top-right">
                  ${pStr ? `<span class="nl-price-tag">${esc(pStr)}</span>` : ""}
                  <button class="nl-chip-mini-btn" data-copy="${esc(full)}" data-nl-tip="${esc(t("equip.copyItemTip", { name: full }))}">${Icons.iconSvg("copy", 11)}</button>
                  <a class="nl-chip-mini-btn" href="${esc(tUrl)}" target="_blank" rel="noreferrer" data-nl-tip="${esc(t("equip.searchTrade2Tip", { name: full }))}" data-nl-tip-tone="violet">${Icons.iconSvg("external", 11)}</a>
                </span>
              </div>`;
            })
            .join("")}</div>`
        : `<span class="nl-muted">${esc(t("equip.recipeNotFound"))}</span>`;
      const statLines = det.stats
        ? det.stats
            .split("|")
            .map((s) => s.trim())
            .filter(Boolean)
            .map((s) => `<div>${esc(s)}</div>`)
            .join("")
        : "";
      anointHtml = `
        <div class="nl-anoint-head">
          <strong class="nl-anoint-name" data-nl-tip="${esc(det.name)}" data-nl-tip-tone="violet">${esc(det.name)}</strong>
          <span class="nl-top-right">
            ${costStr ? `<span class="nl-price-tag">~${esc(costStr)}</span>` : ""}
            <button class="nl-chip-mini-btn" data-copy="${esc(det.name)}" data-nl-tip="${esc(t("equip.copyAnointTip"))}" data-nl-tip-sub="${esc(det.name)}">${Icons.iconSvg("copy", 12)}</button>
          </span>
        </div>
        ${emotionsHtml}
        ${statLines ? `<div class="nl-anoint-stats">${statLines}</div>` : ""}
      `;
    }

    // Runes / Augments tile HTML - single-line crisp rows (zero wrapping)
    const runeEntries = Object.entries(build.runeCounts || {}).sort((a, b) => b[1] - a[1]);
    const runesHtml = runeEntries.length
      ? `<div class="nl-row-list">${runeEntries
          .map(([rName, qty]) => {
            const p = lookupPriceDiv(rName);
            const pStr = p ? formatDivEx(p * qty, rates) : "";
            const isEx = pStr.endsWith("Ex");
            const tUrl = Pob.buildTrade2Url({ league: build.league, name: rName, baseType: rName, isUnique: false });
            return `<div class="nl-top-item">
              <span class="nl-row-left">
                <span class="nl-qty">${qty}x</span>
                <span class="nl-top-name" data-nl-tip="${esc(rName)}" data-nl-tip-tone="cyan">${esc(rName)}</span>
              </span>
              <span class="nl-top-right">
                ${pStr ? `<span class="nl-price-tag ${isEx ? "nl-price-ex" : ""}">${esc(pStr)}</span>` : ""}
                <button class="nl-chip-mini-btn" data-copy="${esc(rName)}" data-nl-tip="${esc(t("equip.copyItemTip", { name: rName }))}">${Icons.iconSvg("copy", 11)}</button>
                <a class="nl-chip-mini-btn" href="${esc(tUrl)}" target="_blank" rel="noreferrer" data-nl-tip="${esc(t("equip.searchTradeTip"))}" data-nl-tip-sub="${esc(rName)}" data-nl-tip-tone="gold">${Icons.iconSvg("external", 11)}</a>
              </span>
            </div>`;
          })
          .join("")}</div>`
      : `<div class="nl-muted">${esc(t("equip.noRunes"))}</div>`;

    // Top priced items tile HTML
    const topItems = cost.items.slice(0, 6);
    const topHtml = topItems.length
      ? `<div class="nl-row-list">${topItems
          .map((it) => {
            const cleanName = it.name.replace(/^Anoint:\s*/, "");
            const tUrl = Pob.buildTrade2Url({
              league: build.league,
              name: cleanName,
              baseType: it.baseType,
              isUnique: it.isUnique,
            });
            const pStr = formatDivEx(it.totalDiv, rates);
            const isEx = pStr.endsWith("Ex");
            return `<div class="nl-top-item">
              <span class="nl-top-name ${it.isUnique ? "nl-unique-name" : ""}" data-nl-tip="${esc(it.name)}" data-nl-tip-sub="${esc(it.kind)} \u00b7 ${esc(it.slot)}" data-nl-tip-tone="${it.isUnique ? "gold" : ""}">${it.qty > 1 ? `${it.qty}x ` : ""}${esc(it.name)}</span>
              <span class="nl-top-right">
                <span class="nl-price-tag ${isEx ? "nl-price-ex" : ""}">${esc(pStr)}</span>
                <button class="nl-chip-mini-btn" data-copy="${esc(cleanName)}" data-nl-tip="${esc(t("equip.copyItemTip", { name: cleanName }))}">${Icons.iconSvg("copy", 11)}</button>
                <a class="nl-chip-mini-btn" href="${esc(tUrl)}" target="_blank" rel="noreferrer" data-nl-tip="${esc(t("equip.searchTradeTip"))}" data-nl-tip-sub="${esc(cleanName)}" data-nl-tip-tone="gold">${Icons.iconSvg("external", 11)}</a>
              </span>
            </div>`;
          })
          .join("")}</div>`
      : `<div class="nl-muted">${esc(state.economy ? t("equip.noPriced") : t("equip.loadingPrices"))}</div>`;

    const exRate = rates?.exalted || 220;
    const estMain = cost.ready ? formatDivEx(cost.totalDiv, rates) : t("common.loading");
    const estSub =
      cost.ready && cost.totalDiv >= 1
        ? `${Math.round(cost.totalDiv * exRate).toLocaleString()} Ex`
        : "";
    const totalRunes = runeEntries.reduce((a, b) => a + b[1], 0);

    // Spirit metric (prefer exact DOM value if valid, fallback to PoB + 100 campaign base)
    const sp = build.spirit || null;
    const { domSpirit, spiritTotal, spiritUsed } = resolveDisplaySpirit(extractDomSpirit(), sp);
    const spiritSourceTxt =
      sp && sp.sources && sp.sources.length
        ? `\n${t("equip.spiritItems", { items: sp.sources.map((s) => `${s.name} (+${s.amount})`).join(", ") })}`
        : "";
    const spiritSetTxt =
      sp && sp.setReserved && (sp.setReserved.s1 > 0 || sp.setReserved.s2 > 0)
        ? `\n${t("equip.spiritSkillRes", {
            sets: `Set I ${sp.setReserved.s1} \u00b7 Set II ${sp.setReserved.s2}${build.usesSet3 ? ` \u00b7 Set III ${sp.setReserved.s3}` : ""}`,
          })}`
        : "";
    const spiritTipMain =
      domSpirit !== null
        ? t("equip.spiritPool", { total: domSpirit })
        : sp
        ? t("equip.estSpiritPool", { total: sp.estTotal })
        : "";
    const spiritTipSub =
      domSpirit !== null
        ? `${spiritUsed !== null ? t("equip.spiritActiveRes", { used: spiritUsed }) : ""}${spiritSetTxt}${spiritSourceTxt}`.trim()
        : sp
        ? `${t("equip.spiritFormula", { base: sp.campaignBase, bonus: sp.bonus })}${spiritSetTxt}${spiritSourceTxt}`.trim()
        : "";
    const spiritMetricHtml =
      spiritTotal !== null
        ? `<span class="nl-divider"></span>
           <span class="nl-metric" data-nl-tip="${esc(spiritTipMain)}" data-nl-tip-sub="${esc(spiritTipSub)}" data-nl-tip-tone="spirit">
             <span class="nl-metric-spirit">${Icons.iconSvg("flame", 12)}</span>
             <span class="nl-metric-sub">Spirit</span>
             <span class="nl-metric-val nl-metric-spirit">${domSpirit === null ? "~" : ""}${esc(spiritTotal)}</span>
             ${spiritUsed !== null ? `<span class="nl-metric-sub">${esc(t("equip.spiritUsed", { used: spiritUsed }))}</span>` : ""}
           </span>`
        : "";

    equipStripRoot.innerHTML = `
      <style>${SHADOW_SHARED_CSS}</style>
      <div class="nl-card">
        <div class="nl-head">
          <div class="nl-title-wrap">
            <span class="nl-title">${Icons.iconSvg("sparkles", 13)} NinjaLens</span>
            <span class="nl-divider"></span>
            <span class="nl-metric" data-nl-tip="${esc(t("equip.estValueTip", { val: estMain }))}" data-nl-tip-sub="${esc(t("equip.estValueSub"))}" data-nl-tip-tone="gold">
              <span class="nl-metric-label">${esc(t("equip.estCostLabel"))}</span>
              <span class="nl-metric-val nl-metric-gold">${cost.ready ? "~" : ""}${esc(estMain)}</span>
              ${estSub ? `<span class="nl-metric-sub">(${esc(estSub)})</span>` : ""}
              <span class="nl-metric-info">${Icons.iconSvg("info", 11)}</span>
            </span>
            ${spiritMetricHtml}
            <span class="nl-divider"></span>
            <span class="nl-metric" data-nl-tip="${esc(t("equip.treeTip"))}" data-nl-tip-sub="${esc(t("equip.treeSub", { total: build.treeStats.total, ws1: build.treeStats.ws1, ws2: build.treeStats.ws2 }))}">
              <span class="nl-metric-sub">${esc(t("equip.treeShort"))} ${build.treeStats.total} &middot; <span class="nl-ws-i">I:${build.treeStats.ws1}</span> &middot; <span class="nl-ws-ii">II:${build.treeStats.ws2}</span></span>
            </span>
          </div>
          <div class="nl-actions">
            <button class="nl-btn nl-btn-gold" id="nl-open-shop" data-nl-tip="${esc(t("equip.shoppingListTip"))}">${Icons.iconSvg("bag", 12)} ${esc(t("equip.shoppingList"))}</button>
            <button class="nl-btn ${isPinned ? "nl-btn-emerald" : ""}" id="nl-pin-btn" data-nl-tip="${esc(isPinned ? t("equip.pinnedTip") : t("equip.pinTip"))}">${Icons.iconSvg("pin", 12)} ${esc(isPinned ? t("equip.pinned") : t("equip.pinBuild"))}</button>
            <button class="nl-btn ${inCompare ? "nl-btn-emerald" : ""}" id="nl-cmp-btn" data-nl-tip="${esc(inCompare ? t("equip.rmCompareTip") : t("equip.addCompareTip"))}">${Icons.iconSvg("compare", 12)} ${esc(inCompare ? t("equip.inCompare") : t("equip.addCompare"))}</button>
          </div>
        </div>
        <div class="nl-grid">
          <div class="nl-tile">
            <div class="nl-tile-label"><span class="nl-tile-label-left">${Icons.iconSvg("flask", 11)} ${esc(t("equip.tileAnoint"))}</span></div>
            ${anointHtml}
          </div>
          <div class="nl-tile">
            <div class="nl-tile-label"><span class="nl-tile-label-left">${Icons.iconSvg("gem", 11)} ${esc(t("equip.tileRunes"))}</span><span class="nl-tile-count">${totalRunes}</span></div>
            ${runesHtml}
          </div>
          <div class="nl-tile">
            <div class="nl-tile-label"><span class="nl-tile-label-left">${Icons.iconSvg("coins", 11)} ${esc(t("equip.tileTopPriced"))}</span><span class="nl-tile-count">${esc(t("equip.uniquesCount", { count: (build.uniques || []).length }))}</span></div>
            ${topHtml}
          </div>
        </div>
        ${renderStatBarHtml(build)}
        <div class="nl-card-foot">
          <span class="nl-card-foot-note">${Icons.iconSvg("info", 12)} <span>${esc(t("equip.cardFootSummary"))}</span></span>
        </div>
      </div>
    `;

    equipStripRoot.querySelectorAll("[data-copy]").forEach((btn) => {
      btn.addEventListener("click", () => copyText(btn.getAttribute("data-copy"), btn.getAttribute("data-copy")));
    });
    equipStripRoot.getElementById("nl-open-shop")?.addEventListener("click", () => {
      state.modalMode = "shopping";
      renderDock();
    });
    equipStripRoot.getElementById("nl-open-stats")?.addEventListener("click", () => {
      resetStatsModalState();
      state.modalMode = "stats";
      renderDock();
    });
    equipStripRoot.querySelectorAll("[data-open-stat]").forEach((btn) => {
      btn.addEventListener("click", () => {
        resetStatsModalState();
        state.statsHighlightCol = btn.getAttribute("data-open-stat") || null;
        state.modalMode = "stats";
        renderDock();
      });
    });
    equipStripRoot.getElementById("nl-pin-btn")?.addEventListener("click", () => pinCurrentBuild());
    equipStripRoot.getElementById("nl-cmp-btn")?.addEventListener("click", () => toggleCompareCurrentBuild());
  }

  // ---------------------------------------------------------------------------
  // 3. Builds Search Page Saved Presets Bar
  // ---------------------------------------------------------------------------
  function renderSearchPresetBar() {
    const existing = document.getElementById("ninjalens-preset-bar-host");
    if (!isBuildsListPage()) {
      if (existing) existing.remove();
      return;
    }

    const mainEl = document.querySelector("main") || document.body;
    let host = existing;
    if (!host) {
      host = document.createElement("div");
      host.id = "ninjalens-preset-bar-host";
      mainEl.insertBefore(host, mainEl.firstChild);
      presetBarRoot = host.attachShadow({ mode: "open" });
      bindTooltipDelegation(presetBarRoot);
    } else if (!presetBarRoot) {
      presetBarRoot = host.shadowRoot || host.attachShadow({ mode: "open" });
      bindTooltipDelegation(presetBarRoot);
    }

    const chips = state.presets
      .map(
        (p, idx) => `
        <span class="nl-chip nl-chip-gold">
          <a href="${esc(p.url)}" style="color:inherit;text-decoration:none;">${esc(p.name)}</a>
          <button class="nl-chip-mini-btn" data-del-preset="${idx}" data-nl-tip="${esc(t("presets.deleteTip"))}">${Icons.iconSvg("close", 11)}</button>
        </span>`
      )
      .join("");

    presetBarRoot.innerHTML = `
      <style>
        ${SHADOW_SHARED_CSS}
        .nl-strip {
          max-width: 1400px;
          margin: 10px auto 6px auto;
          padding: 8px 14px;
          border-radius: 0;
          background: #19222b;
          border: 1px solid #3f4d5a;
          display: flex;
          flex-wrap: wrap;
          align-items: center;
          justify-content: space-between;
          gap: 8px;
        }
      </style>
      <div class="nl-strip">
        <div class="nl-title-wrap">
          <span class="nl-title">${Icons.iconSvg("bookmark", 13)} ${esc(t("presets.title"))}</span>
          <div class="nl-chip-list">
            ${chips || `<span class="nl-muted">${esc(t("presets.emptyHint"))}</span>`}
          </div>
        </div>
        <button class="nl-btn nl-btn-gold" id="nl-save-current-filter">${Icons.iconSvg("plus", 12)} ${esc(t("presets.saveCurrent"))}</button>
      </div>
    `;

    presetBarRoot.getElementById("nl-save-current-filter")?.addEventListener("click", () => saveCurrentFilterPreset());
    presetBarRoot.querySelectorAll("[data-del-preset]").forEach((btn) => {
      btn.addEventListener("click", async () => {
        const idx = parseInt(btn.getAttribute("data-del-preset"), 10);
        state.presets = state.presets.filter((_, i) => i !== idx);
        await chrome.storage.local.set({ nl_presets: state.presets });
        renderSearchPresetBar();
        renderDock();
      });
    });
  }

  // ---------------------------------------------------------------------------
  // 4. Economy Page Dual-Currency Enhancer
  // ---------------------------------------------------------------------------
  function enhanceEconomyPage() {
    const existing = document.getElementById("ninjalens-econ-bar-host");
    if (!isEconomyPage() || !state.settings.dualCurrency) {
      if (existing) existing.remove();
      document.querySelectorAll(".nl-dual-price").forEach((el) => el.remove());
      return;
    }

    const rates = state.economy?.rates;
    const mainEl = document.querySelector("main") || document.body;

    let host = existing;
    if (!host) {
      host = document.createElement("div");
      host.id = "ninjalens-econ-bar-host";
      mainEl.insertBefore(host, mainEl.firstChild);
      econBarRoot = host.attachShadow({ mode: "open" });
    } else if (!econBarRoot) {
      econBarRoot = host.shadowRoot || host.attachShadow({ mode: "open" });
    }

    const exRate = rates?.exalted ? Math.round(rates.exalted) : t("common.none");
    const chRate = rates?.chaos ? Math.round(rates.chaos) : t("common.none");

    econBarRoot.innerHTML = `
      <style>
        ${SHADOW_SHARED_CSS}
        .nl-econ-bar {
          max-width: 1400px;
          margin: 10px auto 6px auto;
          padding: 8px 14px;
          border-radius: 0;
          background: #19222b;
          border: 1px solid #3f4d5a;
          display: flex;
          flex-wrap: wrap;
          align-items: center;
          justify-content: space-between;
          gap: 10px;
        }
      </style>
      <div class="nl-econ-bar">
        <div class="nl-title-wrap">
          <span class="nl-title">${Icons.iconSvg("coins", 14)} ${esc(t("econ.title"))}</span>
          <span class="nl-cost-pill">${esc(t("econ.ratePill", { ex: exRate, ch: chRate }))}</span>
          <span class="nl-muted">${esc(state.economy?.league || Pob.inferLeagueFromUrl(location.href))}</span>
        </div>
        <button class="nl-btn nl-btn-gold" id="nl-econ-refresh">${Icons.iconSvg("refresh", 12)} ${esc(t("econ.refresh"))}</button>
      </div>
    `;

    econBarRoot.getElementById("nl-econ-refresh")?.addEventListener("click", async () => {
      showToast(t("toast.refreshingRates"));
      await requestEconomy(Pob.inferLeagueFromUrl(location.href), true);
      enhanceEconomyPage();
      showToast(t("toast.ratesUpdated"));
    });

    // Inject inline converted Ex / Div pill beside currency cells in economy tables
    if (!rates || !rates.exalted) return;
    const rows = document.querySelectorAll("table tbody tr");
    rows.forEach((tr) => {
      if (tr.querySelector(".nl-dual-price")) return;
      const cells = Array.from(tr.querySelectorAll("td"));
      for (const td of cells) {
        const img = td.querySelector('img[alt*="Divine"], img[alt*="Exalted"], img[alt*="Chaos"], img[title*="Divine"], img[title*="Exalted"], img[title*="Chaos"]');
        if (!img) continue;
        const alt = (img.getAttribute("alt") || img.getAttribute("title") || "").toLowerCase();
        const numMatch = td.textContent.replace(/,/g, "").match(/(\d+(?:\.\d+)?)\s*([kKmM])?/);
        if (!numMatch) continue;
        let val = parseFloat(numMatch[1]);
        if (numMatch[2] && numMatch[2].toLowerCase() === "k") val *= 1000;
        if (numMatch[2] && numMatch[2].toLowerCase() === "m") val *= 1000000;
        if (!Number.isFinite(val) || val <= 0) continue;

        let conv = "";
        if (alt.includes("divine")) {
          const ex = Math.round(val * rates.exalted);
          conv = `${ex.toLocaleString()} Ex`;
        } else if (alt.includes("exalted")) {
          const dv = val / rates.exalted;
          conv = dv >= 0.05 ? `${dv.toFixed(2)} Div` : "";
        } else if (alt.includes("chaos") && rates.chaos > 0) {
          const dv = val / rates.chaos;
          const ex = Math.round(dv * rates.exalted);
          conv = dv >= 0.5 ? `${dv.toFixed(2)} Div` : `${ex.toLocaleString()} Ex`;
        }

        if (conv) {
          const pill = document.createElement("span");
          pill.className = "nl-dual-price";
          pill.textContent = conv;
          td.appendChild(pill);
          break;
        }
      }
    });
  }

  // ---------------------------------------------------------------------------
  // 5. Persistent Shadow DOM Floating Dock + Drawer + Modals
  // ---------------------------------------------------------------------------
  const DOCK_CSS = `
    ${SHADOW_SHARED_CSS}
    .nl-dock-wrap {
      position: fixed;
      right: 18px;
      bottom: 18px;
      z-index: 2147483640;
      display: flex;
      flex-direction: column;
      align-items: flex-end;
      gap: 8px;
    }
    .nl-toast {
      display: inline-flex;
      align-items: center;
      gap: 7px;
      padding: 8px 14px;
      border-radius: 0;
      background: #19222b;
      border: 1px solid #3f4d5a;
      border-left: 2px solid #10b981;
      color: #e5e8eb;
      font-size: 12px;
      font-weight: 500;
      opacity: 0;
      transform: translateY(6px);
      pointer-events: none;
      transition: opacity 0.16s ease, transform 0.16s ease;
    }
    .nl-toast.is-visible {
      opacity: 1;
      transform: translateY(0);
    }
    .nl-dock-pill {
      display: flex;
      align-items: center;
      gap: 4px;
      padding: 5px 7px;
      border-radius: 0;
      background: #19222b;
      border: 1px solid #3f4d5a;
    }
    .nl-dock-brand {
      display: inline-flex;
      align-items: center;
      gap: 6px;
      font-size: 11.5px;
      font-weight: 600;
      letter-spacing: 0.04em;
      text-transform: uppercase;
      color: #e5e8eb;
      padding: 4px 8px;
      cursor: pointer;
      background: none;
      border: none;
    }
    .nl-pill-btn {
      display: inline-flex;
      align-items: center;
      gap: 5px;
      padding: 4px 9px;
      border-radius: 0;
      border: 1px solid #2b3641;
      background: #1d262f;
      color: #9aa5b1;
      font-family: inherit;
      font-size: 11px;
      font-weight: 500;
      line-height: 1.45;
      letter-spacing: 0;
      cursor: pointer;
      transition: background-color 0.12s ease, border-color 0.12s ease, color 0.12s ease;
    }
    .nl-pill-btn:hover {
      border-color: #3f4d5a;
      color: #e5e8eb;
      background: #2f3b46;
    }
    .nl-pill-btn.is-active {
      background: #10b981;
      border-color: #10b981;
      color: #06130f;
      font-weight: 700;
    }
    .nl-drawer {
      width: 420px;
      max-width: calc(100vw - 32px);
      max-height: 520px;
      display: flex;
      flex-direction: column;
      border-radius: 0;
      background: #19222b;
      border: 1px solid #3f4d5a;
      overflow: visible;
    }
    .nl-drawer-head {
      position: relative;
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 8px;
      padding: 8px 10px;
      border-bottom: 1px solid #2b3641;
      background: #1d262f;
    }
    .nl-drawer-head-right {
      display: inline-flex;
      align-items: center;
      gap: 6px;
      flex-shrink: 0;
    }
    .nl-update-link {
      display: inline-flex;
      align-items: center;
      gap: 4px;
      padding: 2px 6px;
      border: 1px solid #10b981;
      border-left: 2px solid #10b981;
      border-radius: 0;
      background: #0f2f25;
      color: #a7f3d0;
      font-family: "Geist Mono", "Anuphan", ui-monospace, monospace;
      font-size: 10px;
      font-weight: 600;
      line-height: 1.35;
      text-decoration: none;
      transition: background-color 0.12s ease, border-color 0.12s ease, color 0.12s ease;
    }
    .nl-update-link:hover {
      background: #143f32;
      border-color: #34d399;
      color: #ecfdf5;
    }
    .nl-lang-dropdown {
      position: relative;
      display: inline-flex;
      align-items: center;
    }
    .nl-lang-trigger {
      display: inline-flex;
      align-items: center;
      gap: 4px;
      padding: 2px 6px;
      border: 1px solid #3f4d5a;
      border-radius: 0;
      background: #131a20;
      color: #cad1d8;
      font-family: inherit;
      font-size: 10.5px;
      font-weight: 500;
      line-height: 1.35;
      cursor: pointer;
      max-width: 112px;
      transition: background-color 0.12s ease, border-color 0.12s ease, color 0.12s ease;
    }
    .nl-lang-trigger:hover,
    .nl-lang-trigger[aria-expanded="true"] {
      background: #242e38;
      border-color: #4d5f70;
      color: #e5e8eb;
    }
    .nl-lang-trigger:focus-visible {
      outline: 1px solid #10b981;
      outline-offset: 1px;
    }
    .nl-lang-trigger-label {
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }
    .nl-lang-trigger-chev {
      display: inline-flex;
      align-items: center;
      color: #8c99a6;
      flex-shrink: 0;
      transition: transform 0.14s ease, color 0.12s ease;
    }
    .nl-lang-trigger[aria-expanded="true"] .nl-lang-trigger-chev {
      transform: rotate(180deg);
      color: #e5e8eb;
    }
    .nl-lang-menu {
      position: absolute;
      top: calc(100% + 4px);
      right: 0;
      z-index: 60;
      width: 184px;
      background: #0e1318;
      border: 1px solid #2b3641;
      border-radius: 0;
      box-shadow: 0 14px 32px rgba(4, 7, 10, 0.9);
      padding: 6px 0;
      outline: none;
    }
    .nl-lang-rail {
      max-height: 248px;
      overflow-y: auto;
      margin-left: 10px;
      border-left: 1px solid #2b3641;
    }
    .nl-lang-option {
      position: relative;
      display: flex;
      align-items: center;
      width: 100%;
      padding: 6px 12px 6px 14px;
      border: none;
      border-radius: 0;
      background: transparent;
      color: #8c99a6;
      font-family: inherit;
      font-size: 11.5px;
      font-weight: 400;
      line-height: 1.4;
      text-align: left;
      cursor: pointer;
      transition: background-color 0.1s ease, color 0.1s ease;
    }
    .nl-lang-option:hover,
    .nl-lang-option.is-focused {
      background: #172029;
      color: #e5e8eb;
    }
    .nl-lang-option.is-active {
      color: #e5e8eb;
      font-weight: 600;
      background: #141c24;
    }
    .nl-lang-option.is-active::before {
      content: "";
      position: absolute;
      left: -1px;
      top: 0;
      bottom: 0;
      width: 2px;
      background: #e5e8eb;
    }
    .nl-tabs {
      display: flex;
      gap: 2px;
    }
    .nl-tab {
      display: inline-flex;
      align-items: center;
      gap: 5px;
      padding: 5px 9px;
      border-radius: 0;
      border: 1px solid transparent;
      background: transparent;
      color: #9aa5b1;
      font-family: inherit;
      font-size: 11px;
      font-weight: 500;
      line-height: 1.45;
      letter-spacing: 0;
      cursor: pointer;
      transition: color 0.12s ease, background-color 0.12s ease;
    }
    .nl-tab:hover { color: #e5e8eb; background: #2f3b46; }
    .nl-tab.is-active {
      color: #06130f;
      background: #10b981;
      border-color: #10b981;
      font-weight: 700;
    }
    .nl-drawer-body {
      padding: 12px;
      overflow-y: auto;
      display: flex;
      flex-direction: column;
      gap: 10px;
      background: #131a20;
    }
    .nl-diff-row {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 8px;
      padding: 6px 9px;
      border-radius: 0;
      background: #19222b;
      border: 1px solid #2b3641;
      font-size: 12px;
    }
    .nl-miss { border-left: 2px solid #ef4444; }
    .nl-have { border-left: 2px solid #22c55e; }
    .nl-note-input {
      width: 100%;
      margin-top: 4px;
      padding: 5px 8px;
      border-radius: 0;
      border: 1px solid #3f4d5a;
      background: #131a20;
      color: #e5e8eb;
      font-size: 11px;
      outline: none;
    }
    .nl-note-input::placeholder { color: #768390; }
    .nl-note-input:focus { border-color: #10b981; }

    /* Modal Backdrop */
    .nl-modal-bg {
      position: fixed;
      inset: 0;
      z-index: 2147483645;
      background: rgba(11, 16, 21, 0.82);
      backdrop-filter: blur(4px);
      display: flex;
      align-items: center;
      justify-content: center;
      padding: 20px;
    }
    .nl-modal {
      width: 960px;
      max-width: 96vw;
      max-height: 86vh;
      display: flex;
      flex-direction: column;
      border-radius: 0;
      background: #19222b;
      border: 1px solid #3f4d5a;
      overflow: hidden;
    }
    .nl-modal-head {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 10px;
      padding: 12px 16px;
      border-bottom: 1px solid #2b3641;
      background: #1d262f;
    }
    .nl-modal-body {
      padding: 16px;
      overflow: auto;
      display: flex;
      flex-direction: column;
      gap: 8px;
      background: #131a20;
    }
    .nl-modal-foot {
      background: #131a20;
      border-top: 1px solid #2b3641;
      padding: 8px 16px;
      font-size: 11px;
      color: #8c99a6;
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 10px;
      flex-wrap: wrap;
      line-height: 1.45;
    }
    .nl-table {
      width: 100%;
      border-collapse: collapse;
      font-size: 12px;
    }
    .nl-table th, .nl-table td {
      padding: 9px 11px;
      border: 1px solid #2b3641;
      text-align: left;
      vertical-align: top;
      background: #19222b;
    }
    .nl-table th {
      background: #1d262f;
      color: #9aa5b1;
      font-size: 11px;
      font-weight: 600;
      text-transform: uppercase;
      letter-spacing: 0.02em;
      line-height: 1.45;
    }
    .nl-shop-row {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 10px;
      padding: 8px 11px;
      border-radius: 0;
      background: #19222b;
      border: 1px solid #2b3641;
    }
    .nl-shop-row:hover {
      border-color: #3f4d5a;
      background: #1d262f;
    }
    .nl-shop-row.is-checked {
      opacity: 0.42;
      text-decoration: line-through;
    }
    .nl-shop-left {
      display: flex;
      align-items: center;
      gap: 10px;
      min-width: 0;
      cursor: pointer;
    }
    .nl-shop-left input[type="checkbox"] {
      accent-color: #10b981;
      width: 14px;
      height: 14px;
      cursor: pointer;
    }

    /* Stat & Resistance Breakdown Modal + What-If Simulator */
    .nl-kpi-grid {
      display: grid;
      grid-template-columns: repeat(8, minmax(0, 1fr));
      gap: 6px;
      margin-bottom: 10px;
    }
    @media (max-width: 900px) {
      .nl-kpi-grid {
        grid-template-columns: repeat(4, minmax(0, 1fr));
      }
    }
    .nl-kpi-card {
      background: #19222b;
      border: 1px solid #2b3641;
      border-top: 2px solid #3f4d5a;
      border-radius: 0;
      padding: 8px 9px;
      display: flex;
      flex-direction: column;
      gap: 3px;
      cursor: pointer;
      text-align: left;
      font-family: inherit;
      color: #e5e8eb;
      transition: background-color 0.12s ease, border-color 0.12s ease;
      min-width: 0;
    }
    .nl-kpi-card:hover {
      background: #1d262f;
      border-color: #3f4d5a;
    }
    .nl-kpi-card.is-hl {
      background: #122822;
      border-color: #10b981;
      border-top-color: #10b981;
    }
    .nl-kpi-card.is-uncapped {
      background: #2b1a20;
      border-color: #ef4444;
      border-top-color: #ef4444;
    }
    .nl-kpi-card.is-warn-amber {
      background: #261e12;
      border-color: #f59e0b;
      border-top-color: #f59e0b;
    }
    .nl-kpi-top {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 4px;
    }
    .nl-kpi-label {
      font-size: 10px;
      font-weight: 700;
      letter-spacing: 0.04em;
      text-transform: uppercase;
    }
    .nl-delta-badge {
      font-family: "Geist Mono", "Anuphan", ui-monospace, monospace;
      font-variant-numeric: tabular-nums;
      font-size: 10px;
      font-weight: 700;
      padding: 0 4px;
      border-radius: 0;
      line-height: 1.4;
    }
    .nl-delta-neg {
      background: rgba(239, 68, 68, 0.2);
      color: #fca5a5;
      border: 1px solid #ef4444;
    }
    .nl-delta-pos {
      background: rgba(16, 185, 129, 0.2);
      color: #6ee7b7;
      border: 1px solid #10b981;
    }
    .nl-kpi-main {
      display: flex;
      align-items: baseline;
      gap: 5px;
      flex-wrap: wrap;
    }
    .nl-kpi-val {
      font-family: "Geist Mono", "Anuphan", ui-monospace, monospace;
      font-variant-numeric: tabular-nums;
      font-size: 16px;
      font-weight: 700;
      color: #e5e8eb;
      line-height: 1.2;
    }
    .nl-kpi-card.is-uncapped .nl-kpi-val {
      color: #fca5a5;
    }
    .nl-kpi-over {
      font-family: "Geist Mono", "Anuphan", ui-monospace, monospace;
      font-variant-numeric: tabular-nums;
      font-size: 10px;
      color: #34d399;
    }
    .nl-kpi-warn-txt {
      font-family: "Geist Mono", "Anuphan", ui-monospace, monospace;
      font-size: 9.5px;
      color: #fca5a5;
    }
    .nl-kpi-sub {
      font-family: "Geist Mono", "Anuphan", ui-monospace, monospace;
      font-variant-numeric: tabular-nums;
      font-size: 9.5px;
      color: #8c99a6;
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
    }
    .nl-stat-table th,
    .nl-stat-table td {
      padding: 7px 8px;
      vertical-align: middle;
    }
    .nl-stat-table th.nl-num-col {
      text-align: right;
      cursor: pointer;
      white-space: nowrap;
      width: 68px;
    }
    .nl-stat-table th.nl-num-col:hover {
      background: #242e38;
      color: #e5e8eb;
    }
    .nl-stat-table td.nl-num-cell {
      text-align: right;
      font-family: "Geist Mono", "Anuphan", ui-monospace, monospace;
      font-variant-numeric: tabular-nums;
      font-size: 11.5px;
      white-space: nowrap;
      color: #e5e8eb;
    }
    .nl-stat-table td.nl-num-zero {
      color: #52606e;
    }
    .nl-stat-table td.nl-num-neg {
      color: #f87171;
    }
    .nl-stat-table .is-col-hl {
      background: rgba(16, 185, 129, 0.1) !important;
    }
    .nl-stat-table th.is-col-hl {
      border-bottom: 2px solid #10b981;
      color: #a7f3d0;
    }
    .nl-stat-table tr.is-excluded td {
      opacity: 0.48;
    }
    .nl-stat-table tr.is-excluded .nl-slot-item-name {
      text-decoration: line-through;
    }
    .nl-stat-check-col {
      width: 30px;
      text-align: center !important;
      padding: 6px 4px !important;
    }
    .nl-stat-check-col input[type="checkbox"] {
      accent-color: #10b981;
      width: 14px;
      height: 14px;
      cursor: pointer;
      vertical-align: middle;
    }
    .nl-slot-cell {
      display: flex;
      align-items: center;
      gap: 7px;
      min-width: 0;
    }
    .nl-slot-tag {
      display: inline-block;
      min-width: 48px;
      text-align: center;
      padding: 1px 5px;
      background: #131a20;
      border: 1px solid #2b3641;
      color: #9aa5b1;
      font-family: "Geist Mono", "Anuphan", ui-monospace, monospace;
      font-size: 10px;
      font-weight: 600;
      flex-shrink: 0;
    }
    .nl-slot-item-name {
      font-weight: 500;
      color: #e5e8eb;
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }
    .nl-slot-item-name.is-unique { color: #e88c4f; }
    .nl-slot-item-name.is-jewel { color: #7dd3fc; }
    .nl-rune-val {
      display: inline-flex;
      align-items: center;
      gap: 4px;
      border-bottom: 2px solid #0ea5e9;
      padding-bottom: 1px;
    }
    .nl-rune-dot {
      display: inline-block;
      width: 5px;
      height: 5px;
      background: #38bdf8;
      flex-shrink: 0;
    }
    .nl-sum-row td {
      background: #1d262f !important;
      font-weight: 600;
      border-top: 1px solid #3f4d5a;
    }
    .nl-sum-row-muted td {
      background: #161f28 !important;
      color: #9aa5b1;
      font-weight: 500;
    }
    .nl-sum-row-total td {
      background: #122521 !important;
      border-top: 1px solid #10b981;
      font-weight: 700;
      color: #e5e8eb;
    }
    .nl-sum-sub {
      display: block;
      font-size: 9.5px;
      font-weight: 500;
      color: #7dd3fc;
      margin-top: 1px;
    }
    .nl-sum-over {
      display: block;
      font-size: 9.5px;
      font-weight: 500;
      color: #34d399;
      margin-top: 1px;
    }
    .nl-sum-uncapped {
      color: #fca5a5 !important;
      background: #2b1a20 !important;
    }
    .nl-whatif-badge {
      display: inline-flex;
      align-items: center;
      gap: 5px;
      padding: 2px 8px;
      background: #2b1a20;
      border: 1px solid #ef4444;
      border-left: 2px solid #ef4444;
      color: #fca5a5;
      font-family: "Geist Mono", "Anuphan", ui-monospace, monospace;
      font-size: 10.5px;
      font-weight: 600;
    }
    .nl-note-pills {
      display: inline-flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 5px;
    }
    .nl-note-pill {
      padding: 2px 7px;
      background: #19222b;
      border: 1px solid #2b3641;
      color: #9aa5b1;
      font-family: "Geist Mono", "Anuphan", ui-monospace, monospace;
      font-size: 10px;
    }
    .nl-note-pill-accent {
      border-color: #4c3a75;
      border-left: 2px solid #a855f7;
      color: #d8b4fe;
    }
  `;

  function ensureDockHost() {
    let host = document.getElementById("ninjalens-dock-host");
    if (!host) {
      host = document.createElement("div");
      host.id = "ninjalens-dock-host";
      document.body.appendChild(host);
      dockRoot = host.attachShadow({ mode: "open" });
      bindTooltipDelegation(dockRoot);
    } else if (!dockRoot) {
      dockRoot = host.shadowRoot || host.attachShadow({ mode: "open" });
      bindTooltipDelegation(dockRoot);
    }
    return host;
  }

  async function pinCurrentBuild() {
    if (!state.currentBuild) {
      showToast(t("toast.openCharToPin"));
      return;
    }
    state.myBuild = state.currentBuild;
    await chrome.storage.local.set({ nl_my_build: state.currentBuild });
    showToast(t("toast.pinnedBuild", { name: state.currentBuild.character || t("common.build") }));
    enhanceSkillsSection(state.currentBuild);
    renderEquipmentStrip(state.currentBuild);
    renderDock();
  }

  async function toggleCompareCurrentBuild() {
    if (!state.currentBuild) {
      showToast(t("toast.openCharToCompare"));
      return;
    }
    const b = state.currentBuild;
    const idx = state.compareList.findIndex(
      (x) => normKey(x.character) === normKey(b.character) && normKey(x.account) === normKey(b.account)
    );
    if (idx >= 0) {
      state.compareList = state.compareList.filter((_, i) => i !== idx);
      showToast(t("toast.removedCompare", { name: b.character }));
    } else {
      if (state.compareList.length >= 4) {
        showToast(t("toast.compareFull"));
        return;
      }
      state.compareList = [...state.compareList, b];
      showToast(t("toast.addedCompare", { name: b.character, count: state.compareList.length }));
    }
    await chrome.storage.local.set({ nl_compare: state.compareList });
    renderEquipmentStrip(b);
    renderDock();
  }

  async function saveCurrentFilterPreset() {
    const defaultName = buildPresetLabelFromUrl(location.href);
    const custom = prompt(t("presets.promptName"), defaultName);
    if (custom === null) return;
    const name = custom.trim() || defaultName;
    const next = [
      { name, url: location.href, savedAt: Date.now() },
      ...state.presets.filter((p) => p.url !== location.href),
    ].slice(0, 20);
    state.presets = next;
    await chrome.storage.local.set({ nl_presets: next });
    showToast(t("toast.savedFilter", { name }));
    renderSearchPresetBar();
    renderDock();
  }

  function renderDrawerBodyHtml() {
    const rates = state.economy?.rates;

    if (state.drawerTab === "diff") {
      if (!state.currentBuild) {
        return `<div class="nl-muted">${esc(t("diff.openCharHint"))}</div>`;
      }
      if (!state.myBuild) {
        return `
          <div class="nl-tile-box">
            <div style="font-size:12.5px;color:#e5e8eb;font-weight:600;">${esc(t("diff.noPinnedTitle"))}</div>
            <div class="nl-muted">${t("diff.noPinnedHint")}</div>
            <button class="nl-btn nl-btn-gold" id="nl-drawer-pin">${Icons.iconSvg("pin", 12)} ${esc(t("diff.pinCurrentBtn", { name: state.currentBuild.character || t("common.build") }))}</button>
          </div>
        `;
      }
      const sameChar =
        normKey(state.myBuild.character) === normKey(state.currentBuild.character) &&
        normKey(state.myBuild.account) === normKey(state.currentBuild.account);
      if (sameChar) {
        return `
          <div class="nl-tile-box" style="border-left:2px solid #10b981;">
            <div style="color:#e5e8eb;font-weight:600;font-size:13px;">${esc(t("diff.viewingOwnTitle"))}</div>
            <div class="nl-muted">${esc(t("diff.viewingOwnHint", { name: state.myBuild.character, level: state.myBuild.level, ascendancy: state.myBuild.ascendancy }))}</div>
          </div>
        `;
      }
      const diff = computeDiff(state.currentBuild, state.myBuild);
      const missU = diff.missingUniques
        .map((u) => {
          const p = lookupPriceDiv(u.name);
          const tUrl = Pob.buildTrade2Url({ league: state.currentBuild.league, name: u.name, baseType: u.baseType, isUnique: true });
          return `<div class="nl-diff-row nl-miss">
            <span><strong style="color:#e88c4f;">${esc(u.name)}</strong> <span class="nl-muted">(${esc(u.slot)})</span></span>
            <span class="nl-top-right">
              ${p ? `<span class="nl-price-tag">${esc(formatDivEx(p, rates))}</span>` : ""}
              <button class="nl-chip-mini-btn" data-copy="${esc(u.name)}" data-nl-tip="${esc(t("equip.copyItemTip", { name: u.name }))}">${Icons.iconSvg("copy", 11)}</button>
              <a class="nl-chip-mini-btn" href="${esc(tUrl)}" target="_blank" rel="noreferrer" data-nl-tip="${esc(t("equip.searchTradeTip"))}" data-nl-tip-sub="${esc(u.name)}" data-nl-tip-tone="gold">${Icons.iconSvg("external", 11)}</a>
            </span>
          </div>`;
        })
        .join("");

      const missG = diff.missingGems
        .map(
          (g) => `<span class="nl-chip" style="border-left:2px solid #ef4444;color:#e5e8eb;">
            ${esc(g)}
            <button class="nl-chip-mini-btn" data-copy="${esc(g)}" data-nl-tip="${esc(t("equip.copyItemTip", { name: g }))}">${Icons.iconSvg("copy", 11)}</button>
          </span>`
        )
        .join("");

      const missR = diff.missingRunes
        .map(
          (r) => `<span class="nl-chip nl-chip-cyan">
            ${r.qty}x ${esc(r.name)}
            <button class="nl-chip-mini-btn" data-copy="${esc(r.name)}" data-nl-tip="${esc(t("equip.copyItemTip", { name: r.name }))}">${Icons.iconSvg("copy", 11)}</button>
          </span>`
        )
        .join("");

      const cmpHeader = t("diff.comparing", {
        target: `<strong style="color:#e5e8eb;">${esc(state.currentBuild.character)}</strong>`,
        mine: `<strong style="color:#e5e8eb;">${esc(state.myBuild.character)}</strong>`,
      });

      return `
        <div class="nl-muted">${cmpHeader}</div>
        <div class="nl-tile-box">
          <div class="nl-tile-label"><span>${esc(t("diff.missingUniques", { count: diff.missingUniques.length }))}</span><span style="color:#4ade80;">${esc(t("diff.matchedCount", { count: diff.sharedUniques.length }))}</span></div>
          ${missU || `<div class="nl-muted">${esc(t("diff.allUniquesOwned"))}</div>`}
        </div>
        <div class="nl-tile-box">
          <div class="nl-tile-label"><span>${esc(t("diff.missingGems", { count: diff.missingGems.length }))}</span><span style="color:#4ade80;">${esc(t("diff.matchedCount", { count: diff.sharedGems.length }))}</span></div>
          <div class="nl-chip-list">${missG || `<span class="nl-muted">${esc(t("diff.allGemsOwned"))}</span>`}</div>
        </div>
        ${
          diff.differentAnoints.length
            ? `<div class="nl-tile-box">
                <div class="nl-tile-label"><span>${esc(t("diff.differentAnoint"))}</span></div>
                <div style="color:#d8b4fe;font-weight:600;font-size:12.5px;">${esc(diff.differentAnoints[0])}</div>
              </div>`
            : ""
        }
        ${
          diff.missingRunes.length
            ? `<div class="nl-tile-box">
                <div class="nl-tile-label"><span>${esc(t("diff.differentRunes", { count: diff.missingRunes.length }))}</span></div>
                <div class="nl-chip-list">${missR}</div>
              </div>`
            : ""
        }
      `;
    }

    if (state.drawerTab === "compare") {
      const items = state.compareList
        .map(
          (b, idx) => `<div class="nl-diff-row">
            <div>
              <a href="${esc(b.url)}" style="color:#e5e8eb;font-weight:600;text-decoration:none;">${esc(b.character || t("common.build"))}</a>
              <div class="nl-muted">${esc(t("compare.uniquesInline", { level: b.level, ascendancy: b.ascendancy, count: (b.uniques || []).length }))}</div>
            </div>
            <button class="nl-chip-mini-btn" data-rm-compare="${idx}" data-nl-tip="${esc(t("compare.removeTip"))}">${Icons.iconSvg("trash", 13)}</button>
          </div>`
        )
        .join("");

      return `
        <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;">
          <span class="nl-muted">${esc(t("compare.trayTitle", { count: state.compareList.length }))}</span>
          <div style="display:flex;gap:6px;">
            ${state.currentBuild ? `<button class="nl-btn" id="nl-drawer-add-cmp">${Icons.iconSvg("plus", 12)} ${esc(t("compare.addCurrent"))}</button>` : ""}
            ${state.compareList.length >= 2 ? `<button class="nl-btn nl-btn-gold" id="nl-open-cmp-modal">${Icons.iconSvg("compare", 12)} ${esc(t("compare.openTable"))}</button>` : ""}
          </div>
        </div>
        ${items || `<div class="nl-muted">${esc(t("compare.emptyHint"))}</div>`}
      `;
    }

    if (state.drawerTab === "presets") {
      const rows = state.presets
        .map(
          (p, idx) => `<div class="nl-diff-row">
            <a href="${esc(p.url)}" style="color:#e5e8eb;font-weight:500;text-decoration:none;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">${esc(p.name)}</a>
            <button class="nl-chip-mini-btn" data-rm-preset="${idx}" data-nl-tip="${esc(t("presets.deleteTip"))}">${Icons.iconSvg("trash", 13)}</button>
          </div>`
        )
        .join("");

      return `
        <div style="display:flex;align-items:center;justify-content:space-between;">
          <span class="nl-muted">${esc(t("presets.drawerTitle", { count: state.presets.length }))}</span>
          <button class="nl-btn nl-btn-gold" id="nl-drawer-save-preset">${Icons.iconSvg("plus", 12)} ${esc(t("presets.saveThisPage"))}</button>
        </div>
        ${rows || `<div class="nl-muted">${esc(t("presets.drawerEmpty"))}</div>`}
      `;
    }

    // History tab
    const rows = state.history
      .map(
        (h, idx) => `<div class="nl-tile-box" style="padding:8px 10px;gap:4px;">
          <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;">
            <a href="${esc(h.url)}" style="color:#e5e8eb;font-weight:600;text-decoration:none;font-size:12.5px;">${esc(h.character)}</a>
            <span class="nl-muted nl-mono">Lv ${h.level} ${esc(h.ascendancy)}${h.costDiv ? ` &middot; ~${esc(formatDivEx(h.costDiv, rates))}` : ""}</span>
          </div>
          <input class="nl-note-input" data-hist-note="${idx}" value="${esc(h.note || "")}" placeholder="${esc(t("history.notePlaceholder"))}" />
        </div>`
      )
      .join("");
    return rows || `<div class="nl-muted">${esc(t("history.empty"))}</div>`;
  }

  function renderModalHtml() {
    if (!state.modalMode) return "";
    const rates = state.economy?.rates;

    if (state.modalMode === "shopping" && state.currentBuild) {
      const b = state.currentBuild;
      const charKey = `${normKey(b.account)}/${normKey(b.character)}`;
      const checkedMap = state.checklists[charKey] || {};
      const items = [];

      for (const u of b.uniques || []) {
        items.push({
          id: `u:${normKey(u.name)}:${u.slot}`,
          kind: "Unique",
          name: u.name,
          sub: `${u.slot} (${u.baseType})`,
          baseType: u.baseType,
          isUnique: true,
          div: lookupPriceDiv(u.name),
        });
      }
      for (const [rName, qty] of Object.entries(b.runeCounts || {})) {
        const p = lookupPriceDiv(rName);
        items.push({
          id: `r:${normKey(rName)}`,
          kind: "Augment",
          name: qty > 1 ? `${qty}x ${rName}` : rName,
          copyName: rName,
          sub: t("shop.subRune"),
          baseType: rName,
          isUnique: false,
          div: p ? p * qty : null,
        });
      }
      for (const an of b.anoints || []) {
        const det = getAnointDetails(an);
        if (det) {
          items.push({
            id: `a:${normKey(an)}`,
            kind: "Anoint",
            name: `Anoint: ${det.name}`,
            copyName: det.name,
            sub: det.fullEmotions.join(" + "),
            baseType: det.fullEmotions[0] || det.name,
            isUnique: false,
            div: det.costDiv,
          });
        }
      }
      for (const gName of b.allGemNames || []) {
        const p = lookupPriceDiv(gName);
        if (p !== null && p >= 0.02) {
          items.push({
            id: `g:${normKey(gName)}`,
            kind: "Gem",
            name: gName,
            copyName: gName,
            sub: t("shop.subGem"),
            baseType: gName,
            isUnique: false,
            div: p,
          });
        }
      }

      const totalDiv = items.reduce((a, it) => a + (it.div || 0), 0);

      const rowsHtml = items
        .map((it) => {
          const isChecked = !!checkedMap[it.id];
          const copyVal = it.copyName || it.name;
          const tUrl = Pob.buildTrade2Url({
            league: b.league,
            name: copyVal,
            baseType: it.baseType,
            isUnique: it.isUnique,
          });
          return `<div class="nl-shop-row ${isChecked ? "is-checked" : ""}">
            <label class="nl-shop-left">
              <input type="checkbox" data-shop-check="${esc(it.id)}" ${isChecked ? "checked" : ""} />
              <div>
                <div style="font-weight:600;color:${it.isUnique ? "#e88c4f" : "#e5e8eb"};">${esc(it.name)}</div>
                <div class="nl-muted">${esc(it.kind)} &bull; ${esc(it.sub)}</div>
              </div>
            </label>
            <div class="nl-top-right">
              ${it.div ? `<span class="nl-price-tag">${esc(formatDivEx(it.div, rates))}</span>` : `<span class="nl-muted">${esc(t("common.none"))}</span>`}
              <button class="nl-btn" data-copy="${esc(copyVal)}" data-nl-tip="${esc(t("equip.copyItemTip", { name: copyVal }))}">${Icons.iconSvg("copy", 11)}</button>
              <a class="nl-btn nl-btn-gold" href="${esc(tUrl)}" target="_blank" rel="noreferrer">${Icons.iconSvg("external", 11)} ${esc(t("common.trade"))}</a>
            </div>
          </div>`;
        })
        .join("");

      return `
        <div class="nl-modal-bg" id="nl-modal-bg">
          <div class="nl-modal">
            <div class="nl-modal-head">
              <div class="nl-title-wrap">
                <span class="nl-title">${Icons.iconSvg("bag", 15)} ${esc(t("shop.title"))} &bull; ${esc(b.character)}</span>
                <span class="nl-cost-pill">${esc(t("shop.total", { val: formatDual(totalDiv, rates) }))}</span>
              </div>
              <div class="nl-actions">
                <button class="nl-btn nl-btn-gold" id="nl-copy-shop-list">${Icons.iconSvg("copy", 12)} ${esc(t("shop.copyList"))}</button>
                <button class="nl-btn" id="nl-close-modal">${Icons.iconSvg("close", 14)}</button>
              </div>
            </div>
            <div class="nl-modal-body">
              ${rowsHtml || `<div class="nl-muted">${esc(t("shop.empty"))}</div>`}
            </div>
            <div class="nl-modal-foot">
              <span class="nl-card-foot-note">${Icons.iconSvg("info", 12)} <span>${esc(t("equip.priceDisclaimerShort"))}</span></span>
            </div>
          </div>
        </div>
      `;
    }

    if (state.modalMode === "compare") {
      const list = state.compareList;
      if (!list.length) return "";
      const headCols = list
        .map(
          (b) => `<th>
            <a href="${esc(b.url)}" style="color:#e5e8eb;text-decoration:none;text-transform:none;letter-spacing:0;font-size:13px;">${esc(b.character)}</a>
            <div style="font-size:11px;color:#9aa5b1;font-weight:400;text-transform:none;letter-spacing:0;margin-top:2px;">Lv ${b.level} ${esc(b.ascendancy)}</div>
          </th>`
        )
        .join("");

      const costRow = list
        .map((b) => {
          const c = computeBuildCost(b);
          return `<td class="nl-mono" style="color:#f0cb75;font-weight:600;">${c.ready ? esc(formatDual(c.totalDiv, rates)) : esc(t("common.none"))}</td>`;
        })
        .join("");

      const spiritRow = list
        .map((b) => {
          const sp = b.spirit;
          if (!sp) return `<td class="nl-mono nl-muted">${esc(t("common.none"))}</td>`;
          const { spiritTotal, spiritUsed } = resolveDisplaySpirit(null, sp);
          const used = spiritUsed !== null ? t("cmpModal.used", { used: spiritUsed }) : "";
          return `<td class="nl-mono" style="color:#f5c451;">~${spiritTotal}<span class="nl-muted">${esc(used)}</span></td>`;
        })
        .join("");

      const anointRow = list
        .map((b) => `<td style="color:#d8b4fe;">${esc(b.anoints?.[0] || t("common.none"))}</td>`)
        .join("");

      const treeRow = list
        .map((b) => `<td class="nl-mono" style="color:#cad1d8;">${esc(t("cmpModal.treeLine", { total: b.treeStats?.total || 0, ws1: b.treeStats?.ws1 || 0, ws2: b.treeStats?.ws2 || 0 }))}</td>`)
        .join("");

      const uniqueRow = list
        .map(
          (b) => `<td><div class="nl-chip-list">${
            (b.uniques || []).map((u) => `<span class="nl-chip nl-chip-gold">${esc(u.name)}</span>`).join("") || esc(t("common.none"))
          }</div></td>`
        )
        .join("");

      const skillsRow = list
        .map(
          (b) => `<td>${(b.skillGroups || [])
            .filter((sg) => sg.enabled && sg.gems.length >= 2)
            .slice(0, 6)
            .map((sg) => {
              const ws = Pob.formatWeaponSetLabel(sg, b.usesSet3);
              return `<div style="margin-bottom:6px;"><strong style="color:#e5e8eb;">[${esc(ws.text)}] ${esc(sg.activeSkill)}</strong><div class="nl-muted">${esc(sg.supports.join(", "))}</div></div>`;
            })
            .join("")}</td>`
        )
        .join("");

      const runesRow = list
        .map(
          (b) => `<td><div class="nl-chip-list">${
            Object.entries(b.runeCounts || {})
              .map(([r, q]) => `<span class="nl-chip nl-chip-cyan">${q}x ${esc(r)}</span>`)
              .join("") || esc(t("common.none"))
          }</div></td>`
        )
        .join("");

      return `
        <div class="nl-modal-bg" id="nl-modal-bg">
          <div class="nl-modal" style="width:1120px;">
            <div class="nl-modal-head">
              <span class="nl-title">${Icons.iconSvg("compare", 15)} ${esc(t("cmpModal.title", { count: list.length }))}</span>
              <button class="nl-btn" id="nl-close-modal">${Icons.iconSvg("close", 14)}</button>
            </div>
            <div class="nl-modal-body">
              <table class="nl-table">
                <thead><tr><th style="width:130px;">${esc(t("cmpModal.metric"))}</th>${headCols}</tr></thead>
                <tbody>
                  <tr><th>${esc(t("cmpModal.estCost"))}</th>${costRow}</tr>
                  <tr><th>${esc(t("cmpModal.spirit"))}</th>${spiritRow}</tr>
                  <tr><th>${esc(t("cmpModal.anoint"))}</th>${anointRow}</tr>
                  <tr><th>${esc(t("cmpModal.passiveSets"))}</th>${treeRow}</tr>
                  <tr><th>${esc(t("cmpModal.uniques"))}</th>${uniqueRow}</tr>
                  <tr><th>${esc(t("cmpModal.mainSkills"))}</th>${skillsRow}</tr>
                  <tr><th>${esc(t("cmpModal.runesCores"))}</th>${runesRow}</tr>
                </tbody>
              </table>
            </div>
          </div>
        </div>
      `;
    }

    if (state.modalMode === "stats" && state.currentBuild) {
      return renderStatsModalHtml(state.currentBuild);
    }

    return "";
  }

  function formatStatBreakdownCopyText(build, sb, sim, spiritTotal) {
    const lines = [
      t("stats.copyHeader", { name: build.character || t("common.build"), level: build.level, ascendancy: build.ascendancy }),
    ];
    const sumParts = STAT_KEYS_ORDER.map((k) => {
      const meta = getStatMeta(k);
      if (k === "chaos" && sb.isCI) return "Chaos: CI";
      if (["fire", "cold", "lightning", "chaos"].includes(k)) {
        const r = sim.res[k];
        if (r.eff !== null) {
          return `${meta.label}: ${r.eff}%${r.overCap > 0 ? ` (+${r.overCap}%)` : ""}`;
        }
        return `${meta.label}: ${fmtSignedStat(sim.simGear[k], true)} gear`;
      }
      if (k === "spirit") {
        return `Spirit: ${sim.spirit.total !== null ? sim.spirit.total : fmtSignedStat(sim.simGear.spirit, false)}`;
      }
      const a = sim.attr[k];
      return `${meta.label}: ${a.total !== null ? a.total : fmtSignedStat(sim.simGear[k], false)}`;
    });
    lines.push(sumParts.join(" | "));
    if (sim.excludedCount > 0) {
      lines.push(`[What-If Active: ${sim.excludedCount} slot(s) excluded]`);
    }
    lines.push("");
    for (const s of sb.slots || []) {
      if (s.isJewel && !s.hasAnyStat) continue;
      const excluded = state.statsExcludedSlots.has(s.key);
      const parts = STAT_KEYS_ORDER.filter((k) => s.stats[k] !== 0).map((k) => {
        const meta = getStatMeta(k);
        const val = fmtSignedStat(s.stats[k], meta.isPct);
        const rVal = s.rune[k];
        return `${meta.label} ${val}${rVal !== 0 ? ` (Rune ${fmtSignedStat(rVal, meta.isPct)})` : ""}`;
      });
      lines.push(`${excluded ? "[OFF] " : ""}${s.slot} - ${s.name}: ${parts.length ? parts.join(", ") : "-"}`);
    }
    lines.push("");
    const gearLine = STAT_KEYS_ORDER.map((k) => `${getStatMeta(k).label} ${fmtSignedStat(sim.simGear[k], getStatMeta(k).isPct)}`).join(" | ");
    lines.push(`Gear Subtotal: ${gearLine}`);
    if (spiritTotal !== null && !sim.excludedCount) {
      lines.push(`Spirit Pool: ${spiritTotal}`);
    }
    return lines.join("\n");
  }

  function renderStatsModalHtml(build) {
    const sb = getBuildStatBreakdown(build);
    if (!sb) return "";

    const sp = build.spirit || null;
    const { spiritTotal, spiritUsed } = resolveDisplaySpirit(extractDomSpirit(), sp);
    const sim = Pob.simulateStatBreakdown(sb, state.statsExcludedSlots, spiritTotal);
    const hlCol = state.statsHighlightCol;
    const isWhatIf = sim.excludedCount > 0;

    // Top 8-card KPI strip
    const kpiCardsHtml = STAT_KEYS_ORDER.map((k) => {
      const meta = getStatMeta(k);
      const isRes = ["fire", "cold", "lightning", "chaos"].includes(k);
      const isHl = hlCol === k;
      const deltaVal = sim.delta[k] || 0;
      const gVal = sim.simGear[k] || 0;
      const rVal = sim.simRune[k] || 0;

      let mainVal = "";
      let overHtml = "";
      let warnCls = "";

      if (k === "chaos" && sb.isCI) {
        mainVal = "CI";
        overHtml = `<span class="nl-kpi-over" style="color:#d8b4fe;">100%</span>`;
      } else if (isRes) {
        const r = sim.res[k];
        if (r.eff !== null) {
          mainVal = `${r.eff}%`;
          if (r.overCap > 0) {
            overHtml = `<span class="nl-kpi-over">${esc(t("stats.kpiOvercap", { over: r.overCap }))}</span>`;
          } else if (k !== "chaos" && r.eff < r.cap) {
            warnCls = isWhatIf && deltaVal < 0 ? "is-uncapped" : "is-warn-amber";
            overHtml = `<span class="nl-kpi-warn-txt">${esc(t("stats.kpiUncapped", { cap: r.cap }))}</span>`;
          } else if (k === "chaos" && r.eff < 50 && isWhatIf && deltaVal < 0) {
            warnCls = "is-warn-amber";
          }
        } else {
          mainVal = fmtSignedStat(gVal, true);
        }
      } else if (k === "spirit") {
        if (sim.spirit.total !== null) {
          mainVal = String(sim.spirit.total);
          if (spiritUsed !== null && sim.spirit.total < spiritUsed) {
            warnCls = isWhatIf && deltaVal < 0 ? "is-uncapped" : "is-warn-amber";
          }
        } else {
          mainVal = fmtSignedStat(gVal, false);
        }
      } else {
        const a = sim.attr[k];
        mainVal = a.total !== null ? String(a.total) : fmtSignedStat(gVal, false);
      }

      const deltaHtml =
        isWhatIf && deltaVal !== 0
          ? `<span class="nl-delta-badge ${deltaVal < 0 ? "nl-delta-neg" : "nl-delta-pos"}">${esc(fmtSignedStat(deltaVal, meta.isPct))}</span>`
          : "";

      const gearStr = fmtSignedStat(gVal, meta.isPct);
      const subTxt =
        k === "chaos" && sb.isCI
          ? t("stats.kpiImmune")
          : rVal !== 0
          ? t("stats.kpiGearRune", { gear: gearStr, rune: fmtSignedStat(rVal, meta.isPct) })
          : t("stats.kpiGearOnly", { gear: gearStr });

      return `<button type="button" class="nl-kpi-card ${isHl ? "is-hl" : ""} ${warnCls}" data-hl-col="${k}" data-nl-tip="${esc(t("stats.kpiClickTip", { label: meta.fullLabel }))}" data-nl-tip-tone="${meta.tone}">
        <div class="nl-kpi-top">
          <span class="nl-kpi-label ${meta.cls}">${esc(meta.label)}</span>
          ${deltaHtml}
        </div>
        <div class="nl-kpi-main">
          <span class="nl-kpi-val">${esc(mainVal)}</span>
          ${overHtml}
        </div>
        <div class="nl-kpi-sub">${esc(subTxt)}</div>
      </button>`;
    }).join("");

    // Per-slot table rows (all standard gear slots + Jewels with stats)
    const displaySlots = (sb.slots || []).filter((s) => !s.isJewel || s.hasAnyStat);

    const headStatCols = STAT_KEYS_ORDER.map((k) => {
      const meta = getStatMeta(k);
      return `<th class="nl-num-col ${hlCol === k ? "is-col-hl" : ""}" data-hl-col="${k}"><span class="${meta.cls}">${esc(meta.label)}</span></th>`;
    }).join("");

    const slotRowsHtml = displaySlots
      .map((s) => {
        const excluded = state.statsExcludedSlots.has(s.key);
        const nameCls = s.isJewel ? "is-jewel" : s.rarity === "UNIQUE" ? "is-unique" : "";
        const statCells = STAT_KEYS_ORDER.map((k) => {
          const meta = getStatMeta(k);
          const val = s.stats[k] || 0;
          const rVal = s.rune[k] || 0;
          const hlCls = hlCol === k ? "is-col-hl" : "";
          if (val === 0) {
            return `<td class="nl-num-cell nl-num-zero ${hlCls}">-</td>`;
          }
          const txt = fmtSignedStat(val, meta.isPct);
          const negCls = val < 0 ? "nl-num-neg" : "";
          if (rVal !== 0) {
            const itemOnly = val - rVal;
            const tipSub =
              itemOnly !== 0
                ? t("stats.runeCellSub", {
                    item: fmtSignedStat(itemOnly, meta.isPct),
                    rune: fmtSignedStat(rVal, meta.isPct),
                  })
                : t("stats.runeOnlySub", { rune: fmtSignedStat(rVal, meta.isPct) });
            return `<td class="nl-num-cell ${negCls} ${hlCls}" data-nl-tip="${esc(t("stats.runeCellTip"))}" data-nl-tip-sub="${esc(tipSub)}" data-nl-tip-tone="cyan"><span class="nl-rune-val"><span class="nl-rune-dot"></span>${esc(txt)}</span></td>`;
          }
          return `<td class="nl-num-cell ${negCls} ${hlCls}">${esc(txt)}</td>`;
        }).join("");

        return `<tr class="${excluded ? "is-excluded" : ""}">
          <td class="nl-stat-check-col"><input type="checkbox" data-stat-slot="${esc(s.key)}" ${excluded ? "" : "checked"} /></td>
          <td>
            <div class="nl-slot-cell">
              <span class="nl-slot-tag">${esc(formatStatSlotBadge(s.slot))}</span>
              <span class="nl-slot-item-name ${nameCls}" data-nl-tip="${esc(s.name)}" data-nl-tip-sub="${esc(s.slot)}${s.baseType && s.baseType !== s.name ? ` \u00b7 ${esc(s.baseType)}` : ""}">${esc(s.name)}</span>
            </div>
          </td>
          ${statCells}
        </tr>`;
      })
      .join("");

    // Summary row 1: Gear & Runes Subtotal
    const gearSubCells = STAT_KEYS_ORDER.map((k) => {
      const meta = getStatMeta(k);
      const val = sim.simGear[k] || 0;
      const rVal = sim.simRune[k] || 0;
      const hlCls = hlCol === k ? "is-col-hl" : "";
      const negCls = val < 0 ? "nl-num-neg" : "";
      const runeLine = rVal !== 0 ? `<span class="nl-sum-sub">${esc(t("stats.runeSub", { val: fmtSignedStat(rVal, meta.isPct) }))}</span>` : "";
      return `<td class="nl-num-cell ${negCls} ${hlCls}">${esc(fmtSignedStat(val, meta.isPct))}${runeLine}</td>`;
    }).join("");

    // Summary row 2: Tree / Base / Penalty (Est.)
    const hasAnyOther =
      sb.pob?.hasStats ||
      (sb.otherDelta?.spirit !== null && sb.otherDelta?.spirit !== undefined);
    const treeBaseRowHtml = hasAnyOther
      ? `<tr class="nl-sum-row-muted">
          <td class="nl-stat-check-col"></td>
          <td><span data-nl-tip="${esc(t("stats.rowTreeBase"))}" data-nl-tip-sub="${esc(t("stats.rowTreeBaseTip"))}">${esc(t("stats.rowTreeBase"))}</span></td>
          ${STAT_KEYS_ORDER.map((k) => {
            const meta = getStatMeta(k);
            const hlCls = hlCol === k ? "is-col-hl" : "";
            if (k === "chaos" && sb.isCI) {
              return `<td class="nl-num-cell ${hlCls}" style="color:#d8b4fe;">CI</td>`;
            }
            const ov =
              k === "spirit" && spiritTotal !== null
                ? spiritTotal - sb.gearTotal.spirit
                : sb.otherDelta?.[k];
            if (ov === null || ov === undefined) {
              return `<td class="nl-num-cell nl-num-zero ${hlCls}">-</td>`;
            }
            const negCls = ov < 0 ? "nl-num-neg" : "";
            return `<td class="nl-num-cell ${negCls} ${hlCls}">${esc(fmtSignedStat(ov, meta.isPct))}</td>`;
          }).join("")}
        </tr>`
      : "";

    // Summary row 3: Build Total / Simulated Total
    const totalLabel = isWhatIf
      ? t("stats.rowSimTotal")
      : sb.pob?.hasStats
      ? t("stats.rowBuildTotal")
      : t("stats.rowGearTotalOnly");

    const buildTotalCells = STAT_KEYS_ORDER.map((k) => {
      const meta = getStatMeta(k);
      const hlCls = hlCol === k ? "is-col-hl" : "";
      if (k === "chaos" && sb.isCI) {
        return `<td class="nl-num-cell ${hlCls}" style="color:#d8b4fe;">CI</td>`;
      }
      if (["fire", "cold", "lightning", "chaos"].includes(k)) {
        const r = sim.res[k];
        if (r.eff !== null) {
          const uncappedCls = k !== "chaos" && r.eff < r.cap ? "nl-sum-uncapped" : "";
          const overLine = r.overCap > 0 ? `<span class="nl-sum-over">+${r.overCap}%</span>` : "";
          return `<td class="nl-num-cell ${hlCls} ${uncappedCls}">${r.eff}%${overLine}</td>`;
        }
        return `<td class="nl-num-cell ${hlCls}">${esc(fmtSignedStat(sim.simGear[k], true))}</td>`;
      }
      if (k === "spirit") {
        const val = sim.spirit.total !== null ? String(sim.spirit.total) : fmtSignedStat(sim.simGear.spirit, false);
        const lowSp = sim.spirit.total !== null && spiritUsed !== null && sim.spirit.total < spiritUsed ? "nl-sum-uncapped" : "";
        return `<td class="nl-num-cell ${hlCls} ${lowSp}">${esc(val)}</td>`;
      }
      const a = sim.attr[k];
      const val = a.total !== null ? String(a.total) : fmtSignedStat(sim.simGear[k], false);
      return `<td class="nl-num-cell ${hlCls}">${esc(val)}</td>`;
    }).join("");

    // Special notes badges in footer
    const noteBadges = [];
    if (sb.isCI) {
      noteBadges.push(`<span class="nl-note-pill nl-note-pill-accent">Chaos Inoculation</span>`);
    }
    for (const note of sb.specialNotes || []) {
      noteBadges.push(`<span class="nl-note-pill nl-note-pill-accent">${esc(note)}</span>`);
    }
    if (sb.hasSwapStats) {
      noteBadges.push(`<span class="nl-note-pill">${esc(t("stats.noteSwapHasStats", { count: sb.swapCount }))}</span>`);
    }
    noteBadges.push(`<span class="nl-note-pill">${esc(t("stats.noteExcluded"))}</span>`);

    return `
      <div class="nl-modal-bg" id="nl-modal-bg">
        <div class="nl-modal" style="width:1040px;">
          <div class="nl-modal-head">
            <div class="nl-title-wrap">
              <span class="nl-title">${Icons.iconSvg("shield", 15)} ${esc(t("stats.modalTitle"))} &bull; ${esc(build.character || t("common.build"))}</span>
              ${isWhatIf ? `<span class="nl-whatif-badge">${esc(t("stats.excludedBadge", { count: sim.excludedCount }))}</span>` : ""}
            </div>
            <div class="nl-actions">
              ${isWhatIf ? `<button type="button" class="nl-btn" id="nl-stats-reset">${Icons.iconSvg("rotateCcw", 12)} ${esc(t("stats.reset"))}</button>` : ""}
              <button type="button" class="nl-btn nl-btn-gold" id="nl-copy-stats">${Icons.iconSvg("copy", 12)} ${esc(t("stats.copySummary"))}</button>
              <button type="button" class="nl-btn" id="nl-close-modal">${Icons.iconSvg("close", 14)}</button>
            </div>
          </div>
          <div class="nl-modal-body">
            <div class="nl-kpi-grid">${kpiCardsHtml}</div>
            ${
              displaySlots.length
                ? `<table class="nl-table nl-stat-table">
                    <thead>
                      <tr>
                        <th class="nl-stat-check-col"></th>
                        <th>${esc(t("stats.colSlotItem"))}</th>
                        ${headStatCols}
                      </tr>
                    </thead>
                    <tbody>
                      ${slotRowsHtml}
                    </tbody>
                    <tfoot>
                      <tr class="nl-sum-row">
                        <td class="nl-stat-check-col"></td>
                        <td>${esc(t("stats.rowGearSubtotal"))}</td>
                        ${gearSubCells}
                      </tr>
                      ${treeBaseRowHtml}
                      <tr class="nl-sum-row-total">
                        <td class="nl-stat-check-col"></td>
                        <td>${esc(totalLabel)}</td>
                        ${buildTotalCells}
                      </tr>
                    </tfoot>
                  </table>`
                : `<div class="nl-muted">${esc(t("stats.emptyTable"))}</div>`
            }
          </div>
          <div class="nl-modal-foot">
            <span class="nl-card-foot-note">${Icons.iconSvg("info", 12)} <span>${esc(t("stats.whatIfHint"))}</span></span>
            <div class="nl-note-pills">${noteBadges.join("")}</div>
          </div>
        </div>
      </div>
    `;
  }

  function renderDock() {
    const existing = document.getElementById("ninjalens-dock-host");
    if (!state.settings.floatingDock && !state.modalMode) {
      if (existing) existing.remove();
      return;
    }

    ensureDockHost();
    const prevModalScroll = dockRoot?.querySelector(".nl-modal-body")?.scrollTop || 0;
    const prevDrawerScroll = dockRoot?.querySelector(".nl-drawer-body")?.scrollTop || 0;
    const onChar = isCharacterPage() && !!state.currentBuild;
    const onList = isBuildsListPage();
    const curLang = I18n ? I18n.getLang() : "en";
    const curLangMeta = I18n ? I18n.getLangMeta(curLang) : { code: "en", label: "English" };
    const allLangs = I18n && Array.isArray(I18n.LANGUAGES) ? I18n.LANGUAGES : [curLangMeta];
    const upd = state.updateInfo && state.updateInfo.hasUpdate ? state.updateInfo : null;

    const dockWidgetHtml = state.settings.floatingDock
      ? `<div class="nl-dock-wrap">
        <div class="nl-toast" id="nl-toast"></div>
        ${
          state.drawerOpen
            ? `<div class="nl-drawer">
                <div class="nl-drawer-head">
                  <div class="nl-tabs">
                    <button class="nl-tab ${state.drawerTab === "diff" ? "is-active" : ""}" data-tab="diff">${Icons.iconSvg("diff", 12)} ${esc(t("dock.tabDiff"))}</button>
                    <button class="nl-tab ${state.drawerTab === "compare" ? "is-active" : ""}" data-tab="compare">${Icons.iconSvg("compare", 12)} ${esc(t("dock.tabCompare", { count: state.compareList.length }))}</button>
                    <button class="nl-tab ${state.drawerTab === "presets" ? "is-active" : ""}" data-tab="presets">${Icons.iconSvg("bookmark", 12)} ${esc(t("dock.tabPresets"))}</button>
                    <button class="nl-tab ${state.drawerTab === "history" ? "is-active" : ""}" data-tab="history">${Icons.iconSvg("history", 12)} ${esc(t("dock.tabHistory"))}</button>
                  </div>
                  <div class="nl-drawer-head-right">
                    ${
                      upd
                        ? `<a class="nl-update-link" href="${esc(upd.releaseUrl || "#")}" target="_blank" rel="noreferrer" data-nl-tip="${esc(t("dock.updateTip", { version: upd.latestVersion }))}">${Icons.iconSvg("download", 11)} v${esc(upd.latestVersion)}</a>`
                        : ""
                    }
                    <div class="nl-lang-dropdown" id="nl-lang-dropdown">
                      <button
                        type="button"
                        class="nl-lang-trigger"
                        id="nl-lang-trigger"
                        aria-haspopup="listbox"
                        aria-expanded="${state.langMenuOpen ? "true" : "false"}"
                        aria-controls="nl-lang-menu"
                        data-nl-tip="${esc(t("popup.langSwitchTip"))}"
                      >
                        ${Icons.iconSvg("globe", 12)}
                        <span class="nl-lang-trigger-label">${esc(curLangMeta.label)}</span>
                        <span class="nl-lang-trigger-chev">${Icons.iconSvg("chevronDown", 11)}</span>
                      </button>
                      ${
                        state.langMenuOpen
                          ? `<div class="nl-lang-menu" id="nl-lang-menu" role="listbox" aria-label="Language" tabindex="-1">
                              <div class="nl-lang-rail" id="nl-lang-rail">
                                ${allLangs
                                  .map(
                                    (item, idx) =>
                                      `<button type="button" class="nl-lang-option ${item.code === curLang ? "is-active" : ""} ${idx === state.langFocusIdx ? "is-focused" : ""}" role="option" aria-selected="${item.code === curLang ? "true" : "false"}" data-nl-lang="${esc(item.code)}" data-nl-lang-idx="${idx}">${esc(item.label)}</button>`
                                  )
                                  .join("")}
                              </div>
                            </div>`
                          : ""
                      }
                    </div>
                    <button class="nl-chip-mini-btn" id="nl-close-drawer" data-nl-tip="${esc(t("dock.minimizeTip"))}">${Icons.iconSvg("close", 14)}</button>
                  </div>
                </div>
                <div class="nl-drawer-body">${renderDrawerBodyHtml()}</div>
              </div>`
            : ""
        }
        <div class="nl-dock-pill">
          <button class="nl-dock-brand" id="nl-toggle-drawer" data-nl-tip="${esc(t("dock.toggleTip"))}">
            ${Icons.iconSvg("sparkles", 14)}
            <span>NinjaLens</span>
            ${Icons.iconSvg(state.drawerOpen ? "chevronDown" : "chevronUp", 13)}
          </button>
          ${
            onChar
              ? `<button class="nl-pill-btn ${state.myBuild ? "is-active" : ""}" id="nl-quick-diff">${Icons.iconSvg("diff", 12)} ${esc(t("dock.quickDiff"))}</button>
                 <button class="nl-pill-btn" id="nl-quick-stats">${Icons.iconSvg("shield", 12)} ${esc(t("dock.quickStats"))}</button>
                 <button class="nl-pill-btn" id="nl-quick-shop">${Icons.iconSvg("bag", 12)} ${esc(t("dock.quickShop"))}</button>`
              : ""
          }
          ${
            onList
              ? `<button class="nl-pill-btn is-active" id="nl-quick-save-filter">${Icons.iconSvg("bookmark", 12)} ${esc(t("dock.quickSaveFilter"))}</button>`
              : ""
          }
          ${
            state.compareList.length > 0
              ? `<button class="nl-pill-btn is-active" id="nl-quick-cmp">${Icons.iconSvg("compare", 12)} ${state.compareList.length}</button>`
              : ""
          }
        </div>
      </div>`
      : `<div class="nl-dock-wrap"><div class="nl-toast" id="nl-toast"></div></div>`;

    dockRoot.innerHTML = `
      <style>${DOCK_CSS}</style>
      ${renderModalHtml()}
      ${dockWidgetHtml}
    `;

    // Preserve scroll positions across interactive re-renders (e.g. What-If checkboxes)
    const nextModalBody = dockRoot.querySelector(".nl-modal-body");
    if (nextModalBody && prevModalScroll) nextModalBody.scrollTop = prevModalScroll;
    const nextDrawerBody = dockRoot.querySelector(".nl-drawer-body");
    if (nextDrawerBody && prevDrawerScroll) nextDrawerBody.scrollTop = prevDrawerScroll;

    // Bind Dock events
    dockRoot.getElementById("nl-toggle-drawer")?.addEventListener("click", () => {
      state.drawerOpen = !state.drawerOpen;
      if (!state.drawerOpen) state.langMenuOpen = false;
      renderDock();
    });
    dockRoot.getElementById("nl-close-drawer")?.addEventListener("click", () => {
      state.drawerOpen = false;
      state.langMenuOpen = false;
      renderDock();
    });

    const langTrigger = dockRoot.getElementById("nl-lang-trigger");
    const langMenu = dockRoot.getElementById("nl-lang-menu");
    const langRail = dockRoot.getElementById("nl-lang-rail");

    const syncDockLangFocus = () => {
      if (!langRail) return;
      Array.from(langRail.children).forEach((el, idx) => {
        el.classList.toggle("is-focused", idx === state.langFocusIdx);
      });
      const focused = langRail.children[state.langFocusIdx];
      if (focused && typeof focused.scrollIntoView === "function") {
        focused.scrollIntoView({ block: "nearest" });
      }
    };

    langTrigger?.addEventListener("click", (e) => {
      e.stopPropagation();
      hideCustomTooltip();
      if (state.langMenuOpen) {
        state.langMenuOpen = false;
      } else {
        const curIdx = allLangs.findIndex((item) => item.code === curLang);
        state.langFocusIdx = curIdx >= 0 ? curIdx : 0;
        state.langMenuOpen = true;
      }
      renderDock();
      if (state.langMenuOpen) {
        const nextMenu = dockRoot.getElementById("nl-lang-menu");
        nextMenu?.focus({ preventScroll: true });
        const rail = dockRoot.getElementById("nl-lang-rail");
        const active = rail?.children[state.langFocusIdx];
        if (active && typeof active.scrollIntoView === "function") {
          active.scrollIntoView({ block: "nearest" });
        }
      }
    });

    langTrigger?.addEventListener("keydown", (e) => {
      if (e.key === "ArrowDown" || e.key === "ArrowUp" || e.key === "Enter" || e.key === " ") {
        e.preventDefault();
        if (!state.langMenuOpen) {
          const curIdx = allLangs.findIndex((item) => item.code === curLang);
          state.langFocusIdx = curIdx >= 0 ? curIdx : 0;
          state.langMenuOpen = true;
          renderDock();
          dockRoot.getElementById("nl-lang-menu")?.focus({ preventScroll: true });
        }
      } else if (e.key === "Escape" && state.langMenuOpen) {
        e.preventDefault();
        state.langMenuOpen = false;
        renderDock();
        dockRoot.getElementById("nl-lang-trigger")?.focus({ preventScroll: true });
      }
    });

    langMenu?.addEventListener("keydown", (e) => {
      if (!allLangs.length) return;
      if (e.key === "Escape") {
        e.preventDefault();
        state.langMenuOpen = false;
        renderDock();
        dockRoot.getElementById("nl-lang-trigger")?.focus({ preventScroll: true });
      } else if (e.key === "ArrowDown") {
        e.preventDefault();
        state.langFocusIdx = (state.langFocusIdx + 1) % allLangs.length;
        syncDockLangFocus();
      } else if (e.key === "ArrowUp") {
        e.preventDefault();
        state.langFocusIdx = (state.langFocusIdx - 1 + allLangs.length) % allLangs.length;
        syncDockLangFocus();
      } else if (e.key === "Home") {
        e.preventDefault();
        state.langFocusIdx = 0;
        syncDockLangFocus();
      } else if (e.key === "End") {
        e.preventDefault();
        state.langFocusIdx = allLangs.length - 1;
        syncDockLangFocus();
      } else if (e.key === "Enter" || e.key === " ") {
        e.preventDefault();
        const chosen = allLangs[state.langFocusIdx];
        state.langMenuOpen = false;
        if (chosen) switchLanguage(chosen.code);
      } else if (e.key === "Tab") {
        state.langMenuOpen = false;
        renderDock();
      }
    });

    dockRoot.querySelectorAll("[data-nl-lang]").forEach((btn) => {
      btn.addEventListener("mouseenter", () => {
        const idx = parseInt(btn.getAttribute("data-nl-lang-idx"), 10);
        if (!Number.isNaN(idx)) {
          state.langFocusIdx = idx;
          syncDockLangFocus();
        }
      });
      btn.addEventListener("click", (e) => {
        e.stopPropagation();
        const nextLang = btn.getAttribute("data-nl-lang");
        if (nextLang) switchLanguage(nextLang);
      });
    });
    dockRoot.getElementById("nl-quick-diff")?.addEventListener("click", () => {
      state.drawerTab = "diff";
      state.drawerOpen = true;
      renderDock();
    });
    dockRoot.getElementById("nl-quick-stats")?.addEventListener("click", () => {
      resetStatsModalState();
      state.modalMode = "stats";
      renderDock();
    });
    dockRoot.getElementById("nl-quick-shop")?.addEventListener("click", () => {
      state.modalMode = "shopping";
      renderDock();
    });
    dockRoot.getElementById("nl-quick-save-filter")?.addEventListener("click", () => saveCurrentFilterPreset());
    dockRoot.getElementById("nl-quick-cmp")?.addEventListener("click", () => {
      if (state.compareList.length >= 2) {
        state.modalMode = "compare";
      } else {
        state.drawerTab = "compare";
        state.drawerOpen = true;
      }
      renderDock();
    });

    dockRoot.querySelectorAll("[data-tab]").forEach((btn) => {
      btn.addEventListener("click", () => {
        state.drawerTab = btn.getAttribute("data-tab");
        state.langMenuOpen = false;
        renderDock();
      });
    });

    dockRoot.getElementById("nl-drawer-pin")?.addEventListener("click", () => pinCurrentBuild());
    dockRoot.getElementById("nl-drawer-add-cmp")?.addEventListener("click", () => toggleCompareCurrentBuild());
    dockRoot.getElementById("nl-open-cmp-modal")?.addEventListener("click", () => {
      state.modalMode = "compare";
      renderDock();
    });
    dockRoot.getElementById("nl-drawer-save-preset")?.addEventListener("click", () => saveCurrentFilterPreset());

    dockRoot.querySelectorAll("[data-copy]").forEach((btn) => {
      btn.addEventListener("click", () => copyText(btn.getAttribute("data-copy"), btn.getAttribute("data-copy")));
    });

    dockRoot.querySelectorAll("[data-rm-compare]").forEach((btn) => {
      btn.addEventListener("click", async () => {
        const idx = parseInt(btn.getAttribute("data-rm-compare"), 10);
        state.compareList = state.compareList.filter((_, i) => i !== idx);
        await chrome.storage.local.set({ nl_compare: state.compareList });
        if (state.currentBuild) renderEquipmentStrip(state.currentBuild);
        renderDock();
      });
    });

    dockRoot.querySelectorAll("[data-rm-preset]").forEach((btn) => {
      btn.addEventListener("click", async () => {
        const idx = parseInt(btn.getAttribute("data-rm-preset"), 10);
        state.presets = state.presets.filter((_, i) => i !== idx);
        await chrome.storage.local.set({ nl_presets: state.presets });
        renderSearchPresetBar();
        renderDock();
      });
    });

    dockRoot.querySelectorAll("[data-hist-note]").forEach((inp) => {
      inp.addEventListener("change", async () => {
        const idx = parseInt(inp.getAttribute("data-hist-note"), 10);
        if (state.history[idx]) {
          state.history[idx].note = inp.value.trim();
          await chrome.storage.local.set({ nl_history: state.history });
          showToast(t("toast.noteSaved"));
        }
      });
    });

    // Modal handlers
    dockRoot.getElementById("nl-close-modal")?.addEventListener("click", () => {
      state.modalMode = null;
      resetStatsModalState();
      renderDock();
    });
    dockRoot.getElementById("nl-modal-bg")?.addEventListener("click", (ev) => {
      if (ev.target.id === "nl-modal-bg") {
        state.modalMode = null;
        resetStatsModalState();
        renderDock();
      }
    });

    dockRoot.querySelectorAll("[data-stat-slot]").forEach((cb) => {
      cb.addEventListener("change", () => {
        const slotKey = cb.getAttribute("data-stat-slot");
        if (!slotKey) return;
        if (cb.checked) state.statsExcludedSlots.delete(slotKey);
        else state.statsExcludedSlots.add(slotKey);
        renderDock();
      });
    });

    dockRoot.querySelectorAll("[data-hl-col]").forEach((el) => {
      el.addEventListener("click", () => {
        const col = el.getAttribute("data-hl-col");
        state.statsHighlightCol = state.statsHighlightCol === col ? null : col;
        renderDock();
      });
    });

    dockRoot.getElementById("nl-stats-reset")?.addEventListener("click", () => {
      state.statsExcludedSlots = new Set();
      renderDock();
    });

    dockRoot.getElementById("nl-copy-stats")?.addEventListener("click", () => {
      if (!state.currentBuild) return;
      const sb = getBuildStatBreakdown(state.currentBuild);
      if (!sb) return;
      const { spiritTotal } = resolveDisplaySpirit(extractDomSpirit(), state.currentBuild.spirit || null);
      const sim = Pob.simulateStatBreakdown(sb, state.statsExcludedSlots, spiritTotal);
      copyText(formatStatBreakdownCopyText(state.currentBuild, sb, sim, spiritTotal), t("common.statBreakdown"));
    });

    dockRoot.querySelectorAll("[data-shop-check]").forEach((cb) => {
      cb.addEventListener("change", async () => {
        if (!state.currentBuild) return;
        const charKey = `${normKey(state.currentBuild.account)}/${normKey(state.currentBuild.character)}`;
        const id = cb.getAttribute("data-shop-check");
        state.checklists[charKey] = { ...(state.checklists[charKey] || {}), [id]: cb.checked };
        await chrome.storage.local.set({ nl_checklists: state.checklists });
        renderDock();
      });
    });

    dockRoot.getElementById("nl-copy-shop-list")?.addEventListener("click", () => {
      if (!state.currentBuild) return;
      const b = state.currentBuild;
      const lines = [
        t("shop.copyHeader", { name: b.character, level: b.level, ascendancy: b.ascendancy }),
        ...(b.uniques || []).map((u) => `- [Unique] ${u.name} (${u.slot})`),
        ...Object.entries(b.runeCounts || {}).map(([r, q]) => `- [Augment] ${q}x ${r}`),
        ...(b.anoints || []).map((a) => {
          const det = getAnointDetails(a);
          return `- [Anoint] ${a}${det?.fullEmotions?.length ? ` (${det.fullEmotions.join(" + ")})` : ""}`;
        }),
      ];
      copyText(lines.join("\n"), t("common.shoppingList"));
    });
  }

  // ---------------------------------------------------------------------------
  // Main Orchestrator (SPA-Aware)
  // ---------------------------------------------------------------------------
  async function runEnhancers() {
    const url = location.href;
    const league = Pob.inferLeagueFromUrl(url);

    // Ensure economy is fetched once in background
    if (!state.economy || normKey(state.economy.league) !== normKey(league)) {
      requestEconomy(league, false).then((econ) => {
        if (econ) {
          if (state.currentBuild && isCharacterPage()) renderEquipmentStrip(state.currentBuild);
          if (isEconomyPage()) enhanceEconomyPage();
          renderDock();
        }
      });
    }

    if (isCharacterPage(url)) {
      document.getElementById("ninjalens-preset-bar-host")?.remove();
      document.getElementById("ninjalens-econ-bar-host")?.remove();

      const pobInput = findPobInput();

      if (pobInput) {
        const sig = `${url}::${pobInput.value.slice(0, 48)}::${pobInput.value.length}`;
        if (sig !== state.currentPobSig || !state.currentBuild) {
          try {
            const xml = await Pob.decodePobCodeToXml(pobInput.value);
            const meta = extractCharacterMetaFromUrl();
            state.currentBuild = Pob.parsePobXml(xml, meta);
            state.currentPobSig = sig;
            state.activeSkillFilter = "all";
            resetStatsModalState();
            if (state.modalMode === "stats") state.modalMode = null;
            recordHistory(state.currentBuild);
          } catch {
            return;
          }
        }
        if (state.currentBuild) {
          const skillsSec = document.querySelector("a#skills")?.closest("section");
          if (skillsSec && !skillsSec.querySelector(".nl-skills-bar")) {
            enhanceSkillsSection(state.currentBuild);
          }
          renderEquipmentStrip(state.currentBuild);
        }
      }
    } else if (isBuildsListPage(url)) {
      state.currentBuild = null;
      state.currentPobSig = "";
      resetStatsModalState();
      if (state.modalMode === "stats" || state.modalMode === "shopping") state.modalMode = null;
      document.getElementById("ninjalens-equip-strip-host")?.remove();
      document.getElementById("ninjalens-econ-bar-host")?.remove();
      renderSearchPresetBar();
    } else if (isEconomyPage(url)) {
      state.currentBuild = null;
      state.currentPobSig = "";
      resetStatsModalState();
      if (state.modalMode === "stats" || state.modalMode === "shopping") state.modalMode = null;
      document.getElementById("ninjalens-equip-strip-host")?.remove();
      document.getElementById("ninjalens-preset-bar-host")?.remove();
      enhanceEconomyPage();
    } else {
      state.currentBuild = null;
      state.currentPobSig = "";
      resetStatsModalState();
      if (state.modalMode === "stats" || state.modalMode === "shopping") state.modalMode = null;
      document.getElementById("ninjalens-equip-strip-host")?.remove();
      document.getElementById("ninjalens-preset-bar-host")?.remove();
      document.getElementById("ninjalens-econ-bar-host")?.remove();
    }

    renderDock();
  }

  function scheduleRun(delayMs = 180) {
    clearTimeout(rerunTimer);
    rerunTimer = setTimeout(runEnhancers, delayMs);
  }

  function watchSpaNavigation() {
    const origPush = history.pushState;
    const origReplace = history.replaceState;
    history.pushState = function (...args) {
      const r = origPush.apply(this, args);
      if (location.href !== state.lastUrl) {
        state.lastUrl = location.href;
        scheduleRun(250);
      }
      return r;
    };
    history.replaceState = function (...args) {
      const r = origReplace.apply(this, args);
      if (location.href !== state.lastUrl) {
        state.lastUrl = location.href;
        scheduleRun(250);
      }
      return r;
    };
    window.addEventListener("popstate", () => {
      state.lastUrl = location.href;
      scheduleRun(250);
    });

    const mo = new MutationObserver(() => {
      if (location.href !== state.lastUrl) {
        state.lastUrl = location.href;
        scheduleRun(220);
        return;
      }
      if (isCharacterPage()) {
        const skillsSec = document.querySelector("a#skills")?.closest("section");
        const equipSec = document.querySelector("a#equipment")?.closest("section");
        const pobInput = findPobInput();
        const curSig = pobInput ? `${location.href}::${pobInput.value.slice(0, 48)}::${pobInput.value.length}` : "";
        const needSkills = skillsSec && !skillsSec.querySelector(".nl-skills-bar") && (state.settings.weaponSets || state.settings.copyButtons);
        const needEquip = equipSec && state.settings.equipStrip && !document.getElementById("ninjalens-equip-strip-host");
        if (needSkills || needEquip || (curSig && curSig !== state.currentPobSig)) {
          scheduleRun(180);
        }
      } else if (isEconomyPage() && state.settings.dualCurrency) {
        if (document.querySelector("table tbody tr") && !document.querySelector(".nl-dual-price")) {
          scheduleRun(240);
        }
      }
    });
    mo.observe(document.body, { childList: true, subtree: true });
  }

  chrome.storage.onChanged.addListener((changes, area) => {
    if (area !== "local") return;
    if (changes.nl_settings) {
      const next = { ...DEFAULT_SETTINGS, ...(changes.nl_settings.newValue || {}) };
      if (I18n) {
        next.language = I18n.setLang(next.language);
      }
      state.settings = next;
      rerenderAllInjectedUi();
    }
    if (changes.nl_my_build) {
      state.myBuild = changes.nl_my_build.newValue || null;
      if (state.currentBuild) {
        enhanceSkillsSection(state.currentBuild);
        renderEquipmentStrip(state.currentBuild);
      }
      renderDock();
    }
    if (changes.nl_presets) {
      state.presets = changes.nl_presets.newValue || [];
      renderSearchPresetBar();
      renderDock();
    }
  });

  // Close floating dock language dropdown on outside click
  document.addEventListener(
    "click",
    (e) => {
      if (!state.langMenuOpen) return;
      const path = typeof e.composedPath === "function" ? e.composedPath() : [];
      const insideDropdown = path.some(
        (node) => node && node.id === "nl-lang-dropdown"
      );
      if (!insideDropdown) {
        state.langMenuOpen = false;
        renderDock();
      }
    },
    true
  );

  // Boot
  (async function init() {
    injectFontsOnce();
    bindTooltipDelegation(document);
    await loadStorage();
    requestUpdateCheck();
    watchSpaNavigation();
    scheduleRun(120);
  })();
})();
