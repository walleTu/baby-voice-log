const Parser = require('./parser.js');

const STORAGE_KEY = 'baby_diary_mp_v1';

const DEFAULT_SETTINGS = {
  babyName: '宝宝',
  birthDate: '',
  requiredCategories: ['diet', 'water', 'sleep'],
  customQuickOptions: {},
  cloudCursors: {},
  cloudSync: {
    enabled: false,
    envId: '',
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
  if (typeof wx !== 'undefined' && typeof wx.getStorageSync === 'function') {
    return {
      getItem: (k) => {
        try {
          const val = wx.getStorageSync(k);
          return val ? (typeof val === 'string' ? val : JSON.stringify(val)) : null;
        } catch (_err) {
          return null;
        }
      },
      setItem: (k, v) => {
        wx.setStorageSync(k, v);
      },
      removeItem: (k) => {
        wx.removeStorageSync(k);
      }
    };
  }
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
          cloudSync: Object.assign({}, DEFAULT_SETTINGS.cloudSync)
        })
      };
    }
    const parsed = typeof raw === 'string' ? JSON.parse(raw) : raw;
    return {
      version: 1,
      records: Array.isArray(parsed.records) ? parsed.records : [],
      diaries: Array.isArray(parsed.diaries) ? parsed.diaries : [],
      deletedRecords: parsed.deletedRecords && typeof parsed.deletedRecords === 'object' ? parsed.deletedRecords : {},
      deletedDiaries: parsed.deletedDiaries && typeof parsed.deletedDiaries === 'object' ? parsed.deletedDiaries : {},
      settings: Object.assign({}, DEFAULT_SETTINGS, parsed.settings || {}, {
        cloudCursors: Object.assign({}, (parsed.settings && parsed.settings.cloudCursors) || {}),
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
      cloudCursors: Object.assign({}, (state.settings && state.settings.cloudCursors) || {}),
      cloudSync: Object.assign({}, DEFAULT_SETTINGS.cloudSync, (state.settings && state.settings.cloudSync) || {})
    })
  };
  store.setItem(STORAGE_KEY, JSON.stringify(payload));
  return payload;
}

function normalizeRecord(rec) {
  const next = Object.assign({
    id: rec.id || generateId('rec'),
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
    photos: Array.isArray(rec.photos) && rec.photos.length
      ? rec.photos
      : (Array.isArray(rec.cloudPhotos) ? rec.cloudPhotos.slice() : []),
    cloudPhotos: Array.isArray(rec.cloudPhotos) ? rec.cloudPhotos : [],
    cloudPhotoMap: rec.cloudPhotoMap && typeof rec.cloudPhotoMap === 'object' ? rec.cloudPhotoMap : {},
    note: rec.note || '',
    rawText: rec.rawText || '',
    createdAt: rec.createdAt || new Date().toISOString(),
    updatedAt: rec.updatedAt || rec.createdAt || new Date().toISOString()
  }, rec);

  if (!next.id) next.id = generateId('rec');
  if ((!Array.isArray(next.photos) || next.photos.length === 0) && Array.isArray(next.cloudPhotos) && next.cloudPhotos.length > 0) {
    next.photos = next.cloudPhotos.slice();
  }
  next.categoryLabel = (Parser.CATEGORY_META[next.category] && Parser.CATEGORY_META[next.category].label) || '其他';
  if (next.category === 'symptom' && (next.temperature === null || Number.isNaN(next.temperature)) && next.amount) {
    const parsedTemp = Parser.parseTemperature(next.amount);
    if (parsedTemp !== null) next.temperature = parsedTemp;
  }
  next.missingFields = Parser.computeMissingFields(next);
  next.promptMessage = Parser.buildPromptForMissing(next);
  return next;
}

function normalizeDiary(d) {
  const nowIso = new Date().toISOString();
  const next = Object.assign({
    id: d.id || generateId('diary'),
    date: d.date || Parser.formatDateYMD(new Date()),
    mood: d.mood || '开心',
    title: d.title || '',
    content: d.content || '',
    photos: Array.isArray(d.photos) && d.photos.length
      ? d.photos
      : (Array.isArray(d.cloudPhotos) ? d.cloudPhotos.slice() : []),
    cloudPhotos: Array.isArray(d.cloudPhotos) ? d.cloudPhotos : [],
    cloudPhotoMap: d.cloudPhotoMap && typeof d.cloudPhotoMap === 'object' ? d.cloudPhotoMap : {},
    snapshotSummary: d.snapshotSummary || '',
    createdAt: d.createdAt || nowIso,
    updatedAt: d.updatedAt || d.createdAt || nowIso
  }, d);
  if (!next.id) next.id = generateId('diary');
  if ((!Array.isArray(next.photos) || next.photos.length === 0) && Array.isArray(next.cloudPhotos) && next.cloudPhotos.length > 0) {
    next.photos = next.cloudPhotos.slice();
  }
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

function sortDiaries(diaries) {
  return diaries.slice().sort((a, b) => {
    if (a.date !== b.date) return b.date.localeCompare(a.date);
    return (b.updatedAt || b.createdAt || '').localeCompare(a.updatedAt || a.createdAt || '');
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
  if (!state.deletedRecords || typeof state.deletedRecords !== 'object') state.deletedRecords = {};
  state.deletedRecords[recordId] = new Date().toISOString();
  saveState(state, customStorage);
  return state;
}

/* ---------- 日记增删改查 ---------- */

function saveDiary(diaryInput, customStorage) {
  const state = loadState(customStorage);
  const nowIso = new Date().toISOString();
  let saved = null;
  if (diaryInput.id && state.diaries.some((d) => d.id === diaryInput.id)) {
    state.diaries = sortDiaries(
      state.diaries.map((d) => {
        if (d.id !== diaryInput.id) return d;
        saved = normalizeDiary(Object.assign({}, d, diaryInput, { updatedAt: nowIso }));
        return saved;
      })
    );
  } else {
    saved = normalizeDiary(Object.assign({}, diaryInput, { createdAt: nowIso, updatedAt: nowIso }));
    state.diaries = sortDiaries([saved].concat(state.diaries));
  }
  saveState(state, customStorage);
  return { state, diary: saved };
}

function deleteDiary(diaryId, customStorage) {
  const state = loadState(customStorage);
  state.diaries = state.diaries.filter((d) => d.id !== diaryId);
  if (!state.deletedDiaries || typeof state.deletedDiaries !== 'object') state.deletedDiaries = {};
  state.deletedDiaries[diaryId] = new Date().toISOString();
  saveState(state, customStorage);
  return state;
}

function updateSettings(patch, customStorage) {
  const state = loadState(customStorage);
  state.settings = Object.assign({}, DEFAULT_SETTINGS, state.settings, patch, {
    customQuickOptions: Object.assign(
      {},
      (state.settings && state.settings.customQuickOptions) || {},
      (patch && patch.customQuickOptions) || {}
    ),
    cloudSync: Object.assign({}, DEFAULT_SETTINGS.cloudSync, state.settings.cloudSync || {}, patch.cloudSync || {})
  });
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
  return {
    items,
    amounts,
    hasCustom: Boolean(allCustom[mode])
  };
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
    missingCategories,
    incompleteRecords,
    isComplete: dayRecords.length > 0 && missingCategories.length === 0 && incompleteRecords.length === 0,
    compactLine: [
      dietCount ? `饮食${dietCount}次${totalMilkMl > 0 ? `(奶${totalMilkMl}ml)` : ''}` : '',
      waterCount ? `喝水${totalWaterMl || waterCount}ml` : '',
      sleepCount ? `睡${totalSleepMinutes > 0 ? Parser.formatDurationText(totalSleepMinutes) : '1觉'}` : '',
      nightWakeCount ? `夜醒${nightWakeCount}次` : '',
      maxTemp !== null ? `体温${maxTemp}℃` : ''
    ].filter(Boolean).join(' · ') || '今日暂无量化记录'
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
  const baselineDays = allSummaries.filter((s) => s.date < targetDateYMD).slice(0, 7);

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

  return { current, baseline, alerts };
}

function toRecordDateTimeMs(rec) {
  if (!rec.date) return 0;
  const hm = rec.time || '00:00';
  return new Date(`${rec.date}T${hm}:00`).getTime();
}

function persistLocalPhotos(tempFiles, wxApi) {
  const api = wxApi || (typeof wx !== 'undefined' ? wx : null);
  const fs = api && typeof api.getFileSystemManager === 'function' ? api.getFileSystemManager() : null;
  return (Array.isArray(tempFiles) ? tempFiles : []).map((file) => {
    const src = typeof file === 'string' ? file : (file && file.tempFilePath);
    if (!src) return '';
    if (!fs || typeof fs.saveFileSync !== 'function') return src;
    try {
      return fs.saveFileSync(src);
    } catch (_err) {
      return src;
    }
  }).filter(Boolean);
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

function buildSymptomTrace(records, targetDateYMD) {
  const startYMD = Parser.addDaysYMD(targetDateYMD, -2);
  const windowRecords = sortChronologicalAsc(
    records.filter((r) => {
      const eff = getRecordEffectiveDay(r);
      return (r.date >= startYMD && r.date <= targetDateYMD) || (eff >= startYMD && eff <= targetDateYMD);
    })
  );

  const medicines = windowRecords.filter((r) => r.category === 'medicine');
  const newFoods = windowRecords.filter((r) => r.category === 'diet' && r.isNewFood);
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

  const timelineEvents = windowRecords.filter((r) =>
    ['symptom', 'medicine', 'nightWake', 'outdoor'].includes(r.category) ||
    r.isNewFood ||
    (r.category === 'diaper' && /(偏稀|稀水|水样|蛋花|偏干|干硬|发绿|粘液)/.test(r.item || ''))
  );

  return {
    startYMD,
    endYMD: targetDateYMD,
    medicineIntervals,
    newFoods,
    tempSeries,
    tempTrendText,
    timelineEvents
  };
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
  if (summary.symptomCount > 0) lines.push(`症状体温：${summary.symptomNotes.join('；')}`);
  if (summary.medicineCount > 0) lines.push(`用药护理：${summary.medicineNotes.join('；')}`);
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
      '',
      `二、与平时（前${report.baseline.daysCount}天均值）对比`,
      `• 奶量：今日 ${c.totalMilkMl}ml vs 平时 ${report.baseline.avgMilkMl}ml`,
      `• 喝水：今日 ${c.totalWaterMl}ml vs 平时 ${report.baseline.avgWaterMl}ml`,
      `• 夜醒：今日 ${c.nightWakeCount}次 vs 平时 ${report.baseline.avgNightWake}次`,
      `• 大便：今日 ${c.poopCount}次 vs 平时 ${report.baseline.avgPoopCount}次`
    );
  }

  lines.push('', `三、近3天（${trace.startYMD} 至 ${trace.endYMD}）关键溯源时间线`);
  if (trace.timelineEvents.length === 0) {
    lines.push('暂无异常症状、用药、夜醒或户外事件');
  } else {
    trace.timelineEvents.forEach((r) => {
      lines.push(`${r.date.slice(5)} ${formatRecordTimeDisplay(r)} | ${r.categoryLabel} | ${r.item || ''} ${r.amount || ''}`.trim());
    });
  }

  if (trace.newFoods.length > 0) {
    lines.push('', `四、近3天近距新增尝试食物：${trace.newFoods.map((f) => `${f.date.slice(5)} ${f.item}`).join('、')}`);
  }

  return lines.join('\n');
}

/* ---------- 合并与微信口令同步 ---------- */

function resolveMergedPhotos(existing, inc) {
  const existingMap = (existing && existing.cloudPhotoMap) || {};
  const incMap = (inc && inc.cloudPhotoMap) || {};
  const nextMap = Object.assign({}, existingMap, incMap);
  const cloudToLocal = {};
  Object.keys(nextMap).forEach((loc) => {
    const cid = nextMap[loc];
    if (cid && !cloudToLocal[cid]) cloudToLocal[cid] = loc;
  });

  const incCloud = Array.isArray(inc.cloudPhotos) ? inc.cloudPhotos : [];
  if (incCloud.length > 0) {
    const displayPhotos = incCloud.map((cid) => cloudToLocal[cid] || cid);
    return { photos: displayPhotos, cloudPhotos: incCloud.slice(), cloudPhotoMap: nextMap };
  }
  if (Array.isArray(inc.photos) && inc.photos.length > 0) {
    return { photos: inc.photos.slice(), cloudPhotos: [], cloudPhotoMap: nextMap };
  }
  return { photos: [], cloudPhotos: [], cloudPhotoMap: {} };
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
    if (delAt && String(delAt) >= String(inc.updatedAt || inc.createdAt || '')) return;

    const existing = localMap[inc.id];
    if (existing) {
      const incTime = String(inc.updatedAt || inc.createdAt || '');
      const locTime = String(existing.updatedAt || existing.createdAt || '');
      if (incTime > locTime) {
        const mergedPhotoFields = resolveMergedPhotos(existing, inc);
        localMap[inc.id] = Object.assign({}, inc, mergedPhotoFields);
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

function mergeDiaries(incomingDiaries, incomingDeletedDiaries, customStorage) {
  const state = loadState(customStorage);
  const localMap = {};
  state.diaries.forEach((d) => {
    const norm = normalizeDiary(d);
    localMap[norm.id] = norm;
  });

  const deletedMap = Object.assign({}, state.deletedDiaries || {});
  if (incomingDeletedDiaries && typeof incomingDeletedDiaries === 'object') {
    Object.keys(incomingDeletedDiaries).forEach((id) => {
      const incDelAt = incomingDeletedDiaries[id];
      if (!deletedMap[id] || String(incDelAt) > String(deletedMap[id])) {
        deletedMap[id] = incDelAt;
      }
    });
  }

  let diaryAdded = 0;
  let diaryUpdated = 0;
  let diaryDeleted = 0;

  (incomingDiaries || []).forEach((rawD) => {
    const inc = normalizeDiary(rawD);
    const delAt = deletedMap[inc.id];
    if (delAt && String(delAt) >= String(inc.updatedAt || inc.createdAt || '')) return;

    const existing = localMap[inc.id];
    if (existing) {
      if (String(inc.updatedAt || '') > String(existing.updatedAt || '')) {
        const mergedPhotoFields = resolveMergedPhotos(existing, inc);
        localMap[inc.id] = Object.assign({}, inc, mergedPhotoFields);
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
      diaryDeleted += 1;
    }
  });

  state.diaries = sortDiaries(Object.values(localMap));
  state.deletedDiaries = deletedMap;
  saveState(state, customStorage);
  return { state, diaryAdded, diaryUpdated, diaryDeleted };
}

const B64_CHARS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';

function encodeBytesBase64(bytes) {
  let out = '';
  for (let i = 0; i < bytes.length; i += 3) {
    const b0 = bytes[i];
    const b1 = i + 1 < bytes.length ? bytes[i + 1] : 0;
    const b2 = i + 2 < bytes.length ? bytes[i + 2] : 0;
    out += B64_CHARS[b0 >> 2];
    out += B64_CHARS[((b0 & 3) << 4) | (b1 >> 4)];
    out += i + 1 < bytes.length ? B64_CHARS[((b1 & 15) << 2) | (b2 >> 6)] : '=';
    out += i + 2 < bytes.length ? B64_CHARS[b2 & 63] : '=';
  }
  return out;
}

function decodeBase64Bytes(b64) {
  const clean = String(b64 || '').replace(/[^A-Za-z0-9+/=]/g, '');
  const bytes = [];
  for (let i = 0; i < clean.length; i += 4) {
    const c0 = B64_CHARS.indexOf(clean[i]);
    const c1 = B64_CHARS.indexOf(clean[i + 1]);
    const c2 = clean[i + 2] === '=' ? -1 : B64_CHARS.indexOf(clean[i + 2]);
    const c3 = clean[i + 3] === '=' ? -1 : B64_CHARS.indexOf(clean[i + 3]);
    if (c0 < 0 || c1 < 0) break;
    bytes.push((c0 << 2) | (c1 >> 4));
    if (c2 >= 0) bytes.push(((c1 & 15) << 4) | (c2 >> 2));
    if (c3 >= 0) bytes.push(((c2 & 3) << 6) | c3);
  }
  return bytes;
}

function utf8ToBase64(str) {
  const encoded = encodeURIComponent(str);
  const bytes = [];
  for (let i = 0; i < encoded.length; i++) {
    if (encoded[i] === '%') {
      bytes.push(parseInt(encoded.slice(i + 1, i + 3), 16));
      i += 2;
    } else {
      bytes.push(encoded.charCodeAt(i));
    }
  }
  return encodeBytesBase64(bytes);
}

function base64ToUtf8(b64) {
  const bytes = decodeBase64Bytes(b64);
  let pct = '';
  for (let i = 0; i < bytes.length; i++) {
    pct += '%' + ('00' + bytes[i].toString(16)).slice(-2);
  }
  return decodeURIComponent(pct);
}

function exportSyncCode(customStorage, recentDays) {
  const state = loadState(customStorage);
  let records = state.records || [];
  let diaries = state.diaries || [];
  if (Number(recentDays) > 0) {
    const cutoff = Parser.addDaysYMD(Parser.formatDateYMD(new Date()), -(Number(recentDays) - 1));
    records = records.filter((r) => r.date >= cutoff);
    diaries = diaries.filter((d) => d.date >= cutoff);
  }
  const portableDiaries = diaries.map((d) => ({
    id: d.id,
    date: d.date,
    mood: d.mood,
    title: d.title,
    content: d.content,
    cloudPhotos: d.cloudPhotos || [],
    snapshotSummary: d.snapshotSummary,
    createdAt: d.createdAt,
    updatedAt: d.updatedAt
  }));
  const payload = {
    v: 2,
    records,
    diaries: portableDiaries,
    deletedRecords: state.deletedRecords || {},
    deletedDiaries: state.deletedDiaries || {}
  };
  return 'BABY_SYNC_V2:' + utf8ToBase64(JSON.stringify(payload));
}

function exportBackupJSON(customStorage) {
  const state = loadState(customStorage);
  return JSON.stringify({
    exportedAt: new Date().toISOString(),
    app: 'baby-diary-miniprogram',
    version: 2,
    records: state.records || [],
    diaries: state.diaries || [],
    deletedRecords: state.deletedRecords || {},
    deletedDiaries: state.deletedDiaries || {},
    settings: state.settings
  }, null, 2);
}

function importMergeBackupJSON(jsonString, customStorage) {
  const parsed = JSON.parse(jsonString);
  if (!parsed || !Array.isArray(parsed.records)) {
    throw new Error('备份文件格式不正确');
  }
  const rRes = mergeRecords(parsed.records, parsed.deletedRecords || {}, customStorage);
  const dRes = mergeDiaries(parsed.diaries || [], parsed.deletedDiaries || {}, customStorage);
  return {
    addedCount: rRes.addedCount,
    updatedCount: rRes.updatedCount,
    deletedCount: rRes.deletedCount,
    diaryAdded: dRes.diaryAdded,
    diaryUpdated: dRes.diaryUpdated,
    state: dRes.state
  };
}

function importRestoreBackupJSON(jsonString, customStorage) {
  const parsed = JSON.parse(jsonString);
  if (!parsed || !Array.isArray(parsed.records)) {
    throw new Error('备份文件格式不正确');
  }
  const st = loadState(customStorage);
  const nextState = {
    version: 1,
    records: sortRecords(parsed.records.map((r) => normalizeRecord(r))),
    diaries: sortDiaries((parsed.diaries || []).map((d) => normalizeDiary(d))),
    deletedRecords: parsed.deletedRecords && typeof parsed.deletedRecords === 'object' ? parsed.deletedRecords : {},
    deletedDiaries: parsed.deletedDiaries && typeof parsed.deletedDiaries === 'object' ? parsed.deletedDiaries : {},
    settings: Object.assign({}, DEFAULT_SETTINGS, st.settings, parsed.settings || {})
  };
  saveState(nextState, customStorage);
  return nextState;
}

function importMergeSyncCode(codeText, customStorage) {
  const trimmed = String(codeText || '').trim();
  let rawJson = '';
  if (trimmed.startsWith('BABY_SYNC_V2:')) {
    rawJson = base64ToUtf8(trimmed.slice('BABY_SYNC_V2:'.length));
  } else if (trimmed.startsWith('BABY_SYNC_V1:')) {
    rawJson = base64ToUtf8(trimmed.slice('BABY_SYNC_V1:'.length));
  } else {
    throw new Error('同步口令格式不对，请完整复制对方发来的口令');
  }
  const parsed = JSON.parse(rawJson);
  if (!parsed || !Array.isArray(parsed.records)) {
    throw new Error('同步口令内容已损坏');
  }
  const rRes = mergeRecords(parsed.records, parsed.deletedRecords || {}, customStorage);
  const dRes = mergeDiaries(parsed.diaries || [], parsed.deletedDiaries || {}, customStorage);
  return {
    addedCount: rRes.addedCount,
    updatedCount: rRes.updatedCount,
    deletedCount: rRes.deletedCount,
    diaryAdded: dRes.diaryAdded,
    diaryUpdated: dRes.diaryUpdated,
    state: dRes.state
  };
}

function getSampleRecords(dateYMD) {
  const d = dateYMD || Parser.formatDateYMD(new Date());
  const yest = Parser.addDaysYMD(d, -1);
  return [
    { date: yest, category: 'diet', time: '08:00', item: '配方奶', amount: '160ml', rawText: '昨天早上8点喝了160毫升配方奶' },
    { date: yest, category: 'diet', time: '12:00', item: '米粉、蛋黄', amount: '半碗', isNewFood: true, rawText: '昨天中午12点第一次吃蛋黄和半碗米粉' },
    { date: yest, category: 'water', time: '14:00', item: '温开水', amount: '40ml', rawText: '昨天下午两点喝水40毫升' },
    { date: yest, category: 'sleep', time: '13:30', endTime: '15:30', durationMinutes: 120, item: '午睡', amount: '2小时', rawText: '昨天下午1点半睡到3点半' },
    { date: yest, category: 'outdoor', time: '16:30', durationMinutes: 45, item: '公园户外', amount: '45分钟', rawText: '昨天下午四点半去公园玩了45分钟' },
    { date: yest, category: 'diaper', time: '18:00', item: '大便(金黄/正常)', amount: '1次', rawText: '昨天傍晚6点大便一次金黄正常' },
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

module.exports = {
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
  persistLocalPhotos,
  formatRecordTimeDisplay,
  formatRecordStatusDisplay,
  buildShareText,
  buildDoctorSummaryText,
  mergeRecords,
  mergeDiaries,
  exportSyncCode,
  importMergeSyncCode,
  exportBackupJSON,
  importMergeBackupJSON,
  importRestoreBackupJSON,
  getSampleRecords
};
