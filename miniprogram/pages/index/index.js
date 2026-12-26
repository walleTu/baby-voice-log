const Parser = require('../../utils/parser.js');
const Storage = require('../../utils/storage.js');
const Voice = require('../../utils/voice.js');

const QUICK_CONFIG = {
  milk: {
    title: '🍼 快捷记喝奶',
    category: 'diet',
    timeLabel: '喝奶时间',
    itemLabel: '奶类名称（可点选或自己改写）',
    itemPlaceholder: '如：配方奶、母乳、爱他美',
    amountLabel: '喝奶量（点选常用或自己填）',
    amountPlaceholder: '直接填奶量，如 135ml',
    unitKind: 'ml',
    items: ['配方奶', '母乳', '牛奶', '夜奶'],
    amounts: ['60ml', '90ml', '120ml', '150ml', '180ml', '210ml'],
    defaultItem: '配方奶',
    defaultAmount: '150ml'
  },
  meal: {
    title: '🍚 快捷记吃饭/辅食',
    category: 'diet',
    timeLabel: '吃饭时间',
    itemLabel: '吃了什么（可直接填具体菜品）',
    itemPlaceholder: '如：番茄炒蛋、山药粥、油麦菜',
    amountLabel: '食量（点选常用或自己填）',
    amountPlaceholder: '直接填食量，如 1小半碗、80g',
    items: ['米饭', '米粉', '面条', '小米粥', '鸡蛋羹', '青菜', '肉菜', '果泥'],
    amounts: ['半碗', '1小碗', '1碗', '几口', '50g', '100g'],
    defaultItem: '米饭',
    defaultAmount: '半碗',
    multiSelect: true,
    supportNewFood: true
  },
  water: {
    title: '💧 快捷记喝水',
    category: 'water',
    timeLabel: '喝水时间',
    itemLabel: '饮水类型（可点选或自己改写）',
    itemPlaceholder: '如：温开水、梨水',
    amountLabel: '喝水量（点选常用或自己填）',
    amountPlaceholder: '直接填水量，如 45ml',
    unitKind: 'ml',
    items: ['温开水', '白开水', '温水'],
    amounts: ['20ml', '30ml', '50ml', '80ml', '100ml'],
    defaultItem: '温开水',
    defaultAmount: '30ml'
  },
  sleep: {
    title: '😴 快捷记睡觉',
    category: 'sleep',
    isSleep: true,
    timeLabel: '入睡时间',
    itemLabel: '睡眠描述（表格“内容”列显示）',
    itemPlaceholder: '如：午睡、小睡、夜觉、抱睡',
    amountLabel: '睡眠时长（点选、自己填或按醒来时间算）',
    amountPlaceholder: '自定义时长，如 45分钟、1小时20分钟',
    unitKind: 'duration',
    items: ['午睡', '小睡', '夜觉'],
    amounts: ['还在睡(计时)', '30分钟', '1小时', '1小时30分钟', '2小时'],
    defaultItem: '小睡',
    defaultAmount: '还在睡(计时)'
  },
  nightWake: {
    title: '🌙 快捷记夜醒',
    category: 'nightWake',
    timeLabel: '夜醒时间',
    itemLabel: '夜醒表现（可点选或自己改写）',
    itemPlaceholder: '如：夜醒哭闹、喝夜奶、翻身哼唧',
    amountLabel: '清醒/安抚时长（点选常用或自己填）',
    amountPlaceholder: '自定义时长，如 10分钟、25分钟',
    unitKind: 'duration',
    items: ['夜醒(哭闹)', '夜醒(喝奶)', '夜醒(惊醒)', '夜醒(翻身)', '夜醒'],
    amounts: ['5分钟', '15分钟', '30分钟', '1小时', '1次'],
    defaultItem: '夜醒(哭闹)',
    defaultAmount: '15分钟'
  },
  diaper: {
    title: '💩 快捷记拉撒',
    category: 'diaper',
    timeLabel: '记录时间',
    itemLabel: '大小便性状（可点选或自己改写）',
    itemPlaceholder: '如：大便金黄偏软、小便较多',
    amountLabel: '次数 / 分量（点选常用或自己填）',
    amountPlaceholder: '自定义分量，如 2次、较多',
    items: ['大便(正常成形)', '大便(金黄)', '大便(偏稀)', '大便(水样)', '大便(干硬)', '大便(发绿)', '小便'],
    amounts: ['1次', '少量', '较多'],
    defaultItem: '大便(正常成形)',
    defaultAmount: '1次'
  },
  outdoor: {
    title: '🌳 快捷记户外',
    category: 'outdoor',
    timeLabel: '外出时间',
    itemLabel: '户外活动内容（可点选或自己改写）',
    itemPlaceholder: '如：公园散步、小区晒太阳',
    amountLabel: '户外时长（点选常用或自己填）',
    amountPlaceholder: '自定义时长，如 40分钟、1小时15分钟',
    unitKind: 'duration',
    items: ['户外活动', '晒太阳', '公园户外', '外出散步', '游泳'],
    amounts: ['20分钟', '30分钟', '45分钟', '1小时', '1小时30分钟'],
    defaultItem: '户外活动',
    defaultAmount: '30分钟'
  },
  symptom: {
    title: '🤒 快捷记体温/症状',
    category: 'symptom',
    timeLabel: '发生时间',
    isSymptom: true,
    items: ['发烧', '咳嗽', '流鼻涕', '鼻塞', '呕吐', '腹泻', '皮疹', '精神差', '出牙'],
    temps: ['不量体温', '36.8℃', '37.3℃', '37.8℃', '38.2℃', '38.5℃', '39.0℃', '39.5℃']
  },
  medicine: {
    title: '💊 快捷记吃药/护理',
    category: 'medicine',
    timeLabel: '用药/护理时间',
    itemLabel: '药品/护理名称（可点选或自己改写）',
    itemPlaceholder: '如：美林、泰诺林、海盐水洗鼻',
    amountLabel: '每次用量（点选常用或自己填）',
    amountPlaceholder: '自定义用量，如 3.5ml、1袋',
    items: ['美林', '泰诺林', '退热贴', '益生菌', '蒙脱石散', '补液盐', '海盐水洗鼻', '雾化', '维生素D'],
    amounts: ['2.5ml', '5ml', '半袋', '1袋', '1粒', '1次'],
    defaultItem: '美林',
    defaultAmount: '5ml'
  }
};

const CATEGORY_OPTIONS = [
  { id: 'diet', label: '饮食' },
  { id: 'water', label: '喝水' },
  { id: 'sleep', label: '睡觉' },
  { id: 'nightWake', label: '夜醒' },
  { id: 'diaper', label: '拉撒' },
  { id: 'outdoor', label: '户外' },
  { id: 'symptom', label: '症状' },
  { id: 'medicine', label: '吃药' },
  { id: 'other', label: '其他' }
];

function computeSleepMinutes(startHM, endHM) {
  if (!startHM || !endHM) return 0;
  const [sh, sm] = startHM.split(':').map(Number);
  const [eh, em] = endHM.split(':').map(Number);
  let diff = (eh * 60 + em) - (sh * 60 + sm);
  if (diff <= 0) diff += 1440;
  return diff;
}

function parseDurationLabel(label) {
  if (!label) return 0;
  const text = String(label).trim();
  if (/^\d+$/.test(text)) return Number(text);
  let total = 0;
  let matched = false;
  const halfH = text.match(/(\d+)个半小时/);
  if (halfH) {
    total += Number(halfH[1]) * 60 + 30;
    matched = true;
  } else {
    const h = text.match(/(\d+(?:\.\d+)?)\s*(?:小时|h)/i);
    if (h) {
      total += Math.round(Number(h[1]) * 60);
      matched = true;
    }
  }
  const m = text.match(/(\d+)\s*(?:分钟|分|min)/i);
  if (m) {
    total += Number(m[1]);
    matched = true;
  }
  if (!matched && /半小时/.test(text)) total += 30;
  return total;
}

function normalizeQuickAmount(cfg, rawValue) {
  const val = String(rawValue || '').trim();
  if (!val || val === '还在睡(计时)') return val;
  if (/^\d+(?:\.\d+)?$/.test(val)) {
    if (cfg && cfg.unitKind === 'duration') {
      return Parser.formatDurationText(Math.round(Number(val)));
    }
    if (cfg && cfg.unitKind === 'ml') {
      return `${val}ml`;
    }
  }
  return val;
}

function addMinutesToHM(startHM, mins) {
  if (!startHM || !mins || mins <= 0) return '';
  const parts = startHM.split(':').map(Number);
  if (parts.length < 2 || Number.isNaN(parts[0]) || Number.isNaN(parts[1])) return '';
  const endT = (parts[0] * 60 + parts[1] + mins) % 1440;
  return `${String(Math.floor(endT / 60)).padStart(2, '0')}:${String(endT % 60).padStart(2, '0')}`;
}

function formatFriendlyDate(ymd) {
  const today = Parser.formatDateYMD(new Date());
  if (ymd === today) return '今天';
  if (ymd === Parser.addDaysYMD(today, -1)) return '昨天';
  const p = ymd.split('-');
  return `${Number(p[1])}月${Number(p[2])}日`;
}

function buildQuickChipsForRecord(rec) {
  const chips = [];
  const missing = rec.missingFields || [];
  if (missing.includes('time') || missing.includes('sleepStart')) {
    chips.push('现在', '10分钟前', '半小时前', '1小时前');
  }
  if (rec.category === 'diet') {
    const itemText = rec.item || '';
    const isMilk = /(奶|母乳|奶粉|牛奶|酸奶)/.test(itemText) && !/(米饭|米粉|粥|面|泥|菜|肉|蛋|吃饭|辅食)/.test(itemText);
    const isSolid = Boolean(itemText) && !isMilk && !rec.isVagueItem;
    if (missing.includes('item')) chips.push('配方奶', '母乳', '米饭', '米粉', '鸡蛋羹', '青菜');
    if (missing.includes('amount')) {
      if (isMilk) chips.push('90ml', '120ml', '150ml', '180ml');
      else if (isSolid || /吃|饭|辅食/.test(rec.rawText || '')) chips.push('半碗', '1小碗', '1碗', '几口', '50g', '100g');
      else chips.push('120ml', '150ml', '半碗', '1碗', '50g');
    }
  } else if (rec.category === 'water' && missing.includes('amount')) {
    chips.push('20ml', '30ml', '50ml', '80ml', '100ml');
  } else if (rec.category === 'sleep' && missing.includes('sleepEndOrDuration')) {
    chips.push('还在睡', '睡了30分钟', '睡了1小时', '睡了1个半小时', '刚刚醒了');
  } else if (rec.category === 'outdoor' && missing.includes('duration')) {
    chips.push('20分钟', '30分钟', '45分钟', '1小时');
  } else if (rec.category === 'symptom' && missing.includes('temperature')) {
    chips.push('37.5度', '38.0度', '38.5度', '39.0度');
  } else if (rec.category === 'medicine') {
    if (missing.includes('item')) chips.push('美林', '泰诺林', '益生菌', '蒙脱石散', '退热贴');
    if (missing.includes('amount')) chips.push('2.5ml', '5ml', '1袋', '半袋', '1次');
  }
  return chips;
}

Page({
  data: {
    selectedDate: '',
    friendlyDate: '今天',
    isToday: true,
    isGentleMissingMode: true,
    handoverItems: [],
    repeatHint: null,
    summary: {},
    activeSleepElapsed: '',
    dietMissing: false,
    waterMissing: false,
    sleepMissing: false,
    diaperMissing: false,
    outdoorMissing: false,
    dietHeroVal: '未记录',
    waterHeroVal: '未记录',
    dietSubText: '点此记奶/吃饭',
    waterSubText: '点此快捷记',
    symptomMainVal: '无异常',
    supplementTarget: null,
    supplementChips: [],
    otherIncomplete: [],
    missingCategoriesText: '',
    dailyFilter: 'all',
    filters: [
      { id: 'all', label: '全部' },
      { id: 'intake', label: '吃喝' },
      { id: 'rest', label: '睡/夜醒' },
      { id: 'diaper', label: '拉撒' },
      { id: 'outdoor', label: '户外' },
      { id: 'health', label: '症状/药' }
    ],
    filteredRecords: [],
    utteranceText: '',
    voiceListening: false,
    voiceStatusText: '',
    voiceLiveText: '',
    // Quick Add
    showQuickAdd: false,
    quickAddMode: '',
    quickAddTitle: '',
    qaDate: '',
    qaTime: '',
    qaNightHint: '',
    qaTimeLabel: '时间',
    qaIsSymptom: false,
    qaIsSleep: false,
    qaMultiSelect: false,
    qaSupportNewFood: false,
    qaSupportPhotos: false,
    qaPhotos: [],
    qaLastRepeat: null,
    qaItemLabel: '',
    qaItemPlaceholder: '',
    qaAmountLabel: '',
    qaAmountPlaceholder: '',
    qaItemOptions: [],
    qaAmountOptions: [],
    qaItem: '',
    qaAmount: '',
    qaCustomAmount: '',
    qaWakeTime: '',
    qaAmountCanSave: false,
    qaManageMode: false,
    qaHasCustom: false,
    qaAddingField: '',
    qaNewOptionText: '',
    qaNewFood: false,
    qaNote: '',
    qaSymptoms: [],
    qaTempPresets: [],
    qaTemp: 38.0,
    qaTempStr: '38.0℃',
    qaNoTemp: false,
    // Edit
    showEdit: false,
    editForm: {},
    categoryOptions: CATEGORY_OPTIONS,
    editCatIndex: 0,
    // Batch multi-entry
    showBatch: false,
    batchDate: '',
    batchText: '',
    batchTitle: '📋 一次记多条',
    batchDefaultCategory: 'diet',
    batchDefaultMode: '',
    batchDefaultItem: '',
    batchTextPlaceholder: '每行一条或连续写，例如：\n08:00 喝配方奶 150ml\n10:30 喝水 40ml\n11:00 午睡到 12:30',
    batchRows: [],
    voiceTarget: 'bottom'
  },

  activeSupplementId: null,
  voiceTarget: 'bottom',
  voiceSession: null,

  onLoad() {
    const app = getApp();
    this.setData({
      selectedDate: (app && app.globalData.selectedDate) || Parser.formatDateYMD(new Date())
    });
    this.initVoiceSession();
    this.refreshView();
  },

  onHide() {
    if (this.voiceSession) this.voiceSession.holdCancel();
  },

  onUnload() {
    if (this.voiceSession) this.voiceSession.destroy();
  },

  initVoiceSession() {
    if (this.voiceSession) return;
    this.voiceSession = Voice.createVoiceSession({
      onStatusChange: ({ listening, statusText, liveText }) => {
        this.setData({
          voiceListening: listening,
          voiceStatusText: statusText || '',
          voiceLiveText: liveText || ''
        });
      },
      onResult: (finalText) => {
        if (this.voiceTarget === 'batch') {
          const prev = String(this.data.batchText || '').trim();
          const nextText = prev ? `${prev}\n${finalText}` : finalText;
          this.setData({ batchText: nextText });
          this.applyBatchTextParse(nextText);
          return;
        }
        this.processTextInput(finalText);
      },
      onError: (message) => {
        wx.showToast({ title: message || '语音识别失败', icon: 'none' });
      }
    });
  },

  onVoiceTouchStart() {
    this.voiceTarget = 'bottom';
    this.setData({ voiceTarget: 'bottom' });
    this.initVoiceSession();
    this.voiceSession.holdStart();
  },

  onBatchVoiceTouchStart() {
    this.voiceTarget = 'batch';
    this.setData({ voiceTarget: 'batch' });
    this.initVoiceSession();
    this.voiceSession.holdStart();
  },

  onVoiceTouchEnd() {
    if (this.voiceSession) this.voiceSession.holdEnd();
  },

  onVoiceTouchCancel() {
    if (this.voiceSession) this.voiceSession.holdCancel();
  },

  onShow() {
    const app = getApp();
    if (app && app.globalData.selectedDate && app.globalData.selectedDate !== this.data.selectedDate) {
      this.setData({ selectedDate: app.globalData.selectedDate });
    }
    this.refreshView();
    if (app && typeof app.triggerBackgroundSync === 'function') {
      app.triggerBackgroundSync().then((res) => {
        if (res && res.ok && (res.addedCount > 0 || res.updatedCount > 0 || res.deletedCount > 0 || res.photosCached > 0)) {
          this.refreshView();
        }
      });
    }
  },

  async onPullDownRefresh() {
    const app = getApp();
    try {
      if (app && typeof app.triggerBackgroundSync === 'function') {
        const res = await app.triggerBackgroundSync();
        this.refreshView();
        if (res && res.ok) {
          const totalChanges = (res.addedCount || 0) + (res.updatedCount || 0) + (res.deletedCount || 0);
          wx.showToast({
            title: totalChanges > 0 ? `已同步 ${totalChanges} 条更新` : '已是最新记录',
            icon: 'success'
          });
        } else if (res && !res.ok) {
          wx.showToast({ title: '同步失败，请去同步设置查看原因', icon: 'none' });
        } else {
          wx.showToast({ title: '已刷新（未开启云同步）', icon: 'none' });
        }
      }
    } finally {
      wx.stopPullDownRefresh();
    }
  },

  noop() {},

  refreshView() {
    const state = Storage.loadState();
    const date = this.data.selectedDate || Parser.formatDateYMD(new Date());
    const app = getApp();
    if (app) app.globalData.selectedDate = date;

    const reqCats = state.settings.requiredCategories || ['diet', 'water', 'sleep'];
    const reqSet = new Set(reqCats);
    const summary = Storage.summarizeDay(state.records, date, reqCats);
    const now = new Date();
    const todayYMD = Parser.formatDateYMD(now);
    const isToday = date === todayYMD;
    const isGentleMissingMode = isToday && now.getHours() < 18;
    const handoverItems = isToday ? Storage.buildHandoverTimers(state.records, now) : [];
    const repeatHint = Storage.getLastRepeatableRecord(state.records);

    let elapsed = '';
    if (summary.activeSleepRecord && summary.activeSleepRecord.time && isToday) {
      const mins = computeSleepMinutes(summary.activeSleepRecord.time, Parser.formatTimeHM(now));
      if (mins > 0 && mins < 720) elapsed = `，已睡 ${Parser.formatDurationText(mins)}`;
    }

    let supplementTarget = null;
    if (this.activeSupplementId) {
      supplementTarget = summary.dayRecords.find((r) => r.id === this.activeSupplementId && r.missingFields && r.missingFields.length > 0) || null;
      if (!supplementTarget) this.activeSupplementId = null;
    }

    const otherIncomplete = summary.incompleteRecords.filter((r) => r.id !== this.activeSupplementId);

    const f = this.data.dailyFilter;
    const filtered = summary.dayRecords
      .filter((rec) => {
        if (f === 'all') return true;
        if (f === 'intake') return rec.category === 'diet' || rec.category === 'water';
        if (f === 'rest') return rec.category === 'sleep' || rec.category === 'nightWake';
        if (f === 'diaper') return rec.category === 'diaper';
        if (f === 'outdoor') return rec.category === 'outdoor';
        if (f === 'health') return rec.category === 'symptom' || rec.category === 'medicine';
        return true;
      })
      .map((r) => {
        const meta = Parser.CATEGORY_META[r.category] || Parser.CATEGORY_META.other;
        return Object.assign({}, r, {
          badgeClass: meta.badgeClass,
          timeDisplay: Storage.formatRecordTimeDisplay(r, date),
          amountDisplay: r.amount || (r.inProgress ? '进行中' : '待补充'),
          statusDisplay: Storage.formatRecordStatusDisplay(r),
          hasMissing: Boolean(r.missingFields && r.missingFields.length > 0),
          isFever: r.category === 'symptom' && r.temperature >= 37.3
        });
      });

    const milkCount = summary.dayRecords.filter((r) => r.category === 'diet' && /(奶|乳)/.test(r.item || '')).length;
    const solidCount = Math.max(0, summary.dietCount - milkCount);
    const dietHeroVal = summary.dietCount
      ? (summary.totalMilkMl > 0 ? `${summary.totalMilkMl}ml` : `${summary.dietCount}次`)
      : '未记录';
    const dietSubText = summary.dietCount
      ? (summary.totalMilkMl > 0
          ? (solidCount > 0 ? `奶${milkCount}次 · 辅食${solidCount}次` : `喝奶共${milkCount}次`)
          : (summary.dietNotes[0] || `共${summary.dietCount}次`))
      : '点此记奶/吃饭';
    const waterHeroVal = summary.waterCount
      ? (summary.totalWaterMl > 0 ? `${summary.totalWaterMl}ml` : `${summary.waterCount}次`)
      : '未记录';

    this.setData({
      friendlyDate: formatFriendlyDate(date),
      isToday,
      isGentleMissingMode,
      handoverItems,
      repeatHint,
      summary,
      activeSleepElapsed: elapsed,
      dietMissing: reqSet.has('diet') && summary.dietCount === 0,
      waterMissing: reqSet.has('water') && summary.waterCount === 0,
      sleepMissing: reqSet.has('sleep') && summary.sleepCount === 0,
      diaperMissing: reqSet.has('diaper') && summary.diaperCount === 0,
      outdoorMissing: reqSet.has('outdoor') && summary.outdoorCount === 0,
      dietHeroVal,
      waterHeroVal,
      dietSubText,
      waterSubText: summary.waterCount
        ? `共${summary.waterCount}次`
        : '点此快捷记',
      symptomMainVal: summary.symptomCount
        ? (summary.maxTemp !== null ? `最高${summary.maxTemp}℃` : `${summary.symptomCount}项症状`)
        : '无异常',
      supplementTarget,
      supplementChips: supplementTarget ? buildQuickChipsForRecord(supplementTarget) : [],
      otherIncomplete,
      missingCategoriesText: summary.missingCategories.map((c) => c.label).join('、'),
      filteredRecords: filtered
    });
  },

  syncAfterChange() {
    this.refreshView();
    const app = getApp();
    if (app && typeof app.triggerBackgroundSync === 'function') {
      app.triggerBackgroundSync();
    }
  },

  onPrevDay() {
    this.activeSupplementId = null;
    this.setData({ selectedDate: Parser.addDaysYMD(this.data.selectedDate, -1) });
    this.refreshView();
  },

  onNextDay() {
    this.activeSupplementId = null;
    this.setData({ selectedDate: Parser.addDaysYMD(this.data.selectedDate, 1) });
    this.refreshView();
  },

  onDateChange(e) {
    this.activeSupplementId = null;
    this.setData({ selectedDate: e.detail.value });
    this.refreshView();
  },

  onWakeUpNow() {
    const rec = this.data.summary.activeSleepRecord;
    if (!rec) return;
    const nowHM = Parser.formatTimeHM(new Date());
    const mins = rec.time ? computeSleepMinutes(rec.time, nowHM) : 0;
    Storage.updateRecord(rec.id, {
      endTime: nowHM,
      durationMinutes: mins,
      amount: mins > 0 ? Parser.formatDurationText(mins) : '已醒',
      inProgress: false
    });
    this.syncAfterChange();
    wx.showToast({ title: `醒来 ${nowHM}`, icon: 'success' });
  },

  onTapSummaryCard(e) {
    const cat = e.currentTarget.dataset.cat;
    const mode = e.currentTarget.dataset.mode;
    const incomplete = (this.data.summary.incompleteRecords || []).find((r) => r.category === cat);
    if (incomplete) {
      this.activeSupplementId = incomplete.id;
      this.refreshView();
      return;
    }
    this.openQuickAddByMode(mode);
  },

  onTapMissingCategory(e) {
    const cat = e.currentTarget.dataset.cat;
    const map = { diet: 'milk', water: 'water', sleep: 'sleep', diaper: 'diaper', outdoor: 'outdoor' };
    this.openQuickAddByMode(map[cat] || 'milk');
  },

  onTapFocusIncomplete(e) {
    this.activeSupplementId = e.currentTarget.dataset.id;
    this.refreshView();
  },

  onDismissSupplement() {
    this.activeSupplementId = null;
    this.refreshView();
  },

  onTapSupplementChip(e) {
    this.processTextInput(e.currentTarget.dataset.chip);
  },

  onChangeFilter(e) {
    this.setData({ dailyFilter: e.currentTarget.dataset.filter });
    this.refreshView();
  },

  onCopyToday() {
    const st = Storage.loadState();
    const text = Storage.buildShareText(
      st.records,
      this.data.selectedDate,
      st.settings.requiredCategories,
      st.settings.babyName
    );
    wx.setClipboardData({
      data: text,
      success: () => wx.showToast({ title: '已复制今日记录', icon: 'success' })
    });
  },

  onGoDiary() {
    wx.switchTab({ url: '/pages/diary/diary' });
  },

  onLoadSample() {
    Storage.addRecords(Storage.getSampleRecords(this.data.selectedDate));
    this.syncAfterChange();
    wx.showToast({ title: '已填入2天示例', icon: 'success' });
  },

  onInputUtterance(e) {
    this.setData({ utteranceText: e.detail.value });
  },

  onSubmitUtterance() {
    this.processTextInput(this.data.utteranceText);
  },

  processTextInput(rawText) {
    const text = String(rawText || '').trim();
    if (!text) {
      wx.showToast({ title: '请先输入或语音说内容', icon: 'none' });
      return;
    }

    const state = Storage.loadState();
    const preParsed = Parser.parseUtterance(text, { now: new Date(), defaultDate: this.data.selectedDate });
    if (this.activeSupplementId && preParsed.records.length < 2) {
      const target = state.records.find((r) => r.id === this.activeSupplementId);
      if (target) {
        const beforeSig = JSON.stringify([target.time, target.endTime, target.item, target.amount, target.inProgress, target.missingFields]);
        const nextRec = Parser.applySupplement(target, text, new Date());
        const afterSig = JSON.stringify([nextRec.time, nextRec.endTime, nextRec.item, nextRec.amount, nextRec.inProgress, nextRec.missingFields]);
        if (beforeSig !== afterSig) {
          Storage.updateRecord(target.id, nextRec);
          this.setData({ utteranceText: '' });
          if (nextRec.missingFields.length === 0) {
            const afterState = Storage.loadState();
            const sumAfter = Storage.summarizeDay(afterState.records, this.data.selectedDate, afterState.settings.requiredCategories);
            this.activeSupplementId = sumAfter.incompleteRecords[0] ? sumAfter.incompleteRecords[0].id : null;
            wx.showToast({ title: '已补充完整', icon: 'success' });
          } else {
            wx.showToast({ title: '已部分补充', icon: 'none' });
          }
          this.syncAfterChange();
          return;
        }
      }
    }

    const parsed = preParsed;
    if (parsed.unrecognized || parsed.records.length === 0) {
      wx.showToast({ title: '未识别出记录，可点快捷标签或记多条', icon: 'none' });
      return;
    }

    const res = Storage.addRecords(parsed.records);
    this.setData({ utteranceText: '' });
    if (res.added.length > 0 && res.added[0].date) {
      const effDay = Storage.getRecordEffectiveDay(res.added[0]);
      this.setData({ selectedDate: effDay || res.added[0].date });
    }
    const firstInc = res.added.find((r) => r.missingFields && r.missingFields.length > 0);
    this.activeSupplementId = firstInc ? firstInc.id : null;
    this.syncAfterChange();
    const count = res.added.length;
    wx.showToast({
      title: count > 1
        ? (firstInc ? `已一次记入${count}条，部分待补` : `已一次记入${count}条记录`)
        : (firstInc ? '已入表，请补充缺漏' : '已记入表格'),
      icon: firstInc ? 'none' : 'success'
    });
  },

  /* ---------- 快捷添加 ---------- */
  onOpenQuickAdd(e) {
    this.openQuickAddByMode(e.currentTarget.dataset.mode);
  },

  onSwitchDietMode(e) {
    const mode = e.currentTarget.dataset.mode;
    if (mode && mode !== this.data.quickAddMode) {
      this.openQuickAddByMode(mode);
    }
  },

  onRepeatLastQuick() {
    const hint = this.data.repeatHint;
    if (!hint || !hint.record) return;
    this.saveQuickRepeatFromSource(hint.record);
  },

  onRepeatModeLast() {
    const rep = this.data.qaLastRepeat;
    if (!rep || !rep.record) return;
    this.saveQuickRepeatFromSource(rep.record, true);
  },

  saveQuickRepeatFromSource(src, closeModal) {
    const now = new Date();
    const date = this.data.isToday ? Parser.formatDateYMD(now) : (this.data.selectedDate || Parser.formatDateYMD(now));
    const time = Parser.formatTimeHM(now);
    const nextRec = {
      date,
      time,
      category: src.category,
      item: src.item || '',
      amount: src.amount || '',
      durationMinutes: Number(src.durationMinutes) || 0,
      temperature: src.temperature !== undefined ? src.temperature : null,
      isNewFood: false,
      note: ''
    };
    if (src.category === 'sleep' && nextRec.durationMinutes > 0) {
      nextRec.endTime = addMinutesToHM(time, nextRec.durationMinutes);
    }
    Storage.addRecords([nextRec]);
    this.activeSupplementId = null;
    const effDay = Storage.getRecordEffectiveDay(nextRec) || date;
    if (closeModal) {
      this.setData({ showQuickAdd: false, qaManageMode: false, qaAddingField: '', selectedDate: effDay });
    }
    this.syncAfterChange();
    const crossHint = effDay !== date ? `（已归入${effDay.slice(5)}夜间）` : '';
    wx.showToast({ title: `已再记 ${src.item}${crossHint}`, icon: 'success' });
  },

  findLastRecordForMode(mode) {
    const cfg = QUICK_CONFIG[mode];
    if (!cfg) return null;
    const all = Storage.loadState().records || [];
    const sorted = all.slice().sort((a, b) => {
      if (a.date !== b.date) return b.date.localeCompare(a.date);
      const ta = a.time || '00:00';
      const tb = b.time || '00:00';
      if (ta !== tb) return tb.localeCompare(ta);
      return (b.createdAt || '').localeCompare(a.createdAt || '');
    });
    const rec = sorted.find((r) => {
      if (r.category !== cfg.category || !r.item || r.inProgress) return false;
      if (mode === 'milk') return /(奶|乳)/.test(r.item);
      if (mode === 'meal') return !/(奶|乳)/.test(r.item);
      return true;
    });
    if (!rec) return null;
    return {
      record: rec,
      label: `${rec.item}${rec.amount ? ' · ' + rec.amount : ''}`
    };
  },

  refreshQuickOptionsForMode(mode, overrides = {}) {
    const cfg = QUICK_CONFIG[mode];
    if (!cfg) return;
    const lists = Storage.getQuickOptionLists(mode, cfg.items || [], cfg.amounts || []);
    if (cfg.isSymptom) {
      const prevSelected = new Set(
        overrides.selectedSymptoms ||
        this.data.qaSymptoms.filter((s) => s.selected).map((s) => s.name)
      );
      this.setData({
        qaSymptoms: lists.items.map((name) => ({ name, selected: prevSelected.has(name) })),
        qaHasCustom: lists.hasCustom
      });
      return lists;
    }

    const activeItem = overrides.qaItem !== undefined ? overrides.qaItem : this.data.qaItem;
    const picked = String(activeItem || '').split(/[、，,]+/).map((s) => s.trim()).filter(Boolean);
    const activeAmount = overrides.qaAmount !== undefined ? overrides.qaAmount : this.data.qaAmount;
    const customAmt = overrides.qaCustomAmount !== undefined ? overrides.qaCustomAmount : this.data.qaCustomAmount;
    const normCustom = normalizeQuickAmount(cfg, customAmt);

    this.setData({
      qaItemOptions: lists.items.map((it) => ({
        name: it,
        selected: cfg.multiSelect ? picked.includes(it) : activeItem === it
      })),
      qaAmountOptions: lists.amounts,
      qaHasCustom: lists.hasCustom,
      qaAmountCanSave: Boolean(normCustom && normCustom !== '还在睡(计时)' && !lists.amounts.includes(normCustom)),
      qaAmount: activeAmount
    });
    return lists;
  },

  openQuickAddByMode(mode) {
    const cfg = QUICK_CONFIG[mode];
    if (!cfg) return;
    const lists = Storage.getQuickOptionLists(mode, cfg.items || [], cfg.amounts || []);
    const nowTime = Parser.formatTimeHM(new Date());
    const qaLastRepeat = this.findLastRecordForMode(mode);

    if (cfg.isSymptom) {
      const defaultSym = lists.items.includes('发烧') ? '发烧' : (lists.items[0] || '');
      this.setData({
        showQuickAdd: true,
        quickAddMode: mode,
        quickAddTitle: cfg.title,
        qaDate: this.data.selectedDate,
        qaTime: nowTime,
        qaTimeLabel: cfg.timeLabel || '时间',
        qaIsSymptom: true,
        qaIsSleep: false,
        qaSupportPhotos: true,
        qaPhotos: [],
        qaLastRepeat,
        qaSymptoms: lists.items.map((s) => ({ name: s, selected: s === defaultSym })),
        qaTempPresets: cfg.temps,
        qaTemp: 38.0,
        qaTempStr: '38.0℃',
        qaNoTemp: false,
        qaManageMode: false,
        qaHasCustom: lists.hasCustom,
        qaAddingField: '',
        qaNewOptionText: '',
        qaNote: ''
      });
      return;
    }

    const defaultItem = lists.items.includes(cfg.defaultItem) ? cfg.defaultItem : (lists.items[0] || cfg.defaultItem);
    const defaultAmt = lists.amounts.includes(cfg.defaultAmount) ? cfg.defaultAmount : (lists.amounts[0] || cfg.defaultAmount);
    const initialWake = cfg.isSleep && defaultAmt !== '还在睡(计时)'
      ? addMinutesToHM(nowTime, parseDurationLabel(defaultAmt))
      : '';

    this.setData({
      showQuickAdd: true,
      quickAddMode: mode,
      quickAddTitle: cfg.title,
      qaDate: this.data.selectedDate,
      qaTime: nowTime,
      qaNightHint: this.buildQaNightHint(cfg.category, this.data.selectedDate, nowTime),
      qaTimeLabel: cfg.timeLabel || '时间',
      qaIsSymptom: false,
      qaIsSleep: Boolean(cfg.isSleep),
      qaMultiSelect: Boolean(cfg.multiSelect),
      qaSupportNewFood: Boolean(cfg.supportNewFood),
      qaSupportPhotos: cfg.category === 'diaper',
      qaPhotos: [],
      qaLastRepeat,
      qaItemLabel: cfg.itemLabel || '内容说明（表格“内容”列显示）',
      qaItemPlaceholder: cfg.itemPlaceholder || '可直接修改或补充',
      qaAmountLabel: cfg.amountLabel || '用量 / 时长',
      qaAmountPlaceholder: cfg.amountPlaceholder || '也可直接在这里自己填写',
      qaItemOptions: lists.items.map((it) => ({ name: it, selected: it === defaultItem })),
      qaAmountOptions: lists.amounts,
      qaItem: defaultItem,
      qaAmount: defaultAmt,
      qaCustomAmount: '',
      qaWakeTime: initialWake,
      qaAmountCanSave: false,
      qaManageMode: false,
      qaHasCustom: lists.hasCustom,
      qaAddingField: '',
      qaNewOptionText: '',
      qaNewFood: false,
      qaNote: ''
    });
  },

  onCloseQuickAdd() {
    this.setData({ showQuickAdd: false, qaManageMode: false, qaAddingField: '' });
  },

  buildQaNightHint(category, dateStr, timeStr) {
    if (category !== 'sleep' && category !== 'nightWake') return '';
    const sample = { category, date: dateStr, time: timeStr };
    if (!Storage.isCrossMidnightNightRecord(sample)) return '';
    const effDay = Storage.getRecordEffectiveDay(sample);
    return `🌙 凌晨0~6点的睡觉/夜醒按前晚统计，本条将归入 ${effDay} 夜间（显示为“次日 ${timeStr}”）`;
  },

  onQaDateChange(e) {
    const newDate = e.detail.value;
    const cfg = QUICK_CONFIG[this.data.quickAddMode];
    this.setData({
      qaDate: newDate,
      qaNightHint: this.buildQaNightHint(cfg ? cfg.category : '', newDate, this.data.qaTime)
    });
  },

  onQaTimeChange(e) {
    const newTime = e.detail.value;
    const cfg = QUICK_CONFIG[this.data.quickAddMode];
    const patch = {
      qaTime: newTime,
      qaNightHint: this.buildQaNightHint(cfg ? cfg.category : '', this.data.qaDate, newTime)
    };
    if (this.data.qaIsSleep && this.data.qaAmount && this.data.qaAmount !== '还在睡(计时)') {
      const mins = parseDurationLabel(this.data.qaAmount);
      if (mins > 0) patch.qaWakeTime = addMinutesToHM(newTime, mins);
    }
    this.setData(patch);
  },

  onQaItemInput(e) {
    const val = e.detail.value;
    const picked = val.split(/[、，,]+/).map((s) => s.trim()).filter(Boolean);
    this.setData({
      qaItem: val,
      qaItemOptions: this.data.qaItemOptions.map((o) => ({ name: o.name, selected: picked.includes(o.name) }))
    });
  },

  onQaNoteInput(e) { this.setData({ qaNote: e.detail.value }); },

  onSelectQaItem(e) {
    const name = e.currentTarget.dataset.item;
    if (this.data.qaMultiSelect) {
      const curr = String(this.data.qaItem || '').split(/[、，,]+/).map((s) => s.trim()).filter(Boolean);
      const idx = curr.indexOf(name);
      if (idx >= 0) curr.splice(idx, 1);
      else curr.push(name);
      const nextStr = curr.join('、');
      this.setData({
        qaItem: nextStr,
        qaItemOptions: this.data.qaItemOptions.map((o) => ({ name: o.name, selected: curr.includes(o.name) }))
      });
    } else {
      this.setData({
        qaItem: name,
        qaItemOptions: this.data.qaItemOptions.map((o) => ({ name: o.name, selected: o.name === name }))
      });
    }
  },

  onSelectQaAmount(e) {
    const amt = e.currentTarget.dataset.amt;
    const patch = {
      qaAmount: amt,
      qaCustomAmount: amt === '还在睡(计时)' ? '' : amt,
      qaAmountCanSave: false
    };
    if (this.data.qaIsSleep) {
      if (amt === '还在睡(计时)') {
        patch.qaWakeTime = '';
      } else {
        const mins = parseDurationLabel(amt);
        patch.qaWakeTime = mins > 0 ? addMinutesToHM(this.data.qaTime, mins) : '';
      }
    }
    this.setData(patch);
  },

  onQaCustomAmountInput(e) {
    const raw = e.detail.value;
    const cfg = QUICK_CONFIG[this.data.quickAddMode];
    const norm = normalizeQuickAmount(cfg, raw);
    const patch = {
      qaCustomAmount: raw,
      qaAmount: norm || raw,
      qaAmountCanSave: Boolean(norm && norm !== '还在睡(计时)' && !this.data.qaAmountOptions.includes(norm))
    };
    if (this.data.qaIsSleep) {
      const mins = parseDurationLabel(norm);
      patch.qaWakeTime = mins > 0 ? addMinutesToHM(this.data.qaTime, mins) : '';
    }
    this.setData(patch);
  },

  onQaWakeTimeChange(e) {
    const wakeHM = e.detail.value;
    const mins = computeSleepMinutes(this.data.qaTime, wakeHM);
    const label = mins > 0 ? Parser.formatDurationText(mins) : '';
    this.setData({
      qaWakeTime: wakeHM,
      qaAmount: label,
      qaCustomAmount: label,
      qaAmountCanSave: Boolean(label && !this.data.qaAmountOptions.includes(label))
    });
  },

  onToggleQaManage() {
    this.setData({
      qaManageMode: !this.data.qaManageMode,
      qaAddingField: ''
    });
  },

  onStartAddQaOption(e) {
    const field = e.currentTarget.dataset.field;
    this.setData({
      qaAddingField: field,
      qaNewOptionText: ''
    });
  },

  onQaNewOptionInput(e) {
    this.setData({ qaNewOptionText: e.detail.value });
  },

  onCancelAddQaOption() {
    this.setData({ qaAddingField: '', qaNewOptionText: '' });
  },

  onConfirmAddQaOption() {
    const mode = this.data.quickAddMode;
    const field = this.data.qaAddingField;
    const cfg = QUICK_CONFIG[mode];
    if (!cfg || !field) return;
    let val = String(this.data.qaNewOptionText || '').trim();
    if (!val) {
      wx.showToast({ title: '请先输入内容', icon: 'none' });
      return;
    }
    if (field === 'amounts') val = normalizeQuickAmount(cfg, val);
    Storage.addQuickOption(mode, field, val);

    if (cfg.isSymptom) {
      const selected = this.data.qaSymptoms.filter((s) => s.selected).map((s) => s.name);
      if (!selected.includes(val)) selected.push(val);
      this.refreshQuickOptionsForMode(mode, { selectedSymptoms: selected });
      this.setData({ qaAddingField: '', qaNewOptionText: '' });
      wx.showToast({ title: '已加入常用症状', icon: 'success' });
      return;
    }

    if (field === 'items') {
      let nextItem = val;
      if (this.data.qaMultiSelect) {
        const curr = String(this.data.qaItem || '').split(/[、，,]+/).map((s) => s.trim()).filter(Boolean);
        if (!curr.includes(val)) curr.push(val);
        nextItem = curr.join('、');
      }
      this.setData({ qaItem: nextItem, qaAddingField: '', qaNewOptionText: '' });
      this.refreshQuickOptionsForMode(mode, { qaItem: nextItem });
    } else {
      const patch = {
        qaAmount: val,
        qaCustomAmount: val === '还在睡(计时)' ? '' : val,
        qaAddingField: '',
        qaNewOptionText: '',
        qaAmountCanSave: false
      };
      if (cfg.isSleep && val !== '还在睡(计时)') {
        const mins = parseDurationLabel(val);
        if (mins > 0) patch.qaWakeTime = addMinutesToHM(this.data.qaTime, mins);
      }
      this.setData(patch);
      this.refreshQuickOptionsForMode(mode, { qaAmount: val, qaCustomAmount: patch.qaCustomAmount });
    }
    wx.showToast({ title: '已加入常用选项', icon: 'success' });
  },

  onSaveCustomAmountAsPreset() {
    const mode = this.data.quickAddMode;
    const cfg = QUICK_CONFIG[mode];
    if (!cfg) return;
    const norm = normalizeQuickAmount(cfg, this.data.qaCustomAmount);
    if (!norm || norm === '还在睡(计时)') return;
    Storage.addQuickOption(mode, 'amounts', norm);
    this.setData({ qaAmount: norm, qaCustomAmount: norm, qaAmountCanSave: false });
    this.refreshQuickOptionsForMode(mode, { qaAmount: norm, qaCustomAmount: norm });
    wx.showToast({ title: '已存为常用', icon: 'success' });
  },

  onRemoveQaOption(e) {
    const mode = this.data.quickAddMode;
    const field = e.currentTarget.dataset.field;
    const val = e.currentTarget.dataset.val;
    if (!mode || !field || !val) return;
    Storage.removeQuickOption(mode, field, val);
    this.refreshQuickOptionsForMode(mode);
    wx.showToast({ title: '已移除常用项', icon: 'none' });
  },

  onResetQaOptions() {
    const mode = this.data.quickAddMode;
    if (!mode) return;
    Storage.resetQuickOptions(mode);
    this.refreshQuickOptionsForMode(mode);
    wx.showToast({ title: '已恢复默认选项', icon: 'none' });
  },

  onToggleQaNewFood() {
    this.setData({ qaNewFood: !this.data.qaNewFood });
  },

  onToggleQaSymptom(e) {
    const sym = e.currentTarget.dataset.sym;
    this.setData({
      qaSymptoms: this.data.qaSymptoms.map((s) => (s.name === sym ? { name: s.name, selected: !s.selected } : s))
    });
  },

  onSelectQaTemp(e) {
    const val = e.currentTarget.dataset.temp;
    if (val === '不量体温') {
      this.setData({ qaNoTemp: true });
    } else {
      const num = parseFloat(val);
      this.setData({ qaNoTemp: false, qaTemp: num, qaTempStr: `${num.toFixed(1)}℃` });
    }
  },

  onStepTemp(e) {
    const delta = parseFloat(e.currentTarget.dataset.delta);
    const next = Math.min(42.0, Math.max(35.0, Number((this.data.qaTemp + delta).toFixed(1))));
    this.setData({ qaNoTemp: false, qaTemp: next, qaTempStr: `${next.toFixed(1)}℃` });
  },

  onChooseQaPhotos() {
    const remain = 2 - (this.data.qaPhotos || []).length;
    if (remain <= 0) return;
    wx.chooseMedia({
      count: remain,
      mediaType: ['image'],
      sourceType: ['album', 'camera'],
      success: (res) => {
        const saved = Storage.persistLocalPhotos(res.tempFiles || []);
        this.setData({ qaPhotos: (this.data.qaPhotos || []).concat(saved) });
      }
    });
  },

  onRemoveQaPhoto(e) {
    const idx = Number(e.currentTarget.dataset.idx);
    this.setData({ qaPhotos: (this.data.qaPhotos || []).filter((_, i) => i !== idx) });
  },

  onPreviewMiniPhoto(e) {
    wx.previewImage({
      current: e.currentTarget.dataset.src,
      urls: e.currentTarget.dataset.list || [e.currentTarget.dataset.src]
    });
  },

  buildQuickAddRecord(cfg) {
    const date = this.data.qaDate || this.data.selectedDate;
    const time = this.data.qaTime || Parser.formatTimeHM(new Date());
    const record = {
      date,
      time,
      category: cfg.category,
      photos: (cfg.isSymptom || cfg.category === 'diaper') ? (this.data.qaPhotos || []) : [],
      note: this.data.qaNote.trim()
    };

    if (cfg.isSymptom) {
      const syms = this.data.qaSymptoms.filter((s) => s.selected).map((s) => s.name);
      record.item = syms.join('、') || '身体不适';
      if (this.data.qaNoTemp) {
        record.amount = '观察中';
        record.temperature = null;
      } else {
        const t = Number(this.data.qaTemp.toFixed(1));
        record.amount = `${t}℃`;
        record.temperature = t;
      }
    } else if (cfg.category === 'sleep') {
      record.item = this.data.qaItem.trim() || cfg.defaultItem;
      const finalAmt = normalizeQuickAmount(cfg, this.data.qaAmount);
      if (finalAmt === '还在睡(计时)' || (!finalAmt && !this.data.qaWakeTime)) {
        record.inProgress = true;
        record.amount = '';
      } else {
        const mins = parseDurationLabel(finalAmt);
        record.durationMinutes = mins;
        record.amount = finalAmt || (mins > 0 ? Parser.formatDurationText(mins) : '');
        if (this.data.qaWakeTime) {
          record.endTime = this.data.qaWakeTime;
        } else if (time && mins > 0) {
          record.endTime = addMinutesToHM(time, mins);
        }
      }
    } else if (cfg.category === 'outdoor' || cfg.category === 'nightWake') {
      record.item = this.data.qaItem.trim() || cfg.defaultItem;
      const finalAmt = normalizeQuickAmount(cfg, this.data.qaAmount);
      record.amount = finalAmt;
      record.durationMinutes = parseDurationLabel(finalAmt);
    } else {
      record.item = this.data.qaItem.trim() || cfg.defaultItem;
      record.amount = normalizeQuickAmount(cfg, this.data.qaAmount);
      if (cfg.supportNewFood) record.isNewFood = this.data.qaNewFood;
    }
    return record;
  },

  saveQuickAdd(keepOpen) {
    const cfg = QUICK_CONFIG[this.data.quickAddMode];
    if (!cfg) return;
    const record = this.buildQuickAddRecord(cfg);
    Storage.addRecords([record]);
    this.activeSupplementId = null;
    const effDay = Storage.getRecordEffectiveDay(record) || record.date;
    const isCross = effDay !== record.date;
    if (keepOpen) {
      this.setData({
        qaNote: '',
        qaPhotos: [],
        qaNewFood: false,
        selectedDate: effDay,
        qaLastRepeat: {
          record,
          label: `${record.item}${record.amount ? ' · ' + record.amount : ''}`
        }
      });
      this.syncAfterChange();
      wx.showToast({
        title: isCross ? `已归入${effDay.slice(5)}夜间，可继续记` : `已记入 ${record.item}，可继续下一笔`,
        icon: 'success'
      });
      return;
    }
    this.setData({ showQuickAdd: false, qaManageMode: false, qaAddingField: '', selectedDate: effDay });
    this.syncAfterChange();
    wx.showToast({
      title: isCross ? `已归入${effDay.slice(5)}夜间` : '已记入表格',
      icon: 'success'
    });
  },

  onConfirmQuickAdd() {
    this.saveQuickAdd(false);
  },

  onConfirmQuickAddAndNext() {
    this.saveQuickAdd(true);
  },

  onSwitchQuickToBatch() {
    const mode = this.data.quickAddMode || '';
    const cfg = QUICK_CONFIG[mode];
    const targetCategory = cfg ? cfg.category : 'diet';
    const meta = this.getBatchPresetMeta(targetCategory, mode);
    const baseDate = this.data.qaDate || this.data.selectedDate || Parser.formatDateYMD(new Date());
    const rows = [];
    if (cfg) {
      const rec = this.buildQuickAddRecord(cfg);
      const catIdx = Math.max(0, CATEGORY_OPTIONS.findIndex((c) => c.id === rec.category));
      rows.push({
        uid: `br_${Date.now()}_0`,
        date: rec.date || '',
        catIndex: catIdx,
        category: rec.category,
        time: rec.time || Parser.formatTimeHM(new Date()),
        endTime: rec.endTime || '',
        durationMinutes: Number(rec.durationMinutes) || 0,
        item: rec.item || '',
        amount: rec.amount || (rec.inProgress ? '还在睡(计时)' : ''),
        inProgress: Boolean(rec.inProgress),
        isNewFood: Boolean(rec.isNewFood),
        itemPlaceholder: meta.itemPlaceholder,
        amountPlaceholder: meta.amountPlaceholder
      });
    }
    rows.push(this.createEmptyBatchRow(Parser.formatTimeHM(new Date()), targetCategory, mode));
    this.setData({
      showQuickAdd: false,
      qaManageMode: false,
      qaAddingField: '',
      showBatch: true,
      batchDate: baseDate,
      batchText: '',
      batchDefaultCategory: targetCategory,
      batchDefaultMode: mode,
      batchDefaultItem: cfg ? (cfg.defaultItem || '') : '',
      batchTitle: mode ? `📋 一次记多条 · 默认「${meta.shortLabel}」` : '📋 一次记多条',
      batchTextPlaceholder: mode ? meta.textPlaceholder : '每行一条或连续写，例如：\n08:00 喝配方奶 150ml\n10:30 喝水 40ml\n11:00 午睡到 12:30',
      batchRows: rows
    });
  },

  /* ---------- 编辑记录 ---------- */
  onOpenEdit(e) {
    const id = e.currentTarget.dataset.id;
    const rec = Storage.loadState().records.find((r) => r.id === id);
    if (!rec) return;
    const catIdx = Math.max(0, CATEGORY_OPTIONS.findIndex((c) => c.id === rec.category));
    this.setData({
      showEdit: true,
      editForm: Object.assign({}, rec, { note: rec.note || rec.rawText || '' }),
      editCatIndex: catIdx
    });
  },

  onCloseEdit() { this.setData({ showEdit: false }); },
  onEditDateChange(e) { this.setData({ 'editForm.date': e.detail.value }); },
  onEditCatChange(e) {
    const idx = Number(e.detail.value);
    this.setData({ editCatIndex: idx, 'editForm.category': CATEGORY_OPTIONS[idx].id });
  },
  onEditTimeChange(e) { this.setData({ 'editForm.time': e.detail.value }); },
  onEditEndTimeChange(e) { this.setData({ 'editForm.endTime': e.detail.value }); },
  onEditItemInput(e) { this.setData({ 'editForm.item': e.detail.value }); },
  onEditAmountInput(e) { this.setData({ 'editForm.amount': e.detail.value }); },
  onEditNoteInput(e) { this.setData({ 'editForm.note': e.detail.value }); },
  onToggleEditInProgress() { this.setData({ 'editForm.inProgress': !this.data.editForm.inProgress }); },
  onToggleEditNewFood() { this.setData({ 'editForm.isNewFood': !this.data.editForm.isNewFood }); },
  onChooseEditPhotos() {
    const curr = Array.isArray(this.data.editForm.photos) ? this.data.editForm.photos : [];
    const remain = 2 - curr.length;
    if (remain <= 0) return;
    wx.chooseMedia({
      count: remain,
      mediaType: ['image'],
      sourceType: ['album', 'camera'],
      success: (res) => {
        const saved = Storage.persistLocalPhotos(res.tempFiles || []);
        this.setData({ 'editForm.photos': curr.concat(saved) });
      }
    });
  },
  onRemoveEditPhoto(e) {
    const idx = Number(e.currentTarget.dataset.idx);
    const curr = Array.isArray(this.data.editForm.photos) ? this.data.editForm.photos : [];
    this.setData({ 'editForm.photos': curr.filter((_, i) => i !== idx) });
  },

  onSaveEditRecord() {
    const f = this.data.editForm;
    let amount = String(f.amount || '').trim();
    let durationMinutes = Number(f.durationMinutes) || 0;
    if (f.category === 'sleep' && f.time && f.endTime) {
      durationMinutes = computeSleepMinutes(f.time, f.endTime);
      if (durationMinutes > 0) amount = Parser.formatDurationText(durationMinutes);
    }
    const temp = f.category === 'symptom' ? Parser.parseTemperature(amount) : null;
    Storage.updateRecord(f.id, {
      date: f.date,
      category: f.category,
      time: f.time || '',
      endTime: f.category === 'sleep' ? (f.endTime || '') : '',
      durationMinutes,
      item: String(f.item || '').trim(),
      amount,
      temperature: temp,
      needsTemp: false,
      isNewFood: f.category === 'diet' ? Boolean(f.isNewFood) : false,
      isVagueItem: false,
      inProgress: f.category === 'sleep' ? Boolean(f.inProgress) : false,
      photos: (f.category === 'diaper' || f.category === 'symptom') ? (Array.isArray(f.photos) ? f.photos : []) : [],
      note: String(f.note || '').trim()
    });
    const effDay = Storage.getRecordEffectiveDay({ date: f.date, category: f.category, time: f.time || '' }) || f.date;
    this.setData({ showEdit: false, selectedDate: effDay });
    this.syncAfterChange();
    wx.showToast({ title: effDay !== f.date ? `已更新（归入${effDay.slice(5)}夜间）` : '已更新', icon: 'success' });
  },

  onDeleteEditRecord() {
    Storage.deleteRecord(this.data.editForm.id);
    if (this.activeSupplementId === this.data.editForm.id) this.activeSupplementId = null;
    this.setData({ showEdit: false });
    this.syncAfterChange();
    wx.showToast({ title: '已删除', icon: 'none' });
  },

  onDuplicateEditRecord() {
    const f = this.data.editForm;
    const now = new Date();
    const date = Parser.formatDateYMD(now);
    const time = Parser.formatTimeHM(now);
    const durationMinutes = Number(f.durationMinutes) || 0;
    const rec = {
      date,
      time,
      category: f.category,
      item: String(f.item || '').trim(),
      amount: String(f.amount || '').trim(),
      durationMinutes,
      temperature: f.category === 'symptom' ? Parser.parseTemperature(f.amount || '') : null,
      isNewFood: false,
      note: ''
    };
    if (f.category === 'sleep' && durationMinutes > 0) {
      rec.endTime = addMinutesToHM(time, durationMinutes);
    }
    Storage.addRecords([rec]);
    const effDay = Storage.getRecordEffectiveDay(rec) || date;
    this.setData({ showEdit: false, selectedDate: effDay });
    this.syncAfterChange();
    wx.showToast({ title: effDay !== date ? `已归入${effDay.slice(5)}夜间` : `已照此再记 (${time})`, icon: 'success' });
  },

  /* ---------- 一次记多条（批量手动/语音拆解） ---------- */
  getBatchPresetMeta(category, mode) {
    const map = {
      milk: {
        shortLabel: '喝奶',
        itemPlaceholder: '内容（如：配方奶、母乳）',
        amountPlaceholder: '奶量（如：150ml）',
        textPlaceholder: '每行一条或语音连着说，默认记「喝奶」：\n08:00 150ml\n11:30 母乳 120ml\n15:00 180ml'
      },
      meal: {
        shortLabel: '吃饭/辅食',
        itemPlaceholder: '内容（如：米饭、鸡蛋羹）',
        amountPlaceholder: '食量（如：半碗、80g）',
        textPlaceholder: '每行一条或语音连着说，默认记「吃饭/辅食」：\n08:30 米粉 半碗\n12:00 番茄炒蛋 1小碗'
      },
      diet: {
        shortLabel: '饮食',
        itemPlaceholder: '内容（如：配方奶/米饭）',
        amountPlaceholder: '量（如：150ml/半碗）',
        textPlaceholder: '每行一条或连续写，例如：\n08:00 喝配方奶 150ml\n10:30 喝水 40ml\n11:00 午睡到 12:30'
      },
      water: {
        shortLabel: '喝水',
        itemPlaceholder: '内容（如：温开水、白开水）',
        amountPlaceholder: '水量（如：30ml、50ml）',
        textPlaceholder: '每行一条或语音连着说，默认记「喝水」：\n09:00 30ml\n11:30 50ml\n16:00 温水 40ml'
      },
      sleep: {
        shortLabel: '睡觉',
        itemPlaceholder: '内容（如：午睡、小睡、夜觉）',
        amountPlaceholder: '时长（如：1小时、还在睡）',
        textPlaceholder: '每行一条或语音连着说，默认记「睡觉」：\n09:30 45分钟\n13:30 到 15:00'
      },
      nightWake: {
        shortLabel: '夜醒',
        itemPlaceholder: '内容（如：夜醒哭闹、喝夜奶）',
        amountPlaceholder: '时长/次数（如：15分钟、1次）',
        textPlaceholder: '每行一条或语音连着说，默认记「夜醒」：\n01:30 10分钟\n04:00 喝奶 15分钟'
      },
      diaper: {
        shortLabel: '拉撒',
        itemPlaceholder: '内容（如：大便正常、小便）',
        amountPlaceholder: '次数/分量（如：1次、较多）',
        textPlaceholder: '每行一条或语音连着说，默认记「拉撒」：\n08:30 大便正常 1次\n11:00 小便 较多'
      },
      outdoor: {
        shortLabel: '户外',
        itemPlaceholder: '内容（如：公园散步、晒太阳）',
        amountPlaceholder: '时长（如：30分钟、1小时）',
        textPlaceholder: '每行一条或语音连着说，默认记「户外」：\n09:30 晒太阳 30分钟\n16:00 公园散步 1小时'
      },
      symptom: {
        shortLabel: '体温/症状',
        itemPlaceholder: '内容（如：发烧、咳嗽）',
        amountPlaceholder: '体温/情况（如：38.5℃）',
        textPlaceholder: '每行一条或语音连着说，默认记「体温/症状」：\n08:00 38.5℃\n12:00 咳嗽 37.6℃'
      },
      medicine: {
        shortLabel: '吃药/护理',
        itemPlaceholder: '内容（如：美林、益生菌）',
        amountPlaceholder: '用量（如：5ml、1袋）',
        textPlaceholder: '每行一条或语音连着说，默认记「吃药/护理」：\n08:00 美林 5ml\n14:00 益生菌 1袋'
      }
    };
    if (mode && map[mode]) return map[mode];
    if (category && map[category]) return map[category];
    return {
      shortLabel: '其他',
      itemPlaceholder: '内容（如：洗澡、拍嗝）',
      amountPlaceholder: '数量/备注（如：1次）',
      textPlaceholder: '每行一条或连续写，例如：\n08:00 喝配方奶 150ml\n10:30 喝水 40ml\n11:00 午睡到 12:30'
    };
  },

  createEmptyBatchRow(timeStr, defaultCategory, modeHint) {
    const cat = defaultCategory || this.data.batchDefaultCategory || 'diet';
    const catIdx = Math.max(0, CATEGORY_OPTIONS.findIndex((c) => c.id === cat));
    const resolvedMode = modeHint !== undefined ? modeHint : (cat === this.data.batchDefaultCategory ? this.data.batchDefaultMode : '');
    const meta = this.getBatchPresetMeta(cat, resolvedMode);
    return {
      uid: `br_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      date: '',
      catIndex: catIdx,
      category: cat,
      time: timeStr || Parser.formatTimeHM(new Date()),
      endTime: '',
      durationMinutes: 0,
      item: '',
      amount: '',
      inProgress: false,
      isNewFood: false,
      itemPlaceholder: meta.itemPlaceholder,
      amountPlaceholder: meta.amountPlaceholder
    };
  },

  onOpenBatch() {
    const nowHM = Parser.formatTimeHM(new Date());
    const defaultTextPlaceholder = '每行一条或连续写，例如：\n08:00 喝配方奶 150ml\n10:30 喝水 40ml\n11:00 午睡到 12:30';
    this.setData({
      showBatch: true,
      batchDate: this.data.selectedDate || Parser.formatDateYMD(new Date()),
      batchText: '',
      batchDefaultCategory: 'diet',
      batchDefaultMode: '',
      batchDefaultItem: '',
      batchTitle: '📋 一次记多条',
      batchTextPlaceholder: defaultTextPlaceholder,
      batchRows: [this.createEmptyBatchRow(nowHM, 'diet', ''), this.createEmptyBatchRow(nowHM, 'diet', '')]
    });
  },

  onCloseBatch() {
    this.setData({ showBatch: false });
  },

  onBatchDateChange(e) {
    this.setData({ batchDate: e.detail.value });
  },

  onBatchTextInput(e) {
    this.setData({ batchText: e.detail.value });
  },

  applyBatchTextParse(rawText) {
    const txt = String(rawText || this.data.batchText || '').trim();
    if (!txt) {
      wx.showToast({ title: '请先输入或说出多条记录', icon: 'none' });
      return 0;
    }
    const parsed = Parser.parseUtterance(txt, {
      now: new Date(),
      defaultDate: this.data.batchDate || this.data.selectedDate,
      defaultCategory: this.data.batchDefaultMode ? this.data.batchDefaultCategory : '',
      defaultItem: this.data.batchDefaultMode ? this.data.batchDefaultItem : ''
    });
    if (!parsed.records || parsed.records.length === 0) {
      wx.showToast({ title: '暂未拆出记录，可直接在下方手动填', icon: 'none' });
      return 0;
    }
    const newRows = parsed.records.map((r) => {
      const catIdx = Math.max(0, CATEGORY_OPTIONS.findIndex((c) => c.id === r.category));
      const meta = this.getBatchPresetMeta(r.category, r.category === this.data.batchDefaultCategory ? this.data.batchDefaultMode : '');
      return {
        uid: `br_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        date: r.date || '',
        catIndex: catIdx,
        category: r.category,
        time: r.time || Parser.formatTimeHM(new Date()),
        endTime: r.endTime || '',
        durationMinutes: Number(r.durationMinutes) || 0,
        item: r.item || '',
        amount: r.amount || (r.inProgress ? '还在睡(计时)' : ''),
        inProgress: Boolean(r.inProgress),
        isNewFood: Boolean(r.isNewFood),
        itemPlaceholder: meta.itemPlaceholder,
        amountPlaceholder: meta.amountPlaceholder
      };
    });
    const keptExisting = (this.data.batchRows || []).filter((r) => r.item.trim() || r.amount.trim());
    this.setData({
      batchRows: keptExisting.concat(newRows),
      batchText: ''
    });
    wx.showToast({ title: `已拆出 ${newRows.length} 条，可核对修改`, icon: 'success' });
    return newRows.length;
  },

  onParseBatchText() {
    this.applyBatchTextParse(this.data.batchText);
  },

  onAddBatchRow() {
    const rows = (this.data.batchRows || []).concat([this.createEmptyBatchRow(Parser.formatTimeHM(new Date()), this.data.batchDefaultCategory)]);
    this.setData({ batchRows: rows });
  },

  onRemoveBatchRow(e) {
    const idx = Number(e.currentTarget.dataset.idx);
    const rows = (this.data.batchRows || []).filter((_, i) => i !== idx);
    this.setData({ batchRows: rows.length ? rows : [this.createEmptyBatchRow('', this.data.batchDefaultCategory)] });
  },

  onBatchRowCatChange(e) {
    const idx = Number(e.currentTarget.dataset.idx);
    const catIdx = Number(e.detail.value);
    const cat = CATEGORY_OPTIONS[catIdx] ? CATEGORY_OPTIONS[catIdx].id : 'diet';
    const meta = this.getBatchPresetMeta(cat, cat === this.data.batchDefaultCategory ? this.data.batchDefaultMode : '');
    this.setData({
      [`batchRows[${idx}].catIndex`]: catIdx,
      [`batchRows[${idx}].category`]: cat,
      [`batchRows[${idx}].itemPlaceholder`]: meta.itemPlaceholder,
      [`batchRows[${idx}].amountPlaceholder`]: meta.amountPlaceholder
    });
  },

  onBatchRowTimeChange(e) {
    const idx = Number(e.currentTarget.dataset.idx);
    this.setData({ [`batchRows[${idx}].time`]: e.detail.value });
  },

  onBatchRowItemInput(e) {
    const idx = Number(e.currentTarget.dataset.idx);
    this.setData({ [`batchRows[${idx}].item`]: e.detail.value });
  },

  onBatchRowAmountInput(e) {
    const idx = Number(e.currentTarget.dataset.idx);
    this.setData({ [`batchRows[${idx}].amount`]: e.detail.value });
  },

  onConfirmBatchSave() {
    if (String(this.data.batchText || '').trim()) {
      this.applyBatchTextParse(this.data.batchText);
    }
    const baseDate = this.data.batchDate || this.data.selectedDate || Parser.formatDateYMD(new Date());
    const toAdd = [];
    (this.data.batchRows || []).forEach((row) => {
      const item = String(row.item || '').trim();
      let amount = String(row.amount || '').trim();
      if (!item && !amount) return;
      const cat = row.category || 'diet';
      const time = row.time || Parser.formatTimeHM(new Date());
      const rec = {
        date: row.date || baseDate,
        time,
        category: cat,
        item: item || (cat === 'water' ? '温开水' : (cat === 'sleep' ? '小睡' : '记录')),
        amount,
        durationMinutes: Number(row.durationMinutes) || 0,
        endTime: row.endTime || '',
        inProgress: Boolean(row.inProgress) || amount === '还在睡(计时)',
        isNewFood: Boolean(row.isNewFood),
        note: ''
      };
      if (cat === 'sleep') {
        if (rec.inProgress) {
          rec.amount = '';
        } else {
          if (!rec.durationMinutes && amount) rec.durationMinutes = parseDurationLabel(amount);
          if (rec.durationMinutes > 0 && !rec.endTime && time) {
            rec.endTime = addMinutesToHM(time, rec.durationMinutes);
          }
          if (/^\d+$/.test(amount)) rec.amount = Parser.formatDurationText(Number(amount));
        }
      } else if (cat === 'outdoor' || cat === 'nightWake') {
        if (!rec.durationMinutes && amount) rec.durationMinutes = parseDurationLabel(amount);
        if (/^\d+$/.test(amount)) rec.amount = Parser.formatDurationText(Number(amount));
      } else if ((cat === 'water' || (cat === 'diet' && /(奶|乳)/.test(rec.item))) && /^\d+(?:\.\d+)?$/.test(amount)) {
        rec.amount = `${amount}ml`;
      } else if (cat === 'symptom' && amount) {
        rec.temperature = Parser.parseTemperature(amount);
      }
      toAdd.push(rec);
    });

    if (toAdd.length === 0) {
      wx.showToast({ title: '请先填写至少一条记录', icon: 'none' });
      return;
    }

    const res = Storage.addRecords(toAdd);
    const firstInc = res.added.find((r) => r.missingFields && r.missingFields.length > 0);
    this.activeSupplementId = firstInc ? firstInc.id : null;
    const firstEffDay = Storage.getRecordEffectiveDay(toAdd[0]) || toAdd[0].date || baseDate;
    this.setData({ showBatch: false, selectedDate: firstEffDay });
    this.syncAfterChange();
    wx.showToast({
      title: `已一次记入 ${toAdd.length} 条记录`,
      icon: 'success'
    });
  }
});
