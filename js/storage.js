(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory(require('./parser.js'));
  } else {
    root.BabyStorage = factory(root.BabyParser);
  }
})(typeof self !== 'undefined' ? self : this, function (Parser) {
  'use strict';

  const STORAGE_KEY = 'baby_daily_voice_log_v1';

  const DEFAULT_SETTINGS = {
    babyName: '宝宝',
    birthDate: '',
    requiredCategories: ['diet', 'water', 'sleep'],
    voicePromptEnabled: true,
    customQuickOptions: {},
    cloudSync: {
      enabled: false,
      provider: 'memfire',
      url: '',
      anonKey: '',
      familyCode: ''
    }
  };

  function createMemoryStorage() {
    const map = {};
    return {
      getItem: (k) => (Object.prototype.hasOwnProperty.call(map, k) ? map[k] : null),
      setItem: (k, v) => { map[k] = String(v); },
      removeItem: (k) => { delete map[k]; }
    };
  }

  function resolveStorage(customStorage) {
    if (customStorage) return customStorage;
    if (typeof localStorage !== 'undefined') return localStorage;
    return createMemoryStorage();
  }

  function generateId(prefix) {
    return `${prefix || 'rec'}_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
  }

  function loadState(customStorage) {
    const store = resolveStorage(customStorage);
    try {
      const raw = store.getItem(STORAGE_KEY);
      if (!raw) {
        return {
          version: 1,
          records: [],
          diaries: [],
          deletedRecords: {},
          deletedDiaries: {},
          settings: Object.assign({}, DEFAULT_SETTINGS, {
            customQuickOptions: {},
            cloudSync: Object.assign({}, DEFAULT_SETTINGS.cloudSync)
          })
        };
      }
      const parsed = JSON.parse(raw);
      return {
        version: 1,
        records: Array.isArray(parsed.records) ? parsed.records : [],
        diaries: Array.isArray(parsed.diaries) ? parsed.diaries : [],
        deletedRecords: parsed.deletedRecords && typeof parsed.deletedRecords === 'object' ? parsed.deletedRecords : {},
        deletedDiaries: parsed.deletedDiaries && typeof parsed.deletedDiaries === 'object' ? parsed.deletedDiaries : {},
        settings: Object.assign({}, DEFAULT_SETTINGS, parsed.settings || {}, {
          customQuickOptions: Object.assign({}, (parsed.settings && parsed.settings.customQuickOptions) || {}),
          cloudSync: Object.assign({}, DEFAULT_SETTINGS.cloudSync, (parsed.settings && parsed.settings.cloudSync) || {})
        })
      };
    } catch (_err) {
      return {
        version: 1,
        records: [],
        diaries: [],
        deletedRecords: {},
        deletedDiaries: {},
        settings: Object.assign({}, DEFAULT_SETTINGS, {
          customQuickOptions: {},
          cloudSync: Object.assign({}, DEFAULT_SETTINGS.cloudSync)
        })
      };
    }
  }

  function saveState(state, customStorage) {
    const store = resolveStorage(customStorage);
    const payload = {
      version: 1,
      records: Array.isArray(state.records) ? state.records : [],
      diaries: Array.isArray(state.diaries) ? state.diaries : [],
      deletedRecords: state.deletedRecords && typeof state.deletedRecords === 'object' ? state.deletedRecords : {},
      deletedDiaries: state.deletedDiaries && typeof state.deletedDiaries === 'object' ? state.deletedDiaries : {},
      settings: Object.assign({}, DEFAULT_SETTINGS, state.settings || {}, {
        customQuickOptions: Object.assign({}, (state.settings && state.settings.customQuickOptions) || {}),
        cloudSync: Object.assign({}, DEFAULT_SETTINGS.cloudSync, (state.settings && state.settings.cloudSync) || {})
      })
    };
    store.setItem(STORAGE_KEY, JSON.stringify(payload));
    return payload;
  }

  function normalizeRecord(rec) {
    const next = Object.assign({
      id: rec.id || generateId(),
      date: rec.date || Parser.formatDateYMD(new Date()),
      category: rec.category || 'other',
      categoryLabel: (Parser.CATEGORY_META[rec.category] && Parser.CATEGORY_META[rec.category].label) || '其他',
      time: rec.time || '',
      endTime: rec.endTime || '',
      durationMinutes: Number(rec.durationMinutes) || 0,
      item: rec.item || '',
      amount: rec.amount || '',
      temperature: rec.temperature !== undefined && rec.temperature !== null ? Number(rec.temperature) : null,
      needsTemp: Boolean(rec.needsTemp),
      isNewFood: Boolean(rec.isNewFood),
      isVagueItem: Boolean(rec.isVagueItem),
      inProgress: Boolean(rec.inProgress),
      photos: Array.isArray(rec.photos) ? rec.photos : [],
      note: rec.note || '',
      rawText: rec.rawText || '',
      createdAt: rec.createdAt || new Date().toISOString(),
      updatedAt: rec.updatedAt || rec.createdAt || new Date().toISOString()
    }, rec);

    if (!next.id) next.id = generateId();
    next.categoryLabel = (Parser.CATEGORY_META[next.category] && Parser.CATEGORY_META[next.category].label) || '其他';
    if (next.category === 'symptom' && (next.temperature === null || Number.isNaN(next.temperature)) && next.amount) {
      const parsedTemp = Parser.parseTemperature(next.amount);
      if (parsedTemp !== null) next.temperature = parsedTemp;
    }
    next.missingFields = Parser.computeMissingFields(next);
    next.promptMessage = Parser.buildPromptForMissing(next);
    return next;
  }

  function sortRecords(records) {
    return records.slice().sort((a, b) => {
      if (a.date !== b.date) return b.date.localeCompare(a.date);
      const ta = a.time || '99:99';
      const tb = b.time || '99:99';
      if (ta !== tb) return ta.localeCompare(tb);
      return (a.createdAt || '').localeCompare(b.createdAt || '');
    });
  }

  function sortChronologicalAsc(records) {
    return records.slice().sort((a, b) => {
      if (a.date !== b.date) return a.date.localeCompare(b.date);
      const ta = a.time || '99:99';
      const tb = b.time || '99:99';
      if (ta !== tb) return ta.localeCompare(tb);
      return (a.createdAt || '').localeCompare(b.createdAt || '');
    });
  }

  function normalizeDiary(d) {
    const nowIso = new Date().toISOString();
    const next = Object.assign({
      id: (d && d.id) || generateId('diary'),
      date: (d && d.date) || Parser.formatDateYMD(new Date()),
      mood: (d && d.mood) || '开心',
      title: (d && d.title) || '',
      content: (d && d.content) || '',
      photos: Array.isArray(d && d.photos) ? d.photos : [],
      snapshotSummary: (d && d.snapshotSummary) || '',
      createdAt: (d && d.createdAt) || nowIso,
      updatedAt: (d && d.updatedAt) || (d && d.createdAt) || nowIso
    }, d || {});
    if (!next.id) next.id = generateId('diary');
    return next;
  }

  function sortDiaries(diaries) {
    return diaries.slice().sort((a, b) => {
      if (a.date !== b.date) return b.date.localeCompare(a.date);
      return (b.updatedAt || b.createdAt || '').localeCompare(a.updatedAt || a.createdAt || '');
    });
  }

  function saveDiary(diaryInput, customStorage) {
    const state = loadState(customStorage);
    const nowIso = new Date().toISOString();
    const targetId = diaryInput.id || generateId('diary');
    const existing = (state.diaries || []).find((d) => d.id === targetId);
    const norm = normalizeDiary(Object.assign({}, existing || {}, diaryInput, {
      id: targetId,
      createdAt: (existing && existing.createdAt) || diaryInput.createdAt || nowIso,
      updatedAt: nowIso
    }));
    const others = (state.diaries || []).filter((d) => d.id !== targetId);
    state.diaries = sortDiaries([norm].concat(others));
    saveState(state, customStorage);
    return { state, diary: norm };
  }

  function deleteDiary(diaryId, customStorage) {
    const state = loadState(customStorage);
    state.diaries = (state.diaries || []).filter((d) => d.id !== diaryId);
    if (!state.deletedDiaries || typeof state.deletedDiaries !== 'object') state.deletedDiaries = {};
    state.deletedDiaries[diaryId] = new Date().toISOString();
    saveState(state, customStorage);
    return state;
  }

  function mergeUniqueOptionList(defaults, added, removed) {
    const removedSet = new Set(Array.isArray(removed) ? removed : []);
    const out = [];
    const seen = new Set();
    (Array.isArray(defaults) ? defaults : []).concat(Array.isArray(added) ? added : []).forEach((item) => {
      const clean = String(item || '').trim();
      if (!clean || removedSet.has(clean) || seen.has(clean)) return;
      seen.add(clean);
      out.push(clean);
    });
    return out;
  }

  function getQuickOptionLists(mode, defaultItems, defaultAmounts, customStorage) {
    const state = loadState(customStorage);
    const allCustom = (state.settings && state.settings.customQuickOptions) || {};
    const entry = allCustom[mode] || {};
    const items = mergeUniqueOptionList(defaultItems, entry.addedItems, entry.removedItems);
    let amounts = mergeUniqueOptionList(defaultAmounts, entry.addedAmounts, entry.removedAmounts);
    if (mode === 'sleep' && (defaultAmounts || []).includes('还在睡(计时)') && !amounts.includes('还在睡(计时)')) {
      amounts = ['还在睡(计时)'].concat(amounts);
    }
    return { items, amounts, hasCustom: Boolean(allCustom[mode]) };
  }

  function addQuickOption(mode, field, value, customStorage) {
    const clean = String(value || '').trim();
    if (!mode || !clean) return;
    const isAmount = field === 'amounts';
    const addKey = isAmount ? 'addedAmounts' : 'addedItems';
    const remKey = isAmount ? 'removedAmounts' : 'removedItems';
    const state = loadState(customStorage);
    const allCustom = Object.assign({}, (state.settings && state.settings.customQuickOptions) || {});
    const prev = Object.assign({ addedItems: [], removedItems: [], addedAmounts: [], removedAmounts: [] }, allCustom[mode] || {});
    prev[remKey] = (prev[remKey] || []).filter((x) => x !== clean);
    if (!(prev[addKey] || []).includes(clean)) {
      prev[addKey] = (prev[addKey] || []).concat([clean]);
    }
    allCustom[mode] = prev;
    state.settings.customQuickOptions = allCustom;
    saveState(state, customStorage);
    return state;
  }

  function removeQuickOption(mode, field, value, customStorage) {
    const clean = String(value || '').trim();
    if (!mode || !clean) return;
    if (mode === 'sleep' && field === 'amounts' && clean === '还在睡(计时)') return;
    const isAmount = field === 'amounts';
    const addKey = isAmount ? 'addedAmounts' : 'addedItems';
    const remKey = isAmount ? 'removedAmounts' : 'removedItems';
    const state = loadState(customStorage);
    const allCustom = Object.assign({}, (state.settings && state.settings.customQuickOptions) || {});
    const prev = Object.assign({ addedItems: [], removedItems: [], addedAmounts: [], removedAmounts: [] }, allCustom[mode] || {});
    prev[addKey] = (prev[addKey] || []).filter((x) => x !== clean);
    if (!(prev[remKey] || []).includes(clean)) {
      prev[remKey] = (prev[remKey] || []).concat([clean]);
    }
    allCustom[mode] = prev;
    state.settings.customQuickOptions = allCustom;
    saveState(state, customStorage);
    return state;
  }

  function resetQuickOptions(mode, customStorage) {
    const state = loadState(customStorage);
    const allCustom = Object.assign({}, (state.settings && state.settings.customQuickOptions) || {});
    delete allCustom[mode];
    state.settings.customQuickOptions = allCustom;
    saveState(state, customStorage);
    return state;
  }

  function addRecords(newRecords, customStorage) {
    const state = loadState(customStorage);
    const added = newRecords.map((r) => normalizeRecord(r));
    state.records = sortRecords(state.records.concat(added));
    saveState(state, customStorage);
    return { state, added };
  }

  function updateRecord(recordId, patch, customStorage) {
    const state = loadState(customStorage);
    let updated = null;
    const nowIso = new Date().toISOString();
    state.records = sortRecords(
      state.records.map((r) => {
        if (r.id !== recordId) return r;
        updated = normalizeRecord(Object.assign({}, r, patch, { updatedAt: patch.updatedAt || nowIso }));
        return updated;
      })
    );
    saveState(state, customStorage);
    return { state, updated };
  }

  function deleteRecord(recordId, customStorage) {
    const state = loadState(customStorage);
    state.records = state.records.filter((r) => r.id !== recordId);
    if (!state.deletedRecords || typeof state.deletedRecords !== 'object') {
      state.deletedRecords = {};
    }
    state.deletedRecords[recordId] = new Date().toISOString();
    saveState(state, customStorage);
    return state;
  }

  function updateSettings(patch, customStorage) {
    const state = loadState(customStorage);
    state.settings = Object.assign({}, DEFAULT_SETTINGS, state.settings, patch);
    saveState(state, customStorage);
    return state;
  }

  const NIGHT_SLEEP_CUTOFF_HOUR = 6; // 凌晨 00:00~05:59 的睡觉和夜醒归入前一天晚上统计

  function isCrossMidnightNightRecord(rec) {
    if (!rec || (rec.category !== 'sleep' && rec.category !== 'nightWake')) return false;
    const m = String(rec.time || '').trim().match(/^(\d{1,2}):(\d{2})$/);
    if (!m) return false;
    const hour = Number(m[1]);
    return Number.isFinite(hour) && hour >= 0 && hour < NIGHT_SLEEP_CUTOFF_HOUR;
  }

  function getRecordEffectiveDay(rec) {
    if (!rec || !rec.date) return '';
    if (isCrossMidnightNightRecord(rec)) {
      return Parser.addDaysYMD(rec.date, -1);
    }
    return rec.date;
  }

  function extractMlNumber(amountText) {
    if (!amountText) return 0;
    const match = String(amountText).match(/(\d+(?:\.\d+)?)\s*ml/i);
    return match ? Number(match[1]) : 0;
  }

  function summarizeDay(records, dateYMD, requiredCategories) {
    const reqCats = Array.isArray(requiredCategories) && requiredCategories.length
      ? requiredCategories
      : DEFAULT_SETTINGS.requiredCategories;

    const dayRecords = sortChronologicalAsc(records.filter((r) => getRecordEffectiveDay(r) === dateYMD));

    let totalMilkMl = 0;
    let dietCount = 0;
    const dietNotes = [];
    const solidNotes = [];
    let totalWaterMl = 0;
    let waterCount = 0;
    let totalSleepMinutes = 0;
    let sleepCount = 0;
    let hasSleepingNow = false;
    let activeSleepRecord = null;
    let nightWakeCount = 0;
    const nightWakeNotes = [];
    let diaperCount = 0;
    let poopCount = 0;
    let peeCount = 0;
    const diaperNotes = [];
    let hasAbnormalDiaper = false;
    let outdoorCount = 0;
    let outdoorMinutes = 0;
    const outdoorNotes = [];
    let symptomCount = 0;
    let maxTemp = null;
    const symptomNotes = [];
    let medicineCount = 0;
    const medicineNotes = [];
    const otherNotes = [];

    for (const r of dayRecords) {
      if (r.category === 'diet') {
        dietCount += 1;
        const ml = extractMlNumber(r.amount);
        totalMilkMl += ml;
        const label = [r.item, r.amount, r.isNewFood ? '[新食物]' : ''].filter(Boolean).join(' ');
        if (label) dietNotes.push(label);
        if (ml === 0 && label) solidNotes.push(label);
      } else if (r.category === 'water') {
        waterCount += 1;
        totalWaterMl += extractMlNumber(r.amount);
      } else if (r.category === 'sleep') {
        sleepCount += 1;
        totalSleepMinutes += Number(r.durationMinutes) || 0;
        if (r.inProgress) {
          hasSleepingNow = true;
          activeSleepRecord = r;
        }
      } else if (r.category === 'nightWake') {
        nightWakeCount += 1;
        nightWakeNotes.push([r.time || '夜里', r.item, r.amount].filter(Boolean).join(' '));
      } else if (r.category === 'diaper') {
        diaperCount += 1;
        const txt = r.item || '';
        if (txt.includes('大便')) poopCount += 1;
        if (txt.includes('小便')) peeCount += 1;
        if (/(偏稀|稀水|水样|蛋花|偏干|干硬|发绿|粘液)/.test(txt)) hasAbnormalDiaper = true;
        diaperNotes.push([r.item, r.amount].filter(Boolean).join(' '));
      } else if (r.category === 'outdoor') {
        outdoorCount += 1;
        outdoorMinutes += Number(r.durationMinutes) || 0;
        outdoorNotes.push([r.item, r.amount].filter(Boolean).join(' '));
      } else if (r.category === 'symptom') {
        symptomCount += 1;
        const t = r.temperature !== null && r.temperature !== undefined ? Number(r.temperature) : Parser.parseTemperature(r.amount);
        if (t !== null && !Number.isNaN(t)) {
          maxTemp = maxTemp === null ? t : Math.max(maxTemp, t);
        }
        symptomNotes.push([r.time, r.item, r.amount].filter(Boolean).join(' '));
      } else if (r.category === 'medicine') {
        medicineCount += 1;
        medicineNotes.push([r.time, r.item, r.amount].filter(Boolean).join(' '));
      } else {
        otherNotes.push([r.item, r.amount].filter(Boolean).join(' '));
      }
    }

    const presentCats = new Set(dayRecords.map((r) => r.category));
    const missingCategories = reqCats
      .filter((c) => !presentCats.has(c))
      .map((c) => ({
        id: c,
        label: (Parser.CATEGORY_META[c] && Parser.CATEGORY_META[c].label) || c
      }));

    const incompleteRecords = dayRecords.filter((r) => r.missingFields && r.missingFields.length > 0);

    return {
      date: dateYMD,
      totalRecords: dayRecords.length,
      dayRecords,
      dietCount,
      totalMilkMl,
      dietSummaryText: dietCount
        ? `${dietCount}次${totalMilkMl > 0 ? `（奶${totalMilkMl}ml）` : ''}`
        : '未记录',
      dietNotes,
      solidNotes,
      waterCount,
      totalWaterMl,
      waterSummaryText: waterCount
        ? `${waterCount}次${totalWaterMl > 0 ? `（共${totalWaterMl}ml）` : ''}`
        : '未记录',
      sleepCount,
      totalSleepMinutes,
      hasSleepingNow,
      activeSleepRecord,
      totalSleepText: totalSleepMinutes > 0
        ? Parser.formatDurationText(totalSleepMinutes)
        : (hasSleepingNow ? '正在睡' : (sleepCount ? '待补时长' : '未记录')),
      sleepSummaryText: sleepCount
        ? `${sleepCount}次${totalSleepMinutes > 0 ? `（${Parser.formatDurationText(totalSleepMinutes)}）` : (hasSleepingNow ? '（正在睡）' : '')}`
        : '未记录',
      nightWakeCount,
      nightWakeNotes,
      nightWakeSummaryText: nightWakeCount ? `${nightWakeCount}次` : '0次',
      diaperCount,
      poopCount,
      peeCount,
      hasAbnormalDiaper,
      diaperSummaryText: diaperCount ? `${diaperCount}次（${diaperNotes.join('、')}）` : '未记录',
      outdoorCount,
      outdoorMinutes,
      outdoorSummaryText: outdoorCount
        ? (outdoorMinutes > 0 ? Parser.formatDurationText(outdoorMinutes) : `${outdoorCount}次`)
        : '未记录',
      symptomCount,
      maxTemp,
      symptomNotes,
      symptomSummaryText: symptomCount
        ? `${maxTemp !== null ? `最高${maxTemp}℃` : `${symptomCount}项`}`
        : '无异常',
      medicineCount,
      medicineNotes,
      medicineSummaryText: medicineCount ? `${medicineCount}次` : '无',
      otherSummaryText: otherNotes.length ? otherNotes.join('、') : '—',
      missingCategories,
      incompleteRecords,
      isComplete: dayRecords.length > 0 && missingCategories.length === 0 && incompleteRecords.length === 0
    };
  }

  function summarizeAllDays(records, requiredCategories) {
    const dateSet = new Set(records.map((r) => getRecordEffectiveDay(r)).filter(Boolean));
    const dates = Array.from(dateSet).sort((a, b) => b.localeCompare(a));
    return dates.map((d) => summarizeDay(records, d, requiredCategories));
  }

  function buildComparisonReport(records, targetDateYMD, requiredCategories) {
    const allSummaries = summarizeAllDays(records, requiredCategories);
    const current = summarizeDay(records, targetDateYMD, requiredCategories);
    const prevDateYMD = Parser.addDaysYMD(targetDateYMD, -1);
    const previous = allSummaries.find((s) => s.date === prevDateYMD) || null;

    // 基线：目标日期之前的最多 7 天已记录日期的均值
    const baselineDays = allSummaries
      .filter((s) => s.date < targetDateYMD)
      .slice(0, 7);

    let baseline = null;
    if (baselineDays.length > 0) {
      const avg = (getter) => Math.round(baselineDays.reduce((acc, s) => acc + getter(s), 0) / baselineDays.length);
      baseline = {
        daysCount: baselineDays.length,
        avgMilkMl: avg((s) => s.totalMilkMl),
        avgWaterMl: avg((s) => s.totalWaterMl),
        avgSleepMinutes: avg((s) => s.totalSleepMinutes),
        avgNightWake: Number((baselineDays.reduce((acc, s) => acc + s.nightWakeCount, 0) / baselineDays.length).toFixed(1)),
        avgPoopCount: Number((baselineDays.reduce((acc, s) => acc + s.poopCount, 0) / baselineDays.length).toFixed(1)),
        avgOutdoorMinutes: avg((s) => s.outdoorMinutes)
      };
    }

    const alerts = [];
    if (current.maxTemp !== null && current.maxTemp >= 37.3) {
      alerts.push({
        level: current.maxTemp >= 38.5 ? 'high' : 'warn',
        text: `今日最高体温 ${current.maxTemp}℃${current.maxTemp >= 38.5 ? '（高热注意物理/遵医嘱降温）' : '（低热注意多喝温水观察）'}`
      });
    }
    if (current.hasAbnormalDiaper) {
      alerts.push({ level: 'warn', text: `今日拉撒出现异常性状（${current.diaperSummaryText}）` });
    }
    if (baseline) {
      if (baseline.avgMilkMl > 0 && current.totalMilkMl > 0 && current.totalMilkMl < baseline.avgMilkMl * 0.75) {
        alerts.push({ level: 'warn', text: `今日奶量 ${current.totalMilkMl}ml，明显低于平时均值 ${baseline.avgMilkMl}ml` });
      }
      if (current.nightWakeCount >= 2 && current.nightWakeCount > baseline.avgNightWake + 0.8) {
        alerts.push({ level: 'warn', text: `夜醒 ${current.nightWakeCount} 次，高于平时均值 ${baseline.avgNightWake} 次` });
      }
      if (current.poopCount >= 3 && current.poopCount > baseline.avgPoopCount + 1) {
        alerts.push({ level: 'warn', text: `今日大便 ${current.poopCount} 次，多于平时均值 ${baseline.avgPoopCount} 次` });
      }
    }

    return {
      current,
      previous,
      baseline,
      alerts
    };
  }

  function toRecordDateTimeMs(rec) {
    if (!rec.date) return 0;
    const hm = rec.time || '00:00';
    return new Date(`${rec.date}T${hm}:00`).getTime();
  }

  function buildSymptomTrace(records, targetDateYMD) {
    const startYMD = Parser.addDaysYMD(targetDateYMD, -2);
    const windowRecords = sortChronologicalAsc(
      records.filter((r) => {
        const eff = getRecordEffectiveDay(r);
        return (r.date >= startYMD && r.date <= targetDateYMD) || (eff >= startYMD && eff <= targetDateYMD);
      })
    );

    const symptoms = windowRecords.filter((r) => r.category === 'symptom');
    const medicines = windowRecords.filter((r) => r.category === 'medicine');
    const foods = windowRecords.filter((r) => r.category === 'diet');
    const newFoods = foods.filter((r) => r.isNewFood);
    const outdoors = windowRecords.filter((r) => r.category === 'outdoor');
    const abnormalDiapers = windowRecords.filter(
      (r) => r.category === 'diaper' && /(偏稀|稀水|水样|蛋花|偏干|干硬|发绿|粘液)/.test(r.item || '')
    );
    const nightWakes = windowRecords.filter((r) => r.category === 'nightWake');

    // 计算同种药物两次使用的时间间隔
    const medicineIntervals = [];
    const lastMedMap = {};
    for (const m of medicines) {
      const medKey = (m.item || '').split(/[、/]/)[0] || m.item;
      if (medKey && lastMedMap[medKey]) {
        const prevMs = toRecordDateTimeMs(lastMedMap[medKey]);
        const currMs = toRecordDateTimeMs(m);
        if (prevMs > 0 && currMs > prevMs) {
          const diffMins = Math.round((currMs - prevMs) / 60000);
          medicineIntervals.push({
            medicine: medKey,
            prevTime: `${lastMedMap[medKey].date.slice(5)} ${lastMedMap[medKey].time || ''}`,
            currTime: `${m.date.slice(5)} ${m.time || ''}`,
            intervalText: Parser.formatDurationText(diffMins)
          });
        }
      }
      if (medKey) lastMedMap[medKey] = m;
    }

    const tempSeries = windowRecords
      .filter((r) => r.category === 'symptom' && r.temperature !== null && !Number.isNaN(Number(r.temperature)))
      .map((r) => {
        const t = Number(Number(r.temperature).toFixed(1));
        const clamped = Math.min(40.5, Math.max(36.0, t));
        const barPct = Math.round(24 + ((clamped - 36.0) / 4.5) * 76);
        return {
          id: r.id,
          shortDate: r.date.slice(5),
          time: r.time || '--:--',
          temp: t,
          tempStr: `${t.toFixed(1)}℃`,
          barPct,
          level: t >= 38.5 ? 'high' : (t >= 37.3 ? 'warn' : 'normal')
        };
      });

    let tempTrendText = '';
    if (tempSeries.length >= 2) {
      const prev = tempSeries[tempSeries.length - 2].temp;
      const curr = tempSeries[tempSeries.length - 1].temp;
      const diff = Number((curr - prev).toFixed(1));
      if (curr < 37.3) tempTrendText = '已降至正常 ✓';
      else if (diff <= -0.2) tempTrendText = `较上次降 ${Math.abs(diff)}℃ ↓`;
      else if (diff >= 0.2) tempTrendText = `较上次升 ${diff}℃ ↑`;
      else tempTrendText = '体温基本持平';
    } else if (tempSeries.length === 1) {
      const curr = tempSeries[0].temp;
      tempTrendText = curr >= 38.5 ? '高热观察中' : (curr >= 37.3 ? '低热观察中' : '体温正常');
    }

    // 关键时间线（症状、用药、异常大便、夜醒、新食物、户外）
    const timelineEvents = windowRecords.filter((r) =>
      ['symptom', 'medicine', 'nightWake', 'outdoor'].includes(r.category) ||
      r.isNewFood ||
      (r.category === 'diaper' && /(偏稀|稀水|水样|蛋花|偏干|干硬|发绿|粘液)/.test(r.item || ''))
    );

    return {
      startYMD,
      endYMD: targetDateYMD,
      windowRecords,
      symptoms,
      medicines,
      medicineIntervals,
      foods,
      newFoods,
      outdoors,
      abnormalDiapers,
      nightWakes,
      tempSeries,
      tempTrendText,
      timelineEvents
    };
  }

  function formatElapsedShort(diffMins) {
    if (diffMins < 1) return '刚刚';
    const h = Math.floor(diffMins / 60);
    const m = diffMins % 60;
    if (h >= 24) {
      const d = Math.floor(h / 24);
      const rh = h % 24;
      return rh > 0 ? `${d}天${rh}小时` : `${d}天`;
    }
    if (h > 0 && m > 0) return `${h}小时${m}分`;
    if (h > 0) return `${h}小时`;
    return `${m}分钟`;
  }

  function buildHandoverTimers(records, nowDate) {
    const now = nowDate instanceof Date ? nowDate : new Date();
    const nowMs = now.getTime();
    const todayYMD = Parser.formatDateYMD(now);
    const minYMD = Parser.addDaysYMD(todayYMD, -2);
    const recent = (Array.isArray(records) ? records : [])
      .filter((r) => r.date && r.date >= minYMD && r.date <= todayYMD && r.time)
      .map((r) => ({ rec: r, ms: toRecordDateTimeMs(r) }))
      .filter((x) => x.ms > 0 && x.ms <= nowMs + 60000)
      .sort((a, b) => b.ms - a.ms);

    const items = [];
    const lastMilk = recent.find((x) => x.rec.category === 'diet' && /(奶|乳)/.test(x.rec.item || ''));
    if (lastMilk) {
      const mins = Math.max(0, Math.round((nowMs - lastMilk.ms) / 60000));
      items.push({ key: 'milk', label: `🍼 距上顿奶 ${formatElapsedShort(mins)}` });
    }

    const sleepList = recent.filter((x) => x.rec.category === 'sleep');
    const activeSleep = sleepList.find((x) => x.rec.inProgress);
    if (activeSleep) {
      const mins = Math.max(0, Math.round((nowMs - activeSleep.ms) / 60000));
      items.push({ key: 'sleep', label: `😴 已睡 ${formatElapsedShort(mins)}` });
    } else if (sleepList[0]) {
      const s = sleepList[0].rec;
      let wakeMs = sleepList[0].ms;
      if (s.endTime) {
        let endMs = new Date(`${s.date}T${s.endTime}:00`).getTime();
        if (endMs < sleepList[0].ms) endMs += 86400000;
        wakeMs = endMs;
      } else if (s.durationMinutes > 0) {
        wakeMs = sleepList[0].ms + s.durationMinutes * 60000;
      }
      if (wakeMs <= nowMs + 60000) {
        const mins = Math.max(0, Math.round((nowMs - wakeMs) / 60000));
        items.push({ key: 'awake', label: `☀️ 已醒 ${formatElapsedShort(mins)}` });
      }
    }

    const lastPoop = recent.find((x) => x.rec.category === 'diaper' && /便/.test(x.rec.item || '') && !/^小便$/.test((x.rec.item || '').trim()));
    if (lastPoop) {
      const mins = Math.max(0, Math.round((nowMs - lastPoop.ms) / 60000));
      items.push({ key: 'poop', label: `💩 距上次大便 ${formatElapsedShort(mins)}` });
    }
    return items;
  }

  function getLastRepeatableRecord(records) {
    const list = sortChronologicalAsc(Array.isArray(records) ? records : []).reverse();
    const target = list.find((r) =>
      (r.category === 'diet' || r.category === 'water' || r.category === 'diaper' || r.category === 'medicine') &&
      r.item
    );
    if (!target) return null;
    const catShort = target.category === 'water'
      ? '水'
      : (target.category === 'diaper' ? '拉撒' : (target.category === 'medicine' ? '药' : ''));
    const shortText = `${target.item}${target.amount ? ' ' + target.amount : ''}`;
    return {
      record: target,
      shortLabel: `${catShort ? catShort + ':' : ''}${shortText.slice(0, 12)}`
    };
  }

  function buildDoctorSummaryText(records, targetDateYMD, requiredCategories, babyName) {
    const name = babyName || '宝宝';
    const report = buildComparisonReport(records, targetDateYMD, requiredCategories);
    const trace = buildSymptomTrace(records, targetDateYMD);
    const c = report.current;

    const lines = [
      `【${name}症状与日常护理记录 · ${c.date}（含前48小时溯源）】`,
      `一、今日核心概况`,
      `• 饮食：${c.dietSummaryText}${c.solidNotes.length ? `（辅食/饭：${c.solidNotes.join('、')}）` : ''}`,
      `• 喝水：${c.waterSummaryText}`,
      `• 睡眠与夜醒：总睡 ${c.totalSleepText}，夜醒 ${c.nightWakeSummaryText}`,
      `• 拉撒：${c.diaperSummaryText}`,
      `• 户外：${c.outdoorSummaryText}`,
      `• 症状/体温：${c.symptomCount ? c.symptomNotes.join('；') : '暂无记录'}`,
      `• 用药/护理：${c.medicineCount ? c.medicineNotes.join('；') : '暂无记录'}`
    ];

    if (report.baseline) {
      lines.push(
        ``,
        `二、与平时（前${report.baseline.daysCount}天均值）对比`,
        `• 奶量：今日 ${c.totalMilkMl}ml vs 平时 ${report.baseline.avgMilkMl}ml`,
        `• 喝水：今日 ${c.totalWaterMl}ml vs 平时 ${report.baseline.avgWaterMl}ml`,
        `• 夜醒：今日 ${c.nightWakeCount}次 vs 平时 ${report.baseline.avgNightWake}次`,
        `• 大便：今日 ${c.poopCount}次 vs 平时 ${report.baseline.avgPoopCount}次`
      );
    }

    lines.push(``, `三、近3天（${trace.startYMD} 至 ${trace.endYMD}）关键溯源时间线`);
    if (trace.timelineEvents.length === 0) {
      lines.push('暂无异常症状、用药、夜醒或户外事件');
    } else {
      trace.timelineEvents.forEach((r) => {
        lines.push(`${r.date.slice(5)} ${formatRecordTimeDisplay(r)} | ${r.categoryLabel} | ${r.item || ''} ${r.amount || ''}`.trim());
      });
    }

    if (trace.newFoods.length > 0) {
      lines.push(``, `四、近3天新增尝试食物：${trace.newFoods.map((f) => `${f.date.slice(5)} ${f.item}`).join('、')}`);
    }

    return lines.join('\n');
  }

  function escapeCsvCell(val) {
    const s = String(val === null || val === undefined ? '' : val);
    if (/[",\n\r]/.test(s)) {
      return `"${s.replace(/"/g, '""')}"`;
    }
    return s;
  }

  function formatRecordTimeDisplay(r, viewDateYMD) {
    const isNextDay = Boolean(viewDateYMD && r && r.date && r.date !== viewDateYMD);
    const prefix = isNextDay ? '次日 ' : '';
    if (r.category === 'sleep') {
      if (r.time && r.endTime) {
        const endCross = !isNextDay && r.endTime < r.time ? '次日' : '';
        return `${prefix}${r.time}-${endCross}${r.endTime}`;
      }
      if (r.time && r.inProgress) return `${prefix}${r.time} 睡着`;
      if (r.time) return `${prefix}${r.time}-待补`;
      if (r.endTime) return `${prefix}待补-${r.endTime}`;
    }
    return r.time ? `${prefix}${r.time}` : '待补充';
  }

  function formatRecordStatusDisplay(r) {
    if (r.inProgress) return '正在睡';
    if (!r.missingFields || r.missingFields.length === 0) return '已完整';
    const labels = r.missingFields.map((f) => Parser.FIELD_LABELS[f] || f);
    return `缺：${labels.join('、')}`;
  }

  function buildDailyCSV(records, dateYMD) {
    const dayRecords = sortChronologicalAsc(records.filter((r) => getRecordEffectiveDay(r) === dateYMD));
    const header = ['日期', '时间', '类别', '具体内容', '用量/时长/度数', '完整状态', '备注/原话'];
    const rows = dayRecords.map((r) => [
      r.date,
      formatRecordTimeDisplay(r, dateYMD),
      r.categoryLabel,
      r.item || '待补充',
      r.amount || (r.inProgress ? '进行中' : '待补充'),
      formatRecordStatusDisplay(r),
      r.note || r.rawText || ''
    ]);
    const lines = [header, ...rows].map((row) => row.map(escapeCsvCell).join(','));
    return '\uFEFF' + lines.join('\r\n');
  }

  function buildAllDaysSummaryCSV(records, requiredCategories) {
    const summaries = summarizeAllDays(records, requiredCategories);
    const header = ['日期', '饮食汇总', '喝水汇总', '睡觉与夜醒', '拉撒情况', '户外活动', '症状/体温', '吃药/护理', '记录完整度'];
    const rows = summaries.map((s) => [
      s.date,
      s.dietSummaryText,
      s.waterSummaryText,
      `${s.sleepSummaryText} / 夜醒${s.nightWakeSummaryText}`,
      s.diaperSummaryText,
      s.outdoorSummaryText,
      s.symptomSummaryText,
      s.medicineCount ? s.medicineNotes.join('；') : '无',
      s.isComplete
        ? '完整'
        : [
            s.missingCategories.length ? `缺项:${s.missingCategories.map((c) => c.label).join('、')}` : '',
            s.incompleteRecords.length ? `${s.incompleteRecords.length}条待补细节` : ''
          ].filter(Boolean).join('；')
    ]);
    const lines = [header, ...rows].map((row) => row.map(escapeCsvCell).join(','));
    return '\uFEFF' + lines.join('\r\n');
  }

  function buildShareText(records, dateYMD, requiredCategories, babyName) {
    const summary = summarizeDay(records, dateYMD, requiredCategories);
    const name = babyName || '宝宝';
    const lines = [
      `【${name}每日记录 · ${dateYMD}】`,
      `饮食：${summary.dietSummaryText}`,
      `喝水：${summary.waterSummaryText}`,
      `睡觉：${summary.sleepSummaryText}（夜醒 ${summary.nightWakeSummaryText}）`,
      `拉撒：${summary.diaperSummaryText}`,
      `户外：${summary.outdoorSummaryText}`
    ];
    if (summary.symptomCount > 0) {
      lines.push(`症状体温：${summary.symptomNotes.join('；')}`);
    }
    if (summary.medicineCount > 0) {
      lines.push(`用药护理：${summary.medicineNotes.join('；')}`);
    }
    if (summary.missingCategories.length > 0) {
      lines.push(`待补充大项：${summary.missingCategories.map((c) => c.label).join('、')}`);
    }
    lines.push('--- 明细 ---');
    if (summary.dayRecords.length === 0) {
      lines.push('暂无记录');
    } else {
      summary.dayRecords.forEach((r) => {
        lines.push(`${formatRecordTimeDisplay(r, dateYMD)} | ${r.categoryLabel} | ${r.item || '待补'} ${r.amount || ''}`.trim());
      });
    }
    return lines.join('\n');
  }

  function exportBackupJSON(customStorage) {
    const state = loadState(customStorage);
    return JSON.stringify({
      exportedAt: new Date().toISOString(),
      app: 'baby-daily-voice-log',
      version: 2,
      records: state.records,
      diaries: state.diaries || [],
      deletedRecords: state.deletedRecords || {},
      deletedDiaries: state.deletedDiaries || {},
      settings: state.settings
    }, null, 2);
  }

  function importBackupJSON(jsonString, customStorage) {
    const parsed = JSON.parse(jsonString);
    if (!parsed || !Array.isArray(parsed.records)) {
      throw new Error('备份文件格式不正确');
    }
    const normalized = sortRecords(parsed.records.map((r) => normalizeRecord(r)));
    const normalizedDiaries = sortDiaries((Array.isArray(parsed.diaries) ? parsed.diaries : []).map((d) => normalizeDiary(d)));
    const nextState = {
      version: 1,
      records: normalized,
      diaries: normalizedDiaries,
      deletedRecords: parsed.deletedRecords && typeof parsed.deletedRecords === 'object' ? parsed.deletedRecords : {},
      deletedDiaries: parsed.deletedDiaries && typeof parsed.deletedDiaries === 'object' ? parsed.deletedDiaries : {},
      settings: Object.assign({}, DEFAULT_SETTINGS, parsed.settings || {})
    };
    saveState(nextState, customStorage);
    return nextState;
  }

  function recordContentFingerprint(r) {
    return [r.date, r.time, r.endTime, r.category, r.item, r.amount].join('|');
  }

  function mergeRecords(incomingRecords, incomingDeletedMap, customStorage) {
    const state = loadState(customStorage);
    const localMap = {};
    const contentSet = new Set();
    state.records.forEach((r) => {
      const norm = normalizeRecord(r);
      localMap[norm.id] = norm;
      contentSet.add(recordContentFingerprint(norm));
    });

    const deletedMap = Object.assign({}, state.deletedRecords || {});
    if (incomingDeletedMap && typeof incomingDeletedMap === 'object') {
      Object.keys(incomingDeletedMap).forEach((id) => {
        const incDelAt = incomingDeletedMap[id];
        if (!deletedMap[id] || String(incDelAt) > String(deletedMap[id])) {
          deletedMap[id] = incDelAt;
        }
      });
    }

    let addedCount = 0;
    let updatedCount = 0;
    let deletedCount = 0;

    (incomingRecords || []).forEach((rawRec) => {
      const inc = normalizeRecord(rawRec);
      const delAt = deletedMap[inc.id];
      if (delAt && String(delAt) >= String(inc.updatedAt || inc.createdAt || '')) {
        return;
      }

      const existing = localMap[inc.id];
      if (existing) {
        const incTime = String(inc.updatedAt || inc.createdAt || '');
        const locTime = String(existing.updatedAt || existing.createdAt || '');
        if (incTime > locTime) {
          localMap[inc.id] = inc;
          updatedCount += 1;
        }
      } else {
        const fp = recordContentFingerprint(inc);
        if (!contentSet.has(fp)) {
          localMap[inc.id] = inc;
          contentSet.add(fp);
          addedCount += 1;
        }
      }
    });

    // 应用删除标记到本地记录
    Object.keys(deletedMap).forEach((id) => {
      const existing = localMap[id];
      if (existing) {
        const locTime = String(existing.updatedAt || existing.createdAt || '');
        if (String(deletedMap[id]) >= locTime) {
          delete localMap[id];
          deletedCount += 1;
        }
      }
    });

    state.records = sortRecords(Object.values(localMap));
    state.deletedRecords = deletedMap;
    saveState(state, customStorage);
    return { state, addedCount, updatedCount, deletedCount };
  }

  function mergeDiaries(incomingDiaries, incomingDeletedMap, customStorage) {
    const state = loadState(customStorage);
    const localMap = {};
    (state.diaries || []).forEach((d) => {
      const norm = normalizeDiary(d);
      localMap[norm.id] = norm;
    });
    const deletedMap = Object.assign({}, state.deletedDiaries || {});
    if (incomingDeletedMap && typeof incomingDeletedMap === 'object') {
      Object.keys(incomingDeletedMap).forEach((id) => {
        const incDelAt = incomingDeletedMap[id];
        if (!deletedMap[id] || String(incDelAt) > String(deletedMap[id])) {
          deletedMap[id] = incDelAt;
        }
      });
    }
    let diaryAdded = 0;
    let diaryUpdated = 0;
    (incomingDiaries || []).forEach((rawD) => {
      const inc = normalizeDiary(rawD);
      const delAt = deletedMap[inc.id];
      if (delAt && String(delAt) >= String(inc.updatedAt || inc.createdAt || '')) return;
      const existing = localMap[inc.id];
      if (existing) {
        const incT = String(inc.updatedAt || inc.createdAt || '');
        const locT = String(existing.updatedAt || existing.createdAt || '');
        if (incT > locT) {
          localMap[inc.id] = inc;
          diaryUpdated += 1;
        }
      } else {
        localMap[inc.id] = inc;
        diaryAdded += 1;
      }
    });
    Object.keys(deletedMap).forEach((id) => {
      const existing = localMap[id];
      if (existing && String(deletedMap[id]) >= String(existing.updatedAt || existing.createdAt || '')) {
        delete localMap[id];
      }
    });
    state.diaries = sortDiaries(Object.values(localMap));
    state.deletedDiaries = deletedMap;
    saveState(state, customStorage);
    return { state, diaryAdded, diaryUpdated };
  }

  function importMergeBackupJSON(jsonString, customStorage) {
    const parsed = JSON.parse(jsonString);
    if (!parsed || !Array.isArray(parsed.records)) {
      throw new Error('同步文件格式不正确');
    }
    const recRes = mergeRecords(parsed.records, parsed.deletedRecords || {}, customStorage);
    const diaryRes = mergeDiaries(parsed.diaries || [], parsed.deletedDiaries || {}, customStorage);
    return Object.assign({}, recRes, { diaryAdded: diaryRes.diaryAdded, diaryUpdated: diaryRes.diaryUpdated });
  }

  function utf8ToBase64(str) {
    const bytes = encodeURIComponent(str).replace(/%([0-9A-F]{2})/g, (_, p1) => String.fromCharCode(parseInt(p1, 16)));
    if (typeof btoa === 'function') return btoa(bytes);
    return Buffer.from(str, 'utf8').toString('base64');
  }

  function base64ToUtf8(b64) {
    const bin = typeof atob === 'function' ? atob(b64) : Buffer.from(b64, 'base64').toString('binary');
    const pct = Array.prototype.map.call(bin, (ch) => '%' + ('00' + ch.charCodeAt(0).toString(16)).slice(-2)).join('');
    return decodeURIComponent(pct);
  }

  function exportSyncCode(customStorage) {
    const state = loadState(customStorage);
    const payload = {
      v: 2,
      records: state.records.map((r) => {
        if (!r.photos || r.photos.length === 0) return r;
        const copy = Object.assign({}, r);
        delete copy.photos; // 口令保持轻量，大图通过备份文件传
        return copy;
      }),
      diaries: (state.diaries || []).map((d) => {
        const copy = Object.assign({}, d);
        delete copy.photos;
        return copy;
      }),
      deletedRecords: state.deletedRecords || {},
      deletedDiaries: state.deletedDiaries || {}
    };
    return 'BABY_SYNC_V2:' + utf8ToBase64(JSON.stringify(payload));
  }

  function importMergeSyncCode(codeText, customStorage) {
    const trimmed = String(codeText || '').trim();
    const prefix = trimmed.startsWith('BABY_SYNC_V2:')
      ? 'BABY_SYNC_V2:'
      : (trimmed.startsWith('BABY_SYNC_V1:') ? 'BABY_SYNC_V1:' : '');
    if (!prefix) {
      throw new Error('同步口令格式不对，请完整复制对方发来的口令');
    }
    const rawJson = base64ToUtf8(trimmed.slice(prefix.length));
    const parsed = JSON.parse(rawJson);
    if (!parsed || !Array.isArray(parsed.records)) {
      throw new Error('同步口令内容已损坏');
    }
    const recRes = mergeRecords(parsed.records, parsed.deletedRecords || {}, customStorage);
    const diaryRes = mergeDiaries(parsed.diaries || [], parsed.deletedDiaries || {}, customStorage);
    return Object.assign({}, recRes, { diaryAdded: diaryRes.diaryAdded, diaryUpdated: diaryRes.diaryUpdated });
  }

  function getSampleRecords(dateYMD) {
    const d = dateYMD || Parser.formatDateYMD(new Date());
    const yest = Parser.addDaysYMD(d, -1);
    return [
      // 昨天正常基线 + 户外 + 第一次吃新食物
      { date: yest, category: 'diet', time: '08:00', item: '配方奶', amount: '160ml', rawText: '昨天早上8点喝了160毫升配方奶' },
      { date: yest, category: 'diet', time: '12:00', item: '米粉、蛋黄', amount: '半碗', isNewFood: true, rawText: '昨天中午12点第一次吃蛋黄和半碗米粉' },
      { date: yest, category: 'water', time: '14:00', item: '温开水', amount: '40ml', rawText: '昨天下午两点喝水40毫升' },
      { date: yest, category: 'sleep', time: '13:30', endTime: '15:30', durationMinutes: 120, item: '午睡', amount: '2小时', rawText: '昨天下午1点半睡到3点半' },
      { date: yest, category: 'outdoor', time: '16:30', durationMinutes: 45, item: '公园户外', amount: '45分钟', rawText: '昨天下午四点半去公园玩了45分钟' },
      { date: yest, category: 'diaper', time: '18:00', item: '大便(金黄/正常)', amount: '1次', rawText: '昨天傍晚6点大便一次金黄正常' },
      // 今天凌晨夜醒 + 发烧 + 用药 + 退烧对比
      { date: Parser.addDaysYMD(d, 1), category: 'nightWake', time: '02:30', item: '夜醒(哭闹)', amount: '20分钟', durationMinutes: 20, rawText: '凌晨两点半夜醒哭闹20分钟' },
      { date: d, category: 'diet', time: '07:30', item: '配方奶', amount: '120ml', rawText: '早上七点半喝了120毫升配方奶' },
      { date: d, category: 'symptom', time: '09:00', item: '发烧、流鼻涕', amount: '38.6℃', temperature: 38.6, rawText: '早上九点发烧38.6度流鼻涕' },
      { date: d, category: 'medicine', time: '09:15', item: '美林', amount: '5ml', rawText: '九点十五喂了5毫升美林' },
      { date: d, category: 'water', time: '10:00', item: '温开水', amount: '50ml', rawText: '十点喝水50毫升' },
      { date: d, category: 'sleep', time: '10:30', endTime: '12:00', durationMinutes: 90, item: '小睡', amount: '1小时30分钟', rawText: '十点半睡到十二点' },
      { date: d, category: 'symptom', time: '12:15', item: '测体温', amount: '37.3℃', temperature: 37.3, rawText: '十二点十五量体温37.3度' },
      { date: d, category: 'diaper', time: '13:00', item: '大便(偏稀)', amount: '1次', rawText: '下午一点大便一次偏稀' }
    ].map((r) => normalizeRecord(r));
  }

  return {
    STORAGE_KEY,
    DEFAULT_SETTINGS,
    loadState,
    saveState,
    addRecords,
    updateRecord,
    deleteRecord,
    saveDiary,
    deleteDiary,
    updateSettings,
    getQuickOptionLists,
    addQuickOption,
    removeQuickOption,
    resetQuickOptions,
    getRecordEffectiveDay,
    isCrossMidnightNightRecord,
    summarizeDay,
    summarizeAllDays,
    buildComparisonReport,
    buildSymptomTrace,
    buildHandoverTimers,
    getLastRepeatableRecord,
    buildDoctorSummaryText,
    formatRecordTimeDisplay,
    formatRecordStatusDisplay,
    buildDailyCSV,
    buildAllDaysSummaryCSV,
    buildShareText,
    exportBackupJSON,
    importBackupJSON,
    importMergeBackupJSON,
    mergeRecords,
    mergeDiaries,
    exportSyncCode,
    importMergeSyncCode,
    getSampleRecords
  };
});
