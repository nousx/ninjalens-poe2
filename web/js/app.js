/* NinjaLens for PoE 2 - Interactive Landing Page & Workbench Engine */

(function () {
  'use strict';

  /* Live public GitHub release repository */
  const CONFIG = {
    GITHUB_REPO: 'nousx/ninjalens-poe2',
    DEFAULT_VERSION: 'v1.6.0',
    STORAGE_LANG_KEY: 'ninjalens_web_lang'
  };

  const LANGUAGES = window.NINJALENS_LANGUAGES || [];
  const DICT = window.NINJALENS_I18N || {};

  /* ========================================================================
     Realistic PoE 2 Workbench Demo Datasets
     ======================================================================== */

  const SPIRIT_CAPACITY = 100;

  const DEMO_SKILLS = [
    {
      id: 'infernal-step',
      name: 'Infernal Step',
      typeKey: 'wb_type_active',
      sets: ['set1'],
      spirit: 0,
      supports: ['Execute III', 'Close Combat II', 'Elemental Armament II', 'Rageforged II'],
      regex: '^(execute iii|close combat ii|elemental armament ii|rageforged ii)$'
    },
    {
      id: 'herald-of-ash',
      name: 'Herald of Ash',
      typeKey: 'wb_type_buff',
      sets: ['set1', 'set2'],
      spirit: 30,
      supports: ['Magnified Effect II', 'Fire Mastery', 'Precision I'],
      regex: '^(magnified effect ii|fire mastery|precision i)$'
    },
    {
      id: 'freezing-mark',
      name: 'Freezing Mark',
      typeKey: 'wb_type_mark',
      sets: ['set2'],
      spirit: 0,
      supports: ['Heightened Curse', 'Cursed Ground', 'Inspiration'],
      regex: '^(heightened curse|cursed ground|inspiration)$'
    },
    {
      id: 'time-of-need',
      name: 'Time of Need',
      typeKey: 'wb_type_buff',
      sets: ['set1', 'set3'],
      spirit: 30,
      supports: ['Fast Forward II', 'Vitality II', 'Clarity I'],
      regex: '^(fast forward ii|vitality ii|clarity i)$'
    },
    {
      id: 'eviscerate',
      name: 'Eviscerate',
      typeKey: 'wb_type_active',
      sets: ['set3'],
      spirit: 0,
      supports: ['Brutality III', 'Heft II', 'Deep Cuts II'],
      regex: '^(brutality iii|heft ii|deep cuts ii)$'
    },
    {
      id: 'blink',
      name: 'Blink',
      typeKey: 'wb_type_buff',
      sets: ['off'],
      spirit: 60,
      supports: ['Ingenuity', 'Second Wind II'],
      regex: '^(ingenuity|second wind ii)$'
    }
  ];

  const WHATIF_BASE = {
    fire: -50,
    cold: -35,
    light: -40,
    chaos: 0,
    str: 92,
    dex: 68,
    int: 74,
    spirit: 60
  };

  const WHATIF_GEAR = [
    {
      id: 'oros',
      name: "Oro's Sacrifice",
      slot: 'Two Hand Sword',
      fire: 45,
      cold: 0,
      light: 0,
      chaos: 0,
      str: 32,
      dex: 0,
      int: 0,
      spirit: 0
    },
    {
      id: 'hollow-mask',
      name: 'The Hollow Mask',
      slot: 'Helmet',
      fire: 0,
      cold: 30,
      light: 0,
      chaos: 17,
      str: 0,
      dex: 24,
      int: 18,
      spirit: 25
    },
    {
      id: 'blueflame',
      name: 'Blueflame Bracers',
      slot: 'Gloves',
      fire: 28,
      cold: 32,
      light: 20,
      chaos: 0,
      str: 0,
      dex: 0,
      int: 26,
      spirit: 0
    },
    {
      id: 'armageddon-heart',
      name: 'Armageddon Heart',
      slot: 'Body Armour',
      fire: 35,
      cold: 0,
      light: 38,
      chaos: 19,
      str: 40,
      dex: 0,
      int: 0,
      spirit: 45
    },
    {
      id: 'ruby-ring',
      name: 'Ruby Ring',
      slot: 'Ring',
      fire: 34,
      cold: 22,
      light: 26,
      chaos: 0,
      str: 0,
      dex: 16,
      int: 0,
      spirit: 0
    },
    {
      id: 'storm-greaves',
      name: 'Storm Greaves',
      slot: 'Boots',
      fire: 0,
      cold: 28,
      light: 36,
      chaos: 14,
      str: 18,
      dex: 22,
      int: 0,
      spirit: 0
    }
  ];

  const ANOINT_BOTTLES = [
    { index: '01', name: 'Liquid Paranoia', color: '#c084fc' },
    { index: '02', name: 'Diluted Liquid Greed', color: '#d89b44' },
    { index: '03', name: 'Concentrated Liquid Fear', color: '#f87171' }
  ];

  const AGGREGATED_RUNES = [
    { name: 'Greater Iron Rune', qty: 3 },
    { name: 'Soul Core of Azcapa', qty: 2 },
    { name: 'Storm Rune', qty: 2 },
    { name: 'Glacial Rune', qty: 1 }
  ];

  const SHOP_KEYS = [
    'wb_shop_item_1',
    'wb_shop_item_2',
    'wb_shop_item_3',
    'wb_shop_item_4',
    'wb_shop_item_5'
  ];

  const BROWSERS = {
    chrome: { label: 'Chrome', url: 'chrome://extensions', engine: 'chromium' },
    brave: { label: 'Brave', url: 'brave://extensions', engine: 'chromium' },
    edge: { label: 'Edge', url: 'edge://extensions', engine: 'chromium' },
    opera: { label: 'Opera GX', url: 'opera://extensions', engine: 'chromium' },
    firefox: { label: 'Firefox', url: 'about:debugging#/runtime/this-firefox', engine: 'firefox' }
  };

  /* ========================================================================
     Application State
     ======================================================================== */

  const state = {
    lang: 'en',
    activeWbTab: 'sets',
    setFilter: 'all',
    equipped: new Set(WHATIF_GEAR.map(function (g) { return g.id; })),
    shopDone: new Set(['wb_shop_item_1']),
    browser: 'chrome',
    installStep: 2,
    toastTimer: null,
    releaseVersion: CONFIG.DEFAULT_VERSION
  };

  /* ========================================================================
     Translation & Language Utilities
     ======================================================================== */

  function t(key) {
    const pack = DICT[state.lang] || DICT.en || {};
    if (Object.prototype.hasOwnProperty.call(pack, key)) {
      return pack[key];
    }
    return (DICT.en && DICT.en[key]) || key;
  }

  function detectInitialLanguage() {
    try {
      const saved = localStorage.getItem(CONFIG.STORAGE_LANG_KEY);
      if (saved && DICT[saved]) {
        return saved;
      }
    } catch (_) {
      /* Ignore storage restrictions */
    }

    const raw = (navigator.language || 'en').toLowerCase();
    if (raw.startsWith('zh')) {
      if (raw.includes('tw') || raw.includes('hk') || raw.includes('mo') || raw.includes('hant')) {
        return 'zh-TW';
      }
      return 'zh-CN';
    }
    if (raw.startsWith('pt')) {
      return 'pt-BR';
    }
    const base = raw.split('-')[0];
    if (DICT[base]) {
      return base;
    }
    return 'en';
  }

  function setLanguage(code, persist) {
    if (!DICT[code]) {
      return;
    }
    state.lang = code;
    document.documentElement.lang = code;

    if (persist) {
      try {
        localStorage.setItem(CONFIG.STORAGE_LANG_KEY, code);
      } catch (_) {
        /* Ignore storage restrictions */
      }
    }

    document.title = t('meta_title');
    const metaDesc = document.querySelector('meta[name="description"]');
    if (metaDesc) {
      metaDesc.setAttribute('content', t('meta_desc'));
    }

    document.querySelectorAll('[data-i18n]').forEach(function (el) {
      const key = el.getAttribute('data-i18n');
      el.textContent = t(key);
    });

    document.querySelectorAll('[data-i18n-aria]').forEach(function (el) {
      const key = el.getAttribute('data-i18n-aria');
      el.setAttribute('aria-label', t(key));
    });

    updateLanguageDropdownUI();
    renderWeaponSets();
    renderWhatIf();
    renderAnointPanel();
    renderInstallGuide();
  }

  /* ========================================================================
     Custom 12-Language Dropdown Menu (No native select)
     ======================================================================== */

  const langDropdown = document.getElementById('langDropdown');
  const langTrigger = document.getElementById('langTrigger');
  const langTriggerLabel = document.getElementById('langTriggerLabel');
  const langPopover = document.getElementById('langPopover');
  const langListbox = document.getElementById('langListbox');

  function buildLanguageList() {
    langListbox.innerHTML = '';
    LANGUAGES.forEach(function (item) {
      const li = document.createElement('li');
      li.setAttribute('role', 'presentation');

      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'lang-option';
      btn.setAttribute('role', 'option');
      btn.setAttribute('data-lang-code', item.code);
      btn.setAttribute('aria-selected', item.code === state.lang ? 'true' : 'false');
      btn.textContent = item.label;

      btn.addEventListener('click', function () {
        setLanguage(item.code, true);
        closeLanguageMenu(true);
      });

      li.appendChild(btn);
      langListbox.appendChild(li);
    });
  }

  function updateLanguageDropdownUI() {
    const active = LANGUAGES.find(function (l) { return l.code === state.lang; }) || LANGUAGES[0];
    if (active && langTriggerLabel) {
      langTriggerLabel.textContent = active.label;
    }
    langListbox.querySelectorAll('.lang-option').forEach(function (btn) {
      const selected = btn.getAttribute('data-lang-code') === state.lang;
      btn.setAttribute('aria-selected', selected ? 'true' : 'false');
    });
  }

  function isLanguageMenuOpen() {
    return langPopover.classList.contains('is-open');
  }

  function openLanguageMenu(focusActive) {
    langPopover.classList.add('is-open');
    langTrigger.setAttribute('aria-expanded', 'true');
    if (focusActive) {
      const activeBtn = langListbox.querySelector('.lang-option[aria-selected="true"]') || langListbox.querySelector('.lang-option');
      if (activeBtn) {
        activeBtn.focus();
      }
    }
  }

  function closeLanguageMenu(returnFocus) {
    if (!isLanguageMenuOpen()) {
      return;
    }
    langPopover.classList.remove('is-open');
    langTrigger.setAttribute('aria-expanded', 'false');
    if (returnFocus) {
      langTrigger.focus();
    }
  }

  function initLanguageDropdown() {
    buildLanguageList();

    langTrigger.addEventListener('click', function (ev) {
      ev.stopPropagation();
      if (isLanguageMenuOpen()) {
        closeLanguageMenu(false);
      } else {
        openLanguageMenu(true);
      }
    });

    langTrigger.addEventListener('keydown', function (ev) {
      if (ev.key === 'ArrowDown' || ev.key === 'ArrowUp') {
        ev.preventDefault();
        openLanguageMenu(true);
      }
    });

    langListbox.addEventListener('keydown', function (ev) {
      const options = Array.from(langListbox.querySelectorAll('.lang-option'));
      const currentIdx = options.indexOf(document.activeElement);

      if (ev.key === 'Escape') {
        ev.preventDefault();
        closeLanguageMenu(true);
      } else if (ev.key === 'ArrowDown') {
        ev.preventDefault();
        const next = options[(currentIdx + 1) % options.length];
        if (next) next.focus();
      } else if (ev.key === 'ArrowUp') {
        ev.preventDefault();
        const prev = options[(currentIdx - 1 + options.length) % options.length];
        if (prev) prev.focus();
      } else if (ev.key === 'Home') {
        ev.preventDefault();
        if (options[0]) options[0].focus();
      } else if (ev.key === 'End') {
        ev.preventDefault();
        if (options[options.length - 1]) options[options.length - 1].focus();
      } else if (ev.key === 'Tab') {
        closeLanguageMenu(false);
      }
    });

    document.addEventListener('click', function (ev) {
      if (isLanguageMenuOpen() && !langDropdown.contains(ev.target)) {
        closeLanguageMenu(false);
      }
    });
  }

  /* ========================================================================
     Clipboard & Toast Notification
     ======================================================================== */

  const toastEl = document.getElementById('toast');
  const toastTitleEl = document.getElementById('toastTitle');
  const toastCodeEl = document.getElementById('toastCode');

  function showToast(title, detail) {
    toastTitleEl.textContent = title;
    toastCodeEl.textContent = detail || '';
    toastEl.classList.add('is-visible');
    if (state.toastTimer) {
      clearTimeout(state.toastTimer);
    }
    state.toastTimer = setTimeout(function () {
      toastEl.classList.remove('is-visible');
    }, 2800);
  }

  function copyText(text, toastHeading) {
    function done() {
      showToast(toastHeading, text);
    }

    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(done).catch(function () {
        fallbackCopy(text);
        done();
      });
    } else {
      fallbackCopy(text);
      done();
    }
  }

  function fallbackCopy(text) {
    const area = document.createElement('textarea');
    area.value = text;
    area.setAttribute('readonly', '');
    area.style.position = 'fixed';
    area.style.left = '-9999px';
    document.body.appendChild(area);
    area.select();
    try {
      document.execCommand('copy');
    } catch (_) {
      /* Ignore copy restriction */
    }
    document.body.removeChild(area);
  }

  /* ========================================================================
     Workbench Tabs Controller
     ======================================================================== */

  function initWorkbenchTabs() {
    const tabs = document.querySelectorAll('[data-wb-tab]');
    const panels = {
      sets: document.getElementById('panel-sets'),
      whatif: document.getElementById('panel-whatif'),
      anoint: document.getElementById('panel-anoint')
    };

    tabs.forEach(function (tab) {
      tab.addEventListener('click', function () {
        const target = tab.getAttribute('data-wb-tab');
        state.activeWbTab = target;
        tabs.forEach(function (btn) {
          btn.setAttribute('aria-selected', btn === tab ? 'true' : 'false');
        });
        Object.keys(panels).forEach(function (key) {
          if (panels[key]) {
            panels[key].hidden = key !== target;
          }
        });
      });
    });
  }

  /* ========================================================================
     Workbench Tab 1: Weapon Sets & Stash Regex
     ======================================================================== */

  const setFilterPillsEl = document.getElementById('setFilterPills');
  const spiritStripEl = document.getElementById('spiritStrip');
  const skillsGridEl = document.getElementById('skillsGrid');
  const copyAllRegexBtn = document.getElementById('copyAllRegexBtn');

  function getFilteredSkills() {
    if (state.setFilter === 'all') {
      return DEMO_SKILLS;
    }
    return DEMO_SKILLS.filter(function (s) {
      return s.sets.indexOf(state.setFilter) !== -1;
    });
  }

  function computeSpiritForSet(setKey) {
    return DEMO_SKILLS.reduce(function (sum, skill) {
      return skill.sets.indexOf(setKey) !== -1 ? sum + skill.spirit : sum;
    }, 0);
  }

  function renderWeaponSets() {
    const filters = [
      { key: 'all', label: t('wb_filter_all'), dot: '' },
      { key: 'set1', label: t('wb_filter_set1'), dot: 'pill-dot-set1' },
      { key: 'set2', label: t('wb_filter_set2'), dot: 'pill-dot-set2' },
      { key: 'set3', label: t('wb_filter_set3'), dot: 'pill-dot-set3' },
      { key: 'off', label: t('wb_filter_off'), dot: 'pill-dot-off' }
    ];

    setFilterPillsEl.innerHTML = '';
    filters.forEach(function (f) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'pill-btn' + (state.setFilter === f.key ? ' is-active' : '');
      if (f.dot) {
        const dot = document.createElement('span');
        dot.className = 'pill-dot ' + f.dot;
        btn.appendChild(dot);
      }
      const txt = document.createElement('span');
      txt.textContent = f.label;
      btn.appendChild(txt);
      btn.addEventListener('click', function () {
        state.setFilter = f.key;
        renderWeaponSets();
      });
      setFilterPillsEl.appendChild(btn);
    });

    const setsMeta = [
      { key: 'set1', label: t('wb_filter_set1'), color: '#f87171' },
      { key: 'set2', label: t('wb_filter_set2'), color: '#4ade80' },
      { key: 'set3', label: t('wb_filter_set3'), color: '#60a5fa' }
    ];

    spiritStripEl.innerHTML = '';
    const labelSpan = document.createElement('span');
    labelSpan.className = 'spirit-strip-label';
    labelSpan.textContent = t('wb_spirit_label');
    spiritStripEl.appendChild(labelSpan);

    setsMeta.forEach(function (sm) {
      const used = computeSpiritForSet(sm.key);
      const pct = Math.min(100, Math.round((used / SPIRIT_CAPACITY) * 100));
      const meter = document.createElement('div');
      meter.className = 'spirit-meter' + (state.setFilter === sm.key ? ' is-focus' : '');
      meter.innerHTML =
        '<div class="spirit-meter-top">' +
        '<span style="color:' + sm.color + ';font-weight:600;">' + sm.label + '</span>' +
        '<span>' + used + ' / ' + SPIRIT_CAPACITY + ' ' + escapeHtml(t('wb_spirit_unit')) + '</span>' +
        '</div>' +
        '<div class="spirit-bar-track"><div class="spirit-bar-fill" style="width:' + pct + '%;background-color:' + sm.color + ';"></div></div>';
      spiritStripEl.appendChild(meter);
    });

    const visibleSkills = getFilteredSkills();
    skillsGridEl.innerHTML = '';

    visibleSkills.forEach(function (skill) {
      const card = document.createElement('article');
      card.className = 'skill-card';

      const badgesHtml = skill.sets.map(function (st) {
        const labelMap = {
          set1: t('wb_filter_set1'),
          set2: t('wb_filter_set2'),
          set3: t('wb_filter_set3'),
          off: t('wb_filter_off')
        };
        return '<span class="set-tag set-tag-' + st + '">' + escapeHtml(labelMap[st] || st) + '</span>';
      }).join('');

      const spiritPart = skill.spirit > 0
        ? '<span>·</span><span style="color:#e8b261;">' + skill.spirit + ' ' + escapeHtml(t('wb_spirit_unit')) + '</span>'
        : '';

      const supportsHtml = skill.supports.map(function (sup) {
        return '<span class="support-chip">' + escapeHtml(sup) + '</span>';
      }).join('');

      card.innerHTML =
        '<div>' +
          '<div class="skill-head">' +
            '<div>' +
              '<h3 class="skill-name">' + escapeHtml(skill.name) + '</h3>' +
              '<div class="skill-meta"><span>' + escapeHtml(t(skill.typeKey)) + '</span>' + spiritPart + '</div>' +
            '</div>' +
            '<div class="set-badges">' + badgesHtml + '</div>' +
          '</div>' +
          '<div class="support-list" style="margin-top:12px;">' + supportsHtml + '</div>' +
        '</div>' +
        '<div class="skill-foot">' +
          '<code class="regex-preview" title="' + escapeHtml(skill.regex) + '">' + escapeHtml(skill.regex) + '</code>' +
          '<button type="button" class="btn-copy-regex" data-copy-regex="' + escapeHtml(skill.regex) + '">' +
            '<svg class="icon-sm" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
              '<rect width="14" height="14" x="8" y="8" rx="2" ry="2"></rect>' +
              '<path d="M4 16c-1.1 0-2-.9-2-2V4c0-1.1.9-2 2-2h10c1.1 0 2 .9 2 2"></path>' +
            '</svg>' +
            '<span>' + escapeHtml(t('wb_copy_regex')) + '</span>' +
          '</button>' +
        '</div>';

      const copyBtn = card.querySelector('[data-copy-regex]');
      copyBtn.addEventListener('click', function () {
        copyText(skill.regex, t('wb_toast_copied'));
        copyBtn.classList.add('is-copied');
        const span = copyBtn.querySelector('span');
        if (span) span.textContent = t('wb_copied');
        setTimeout(function () {
          copyBtn.classList.remove('is-copied');
          if (span) span.textContent = t('wb_copy_regex');
        }, 1400);
      });

      skillsGridEl.appendChild(card);
    });
  }

  function initCopyAllRegex() {
    copyAllRegexBtn.addEventListener('click', function () {
      const visible = getFilteredSkills();
      const uniqueSupports = [];
      visible.forEach(function (sk) {
        sk.supports.forEach(function (sup) {
          const low = sup.toLowerCase();
          if (uniqueSupports.indexOf(low) === -1) {
            uniqueSupports.push(low);
          }
        });
      });
      const combined = '^(' + uniqueSupports.join('|') + ')$';
      copyText(combined, t('wb_toast_copied'));
    });
  }

  /* ========================================================================
     Workbench Tab 2: Stat & Resistance What-If Simulator
     ======================================================================== */

  const whatifKpiGridEl = document.getElementById('whatifKpiGrid');
  const whatifTableBodyEl = document.getElementById('whatifTableBody');
  const whatifCountEl = document.getElementById('whatifCount');
  const whatifResetBtn = document.getElementById('whatifResetBtn');

  function computeWhatIfTotals(useAll) {
    const totals = Object.assign({}, WHATIF_BASE);
    WHATIF_GEAR.forEach(function (item) {
      if (useAll || state.equipped.has(item.id)) {
        totals.fire += item.fire;
        totals.cold += item.cold;
        totals.light += item.light;
        totals.chaos += item.chaos;
        totals.str += item.str;
        totals.dex += item.dex;
        totals.int += item.int;
        totals.spirit += item.spirit;
      }
    });
    return totals;
  }

  function renderWhatIf() {
    const full = computeWhatIfTotals(true);
    const curr = computeWhatIfTotals(false);

    whatifCountEl.textContent = state.equipped.size + ' / ' + WHATIF_GEAR.length + ' ' + t('wb_whatif_equipped');

    const kpis = [
      { key: 'fire', label: t('wb_stat_fire'), unit: '%', color: '#f87171', cap: 75 },
      { key: 'cold', label: t('wb_stat_cold'), unit: '%', color: '#60a5fa', cap: 75 },
      { key: 'light', label: t('wb_stat_light'), unit: '%', color: '#facc15', cap: 75 },
      { key: 'chaos', label: t('wb_stat_chaos'), unit: '%', color: '#c084fc', cap: 0 },
      { key: 'str', label: t('wb_stat_str'), unit: '', color: '#f87171', cap: 0 },
      { key: 'dex', label: t('wb_stat_dex'), unit: '', color: '#4ade80', cap: 0 },
      { key: 'int', label: t('wb_stat_int'), unit: '', color: '#60a5fa', cap: 0 },
      { key: 'spirit', label: t('wb_stat_spirit'), unit: '', color: '#e8b261', cap: 0 }
    ];

    whatifKpiGridEl.innerHTML = '';
    kpis.forEach(function (k) {
      const val = curr[k.key];
      const delta = val - full[k.key];
      let statusClass = '';
      let statusLabel = '';

      if (k.cap > 0) {
        if (val < k.cap) {
          statusClass = 'is-low';
          statusLabel = t('wb_cap_low');
        } else if (val < k.cap + 5) {
          statusClass = 'is-warn';
          statusLabel = t('wb_cap_warn');
        } else {
          statusClass = 'is-ok';
          statusLabel = t('wb_cap_ok');
        }
      }

      const cell = document.createElement('div');
      cell.className = 'kpi-cell ' + statusClass;
      const deltaHtml = delta !== 0
        ? '<span class="kpi-delta">' + delta + k.unit + '</span>'
        : '';
      const statusHtml = statusLabel
        ? '<span class="kpi-status">' + escapeHtml(statusLabel) + '</span>'
        : '<span class="kpi-status">&nbsp;</span>';

      cell.innerHTML =
        '<span class="kpi-label" style="color:' + k.color + ';">' + escapeHtml(k.label) + '</span>' +
        '<div class="kpi-value-row">' +
          '<span class="kpi-val">' + val + k.unit + '</span>' +
          deltaHtml +
        '</div>' +
        statusHtml;

      whatifKpiGridEl.appendChild(cell);
    });

    whatifTableBodyEl.innerHTML = '';
    WHATIF_GEAR.forEach(function (item) {
      const checked = state.equipped.has(item.id);
      const tr = document.createElement('tr');
      tr.className = 'whatif-row' + (checked ? '' : ' is-unchecked');

      const resTags = [];
      if (item.fire) resTags.push('<span class="stat-tag stat-tag-fire">Fire +' + item.fire + '%</span>');
      if (item.cold) resTags.push('<span class="stat-tag stat-tag-cold">Cold +' + item.cold + '%</span>');
      if (item.light) resTags.push('<span class="stat-tag stat-tag-light">Light +' + item.light + '%</span>');
      if (item.chaos) resTags.push('<span class="stat-tag stat-tag-chaos">Chaos +' + item.chaos + '%</span>');

      const attrTags = [];
      if (item.str) attrTags.push('<span class="stat-tag">STR +' + item.str + '</span>');
      if (item.dex) attrTags.push('<span class="stat-tag">DEX +' + item.dex + '</span>');
      if (item.int) attrTags.push('<span class="stat-tag">INT +' + item.int + '</span>');
      if (item.spirit) attrTags.push('<span class="stat-tag stat-tag-spirit">Spirit +' + item.spirit + '</span>');

      tr.innerHTML =
        '<td>' +
          '<label class="whatif-check-label">' +
            '<input type="checkbox" class="whatif-checkbox" ' + (checked ? 'checked' : '') + ' data-gear-id="' + escapeHtml(item.id) + '">' +
            '<span>' + escapeHtml(item.name) + '</span>' +
          '</label>' +
        '</td>' +
        '<td><span class="slot-mono">' + escapeHtml(item.slot) + '</span></td>' +
        '<td><div class="stat-pill-row">' + resTags.join('') + '</div></td>' +
        '<td><div class="stat-pill-row">' + attrTags.join('') + '</div></td>';

      const cb = tr.querySelector('input[type="checkbox"]');
      cb.addEventListener('change', function () {
        if (cb.checked) {
          state.equipped.add(item.id);
        } else {
          state.equipped.delete(item.id);
        }
        renderWhatIf();
      });

      tr.addEventListener('click', function (ev) {
        if (ev.target.tagName === 'INPUT' || ev.target.tagName === 'LABEL' || ev.target.closest('label')) {
          return;
        }
        if (state.equipped.has(item.id)) {
          state.equipped.delete(item.id);
        } else {
          state.equipped.add(item.id);
        }
        renderWhatIf();
      });

      whatifTableBodyEl.appendChild(tr);
    });
  }

  function initWhatIfReset() {
    whatifResetBtn.addEventListener('click', function () {
      state.equipped = new Set(WHATIF_GEAR.map(function (g) { return g.id; }));
      renderWhatIf();
    });
  }

  /* ========================================================================
     Workbench Tab 3: Anoint, Runes & Interactive Shopping List
     ======================================================================== */

  const emotionRowEl = document.getElementById('emotionRow');
  const runeListEl = document.getElementById('runeList');
  const shopListEl = document.getElementById('shopList');
  const shopProgressTextEl = document.getElementById('shopProgressText');
  const shopProgressFillEl = document.getElementById('shopProgressFill');

  function renderAnointPanel() {
    emotionRowEl.innerHTML = ANOINT_BOTTLES.map(function (b) {
      return (
        '<div class="emotion-item">' +
          '<svg class="icon-lg" style="color:' + b.color + ';" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
            '<path d="M10 2v7.31"></path>' +
            '<path d="M14 9.3V1.99"></path>' +
            '<path d="M8.5 2h7"></path>' +
            '<path d="M14 9.3a6.5 6.5 0 1 1-4 0"></path>' +
            '<path d="M5.52 16h12.96"></path>' +
          '</svg>' +
          '<div>' +
            '<div class="emotion-index">' + b.index + '</div>' +
            '<div class="emotion-name">' + escapeHtml(b.name) + '</div>' +
          '</div>' +
        '</div>'
      );
    }).join('');

    runeListEl.innerHTML = AGGREGATED_RUNES.map(function (r) {
      return (
        '<div class="rune-chip">' +
          '<span class="rune-chip-name">' +
            '<svg class="icon-sm" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
              '<polygon points="12 2 22 12 12 22 2 12 12 2"></polygon>' +
            '</svg>' +
            '<span>' + escapeHtml(r.name) + '</span>' +
          '</span>' +
          '<span class="rune-qty">x' + r.qty + '</span>' +
        '</div>'
      );
    }).join('');

    const doneCount = state.shopDone.size;
    const pct = Math.round((doneCount / SHOP_KEYS.length) * 100);
    shopProgressTextEl.textContent = doneCount + ' / ' + SHOP_KEYS.length + ' ' + t('wb_shop_done');
    shopProgressFillEl.style.width = pct + '%';

    shopListEl.innerHTML = '';
    SHOP_KEYS.forEach(function (key) {
      const done = state.shopDone.has(key);
      const li = document.createElement('li');
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'shop-btn' + (done ? ' is-done' : '');
      btn.setAttribute('aria-pressed', done ? 'true' : 'false');
      btn.innerHTML =
        '<span class="shop-box" aria-hidden="true">' +
          (done
            ? '<svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><polyline points="20 6 9 17 4 12"></polyline></svg>'
            : '') +
        '</span>' +
        '<span>' + escapeHtml(t(key)) + '</span>';

      btn.addEventListener('click', function () {
        if (state.shopDone.has(key)) {
          state.shopDone.delete(key);
        } else {
          state.shopDone.add(key);
        }
        renderAnointPanel();
      });

      li.appendChild(btn);
      shopListEl.appendChild(li);
    });
  }

  /* ========================================================================
     Visual Step-by-Step Installation Guide + Annotated SVG Browser Diagram
     ======================================================================== */

  const browserTabsEl = document.getElementById('browserTabs');
  const installUrlCodeEl = document.getElementById('installUrlCode');
  const copyInstallUrlBtn = document.getElementById('copyInstallUrlBtn');
  const installStepsListEl = document.getElementById('installStepsList');
  const installDiagramWrapEl = document.getElementById('installDiagramWrap');

  function getBrowserSteps(browserKey) {
    const info = BROWSERS[browserKey] || BROWSERS.chrome;
    if (info.engine === 'firefox') {
      return [
        { title: t('inst_ff_s1_t'), desc: t('inst_ff_s1_d') },
        { title: t('inst_ff_s2_t'), desc: t('inst_ff_s2_d') },
        { title: t('inst_ff_s3_t'), desc: t('inst_ff_s3_d') },
        { title: t('inst_ff_s4_t'), desc: t('inst_ff_s4_d') }
      ];
    }
    return [
      { title: t('inst_chromium_s1_t'), desc: t('inst_chromium_s1_d') },
      { title: t('inst_chromium_s2_t'), desc: t('inst_chromium_s2_d') },
      { title: t('inst_chromium_s3_t'), desc: t('inst_chromium_s3_d') },
      { title: t('inst_chromium_s4_t'), desc: t('inst_chromium_s4_d') }
    ];
  }

  function buildBrowserDiagramSvg(browserKey, activeStep) {
    const info = BROWSERS[browserKey] || BROWSERS.chrome;
    const isFf = info.engine === 'firefox';
    const hlUrl = activeStep === 1;
    const hlDev = activeStep === 2;
    const hlLoad = activeStep === 3;
    const hlZip = activeStep === 0;

    const urlStroke = hlUrl ? '#d89b44' : '#38322a';
    const devStroke = hlDev ? '#d89b44' : '#38322a';
    const loadStroke = hlLoad ? '#d89b44' : '#38322a';
    const zipStroke = hlZip ? '#d89b44' : '#26221d';

    const devFill = (hlDev || hlLoad) ? '#d89b44' : '#38322a';
    const devKnobX = (hlDev || hlLoad) ? 470 : 454;

    if (isFf) {
      return (
        '<svg class="install-diagram-svg" viewBox="0 0 540 340" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Firefox installation diagram">' +
          '<rect x="1" y="1" width="538" height="338" rx="10" fill="#0d0c0b" stroke="#26221d" stroke-width="1.5"/>' +
          '<rect x="1" y="1" width="538" height="44" rx="10" fill="#141210"/>' +
          '<line x1="1" y1="45" x2="539" y2="45" stroke="#26221d"/>' +
          '<circle cx="22" cy="23" r="4.5" fill="#38322a"/>' +
          '<circle cx="38" cy="23" r="4.5" fill="#38322a"/>' +
          '<circle cx="54" cy="23" r="4.5" fill="#38322a"/>' +
          '<rect x="76" y="11" width="380" height="24" rx="5" fill="#0b0a09" stroke="' + urlStroke + '" stroke-width="' + (hlUrl ? '2' : '1') + '"/>' +
          '<text x="90" y="27" fill="' + (hlUrl ? '#e8b261' : '#a8a095') + '" font-family="Geist Mono, monospace" font-size="11.5">' + escapeHtml(info.url) + '</text>' +
          '<rect x="24" y="64" width="492" height="62" rx="7" fill="#121110" stroke="' + devStroke + '" stroke-width="' + (hlDev ? '1.8' : '1') + '"/>' +
          '<text x="40" y="88" fill="#f3efe8" font-family="Geist, sans-serif" font-size="12.5" font-weight="600">Temporary Extensions</text>' +
          '<rect x="40" y="96" width="212" height="22" rx="4" fill="' + (hlDev ? '#22190c' : '#181614') + '" stroke="' + devStroke + '"/>' +
          '<text x="52" y="111" fill="' + (hlDev ? '#e8b261' : '#f3efe8') + '" font-family="Geist Mono, monospace" font-size="10.5">' + escapeHtml(t('inst_diag_ff_load')) + '</text>' +
          '<rect x="24" y="144" width="492" height="100" rx="7" fill="#121110" stroke="' + (hlLoad ? '#d89b44' : zipStroke) + '" stroke-width="' + ((hlLoad || hlZip) ? '1.8' : '1') + '"/>' +
          '<text x="40" y="168" fill="#a8a095" font-family="Geist Mono, monospace" font-size="11">' + escapeHtml(t('inst_diag_ff_file')) + '</text>' +
          '<rect x="40" y="182" width="160" height="44" rx="5" fill="#0b0a09" stroke="#26221d"/>' +
          '<text x="54" y="201" fill="#a8a095" font-family="Geist Mono, monospace" font-size="10.5">NinjaLens/</text>' +
          '<text x="54" y="216" fill="#756e64" font-family="Geist Mono, monospace" font-size="10">extension/</text>' +
          '<path d="M208 204 L236 204" stroke="#d89b44" stroke-width="1.5"/>' +
          '<rect x="244" y="182" width="252" height="44" rx="5" fill="' + (hlLoad ? '#22190c' : '#0b0a09') + '" stroke="' + loadStroke + '"/>' +
          '<text x="258" y="201" fill="#f3efe8" font-family="Geist Mono, monospace" font-size="11" font-weight="600">manifest.json</text>' +
          '<text x="258" y="216" fill="#d89b44" font-family="Geist Mono, monospace" font-size="10">Manifest V3 · ' + escapeHtml(state.releaseVersion) + '</text>' +
          '<rect x="24" y="262" width="492" height="54" rx="7" fill="#121110" stroke="#26221d"/>' +
          '<circle cx="46" cy="289" r="5" fill="#4ade80"/>' +
          '<text x="62" y="293" fill="#f3efe8" font-family="Geist, sans-serif" font-size="12" font-weight="600">' + escapeHtml(t('inst_diag_ready')) + '</text>' +
        '</svg>'
      );
    }

    return (
      '<svg class="install-diagram-svg" viewBox="0 0 540 340" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Chromium installation diagram">' +
        '<rect x="1" y="1" width="538" height="338" rx="10" fill="#0d0c0b" stroke="#26221d" stroke-width="1.5"/>' +
        '<rect x="1" y="1" width="538" height="44" rx="10" fill="#141210"/>' +
        '<line x1="1" y1="45" x2="539" y2="45" stroke="#26221d"/>' +
        '<circle cx="22" cy="23" r="4.5" fill="#38322a"/>' +
        '<circle cx="38" cy="23" r="4.5" fill="#38322a"/>' +
        '<circle cx="54" cy="23" r="4.5" fill="#38322a"/>' +
        '<rect x="76" y="11" width="320" height="24" rx="5" fill="#0b0a09" stroke="' + urlStroke + '" stroke-width="' + (hlUrl ? '2' : '1') + '"/>' +
        '<text x="90" y="27" fill="' + (hlUrl ? '#e8b261' : '#a8a095') + '" font-family="Geist Mono, monospace" font-size="11.5">' + escapeHtml(info.url) + '</text>' +
        '<rect x="410" y="11" width="108" height="24" rx="5" fill="#121110" stroke="#26221d"/>' +
        '<text x="424" y="27" fill="#a8a095" font-family="Geist Mono, monospace" font-size="10.5">' + escapeHtml(info.label) + '</text>' +

        '<rect x="24" y="62" width="492" height="52" rx="7" fill="#121110" stroke="' + (hlDev ? '#d89b44' : '#26221d') + '" stroke-width="' + (hlDev ? '1.8' : '1') + '"/>' +
        '<rect x="38" y="75" width="154" height="26" rx="5" fill="' + (hlLoad ? '#22190c' : '#181614') + '" stroke="' + loadStroke + '" stroke-width="' + (hlLoad ? '1.8' : '1') + '"/>' +
        '<text x="50" y="92" fill="' + (hlLoad ? '#e8b261' : '#f3efe8') + '" font-family="Geist Mono, monospace" font-size="10.5">' + escapeHtml(t('inst_diag_load')) + '</text>' +

        '<text x="330" y="92" fill="' + (hlDev ? '#e8b261' : '#a8a095') + '" font-family="Geist, sans-serif" font-size="11.5" font-weight="600">' + escapeHtml(t('inst_diag_dev')) + '</text>' +
        '<rect x="444" y="78" width="36" height="20" rx="10" fill="' + devFill + '" stroke="' + devStroke + '"/>' +
        '<circle cx="' + devKnobX + '" cy="88" r="7" fill="#0b0a09"/>' +

        '<rect x="24" y="132" width="492" height="112" rx="7" fill="#121110" stroke="' + (hlLoad ? '#d89b44' : zipStroke) + '" stroke-width="' + ((hlLoad || hlZip) ? '1.8' : '1') + '"/>' +
        '<text x="40" y="156" fill="#a8a095" font-family="Geist Mono, monospace" font-size="11">' + escapeHtml(t('inst_diag_folder')) + '</text>' +
        '<rect x="40" y="170" width="194" height="56" rx="5" fill="#0b0a09" stroke="' + zipStroke + '"/>' +
        '<text x="54" y="191" fill="#f3efe8" font-family="Geist Mono, monospace" font-size="10.5">Documents / NinjaLens</text>' +
        '<text x="54" y="210" fill="#756e64" font-family="Geist Mono, monospace" font-size="10">ninjalens-poe2.zip</text>' +
        '<path d="M242 198 L272 198" stroke="#d89b44" stroke-width="1.5"/>' +
        '<rect x="280" y="170" width="218" height="56" rx="5" fill="' + (hlLoad ? '#22190c' : '#0b0a09') + '" stroke="' + loadStroke + '"/>' +
        '<text x="294" y="191" fill="#e8b261" font-family="Geist Mono, monospace" font-size="11" font-weight="600">extension/</text>' +
        '<text x="294" y="210" fill="#a8a095" font-family="Geist Mono, monospace" font-size="10">manifest.json · content.js</text>' +

        '<rect x="24" y="262" width="492" height="54" rx="7" fill="#121110" stroke="#26221d"/>' +
        '<circle cx="46" cy="289" r="5" fill="#4ade80"/>' +
        '<text x="62" y="293" fill="#f3efe8" font-family="Geist, sans-serif" font-size="12" font-weight="600">' + escapeHtml(t('inst_diag_ready')) + '</text>' +
      '</svg>'
    );
  }

  function renderInstallGuide() {
    const info = BROWSERS[state.browser] || BROWSERS.chrome;
    installUrlCodeEl.textContent = info.url;

    browserTabsEl.querySelectorAll('[data-browser]').forEach(function (btn) {
      btn.setAttribute('aria-selected', btn.getAttribute('data-browser') === state.browser ? 'true' : 'false');
    });

    const steps = getBrowserSteps(state.browser);
    installStepsListEl.innerHTML = '';

    steps.forEach(function (step, idx) {
      const li = document.createElement('li');
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'install-step-btn' + (state.installStep === idx ? ' is-active' : '');
      btn.innerHTML =
        '<span class="step-badge">' + (idx + 1) + '</span>' +
        '<span>' +
          '<span class="step-title">' + escapeHtml(step.title) + '</span>' +
          '<span class="step-desc">' + escapeHtml(step.desc) + '</span>' +
        '</span>';

      btn.addEventListener('click', function () {
        state.installStep = idx;
        renderInstallGuide();
      });

      li.appendChild(btn);
      installStepsListEl.appendChild(li);
    });

    installDiagramWrapEl.innerHTML = buildBrowserDiagramSvg(state.browser, state.installStep);
  }

  function initInstallGuide() {
    browserTabsEl.querySelectorAll('[data-browser]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        state.browser = btn.getAttribute('data-browser');
        state.installStep = 2;
        renderInstallGuide();
      });
    });

    copyInstallUrlBtn.addEventListener('click', function () {
      const info = BROWSERS[state.browser] || BROWSERS.chrome;
      copyText(info.url, t('inst_url_copied'));
    });

    const ffBtn = document.getElementById('downloadFirefoxBtn');
    const crBtn = document.getElementById('downloadChromiumBtn');
    if (ffBtn) {
      ffBtn.addEventListener('click', function () {
        if (ffBtn.getAttribute('href') === '#install') {
          state.browser = 'firefox';
          state.installStep = 0;
          renderInstallGuide();
        }
      });
    }
    if (crBtn) {
      crBtn.addEventListener('click', function () {
        if (crBtn.getAttribute('href') === '#install') {
          state.browser = 'chrome';
          state.installStep = 0;
          renderInstallGuide();
        }
      });
    }
  }

  /* ========================================================================
     Accordion FAQ
     ======================================================================== */

  function initFaqAccordion() {
    const triggers = document.querySelectorAll('.faq-trigger');
    triggers.forEach(function (trigger) {
      trigger.addEventListener('click', function () {
        const expanded = trigger.getAttribute('aria-expanded') === 'true';
        const panelId = trigger.getAttribute('aria-controls');
        const panel = document.getElementById(panelId);

        trigger.setAttribute('aria-expanded', expanded ? 'false' : 'true');
        if (panel) {
          panel.hidden = expanded;
        }
      });
    });
  }

  /* ========================================================================
     Optional Live GitHub Release Lookup (Graceful fallback, zero 404s)
     ======================================================================== */

  function hydrateReleaseVersion() {
    const versionEls = document.querySelectorAll('[data-release-version]');
    versionEls.forEach(function (el) {
      el.textContent = state.releaseVersion;
    });

    if (!CONFIG.GITHUB_REPO) {
      return;
    }

    fetch('https://api.github.com/repos/' + CONFIG.GITHUB_REPO + '/releases/latest', {
      headers: { Accept: 'application/vnd.github+json' }
    })
      .then(function (res) {
        if (!res.ok) {
          throw new Error('Release lookup unavailable');
        }
        return res.json();
      })
      .then(function (data) {
        if (data && data.tag_name) {
          state.releaseVersion = data.tag_name;
          document.querySelectorAll('[data-release-version]').forEach(function (el) {
            el.textContent = state.releaseVersion;
          });
          renderInstallGuide();
        }

        const assets = Array.isArray(data && data.assets) ? data.assets : [];
        const chromiumAsset = assets.find(function (a) {
          return /chrom|chromium/i.test(a.name || '') && /\.zip$/i.test(a.name || '');
        }) || assets.find(function (a) {
          return /\.zip$/i.test(a.name || '');
        });
        const firefoxAsset = assets.find(function (a) {
          return /firefox|gecko/i.test(a.name || '') && /\.(zip|xpi)$/i.test(a.name || '');
        });

        const crBtn = document.getElementById('downloadChromiumBtn');
        const ffBtn = document.getElementById('downloadFirefoxBtn');
        if (crBtn && chromiumAsset && chromiumAsset.browser_download_url) {
          crBtn.setAttribute('href', chromiumAsset.browser_download_url);
        }
        if (ffBtn && firefoxAsset && firefoxAsset.browser_download_url) {
          ffBtn.setAttribute('href', firefoxAsset.browser_download_url);
        }
      })
      .catch(function () {
        /* Silently keep safe defaults and #install fallback */
      });
  }

  /* ========================================================================
     Utilities & Bootstrap
     ======================================================================== */

  function escapeHtml(str) {
    return String(str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function bootstrap() {
    initLanguageDropdown();
    initWorkbenchTabs();
    initCopyAllRegex();
    initWhatIfReset();
    initInstallGuide();
    initFaqAccordion();

    const initialLang = detectInitialLanguage();
    setLanguage(initialLang, false);
    hydrateReleaseVersion();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', bootstrap);
  } else {
    bootstrap();
  }
})();
