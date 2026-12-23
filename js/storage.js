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
    requiredCategories: ['diet', 'water', 'sleep'],
    voicePromptEnabled: true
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

  function generateId() {
    return `rec_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
  }

  function loadState(customStorage) {
    const store = resolveStorage(customStorage);
    try {
      const raw = store.getItem(STORAGE_KEY);
      if (!raw) {
        return {
          version: 1,
          records: [],
          settings: Object.assign({}, DEFAULT_SETTINGS)
        };
      }
      const parsed = JSON.parse(raw);
      return {
        version: 1,
        records: Array.isArray(parsed.records) ? parsed.records : [],
        settings: Object.assign({}, DEFAULT_SETTINGS, parsed.settings || {})
      };
    } catch (_err) {
      return {
        version: 1,
        records: [],
        settings: Object.assign({}, DEFAULT_SETTINGS)
      };
    }
  }

  function saveState(state, customStorage) {
    const store = resolveStorage(customStorage);
    const payload = {
      version: 1,
      records: Array.isArray(state.records) ? state.records : [],
      settings: Object.assign({}, DEFAULT_SETTINGS, state.settings || {})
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
      isVagueItem: Boolean(rec.isVagueItem),
      inProgress: Boolean(rec.inProgress),
      note: rec.note || '',
      rawText: rec.rawText || '',
      createdAt: rec.createdAt || new Date().toISOString()
    }, rec);

    if (!next.id) next.id = generateId();
    next.categoryLabel = (Parser.CATEGORY_META[next.category] && Parser.CATEGORY_META[next.category].label) || '其他';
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
    state.records = sortRecords(
      state.records.map((r) => {
        if (r.id !== recordId) return r;
        updated = normalizeRecord(Object.assign({}, r, patch));
        return updated;
      })
    );
    saveState(state, customStorage);
    return { state, updated };
  }

  function deleteRecord(recordId, customStorage) {
    const state = loadState(customStorage);
    state.records = state.records.filter((r) => r.id !== recordId);
    saveState(state, customStorage);
    return state;
  }

  function updateSettings(patch, customStorage) {
    const state = loadState(customStorage);
    state.settings = Object.assign({}, DEFAULT_SETTINGS, state.settings, patch);
    saveState(state, customStorage);
    return state;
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

    const dayRecords = sortRecords(records.filter((r) => r.date === dateYMD));

    let totalMilkMl = 0;
    let dietCount = 0;
    const dietNotes = [];
    let totalWaterMl = 0;
    let waterCount = 0;
    let totalSleepMinutes = 0;
    let sleepCount = 0;
    let hasSleepingNow = false;
    let diaperCount = 0;
    const diaperNotes = [];
    const otherNotes = [];

    for (const r of dayRecords) {
      if (r.category === 'diet') {
        dietCount += 1;
        totalMilkMl += extractMlNumber(r.amount);
        const label = [r.item, r.amount].filter(Boolean).join(' ');
        if (label) dietNotes.push(label);
      } else if (r.category === 'water') {
        waterCount += 1;
        totalWaterMl += extractMlNumber(r.amount);
      } else if (r.category === 'sleep') {
        sleepCount += 1;
        totalSleepMinutes += Number(r.durationMinutes) || 0;
        if (r.inProgress) hasSleepingNow = true;
      } else if (r.category === 'diaper') {
        diaperCount += 1;
        diaperNotes.push([r.item, r.amount].filter(Boolean).join(' '));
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
      waterCount,
      totalWaterMl,
      waterSummaryText: waterCount
        ? `${waterCount}次${totalWaterMl > 0 ? `（共${totalWaterMl}ml）` : ''}`
        : '未记录',
      sleepCount,
      totalSleepMinutes,
      totalSleepText: totalSleepMinutes > 0
        ? Parser.formatDurationText(totalSleepMinutes)
        : (hasSleepingNow ? '正在睡' : (sleepCount ? '待补时长' : '未记录')),
      sleepSummaryText: sleepCount
        ? `${sleepCount}次${totalSleepMinutes > 0 ? `（${Parser.formatDurationText(totalSleepMinutes)}）` : (hasSleepingNow ? '（正在睡）' : '')}`
        : '未记录',
      diaperCount,
      diaperSummaryText: diaperCount ? `${diaperCount}次（${diaperNotes.join('、')}）` : '未记录',
      otherSummaryText: otherNotes.length ? otherNotes.join('、') : '—',
      missingCategories,
      incompleteRecords,
      isComplete: dayRecords.length > 0 && missingCategories.length === 0 && incompleteRecords.length === 0
    };
  }

  function summarizeAllDays(records, requiredCategories) {
    const dateSet = new Set(records.map((r) => r.date).filter(Boolean));
    const dates = Array.from(dateSet).sort((a, b) => b.localeCompare(a));
    return dates.map((d) => summarizeDay(records, d, requiredCategories));
  }

  function escapeCsvCell(val) {
    const s = String(val === null || val === undefined ? '' : val);
    if (/[",\n\r]/.test(s)) {
      return `"${s.replace(/"/g, '""')}"`;
    }
    return s;
  }

  function formatRecordTimeDisplay(r) {
    if (r.category === 'sleep') {
      if (r.time && r.endTime) return `${r.time}-${r.endTime}`;
      if (r.time && r.inProgress) return `${r.time} 睡着`;
      if (r.time) return `${r.time}-待补`;
      if (r.endTime) return `待补-${r.endTime}`;
    }
    return r.time || '待补充';
  }

  function formatRecordStatusDisplay(r) {
    if (r.inProgress) return '正在睡';
    if (!r.missingFields || r.missingFields.length === 0) return '已完整';
    const labels = r.missingFields.map((f) => Parser.FIELD_LABELS[f] || f);
    return `缺：${labels.join('、')}`;
  }

  function buildDailyCSV(records, dateYMD) {
    const dayRecords = sortRecords(records.filter((r) => r.date === dateYMD));
    const header = ['日期', '时间', '类别', '具体内容', '用量/时长', '完整状态', '备注/原话'];
    const rows = dayRecords.map((r) => [
      r.date,
      formatRecordTimeDisplay(r),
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
    const header = ['日期', '饮食汇总', '饮食明细', '喝水汇总', '睡觉汇总', '大小便', '其他', '记录完整度'];
    const rows = summaries.map((s) => [
      s.date,
      s.dietSummaryText,
      s.dietNotes.join('；') || '—',
      s.waterSummaryText,
      s.sleepSummaryText,
      s.diaperSummaryText,
      s.otherSummaryText,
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
      `睡觉：${summary.sleepSummaryText}`
    ];
    if (summary.diaperCount > 0) {
      lines.push(`大小便：${summary.diaperSummaryText}`);
    }
    if (summary.missingCategories.length > 0) {
      lines.push(`待补充大项：${summary.missingCategories.map((c) => c.label).join('、')}`);
    }
    lines.push('--- 明细 ---');
    if (summary.dayRecords.length === 0) {
      lines.push('暂无记录');
    } else {
      summary.dayRecords.forEach((r) => {
        lines.push(`${formatRecordTimeDisplay(r)} | ${r.categoryLabel} | ${r.item || '待补'} ${r.amount || ''}`.trim());
      });
    }
    return lines.join('\n');
  }

  function exportBackupJSON(customStorage) {
    const state = loadState(customStorage);
    return JSON.stringify({
      exportedAt: new Date().toISOString(),
      app: 'baby-daily-voice-log',
      version: 1,
      records: state.records,
      settings: state.settings
    }, null, 2);
  }

  function importBackupJSON(jsonString, customStorage) {
    const parsed = JSON.parse(jsonString);
    if (!parsed || !Array.isArray(parsed.records)) {
      throw new Error('备份文件格式不正确');
    }
    const normalized = sortRecords(parsed.records.map((r) => normalizeRecord(r)));
    const nextState = {
      version: 1,
      records: normalized,
      settings: Object.assign({}, DEFAULT_SETTINGS, parsed.settings || {})
    };
    saveState(nextState, customStorage);
    return nextState;
  }

  function getSampleRecords(dateYMD) {
    const d = dateYMD || Parser.formatDateYMD(new Date());
    return [
      { date: d, category: 'diet', time: '07:30', item: '配方奶', amount: '150ml', rawText: '早上七点半喝了150毫升配方奶' },
      { date: d, category: 'water', time: '09:00', item: '温开水', amount: '30ml', rawText: '九点喝了30毫升温开水' },
      { date: d, category: 'sleep', time: '09:40', endTime: '11:10', durationMinutes: 90, item: '小睡', amount: '1小时30分钟', rawText: '9点40睡到11点10分' },
      { date: d, category: 'diet', time: '12:00', item: '米粉、南瓜泥', amount: '半碗', rawText: '中午十二点吃了半碗米粉和南瓜泥' },
      { date: d, category: 'diaper', time: '13:15', item: '大便(金黄/正常)', amount: '1次', rawText: '下午1点15分大便一次金黄正常' }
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
    updateSettings,
    summarizeDay,
    summarizeAllDays,
    formatRecordTimeDisplay,
    formatRecordStatusDisplay,
    buildDailyCSV,
    buildAllDaysSummaryCSV,
    buildShareText,
    exportBackupJSON,
    importBackupJSON,
    getSampleRecords
  };
});
