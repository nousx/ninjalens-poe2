// Zero-dependency PoB 2 XML decoder, build parser, Trade2 URL builder & Stash Regex builder
(function () {
  "use strict";

  const LEAGUE_SLUG_MAP = {
    conquerorsofwraeclast: "Conquerors of Wraeclast",
    "conquerors-of-wraeclast": "Conquerors of Wraeclast",
    conquerorsofwraeclasthc: "HC Conquerors of Wraeclast",
    conquerorsofwraeclastssf: "SSF Conquerors of Wraeclast",
    conquerorsofwraeclasthcssf: "HC SSF Conquerors of Wraeclast",
    standard: "Standard",
    hardcore: "Hardcore",
  };

  function resolveLeagueSlug(rawSlug) {
    const slug = String(rawSlug || "").toLowerCase();
    if (!slug) return null;
    if (LEAGUE_SLUG_MAP[slug]) return LEAGUE_SLUG_MAP[slug];
    // Best-effort title case if future league slug
    return slug
      .split("-")
      .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
      .join(" ");
  }

  function inferLeagueFromUrl(urlStr) {
    try {
      const u = new URL(urlStr || location.href);
      const parts = u.pathname.split("/").filter(Boolean);
      // /poe2/builds/<leagueSlug>/... or /poe2/economy/<leagueSlug>/...
      const idx = parts.findIndex((p) => p === "builds" || p === "economy");
      if (idx >= 0 && parts[idx + 1]) {
        return resolveLeagueSlug(parts[idx + 1]);
      }
      // /poe2/profile/<account>/<leagueSlug>/character/<name>
      const profIdx = parts.indexOf("profile");
      if (
        profIdx >= 0 &&
        parts[profIdx + 2] &&
        parts[profIdx + 2].toLowerCase() !== "character" &&
        parts[profIdx + 3]?.toLowerCase() === "character"
      ) {
        return resolveLeagueSlug(parts[profIdx + 2]);
      }
    } catch {
      // fallback
    }
    return "Conquerors of Wraeclast";
  }

  async function decodePobCodeToXml(pobCode) {
    const clean = String(pobCode || "").trim();
    if (!clean || clean.length < 32) {
      throw new Error("Invalid PoB code");
    }
    let b64 = clean.replace(/-/g, "+").replace(/_/g, "/");
    while (b64.length % 4 !== 0) b64 += "=";
    const raw = atob(b64);
    const bytes = new Uint8Array(raw.length);
    for (let i = 0; i < raw.length; i++) {
      bytes[i] = raw.charCodeAt(i);
    }
    const ds = new DecompressionStream("deflate");
    const writer = ds.writable.getWriter();
    writer.write(bytes);
    writer.close();
    const xmlText = await new Response(ds.readable).text();
    return xmlText;
  }

  function parseItemBlock(rawText, id) {
    const lines = String(rawText || "")
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(Boolean);
    if (!lines.length) return null;

    let rarity = "NORMAL";
    let startIdx = 0;
    if (lines[0].startsWith("Rarity:")) {
      rarity = lines[0].slice(7).trim().toUpperCase();
      startIdx = 1;
    }

    const headerLines = [];
    let metaIdx = startIdx;
    const META_PREFIXES = [
      "Unique ID:",
      "Item Level:",
      "Quality:",
      "Sockets:",
      "LevelReq:",
      "Implicits:",
      "Armour:",
      "Evasion:",
      "Energy Shield:",
      "Physical Damage:",
      "Elemental Damage:",
      "Critical Strike Chance:",
      "Attacks per Second:",
      "Block:",
      "Rune:",
      "Charm Slots:",
      "Radius:",
      "Limited to:",
      "Corrupted",
      "Mirrored",
      "Crafted:",
      "Prefix:",
      "Suffix:",
    ];

    while (metaIdx < lines.length && headerLines.length < 2) {
      const ln = lines[metaIdx];
      if (META_PREFIXES.some((p) => ln.startsWith(p))) break;
      headerLines.push(ln);
      metaIdx++;
    }

    const name = headerLines[0] || "";
    const baseType = headerLines.length >= 2 ? headerLines[1] : headerLines[0] || "";

    let itemLevel = null;
    let quality = 0;
    let corrupted = false;
    let implicitsRemaining = 0;
    const runes = [];
    const anoints = [];
    const mods = [];
    const modEntries = [];

    for (let i = metaIdx; i < lines.length; i++) {
      const ln = lines[i];
      if (ln.startsWith("Item Level:")) {
        itemLevel = parseInt(ln.slice(11).trim(), 10) || null;
      } else if (ln.startsWith("Quality:")) {
        quality = parseInt(ln.slice(8).trim(), 10) || 0;
      } else if (ln.startsWith("Implicits:")) {
        implicitsRemaining = parseInt(ln.slice(10).trim(), 10) || 0;
      } else if (ln === "Corrupted") {
        corrupted = true;
      } else if (ln.startsWith("Rune:")) {
        const rName = ln.slice(5).trim();
        if (rName) runes.push(rName);
      } else {
        const tagMatch = ln.match(/^((?:\{[^}]+\})+)/);
        const leadingTags = tagMatch ? tagMatch[1] : "";
        const anointMatch = ln.match(/^(?:\{[^}]+\})*Allocates\s+(.+)$/i);
        if (anointMatch) {
          anoints.push(anointMatch[1].trim());
          if (/\{enchant\}/i.test(leadingTags) && implicitsRemaining > 0) {
            implicitsRemaining--;
          }
        } else if (
          !META_PREFIXES.some((p) => ln.startsWith(p)) &&
          !ln.startsWith("Variant:") &&
          !ln.startsWith("Selected Variant:") &&
          !ln.startsWith("Has Alt Variant:") &&
          !ln.startsWith("League:")
        ) {
          const isRune = /\{rune\}/i.test(leadingTags);
          const cleanText = ln.replace(/^(?:\{[^}]+\})+/g, "").trim();
          const isImplicit = !isRune && implicitsRemaining > 0;
          if (isImplicit) implicitsRemaining--;
          if (cleanText) {
            mods.push(cleanText);
            modEntries.push({ text: cleanText, isRune, isImplicit });
          }
        }
      }
    }

    return {
      id: String(id || ""),
      rarity,
      name,
      baseType,
      itemLevel,
      quality,
      corrupted,
      runes,
      anoints,
      mods,
      modEntries,
    };
  }

  function parsePobXml(xmlText, meta = {}) {
    const doc = new DOMParser().parseFromString(xmlText, "text/xml");
    const parseErr = doc.querySelector("parsererror");
    if (parseErr) throw new Error("PoB XML parse failed");

    const buildEl = doc.querySelector("Build");
    const level = parseInt(buildEl?.getAttribute("level") || "0", 10) || 0;
    const className = buildEl?.getAttribute("className") || "";
    const ascendClassName = buildEl?.getAttribute("ascendClassName") || className;

    // Parse PlayerStat values from PoB XML (Spirit, Life, ES, Mana)
    const playerStats = {};
    for (const ps of Array.from(doc.querySelectorAll("Build > PlayerStat"))) {
      const k = ps.getAttribute("stat");
      const v = parseFloat(ps.getAttribute("value") || "");
      if (k && Number.isFinite(v)) playerStats[k] = v;
    }

    // Parse Skill Groups with Weapon Set I/II/III flags
    const skillSets = Array.from(doc.querySelectorAll("Skills > SkillSet"));
    const activeSkillSetId = doc.querySelector("Skills")?.getAttribute("activeSkillSet") || "1";
    const targetSkillSet =
      skillSets.find((s) => s.getAttribute("id") === activeSkillSetId) ||
      skillSets[0] ||
      doc.querySelector("Skills");

    const skillGroups = [];
    let usesSet3 = false;

    if (targetSkillSet) {
      const skEls = Array.from(targetSkillSet.querySelectorAll(":scope > Skill"));
      for (const sk of skEls) {
        const gems = Array.from(sk.querySelectorAll(":scope > Gem")).map((g) => ({
          name: (g.getAttribute("nameSpec") || "").trim(),
          level: parseInt(g.getAttribute("level") || "0", 10) || 0,
          quality: parseInt(g.getAttribute("quality") || "0", 10) || 0,
          enabled: g.getAttribute("enabled") !== "false",
          corrupted: g.getAttribute("corrupted") === "true",
          gemId: g.getAttribute("gemId") || "",
          skillId: g.getAttribute("skillId") || "",
        })).filter((g) => g.name);

        if (!gems.length) continue;

        const enabled = sk.getAttribute("enabled") !== "false";
        const set1 = sk.getAttribute("set1") !== "false";
        const set2 = sk.getAttribute("set2") !== "false";
        const set3Attr = sk.getAttribute("set3");
        const set3 = set3Attr === "true";
        if (set3Attr !== null) usesSet3 = true;

        const slot = sk.getAttribute("slot") || "";
        const source = sk.getAttribute("source") || "";

        const sgObj = {
          activeSkill: gems[0].name,
          gems,
          supports: gems.slice(1).map((g) => g.name),
          enabled,
          set1,
          set2,
          set3,
          hasSet3Attr: set3Attr !== null,
          slot,
          source,
        };
        sgObj.spiritCost = computeSkillGroupSpirit(sgObj);
        skillGroups.push(sgObj);
      }
    }

    // Parse Items & Active ItemSet
    const itemsById = {};
    for (const itEl of Array.from(doc.querySelectorAll("Items > Item"))) {
      const parsed = parseItemBlock(itEl.textContent, itEl.getAttribute("id"));
      if (parsed) itemsById[parsed.id] = parsed;
    }

    const itemsEl = doc.querySelector("Items");
    const activeItemSetId = itemsEl?.getAttribute("activeItemSet") || "1";
    const itemSets = Array.from(doc.querySelectorAll("Items > ItemSet"));
    const targetItemSet =
      itemSets.find((s) => s.getAttribute("id") === activeItemSetId) || itemSets[0];

    const equipped = [];
    const slotEls = targetItemSet
      ? Array.from(targetItemSet.querySelectorAll(":scope > Slot"))
      : Array.from(doc.querySelectorAll("Items > Slot"));

    const seenSlotItem = new Set();
    for (const sl of slotEls) {
      const slotName = (sl.getAttribute("name") || "").trim();
      const itemId = (sl.getAttribute("itemId") || "").trim();
      if (!slotName || !itemId || itemId === "0") continue;
      if (slotName.includes("Abyssal Socket")) continue;
      const item = itemsById[itemId];
      if (!item) continue;
      const key = `${slotName}::${itemId}`;
      if (seenSlotItem.has(key)) continue;
      seenSlotItem.add(key);
      equipped.push({ slot: slotName, ...item });
    }

    // Collect Jewels from Tree/Spec/Sockets too
    const treeEl = doc.querySelector("Tree");
    const activeSpecIdx = Math.max(0, (parseInt(treeEl?.getAttribute("activeSpec") || "1", 10) || 1) - 1);
    const specs = Array.from(doc.querySelectorAll("Tree > Spec"));
    const activeSpec = specs[activeSpecIdx] || specs[0];

    let mainTreeNodes = [];
    let ws1Nodes = [];
    let ws2Nodes = [];
    const treeJewels = [];

    if (activeSpec) {
      mainTreeNodes = (activeSpec.getAttribute("nodes") || "").split(",").filter(Boolean);
      ws1Nodes = (activeSpec.querySelector("WeaponSet1")?.getAttribute("nodes") || "").split(",").filter(Boolean);
      ws2Nodes = (activeSpec.querySelector("WeaponSet2")?.getAttribute("nodes") || "").split(",").filter(Boolean);

      for (const sock of Array.from(activeSpec.querySelectorAll("Sockets > Socket"))) {
        const jId = (sock.getAttribute("itemId") || "").trim();
        if (jId && jId !== "0" && itemsById[jId]) {
          treeJewels.push({ slot: `Jewel (${sock.getAttribute("nodeId") || ""})`, ...itemsById[jId] });
        }
      }
    }

    const allEquipped = [...equipped, ...treeJewels];

    // Aggregate Runes / Soul Cores / Anoints / Uniques / Spirit Sources / All Gem Names
    const runeCounts = {};
    const anoints = [];
    const uniques = [];
    const uniqueSeen = new Set();
    const spiritSources = [];
    let gearFlatSpirit = 0;
    let hasNoSpiritMod = false;

    for (const it of allEquipped) {
      for (const r of it.runes || []) {
        runeCounts[r] = (runeCounts[r] || 0) + 1;
      }
      for (const a of it.anoints || []) {
        if (!anoints.includes(a)) anoints.push(a);
      }
      if (it.rarity === "UNIQUE" && it.name) {
        const key = `${it.name}|${it.baseType}|${it.slot}`;
        if (!uniqueSeen.has(key)) {
          uniqueSeen.add(key);
          uniques.push({
            name: it.name,
            baseType: it.baseType,
            slot: it.slot,
            corrupted: it.corrupted,
          });
        }
      }

      // Track Spirit on primary equipped items (skip Weapon Swap / Set 3 so we don't double count)
      const isOffSet = /swap|set\s*3/i.test(it.slot || "");
      if (!isOffSet) {
        let itemSp = 0;
        for (const m of it.mods || []) {
          if (/you have no spirit/i.test(m)) hasNoSpiritMod = true;
          const mFlat = m.match(/^\+(\d+)\s+to\s+Spirit\b/i);
          if (mFlat) itemSp += parseInt(mFlat[1], 10) || 0;
          const mBase = m.match(/^Spirit:\s*(\d+)/i);
          if (mBase) itemSp += parseInt(mBase[1], 10) || 0;
        }
        if (itemSp > 0) {
          gearFlatSpirit += itemSp;
          spiritSources.push({ slot: it.slot, name: it.name || it.baseType, amount: itemSp });
        }
      }
    }

    // Compute Spirit summary from PoB PlayerStat + campaign base (100 in PoE 2 endgame)
    // Note: poe.ninja's headless PoB omits the +100 campaign quest Spirit (and floors 0 -> 1).
    const rawPobSpirit = typeof playerStats.Spirit === "number" ? playerStats.Spirit : null;
    const rawPobUnres = typeof playerStats.SpiritUnreserved === "number" ? playerStats.SpiritUnreserved : null;
    const pobReserved =
      rawPobSpirit !== null && rawPobUnres !== null
        ? Math.max(0, Math.round(rawPobSpirit - rawPobUnres))
        : null;
    const pobBonus =
      rawPobSpirit !== null
        ? rawPobSpirit <= 1 && gearFlatSpirit === 0
          ? 0
          : Math.round(rawPobSpirit)
        : gearFlatSpirit;
    const campaignBase = !hasNoSpiritMod && level >= 65 ? 100 : 0;
    const estTotalSpirit = hasNoSpiritMod ? 0 : campaignBase + pobBonus;
    // Sum per-set Spirit reservation directly from active Spirit skills
    const setSpirit = { s1: 0, s2: 0, s3: 0 };
    for (const sg of skillGroups) {
      if (!sg.enabled || !sg.spiritCost || sg.spiritCost.total <= 0) continue;
      if (sg.set1) setSpirit.s1 += sg.spiritCost.total;
      if (sg.set2) setSpirit.s2 += sg.spiritCost.total;
      if (sg.set3) setSpirit.s3 += sg.spiritCost.total;
    }

    const spiritInfo = {
      estTotal: estTotalSpirit,
      campaignBase,
      bonus: pobBonus,
      gearFlat: gearFlatSpirit,
      reserved: pobReserved,
      setReserved: setSpirit,
      noSpirit: hasNoSpiritMod,
      sources: spiritSources,
    };

    const allGemNames = [];
    const gemSeen = new Set();
    for (const sg of skillGroups) {
      for (const g of sg.gems) {
        if (!gemSeen.has(g.name)) {
          gemSeen.add(g.name);
          allGemNames.push(g.name);
        }
      }
    }

    // Check if any skill actually differentiates Set 3 (e.g. Master at Arms)
    const hasDistinctSet3 =
      ascendClassName.toLowerCase().includes("master at arms") ||
      allEquipped.some((i) => i.slot.includes("Set 3")) ||
      skillGroups.some((sg) => sg.hasSet3Attr && (sg.set3 !== sg.set1 || sg.set3 !== sg.set2));

    const statBreakdown = computeStatBreakdown(allEquipped, playerStats, spiritInfo, {
      ascendClassName,
    });

    return {
      character: meta.character || "",
      account: meta.account || "",
      league: meta.league || inferLeagueFromUrl(meta.url),
      url: meta.url || location.href,
      level,
      className,
      ascendancy: ascendClassName,
      skillGroups,
      usesSet3: hasDistinctSet3,
      equipped: allEquipped,
      uniques,
      runeCounts,
      anoints,
      allGemNames,
      spirit: spiritInfo,
      statBreakdown,
      treeStats: {
        total: mainTreeNodes.length,
        ws1: ws1Nodes.length,
        ws2: ws2Nodes.length,
      },
      savedAt: Date.now(),
    };
  }

  // ---------------------------------------------------------------------------
  // Stat & Resistance Breakdown Engine + What-If Simulator
  // ---------------------------------------------------------------------------
  const STAT_KEYS = ["fire", "cold", "lightning", "chaos", "str", "dex", "int", "spirit"];
  const RES_KEYS = ["fire", "cold", "lightning", "chaos"];
  const ATTR_KEYS = ["str", "dex", "int"];

  const SLOT_ORDER = {
    "weapon 1": 1,
    "weapon 2": 2,
    helmet: 3,
    "body armour": 4,
    gloves: 5,
    boots: 6,
    amulet: 7,
    "ring 1": 8,
    "ring 2": 9,
    belt: 10,
  };

  const SKIP_STAT_RE =
    /^(?:Bonded:|Grants Skill:)|\b(?:while|if you|during|recently|when|on full life|on low life|against|enemies|minions|totems|allies|converted|of your|per|in your presence|with this weapon|hits with|socketed|flask|charm)\b/i;

  function emptyStatBag() {
    return { fire: 0, cold: 0, lightning: 0, chaos: 0, str: 0, dex: 0, int: 0, spirit: 0 };
  }

  function getSlotSortRank(slotName) {
    const s = String(slotName || "").trim().toLowerCase();
    if (Object.prototype.hasOwnProperty.call(SLOT_ORDER, s)) return SLOT_ORDER[s];
    if (s.startsWith("jewel")) return 20;
    return 15;
  }

  function parseItemStats(item) {
    const stats = emptyStatBag();
    const rune = emptyStatBag();
    const maxRes = { fire: 0, cold: 0, lightning: 0, chaos: 0 };
    const specialNotes = [];
    let hasCI = false;

    const entries =
      Array.isArray(item?.modEntries) && item.modEntries.length
        ? item.modEntries
        : (item?.mods || []).map((text) => ({ text, isRune: false, isImplicit: false }));

    const addStat = (key, val, isRune) => {
      if (!Number.isFinite(val) || val === 0) return;
      stats[key] += val;
      if (isRune) rune[key] += val;
    };

    const attrMap = { strength: "str", dexterity: "dex", intelligence: "int" };

    for (const entry of entries) {
      const line = String(entry?.text || "").trim();
      if (!line) continue;
      const isRune = !!entry?.isRune;

      if (SKIP_STAT_RE.test(line)) continue;

      if (/^(?:Chaos Inoculation|Immune to Chaos Damage)$/i.test(line)) {
        hasCI = true;
        continue;
      }

      const mIncAttr = line.match(/^([+-]?\d+)%\s+increased\s+(Attributes|Strength|Dexterity|Intelligence)$/i);
      if (mIncAttr) {
        specialNotes.push(`+${mIncAttr[1].replace(/^\+/, "")}% inc ${mIncAttr[2]}`);
        continue;
      }

      const mRingBonus = line.match(/(\d+)%\s+increased\s+bonuses\s+gained\s+from\s+Equipped\s+Rings/i);
      if (mRingBonus) {
        specialNotes.push(`+${mRingBonus[1]}% Ring Bonuses`);
        continue;
      }

      // Maximum Resistances
      let m = line.match(/^([+-]?\d+)%\s+to\s+Maximum\s+(Fire|Cold|Lightning|Chaos)\s+Resistance$/i);
      if (m) {
        maxRes[m[2].toLowerCase()] += parseInt(m[1], 10) || 0;
        continue;
      }
      m = line.match(/^([+-]?\d+)%\s+to\s+all\s+Maximum\s+Elemental\s+Resistances$/i);
      if (m) {
        const val = parseInt(m[1], 10) || 0;
        maxRes.fire += val;
        maxRes.cold += val;
        maxRes.lightning += val;
        continue;
      }
      m = line.match(/^([+-]?\d+)%\s+to\s+all\s+Maximum\s+Resistances$/i);
      if (m) {
        const val = parseInt(m[1], 10) || 0;
        maxRes.fire += val;
        maxRes.cold += val;
        maxRes.lightning += val;
        maxRes.chaos += val;
        continue;
      }

      // Flat Resistances
      m = line.match(/^([+-]\d+)%\s+to\s+(Fire|Cold|Lightning|Chaos)\s+Resistance$/i);
      if (m) {
        addStat(m[2].toLowerCase(), parseInt(m[1], 10), isRune);
        continue;
      }
      m = line.match(/^([+-]\d+)%\s+to\s+all\s+Elemental\s+Resistances$/i);
      if (m) {
        const val = parseInt(m[1], 10);
        addStat("fire", val, isRune);
        addStat("cold", val, isRune);
        addStat("lightning", val, isRune);
        continue;
      }
      m = line.match(/^([+-]\d+)%\s+to\s+all\s+Resistances$/i);
      if (m) {
        const val = parseInt(m[1], 10);
        addStat("fire", val, isRune);
        addStat("cold", val, isRune);
        addStat("lightning", val, isRune);
        addStat("chaos", val, isRune);
        continue;
      }
      m = line.match(/^([+-]\d+)%\s+to\s+(Fire|Cold|Lightning|Chaos)\s+and\s+(Fire|Cold|Lightning|Chaos)\s+Resistances?$/i);
      if (m) {
        const val = parseInt(m[1], 10);
        const k1 = m[2].toLowerCase();
        const k2 = m[3].toLowerCase();
        addStat(k1, val, isRune);
        if (k2 !== k1) addStat(k2, val, isRune);
        continue;
      }

      // Flat Attributes
      m = line.match(/^([+-]\d+)\s+to\s+(Strength|Dexterity|Intelligence)$/i);
      if (m) {
        addStat(attrMap[m[2].toLowerCase()], parseInt(m[1], 10), isRune);
        continue;
      }
      m = line.match(/^([+-]\d+)\s+to\s+all\s+Attributes$/i);
      if (m) {
        const val = parseInt(m[1], 10);
        addStat("str", val, isRune);
        addStat("dex", val, isRune);
        addStat("int", val, isRune);
        continue;
      }
      m = line.match(/^([+-]\d+)\s+to\s+(Strength|Dexterity|Intelligence)\s+and\s+(Strength|Dexterity|Intelligence)$/i);
      if (m) {
        const val = parseInt(m[1], 10);
        const k1 = attrMap[m[2].toLowerCase()];
        const k2 = attrMap[m[3].toLowerCase()];
        addStat(k1, val, isRune);
        if (k2 !== k1) addStat(k2, val, isRune);
        continue;
      }

      // Spirit
      m = line.match(/^([+-]\d+)\s+to\s+(?:maximum\s+)?Spirit\b/i);
      if (m) {
        addStat("spirit", parseInt(m[1], 10), isRune);
        continue;
      }
      m = line.match(/^Spirit:\s*(\d+)\b/i);
      if (m) {
        addStat("spirit", parseInt(m[1], 10), isRune);
        continue;
      }
    }

    const hasAnyStat =
      STAT_KEYS.some((k) => stats[k] !== 0) || RES_KEYS.some((r) => maxRes[r] !== 0);

    return { stats, rune, maxRes, specialNotes, hasCI, hasAnyStat };
  }

  function computeStatBreakdown(allEquipped, playerStats = {}, spiritInfo = null, options = {}) {
    const items = Array.isArray(allEquipped) ? allEquipped : [];
    const ps = playerStats && typeof playerStats === "object" ? playerStats : {};

    const primaryRaw = [];
    let swapCount = 0;
    let hasSwapStats = false;
    const specialNotes = [];
    const noteSeen = new Set();
    let itemCI = false;

    items.forEach((it, idx) => {
      const slot = String(it?.slot || "").trim();
      if (!slot) return;
      if (/^(?:Flask|Charm)\b/i.test(slot)) return;

      const isSwap = /\bSwap\b|Set\s*3/i.test(slot);
      const parsed = parseItemStats(it);

      if (isSwap) {
        if (parsed.hasAnyStat) {
          swapCount++;
          hasSwapStats = true;
        }
        return;
      }

      if (parsed.hasCI) itemCI = true;
      for (const note of parsed.specialNotes) {
        if (!noteSeen.has(note)) {
          noteSeen.add(note);
          specialNotes.push(note);
        }
      }

      primaryRaw.push({
        key: `${slot}::${it.id || idx}`,
        slot,
        name: it.name || it.baseType || slot,
        baseType: it.baseType || "",
        rarity: String(it.rarity || "NORMAL").toUpperCase(),
        isJewel: /^jewel\b/i.test(slot),
        stats: parsed.stats,
        rune: parsed.rune,
        maxRes: parsed.maxRes,
        hasAnyStat: parsed.hasAnyStat,
        _rank: getSlotSortRank(slot),
        _idx: idx,
      });
    });

    primaryRaw.sort((a, b) => a._rank - b._rank || a._idx - b._idx);
    const slots = primaryRaw.map(({ _rank, _idx, ...rest }) => rest);

    const gearTotal = emptyStatBag();
    const runeTotal = emptyStatBag();
    const maxResGear = { fire: 0, cold: 0, lightning: 0, chaos: 0 };

    for (const s of slots) {
      for (const k of STAT_KEYS) {
        gearTotal[k] += s.stats[k];
        runeTotal[k] += s.rune[k];
      }
      for (const r of RES_KEYS) {
        maxResGear[r] += s.maxRes[r];
      }
    }

    const numOrNull = (val) => (typeof val === "number" && Number.isFinite(val) ? Math.round(val) : null);
    const pobLife = numOrNull(ps.Life);
    const pobES = numOrNull(ps.EnergyShield);
    const pobMana = numOrNull(ps.Mana);

    const rawRes = {
      fire: { eff: numOrNull(ps.FireResist), overCap: Math.max(0, numOrNull(ps.FireResistOverCap) || 0) },
      cold: { eff: numOrNull(ps.ColdResist), overCap: Math.max(0, numOrNull(ps.ColdResistOverCap) || 0) },
      lightning: {
        eff: numOrNull(ps.LightningResist),
        overCap: Math.max(0, numOrNull(ps.LightningResistOverCap) || 0),
      },
      chaos: { eff: numOrNull(ps.ChaosResist), overCap: Math.max(0, numOrNull(ps.ChaosResistOverCap) || 0) },
    };

    const isCI =
      itemCI ||
      !!options.isCI ||
      (pobLife === 1 && rawRes.chaos.eff !== null && rawRes.chaos.eff >= 100);

    const pobRes = {};
    for (const r of RES_KEYS) {
      const eff = rawRes[r].eff;
      const overCap = rawRes[r].overCap;
      const uncapped = eff !== null ? eff + overCap : null;
      let cap = Math.min(90, 75 + (maxResGear[r] || 0));
      if (r === "chaos" && isCI) {
        cap = 100;
      } else if (eff !== null && overCap > 0) {
        cap = eff;
      }
      pobRes[r] = { eff, overCap, uncapped, cap };
    }

    const pobAttr = {
      str: numOrNull(ps.Str),
      dex: numOrNull(ps.Dex),
      int: numOrNull(ps.Int),
    };

    const hasPobRes = RES_KEYS.some((r) => pobRes[r].eff !== null);
    const hasPobAttr = ATTR_KEYS.some((a) => pobAttr[a] !== null);
    const hasPobStats = hasPobRes || hasPobAttr;

    const otherDelta = {
      fire: pobRes.fire.uncapped !== null ? pobRes.fire.uncapped - gearTotal.fire : null,
      cold: pobRes.cold.uncapped !== null ? pobRes.cold.uncapped - gearTotal.cold : null,
      lightning: pobRes.lightning.uncapped !== null ? pobRes.lightning.uncapped - gearTotal.lightning : null,
      chaos:
        isCI || pobRes.chaos.uncapped === null
          ? null
          : pobRes.chaos.uncapped - gearTotal.chaos,
      str: pobAttr.str !== null ? pobAttr.str - gearTotal.str : null,
      dex: pobAttr.dex !== null ? pobAttr.dex - gearTotal.dex : null,
      int: pobAttr.int !== null ? pobAttr.int - gearTotal.int : null,
      spirit:
        spiritInfo && typeof spiritInfo.estTotal === "number" && !spiritInfo.noSpirit
          ? spiritInfo.estTotal - gearTotal.spirit
          : null,
    };

    const byStat = {};
    for (const k of STAT_KEYS) {
      byStat[k] = slots
        .filter((s) => s.stats[k] !== 0)
        .map((s) => ({
          key: s.key,
          slot: s.slot,
          name: s.name,
          rarity: s.rarity,
          value: s.stats[k],
          runeValue: s.rune[k],
        }))
        .sort((a, b) => Math.abs(b.value) - Math.abs(a.value));
    }

    return {
      slots,
      gearTotal,
      runeTotal,
      maxResGear,
      pob: {
        hasStats: hasPobStats,
        hasRes: hasPobRes,
        hasAttr: hasPobAttr,
        res: pobRes,
        attr: pobAttr,
        life: pobLife,
        energyShield: pobES,
        mana: pobMana,
      },
      otherDelta,
      byStat,
      isCI,
      specialNotes,
      swapCount,
      hasSwapStats,
    };
  }

  function simulateStatBreakdown(breakdown, excludedKeys, spiritTotalOverride = null) {
    if (!breakdown) return null;
    const excluded =
      excludedKeys instanceof Set
        ? excludedKeys
        : new Set(Array.isArray(excludedKeys) ? excludedKeys : []);

    const simGear = { ...breakdown.gearTotal };
    const simRune = { ...breakdown.runeTotal };
    const delta = emptyStatBag();
    const excludedMaxRes = { fire: 0, cold: 0, lightning: 0, chaos: 0 };
    let excludedCount = 0;

    for (const s of breakdown.slots || []) {
      if (!excluded.has(s.key)) continue;
      excludedCount++;
      for (const k of STAT_KEYS) {
        simGear[k] -= s.stats[k];
        simRune[k] -= s.rune[k];
        delta[k] -= s.stats[k];
      }
      for (const r of RES_KEYS) {
        excludedMaxRes[r] += s.maxRes[r] || 0;
      }
    }

    const res = {};
    for (const r of RES_KEYS) {
      const base = breakdown.pob?.res?.[r] || { eff: null, overCap: 0, uncapped: null, cap: 75 };
      if (r === "chaos" && breakdown.isCI) {
        res[r] = { eff: 100, overCap: 0, uncapped: 100, cap: 100, uncappedDrop: false, isCI: true, delta: delta[r] };
        continue;
      }
      const simCap = Math.max(0, Math.min(90, base.cap - excludedMaxRes[r]));
      if (base.uncapped !== null) {
        const simUncapped = base.uncapped + delta[r];
        const simEff = Math.min(simCap, simUncapped);
        const simOverCap = Math.max(0, simUncapped - simCap);
        const isEle = r !== "chaos";
        res[r] = {
          eff: simEff,
          overCap: simOverCap,
          uncapped: simUncapped,
          cap: simCap,
          belowCap: isEle ? simEff < simCap : simEff < 50,
          isCI: false,
          delta: delta[r],
        };
      } else {
        res[r] = {
          eff: null,
          overCap: 0,
          uncapped: null,
          cap: simCap,
          belowCap: false,
          isCI: false,
          delta: delta[r],
        };
      }
    }

    const attr = {};
    for (const a of ATTR_KEYS) {
      const baseVal = breakdown.pob?.attr?.[a];
      attr[a] = {
        total: baseVal !== null && baseVal !== undefined ? baseVal + delta[a] : null,
        gear: simGear[a],
        delta: delta[a],
      };
    }

    const baseSpirit =
      typeof spiritTotalOverride === "number" && Number.isFinite(spiritTotalOverride)
        ? spiritTotalOverride
        : breakdown.otherDelta?.spirit !== null && breakdown.otherDelta?.spirit !== undefined
        ? breakdown.gearTotal.spirit + breakdown.otherDelta.spirit
        : null;
    const spirit = {
      total: baseSpirit !== null ? Math.max(0, baseSpirit + delta.spirit) : null,
      gear: simGear.spirit,
      delta: delta.spirit,
    };

    return {
      excludedCount,
      simGear,
      simRune,
      delta,
      res,
      attr,
      spirit,
    };
  }

  function computeSkillGroupSpirit(sg) {
    if (!sg || !sg.gems || !sg.gems.length) return null;
    const skillDb = globalThis.NINJALENS_SPIRIT_SKILLS || {};
    const supDb = globalThis.NINJALENS_SPIRIT_SUPPORTS || {};

    const norm = (s) => String(s || "").toLowerCase().replace(/['’`]/g, "").trim();
    const active = sg.gems[0];
    const activeName = active.name;
    const activeLv = active.level || 20;

    let baseCost = 0;
    let isPerMinion = false;

    // Exact match or Skeleton "Minion" match
    let entry = skillDb[activeName] ?? skillDb[`${activeName} Minion`];
    if (entry === undefined) {
      const target = norm(activeName);
      for (const [k, v] of Object.entries(skillDb)) {
        const nk = norm(k);
        if (nk === target || nk === `${target} minion`) {
          entry = v;
          break;
        }
      }
    }

    if (typeof entry === "number") {
      baseCost = entry;
    } else if (entry && typeof entry === "object") {
      // Level-scaled reservation (e.g. Skeleton Minions)
      isPerMinion = true;
      const levels = Object.keys(entry).map((x) => parseInt(x, 10)).filter(Number.isFinite).sort((a, b) => a - b);
      let chosen = levels[0];
      for (const lv of levels) {
        if (lv <= activeLv) chosen = lv;
      }
      baseCost = entry[String(chosen)] || 0;
    } else if (norm(activeName) === "blasphemy") {
      // Blasphemy reserves 60 Spirit per linked Curse (minimum 60)
      baseCost = 60;
    }

    if (baseCost <= 0) return null;

    // Add Spirit-costing supports (e.g. Clarity I/II, Vitality I/II, Cannibalism I/II, Deadly Herald)
    const parts = [`${activeName}: ${baseCost}${isPerMinion ? " / minion" : ""}`];
    let supAdd = 0;
    for (const g of sg.gems.slice(1)) {
      if (g.enabled === false) continue;
      let sc = supDb[g.name];
      if (sc === undefined) {
        const tg = norm(g.name);
        for (const [k, v] of Object.entries(supDb)) {
          if (norm(k) === tg) {
            sc = v;
            break;
          }
        }
      }
      if (typeof sc === "number" && sc > 0) {
        supAdd += sc;
        parts.push(`${g.name}: +${sc}`);
      }
    }

    return {
      total: baseCost + supAdd,
      base: baseCost,
      supportAdd: supAdd,
      isPerMinion,
      breakdown: parts.join(" + "),
    };
  }

  function formatWeaponSetLabel(sg, showSet3) {
    if (!sg.enabled) return { text: "OFF", key: "off", sets: [] };
    const sets = [];
    if (sg.set1) sets.push("I");
    if (sg.set2) sets.push("II");
    if (showSet3 && sg.set3) sets.push("III");

    const maxCount = showSet3 ? 3 : 2;
    if (sets.length === 0) return { text: "OFF", key: "off", sets: [] };
    if (sets.length === maxCount) return { text: "ALL", key: "all", sets };
    return { text: sets.join(" + "), key: sets.length === 1 ? `s${sets[0].length}` : "multi", sets };
  }

  function formatSlotShort(slot) {
    if (!slot) return "";
    const s = slot.toLowerCase();
    if (s === "weapon 1") return "W1";
    if (s === "weapon 2") return "W2";
    if (s === "weapon 1 swap") return "W1 Swap";
    if (s === "weapon 2 swap") return "W2 Swap";
    if (s.includes("set 3")) return "Set III";
    return slot;
  }

  function buildTrade2Url({ league, name, baseType, isUnique }) {
    const lg = league || "Conquerors of Wraeclast";
    const queryObj = {
      query: {
        status: { option: "online" },
      },
      sort: { price: "asc" },
    };
    if (isUnique && name) {
      queryObj.query.name = name;
      if (baseType && baseType !== name) queryObj.query.type = baseType;
    } else if (baseType || name) {
      queryObj.query.type = baseType || name;
    }
    const encoded = encodeURIComponent(JSON.stringify(queryObj));
    return `https://www.pathofexile.com/trade2/search/poe2/${encodeURIComponent(lg)}?q=${encoded}`;
  }

  function buildGemStashRegex(skillGroups) {
    // Exact gem names (keeping I / II / III tiers) anchored with ^(...)$ within PoE 2's 250-char limit
    const tokens = [];
    const seen = new Set();
    for (const sg of skillGroups) {
      if (!sg.enabled) continue;
      for (const g of sg.gems) {
        const cleaned = String(g.name || "").replace(/\s+/g, " ").trim();
        const key = cleaned.toLowerCase();
        if (!cleaned || seen.has(key)) continue;
        seen.add(key);
        tokens.push(cleaned.replace(/[.*+?^${}()|[\]\\]/g, "\\$&").toLowerCase());
      }
    }
    if (!tokens.length) return "";
    // '"^(' + out + ')$"' adds 5 wrapper chars; keep total <= 250 chars
    let out = "";
    for (const t of tokens) {
      const next = out ? `${out}|${t}` : t;
      if (next.length + 5 > 250) break;
      out = next;
    }
    return out ? `"^(${out})$"` : "";
  }

  function buildGroupSupportRegex(sg, fallbackNames = []) {
    // Exact support gem names (keeping I / II / III tiers) anchored with ^(...)$ so II never matches I or III
    let rawNames = [];
    if (sg && sg.gems && sg.gems.length > 1) {
      rawNames = sg.gems.slice(1).filter((g) => g.enabled !== false).map((g) => g.name);
    } else if (fallbackNames && fallbackNames.length > 1) {
      rawNames = fallbackNames.slice(1);
    } else if (sg && sg.gems && sg.gems.length === 1) {
      rawNames = [sg.gems[0].name];
    } else if (fallbackNames && fallbackNames.length === 1) {
      rawNames = [fallbackNames[0]];
    }

    const tokens = [];
    const seen = new Set();
    for (const raw of rawNames) {
      const cleaned = String(raw || "").replace(/\s+/g, " ").trim();
      const key = cleaned.toLowerCase();
      if (!cleaned || seen.has(key)) continue;
      seen.add(key);
      tokens.push(cleaned.replace(/[.*+?^${}()|[\]\\]/g, "\\$&").toLowerCase());
    }
    if (!tokens.length) return "";
    let out = "";
    for (const t of tokens) {
      const next = out ? `${out}|${t}` : t;
      if (next.length + 5 > 250) break;
      out = next;
    }
    return out ? `"^(${out})$"` : "";
  }

  function formatGroupCopyText(sg, showSet3) {
    const ws = formatWeaponSetLabel(sg, showSet3);
    const active = sg.gems[0];
    const activeTxt = active
      ? `${active.name}${active.level ? ` (${active.level}/${active.quality || 0})` : ""}`
      : sg.activeSkill;
    const sups = sg.gems.slice(1).map((g) => g.name).join(" + ");
    const slotTag = sg.slot ? ` [${formatSlotShort(sg.slot)}]` : "";
    const wsTag = ws.key === "all" ? "[ALL]" : ws.key === "off" ? "[OFF]" : `[Set ${ws.text}]`;
    return `${wsTag}${slotTag} ${activeTxt}${sups ? " => " + sups : ""}`;
  }

  function formatAllGemsCopyText(build) {
    const lines = [
      `${build.character || "Build"} (Lv ${build.level} ${build.ascendancy})`,
      ...build.skillGroups.map((sg) => formatGroupCopyText(sg, build.usesSet3)),
    ];
    return lines.join("\n");
  }

  globalThis.NinjaLensPob = {
    inferLeagueFromUrl,
    decodePobCodeToXml,
    parseItemBlock,
    parsePobXml,
    computeStatBreakdown,
    simulateStatBreakdown,
    computeSkillGroupSpirit,
    formatWeaponSetLabel,
    formatSlotShort,
    buildTrade2Url,
    buildGemStashRegex,
    buildGroupSupportRegex,
    formatGroupCopyText,
    formatAllGemsCopyText,
  };
})();
