// NinjaLens MV3 Service Worker: Polite cached poe.ninja PoE 2 Economy price store & Update Notifier
"use strict";

// GitHub repository used for polite 24-hour release checks (public GitHub API, CORS enabled)
const GITHUB_REPO = "nousx/ninjalens-poe2";
const CACHE_TTL_MS = 45 * 60 * 1000; // 45 minutes polite economy cache
const UPDATE_CACHE_TTL_MS = 24 * 60 * 60 * 1000; // 24 hours polite update check cache
const UPDATE_NOT_FOUND_TTL_MS = 6 * 60 * 60 * 1000; // 6 hours backoff when no releases exist yet
const UPDATE_CACHE_KEY = "nl_update_cache";

const SUPPORTED_LANGS = new Set([
  "en",
  "de",
  "es",
  "fr",
  "ja",
  "ko",
  "pt-BR",
  "ru",
  "th",
  "tr",
  "zh-CN",
  "zh-TW",
]);

const EXCHANGE_TYPES = [
  "Currency",
  "Delirium",
  "Runes",
  "SoulCores",
  "Idols",
  "LineageSupportGems",
  "UncutGems",
];

const STASH_ITEM_TYPES = [
  "UniqueWeapons",
  "UniqueArmours",
  "UniqueAccessories",
  "UniqueFlasks",
  "UniqueCharms",
  "UniqueJewels",
];

function normKey(name) {
  return String(name || "")
    .toLowerCase()
    .replace(/['’`]/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

async function fetchJsonSafe(url) {
  try {
    const resp = await fetch(url, {
      headers: { Accept: "application/json" },
    });
    if (!resp.ok) return null;
    return await resp.json();
  } catch {
    return null;
  }
}

async function fetchLeagueEconomy(league) {
  const lg = league || "Conquerors of Wraeclast";
  const encLg = encodeURIComponent(lg);

  const pricesDiv = {}; // normKey -> { name, div, category }
  let rates = { exalted: 220, chaos: 30 };

  // Fetch exchange categories in gentle batches of 3
  for (let i = 0; i < EXCHANGE_TYPES.length; i += 3) {
    const batch = EXCHANGE_TYPES.slice(i, i + 3);
    const results = await Promise.all(
      batch.map((t) =>
        fetchJsonSafe(
          `https://poe.ninja/poe2/api/economy/exchange/current/overview?league=${encLg}&type=${encodeURIComponent(t)}`
        )
      )
    );
    results.forEach((data, idx) => {
      if (!data) return;
      const typeName = batch[idx];
      if (data.core && data.core.rates) {
        if (typeof data.core.rates.exalted === "number" && data.core.rates.exalted > 0) {
          rates.exalted = data.core.rates.exalted;
        }
        if (typeof data.core.rates.chaos === "number" && data.core.rates.chaos > 0) {
          rates.chaos = data.core.rates.chaos;
        }
      }
      const idToName = {};
      const idToImage = {};
      for (const it of data.items || []) {
        if (it.id && it.name) idToName[it.id] = it.name;
        if (it.id && it.image) idToImage[it.id] = it.image;
      }
      for (const ln of data.lines || []) {
        const name = idToName[ln.id] || ln.name || ln.id;
        const val = typeof ln.primaryValue === "number" ? ln.primaryValue : null;
        if (name && val !== null && val >= 0) {
          pricesDiv[normKey(name)] = {
            name,
            div: val,
            category: typeName,
            image: idToImage[ln.id] || "",
          };
        }
      }
    });
  }

  // Always include Divine Orb = 1.0
  pricesDiv[normKey("Divine Orb")] = { name: "Divine Orb", div: 1, category: "Currency" };
  if (rates.exalted > 0) {
    pricesDiv[normKey("Exalted Orb")] = {
      name: "Exalted Orb",
      div: 1 / rates.exalted,
      category: "Currency",
    };
  }
  if (rates.chaos > 0) {
    pricesDiv[normKey("Chaos Orb")] = {
      name: "Chaos Orb",
      div: 1 / rates.chaos,
      category: "Currency",
    };
  }

  // Fetch stash unique categories in batches of 3
  for (let i = 0; i < STASH_ITEM_TYPES.length; i += 3) {
    const batch = STASH_ITEM_TYPES.slice(i, i + 3);
    const results = await Promise.all(
      batch.map((t) =>
        fetchJsonSafe(
          `https://poe.ninja/poe2/api/economy/stash/current/item/overview?league=${encLg}&type=${encodeURIComponent(t)}`
        )
      )
    );
    results.forEach((data, idx) => {
      if (!data) return;
      const typeName = batch[idx];
      for (const ln of data.lines || []) {
        const name = ln.name;
        const val = typeof ln.primaryValue === "number" ? ln.primaryValue : null;
        if (!name || val === null || val < 0) continue;
        // Prefer non-corrupted baseline price when multiple entries share the same unique name
        const key = normKey(name);
        const existing = pricesDiv[key];
        if (!existing || (!ln.corrupted && existing.corrupted) || (ln.corrupted === existing.corrupted && val < existing.div)) {
          pricesDiv[key] = {
            name,
            baseType: ln.baseType || "",
            div: val,
            corrupted: !!ln.corrupted,
            category: typeName,
          };
        }
      }
    });
  }

  return {
    league: lg,
    rates,
    pricesDiv,
    itemCount: Object.keys(pricesDiv).length,
    fetchedAt: Date.now(),
  };
}

const inflight = new Map();

async function getEconomy(league, forceRefresh = false) {
  const lg = league || "Conquerors of Wraeclast";
  const storageKey = `nl_economy_${normKey(lg)}`;

  if (!forceRefresh) {
    const stored = await chrome.storage.local.get(storageKey);
    const cached = stored[storageKey];
    if (cached && cached.fetchedAt && Date.now() - cached.fetchedAt < CACHE_TTL_MS && cached.itemCount > 20) {
      return cached;
    }
  }

  if (inflight.has(storageKey)) {
    return inflight.get(storageKey);
  }

  const prom = (async () => {
    try {
      const fresh = await fetchLeagueEconomy(lg);
      if (fresh.itemCount > 10) {
        await chrome.storage.local.set({ [storageKey]: fresh });
      }
      return fresh;
    } finally {
      inflight.delete(storageKey);
    }
  })();

  inflight.set(storageKey, prom);
  return prom;
}

function normalizeLangCode(raw) {
  const lower = String(raw || "en").trim().replace(/_/g, "-").toLowerCase();
  if (
    lower.startsWith("zh-tw") ||
    lower.startsWith("zh-hk") ||
    lower.startsWith("zh-mo") ||
    lower.startsWith("zh-hant")
  ) {
    return "zh-TW";
  }
  if (lower.startsWith("zh")) return "zh-CN";
  if (lower.startsWith("pt")) return "pt-BR";
  if (lower.startsWith("de")) return "de";
  if (lower.startsWith("es")) return "es";
  if (lower.startsWith("fr")) return "fr";
  if (lower.startsWith("ja")) return "ja";
  if (lower.startsWith("ko")) return "ko";
  if (lower.startsWith("ru")) return "ru";
  if (lower.startsWith("th")) return "th";
  if (lower.startsWith("tr")) return "tr";
  return "en";
}

function detectInitialLanguage() {
  let raw = "";
  try {
    if (chrome?.i18n?.getUILanguage) {
      raw = chrome.i18n.getUILanguage();
    }
  } catch {
    // ignore
  }
  if (!raw && typeof navigator !== "undefined" && navigator.language) {
    raw = navigator.language;
  }
  return normalizeLangCode(raw);
}

function parseSemver(ver) {
  const clean = String(ver || "")
    .trim()
    .replace(/^v/i, "")
    .split("-")[0];
  const parts = clean.split(".").map((p) => {
    const n = parseInt(p, 10);
    return Number.isFinite(n) && n >= 0 ? n : 0;
  });
  return [parts[0] || 0, parts[1] || 0, parts[2] || 0];
}

function compareSemver(a, b) {
  const pa = parseSemver(a);
  const pb = parseSemver(b);
  for (let i = 0; i < 3; i++) {
    if (pa[i] > pb[i]) return 1;
    if (pa[i] < pb[i]) return -1;
  }
  return 0;
}

const inflightUpdate = { promise: null };

async function checkForUpdate(force = false) {
  const currentVersion =
    (typeof chrome !== "undefined" && chrome.runtime && typeof chrome.runtime.getManifest === "function"
      ? chrome.runtime.getManifest().version
      : "") || "1.6.1";
  const defaultReleaseUrl = `https://github.com/${GITHUB_REPO}/releases`;

  if (!GITHUB_REPO) {
    return {
      ok: true,
      hasUpdate: false,
      currentVersion,
      latestVersion: currentVersion,
      releaseUrl: defaultReleaseUrl,
      checkedAt: Date.now(),
    };
  }

  if (!force) {
    try {
      const stored = await chrome.storage.local.get(UPDATE_CACHE_KEY);
      const cached = stored[UPDATE_CACHE_KEY];
      if (
        cached &&
        cached.repo === GITHUB_REPO &&
        cached.currentVersion === currentVersion &&
        typeof cached.checkedAt === "number"
      ) {
        const ttl = cached.softMiss ? UPDATE_NOT_FOUND_TTL_MS : UPDATE_CACHE_TTL_MS;
        if (Date.now() - cached.checkedAt < ttl) {
          return {
            ok: true,
            hasUpdate: !!cached.hasUpdate,
            currentVersion,
            latestVersion: cached.latestVersion || currentVersion,
            releaseUrl: cached.releaseUrl || defaultReleaseUrl,
            checkedAt: cached.checkedAt,
          };
        }
      }
    } catch {
      // ignore storage errors
    }
  }

  if (inflightUpdate.promise) {
    return inflightUpdate.promise;
  }

  inflightUpdate.promise = (async () => {
    try {
      const resp = await fetch(`https://api.github.com/repos/${GITHUB_REPO}/releases/latest`, {
        headers: { Accept: "application/vnd.github+json" },
      });
      if (!resp.ok) {
        const softResult = {
          ok: true,
          hasUpdate: false,
          currentVersion,
          latestVersion: currentVersion,
          releaseUrl: defaultReleaseUrl,
          checkedAt: Date.now(),
          repo: GITHUB_REPO,
          softMiss: true,
        };
        if (resp.status === 404 || resp.status === 403) {
          try {
            await chrome.storage.local.set({ [UPDATE_CACHE_KEY]: softResult });
          } catch {
            // ignore
          }
        }
        return {
          ok: true,
          hasUpdate: false,
          currentVersion,
          latestVersion: currentVersion,
          releaseUrl: defaultReleaseUrl,
          checkedAt: softResult.checkedAt,
        };
      }

      const data = await resp.json();
      const rawTag = String(data?.tag_name || "").trim();
      const latestVersion = rawTag.replace(/^v/i, "") || currentVersion;
      const releaseUrl =
        typeof data?.html_url === "string" && data.html_url.startsWith("https://github.com/")
          ? data.html_url
          : defaultReleaseUrl;
      const hasUpdate = !!rawTag && compareSemver(latestVersion, currentVersion) > 0;
      const payload = {
        ok: true,
        hasUpdate,
        currentVersion,
        latestVersion,
        releaseUrl,
        checkedAt: Date.now(),
        repo: GITHUB_REPO,
        softMiss: false,
      };
      try {
        await chrome.storage.local.set({ [UPDATE_CACHE_KEY]: payload });
      } catch {
        // ignore
      }
      return {
        ok: true,
        hasUpdate: payload.hasUpdate,
        currentVersion: payload.currentVersion,
        latestVersion: payload.latestVersion,
        releaseUrl: payload.releaseUrl,
        checkedAt: payload.checkedAt,
      };
    } catch {
      return {
        ok: true,
        hasUpdate: false,
        currentVersion,
        latestVersion: currentVersion,
        releaseUrl: defaultReleaseUrl,
        checkedAt: Date.now(),
      };
    } finally {
      inflightUpdate.promise = null;
    }
  })();

  return inflightUpdate.promise;
}

chrome.runtime.onInstalled.addListener(async () => {
  try {
    const stored = await chrome.storage.local.get("nl_settings");
    const existing = stored.nl_settings && typeof stored.nl_settings === "object" ? stored.nl_settings : {};
    if (!SUPPORTED_LANGS.has(existing.language)) {
      const detected = detectInitialLanguage();
      await chrome.storage.local.set({
        nl_settings: { ...existing, language: detected },
      });
    }
  } catch {
    // ignore storage errors during install
  }
});

chrome.runtime.onMessage.addListener((msg, _sender, sendResponse) => {
  if (!msg || !msg.type) return false;

  if (msg.type === "GET_ECONOMY") {
    getEconomy(msg.league, !!msg.force)
      .then((data) => sendResponse({ ok: true, data }))
      .catch((err) => sendResponse({ ok: false, error: String(err) }));
    return true;
  }

  if (msg.type === "CHECK_UPDATE") {
    checkForUpdate(!!msg.force)
      .then((data) => sendResponse(data))
      .catch(() =>
        sendResponse({
          ok: true,
          hasUpdate: false,
          currentVersion: "1.6.1",
        })
      );
    return true;
  }

  return false;
});
