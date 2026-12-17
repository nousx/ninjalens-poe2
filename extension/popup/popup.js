// NinjaLens Popup Controller
"use strict";

const I18n = globalThis.NinjaLensI18n;
const Icons = globalThis.NinjaLensIcons;
const t = (key, vars) => (I18n ? I18n.t(key, vars) : key);

const DEFAULT_SETTINGS = {
  weaponSets: true,
  copyButtons: true,
  equipStrip: true,
  diffDots: true,
  dualCurrency: true,
  floatingDock: true,
};

const popupState = {
  myBuild: null,
  presets: [],
  economy: null,
  econStatus: "loading", // 'loading' | 'refreshing' | 'ready' | 'error'
  pobStatus: null, // null | { key, vars }
  updateInfo: null,
  langMenuOpen: false,
  langFocusIdx: 0,
};

function getLanguages() {
  return I18n && Array.isArray(I18n.LANGUAGES) ? I18n.LANGUAGES : [{ code: "en", label: "English" }];
}

function initIconsAndVersion() {
  const globeEl = document.getElementById("lang-globe-icon");
  const chevEl = document.getElementById("lang-chevron-icon");
  const updIconEl = document.getElementById("update-banner-icon");
  if (Icons) {
    if (globeEl) globeEl.innerHTML = Icons.iconSvg("globe", 13);
    if (chevEl) chevEl.innerHTML = Icons.iconSvg("chevronDown", 12);
    if (updIconEl) updIconEl.innerHTML = Icons.iconSvg("download", 13);
  }
  const badge = document.getElementById("version-badge");
  try {
    const manifest = chrome?.runtime?.getManifest?.();
    if (badge && manifest?.version) {
      badge.textContent = `v${manifest.version}`;
    }
  } catch {
    // keep static fallback
  }
}

function renderLangDropdown() {
  const lang = I18n ? I18n.getLang() : "en";
  const meta = I18n ? I18n.getLangMeta(lang) : { code: "en", label: "English" };
  document.documentElement.lang = lang;

  const labelEl = document.getElementById("lang-current-label");
  if (labelEl) labelEl.textContent = meta.label;

  const trigger = document.getElementById("lang-trigger");
  const menu = document.getElementById("lang-menu");
  const rail = document.getElementById("lang-rail");

  if (trigger) trigger.setAttribute("aria-expanded", String(popupState.langMenuOpen));
  if (menu) menu.classList.toggle("hidden", !popupState.langMenuOpen);

  if (!rail) return;
  const langs = getLanguages();
  rail.innerHTML = "";
  langs.forEach((item, idx) => {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "lang-option";
    btn.setAttribute("role", "option");
    btn.setAttribute("data-lang", item.code);
    btn.setAttribute("aria-selected", String(item.code === lang));
    if (item.code === lang) btn.classList.add("is-active");
    if (popupState.langMenuOpen && idx === popupState.langFocusIdx) btn.classList.add("is-focused");
    btn.textContent = item.label;
    btn.addEventListener("mouseenter", () => {
      popupState.langFocusIdx = idx;
      updateLangFocusVisual();
    });
    btn.addEventListener("click", (e) => {
      e.stopPropagation();
      closeLangMenu(false);
      setLanguage(item.code);
    });
    rail.appendChild(btn);
  });

  if (popupState.langMenuOpen) {
    const activeEl = rail.children[popupState.langFocusIdx];
    if (activeEl && typeof activeEl.scrollIntoView === "function") {
      activeEl.scrollIntoView({ block: "nearest" });
    }
  }
}

function updateLangFocusVisual() {
  const rail = document.getElementById("lang-rail");
  if (!rail) return;
  Array.from(rail.children).forEach((el, idx) => {
    el.classList.toggle("is-focused", idx === popupState.langFocusIdx);
  });
  const focused = rail.children[popupState.langFocusIdx];
  if (focused && typeof focused.scrollIntoView === "function") {
    focused.scrollIntoView({ block: "nearest" });
  }
}

function openLangMenu() {
  const langs = getLanguages();
  const cur = I18n ? I18n.getLang() : "en";
  const curIdx = langs.findIndex((item) => item.code === cur);
  popupState.langFocusIdx = curIdx >= 0 ? curIdx : 0;
  popupState.langMenuOpen = true;
  renderLangDropdown();
  const menu = document.getElementById("lang-menu");
  if (menu) menu.focus({ preventScroll: true });
}

function closeLangMenu(returnFocus = false) {
  if (!popupState.langMenuOpen) return;
  popupState.langMenuOpen = false;
  renderLangDropdown();
  if (returnFocus) {
    document.getElementById("lang-trigger")?.focus({ preventScroll: true });
  }
}

function bindLangDropdownEvents() {
  const trigger = document.getElementById("lang-trigger");
  const menu = document.getElementById("lang-menu");
  const dropdown = document.getElementById("lang-dropdown");
  if (!trigger || !menu || !dropdown) return;

  trigger.addEventListener("click", (e) => {
    e.stopPropagation();
    if (popupState.langMenuOpen) {
      closeLangMenu(false);
    } else {
      openLangMenu();
    }
  });

  trigger.addEventListener("keydown", (e) => {
    if (e.key === "ArrowDown" || e.key === "ArrowUp" || e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      if (!popupState.langMenuOpen) openLangMenu();
    } else if (e.key === "Escape") {
      closeLangMenu(true);
    }
  });

  menu.addEventListener("keydown", (e) => {
    const langs = getLanguages();
    if (!langs.length) return;
    if (e.key === "Escape") {
      e.preventDefault();
      closeLangMenu(true);
    } else if (e.key === "ArrowDown") {
      e.preventDefault();
      popupState.langFocusIdx = (popupState.langFocusIdx + 1) % langs.length;
      updateLangFocusVisual();
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      popupState.langFocusIdx = (popupState.langFocusIdx - 1 + langs.length) % langs.length;
      updateLangFocusVisual();
    } else if (e.key === "Home") {
      e.preventDefault();
      popupState.langFocusIdx = 0;
      updateLangFocusVisual();
    } else if (e.key === "End") {
      e.preventDefault();
      popupState.langFocusIdx = langs.length - 1;
      updateLangFocusVisual();
    } else if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      const chosen = langs[popupState.langFocusIdx];
      closeLangMenu(true);
      if (chosen) setLanguage(chosen.code);
    } else if (e.key === "Tab") {
      closeLangMenu(false);
    }
  });

  document.addEventListener("click", (e) => {
    if (popupState.langMenuOpen && !dropdown.contains(e.target)) {
      closeLangMenu(false);
    }
  });
}

function applyStaticI18n() {
  renderLangDropdown();
  document.querySelectorAll("[data-i18n]").forEach((el) => {
    const key = el.getAttribute("data-i18n");
    if (key) el.textContent = t(key);
  });
  document.querySelectorAll("[data-i18n-placeholder]").forEach((el) => {
    const key = el.getAttribute("data-i18n-placeholder");
    if (key) el.setAttribute("placeholder", t(key));
  });
  document.querySelectorAll("[data-i18n-title]").forEach((el) => {
    const key = el.getAttribute("data-i18n-title");
    if (key) el.setAttribute("title", t(key));
  });
}

function renderUpdateBanner() {
  const banner = document.getElementById("update-banner");
  const textEl = document.getElementById("update-banner-text");
  const linkEl = document.getElementById("update-banner-link");
  if (!banner || !textEl || !linkEl) return;

  const info = popupState.updateInfo;
  if (!info || !info.hasUpdate || !info.latestVersion) {
    banner.classList.add("hidden");
    return;
  }
  textEl.textContent = t("popup.updateAvailable", { version: info.latestVersion });
  linkEl.textContent = t("popup.updateDownload");
  linkEl.href = info.releaseUrl || "#";
  banner.classList.remove("hidden");
}

function renderAllDynamic() {
  renderUpdateBanner();
  renderEconomy();
  renderPinned(popupState.myBuild);
  renderPresets(popupState.presets);
  renderPobStatus();
}

function renderPobStatus() {
  const status = document.getElementById("pob-status");
  if (!status) return;
  if (!popupState.pobStatus) {
    status.textContent = "";
    return;
  }
  status.textContent = t(popupState.pobStatus.key, popupState.pobStatus.vars);
}

function renderEconomy() {
  const rateEl = document.getElementById("econ-rate");
  const metaEl = document.getElementById("econ-meta");
  if (!rateEl || !metaEl) return;

  if (popupState.econStatus === "refreshing") {
    rateEl.textContent = t("popup.econRefreshing");
    return;
  }
  if (popupState.econStatus === "loading") {
    rateEl.textContent = t("popup.econLoading");
    metaEl.textContent = "";
    return;
  }
  if (popupState.econStatus === "error" || !popupState.economy) {
    rateEl.textContent = t("popup.econUnavailable");
    metaEl.textContent = t("popup.econUnavailableHint");
    return;
  }
  const d = popupState.economy;
  const ex = Math.round(d.rates?.exalted || 0);
  const ch = Math.round(d.rates?.chaos || 0);
  rateEl.textContent = t("popup.econRate", { ex, ch });
  const mins = Math.max(0, Math.round((Date.now() - (d.fetchedAt || Date.now())) / 60000));
  metaEl.textContent = t("popup.econMeta", {
    league: d.league,
    count: d.itemCount,
    mins,
  });
}

function renderPinned(build) {
  popupState.myBuild = build;
  const box = document.getElementById("pinned-box");
  const clearBtn = document.getElementById("btn-clear-pin");
  if (!build) {
    box.className = "pinned-empty";
    box.textContent = t("popup.pinnedEmpty");
    clearBtn.classList.add("hidden");
    return;
  }
  box.className = "pinned-active";
  clearBtn.classList.remove("hidden");
  box.innerHTML = "";
  const title = document.createElement("div");
  title.className = "pinned-name";
  title.textContent = `${build.character || t("popup.customPob")} (Lv ${build.level || "?"} ${build.ascendancy || ""})`;
  const sub = document.createElement("div");
  sub.className = "pinned-sub";
  sub.textContent = t("popup.pinnedSub", {
    uniques: (build.uniques || []).length,
    gems: (build.allGemNames || []).length,
    anoint: build.anoints?.[0] || t("popup.noAnoint"),
  });
  box.append(title, sub);
}

function renderPresets(presets) {
  popupState.presets = presets;
  const list = document.getElementById("presets-list");
  const cnt = document.getElementById("preset-count");
  cnt.textContent = String(presets.length);
  list.innerHTML = "";
  if (!presets.length) {
    const empty = document.createElement("div");
    empty.className = "meta-sm";
    empty.textContent = t("popup.presetsEmpty");
    list.appendChild(empty);
    return;
  }
  presets.forEach((p, idx) => {
    const row = document.createElement("div");
    row.className = "preset-row";
    const a = document.createElement("a");
    a.className = "preset-link";
    a.href = p.url;
    a.target = "_blank";
    a.rel = "noreferrer";
    a.textContent = p.name || p.url;
    const del = document.createElement("button");
    del.className = "btn-link";
    del.textContent = t("popup.remove");
    del.addEventListener("click", async () => {
      const next = presets.filter((_, i) => i !== idx);
      await chrome.storage.local.set({ nl_presets: next });
      renderPresets(next);
    });
    row.append(a, del);
    list.appendChild(row);
  });
}

function fetchEconomy(force) {
  popupState.econStatus = force ? "refreshing" : "loading";
  renderEconomy();
  chrome.runtime.sendMessage(
    { type: "GET_ECONOMY", league: "Conquerors of Wraeclast", force },
    (resp) => {
      if (chrome.runtime.lastError || !resp || !resp.ok || !resp.data) {
        popupState.economy = null;
        popupState.econStatus = "error";
        renderEconomy();
        return;
      }
      popupState.economy = resp.data;
      popupState.econStatus = "ready";
      renderEconomy();
    }
  );
}

function checkForUpdate(force = false) {
  try {
    chrome.runtime.sendMessage({ type: "CHECK_UPDATE", force }, (resp) => {
      if (chrome.runtime.lastError || !resp || !resp.ok) return;
      popupState.updateInfo = resp;
      renderUpdateBanner();
    });
  } catch {
    // silent fallback
  }
}

async function setLanguage(lang) {
  const resolved = I18n ? I18n.setLang(lang) : lang;
  const cur = (await chrome.storage.local.get("nl_settings")).nl_settings || {};
  const next = { ...DEFAULT_SETTINGS, ...cur, language: resolved };
  await chrome.storage.local.set({ nl_settings: next });
  applyStaticI18n();
  renderAllDynamic();
}

async function loadState() {
  initIconsAndVersion();
  bindLangDropdownEvents();

  const res = await chrome.storage.local.get([
    "nl_settings",
    "nl_my_build",
    "nl_presets",
  ]);
  const rawSettings = res.nl_settings && typeof res.nl_settings === "object" ? res.nl_settings : {};
  let lang = rawSettings.language;
  let needPersistLang = false;
  if (!I18n || !I18n.isSupported(lang)) {
    lang = I18n ? I18n.detectBrowserLang() : "en";
    needPersistLang = true;
  }

  const settings = { ...DEFAULT_SETTINGS, ...rawSettings, language: lang };
  if (needPersistLang) {
    await chrome.storage.local.set({ nl_settings: settings });
  }
  if (I18n) I18n.setLang(lang);

  applyStaticI18n();

  document.querySelectorAll("input[data-setting]").forEach((cb) => {
    const key = cb.getAttribute("data-setting");
    cb.checked = !!settings[key];
    cb.addEventListener("change", async () => {
      const cur = (await chrome.storage.local.get("nl_settings")).nl_settings || {};
      const next = { ...DEFAULT_SETTINGS, ...cur, [key]: cb.checked };
      await chrome.storage.local.set({ nl_settings: next });
    });
  });

  renderPinned(res.nl_my_build || null);
  renderPresets(res.nl_presets || []);
  fetchEconomy(false);
  checkForUpdate(false);
}

chrome.storage.onChanged.addListener((changes, area) => {
  if (area !== "local") return;
  if (changes.nl_settings && changes.nl_settings.newValue) {
    const nextSettings = { ...DEFAULT_SETTINGS, ...changes.nl_settings.newValue };
    if (I18n && nextSettings.language && nextSettings.language !== I18n.getLang()) {
      I18n.setLang(nextSettings.language);
      applyStaticI18n();
      renderAllDynamic();
    }
    document.querySelectorAll("input[data-setting]").forEach((cb) => {
      const key = cb.getAttribute("data-setting");
      cb.checked = !!nextSettings[key];
    });
  }
});

document.getElementById("btn-refresh-econ").addEventListener("click", () => fetchEconomy(true));

document.getElementById("btn-clear-pin").addEventListener("click", async () => {
  await chrome.storage.local.remove("nl_my_build");
  renderPinned(null);
});

document.getElementById("btn-import-pob").addEventListener("click", async () => {
  const input = document.getElementById("pob-input");
  const code = input.value.trim();
  if (!code) return;
  try {
    popupState.pobStatus = { key: "popup.pobDecoding" };
    renderPobStatus();
    const xml = await globalThis.NinjaLensPob.decodePobCodeToXml(code);
    const parsed = globalThis.NinjaLensPob.parsePobXml(xml, {
      character: t("popup.myPobBuild"),
      url: "https://poe.ninja/poe2/builds",
    });
    await chrome.storage.local.set({ nl_my_build: parsed });
    input.value = "";
    popupState.pobStatus = { key: "popup.pobPinned" };
    renderPobStatus();
    renderPinned(parsed);
  } catch (err) {
    popupState.pobStatus = { key: "popup.pobFailed", vars: { err: err.message || err } };
    renderPobStatus();
  }
});

loadState();
