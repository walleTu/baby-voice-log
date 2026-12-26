const Parser = require('../../utils/parser.js');
const Storage = require('../../utils/storage.js');

Page({
  data: {
    subTab: 'trace',
    selectedDate: '',
    alerts: [],
    baselineCards: [],
    tempSeries: [],
    tempTrendText: '',
    medIntervals: [],
    timelineEvents: [],
    daySummaries: []
  },

  onLoad() {
    const app = getApp();
    this.setData({
      selectedDate: (app && app.globalData.selectedDate) || Parser.formatDateYMD(new Date())
    });
  },

  onShow() {
    const app = getApp();
    if (app && app.globalData.selectedDate) {
      this.setData({ selectedDate: app.globalData.selectedDate });
    }
    this.refreshTrace();
    if (app && typeof app.triggerBackgroundSync === 'function') {
      app.triggerBackgroundSync().then((res) => {
        if (res && res.ok && (res.addedCount > 0 || res.updatedCount > 0 || res.deletedCount > 0)) {
          this.refreshTrace();
        }
      });
    }
  },

  refreshTrace() {
    const state = Storage.loadState();
    const date = this.data.selectedDate || Parser.formatDateYMD(new Date());
    const reqCats = state.settings.requiredCategories || ['diet', 'water', 'sleep'];
    const report = Storage.buildComparisonReport(state.records, date, reqCats);
    const trace = Storage.buildSymptomTrace(state.records, date);
    const c = report.current;
    const b = report.baseline;
    const baseLabel = b ? `平时(前${b.daysCount}天)` : '暂无对比基线';

    const baselineCards = [
      { label: '喝奶总量', today: `${c.totalMilkMl}ml`, compare: b ? `${baseLabel} ${b.avgMilkMl}ml` : baseLabel },
      { label: '喝水量', today: `${c.totalWaterMl}ml`, compare: b ? `${baseLabel} ${b.avgWaterMl}ml` : baseLabel },
      { label: '睡眠与夜醒', today: `${c.totalSleepText} / 醒${c.nightWakeCount}次`, compare: b ? `平时醒 ${b.avgNightWake}次` : baseLabel },
      { label: '大便与小便', today: `便${c.poopCount}次 · 尿${c.peeCount}次`, compare: b ? `平时大便 ${b.avgPoopCount}次` : baseLabel },
      { label: '户外时长', today: c.outdoorSummaryText, compare: b ? `平时 ${Parser.formatDurationText(b.avgOutdoorMinutes) || '0分钟'}` : baseLabel },
      { label: '最高体温/用药', today: c.maxTemp !== null ? `${c.maxTemp}℃` : (c.symptomCount ? `${c.symptomCount}项症状` : '无异常'), compare: c.medicineCount ? `用药 ${c.medicineCount}次` : '今日未用药' }
    ];

    const timelineEvents = trace.timelineEvents.map((r) => {
      const meta = Parser.CATEGORY_META[r.category] || Parser.CATEGORY_META.other;
      return Object.assign({}, r, {
        shortDate: r.date.slice(5),
        timeDisplay: Storage.formatRecordTimeDisplay(r),
        badgeClass: meta.badgeClass
      });
    });

    const daySummaries = Storage.summarizeAllDays(state.records, reqCats).map((s) =>
      Object.assign({}, s, {
        medicineJoinText: s.medicineCount ? s.medicineNotes.join('；') : '无'
      })
    );

    this.setData({
      alerts: report.alerts,
      baselineCards,
      tempSeries: trace.tempSeries || [],
      tempTrendText: trace.tempTrendText || '',
      medIntervals: trace.medicineIntervals,
      timelineEvents,
      daySummaries
    });
  },

  onSwitchTab(e) {
    this.setData({ subTab: e.currentTarget.dataset.tab });
  },

  onDateChange(e) {
    this.setData({ selectedDate: e.detail.value });
    this.refreshTrace();
  },

  onCopyDoctorReport() {
    const st = Storage.loadState();
    const text = Storage.buildDoctorSummaryText(
      st.records,
      this.data.selectedDate,
      st.settings.requiredCategories,
      st.settings.babyName
    );
    wx.setClipboardData({
      data: text,
      success: () => wx.showToast({ title: '已复制就医摘要', icon: 'success' })
    });
  },

  onJumpToDate(e) {
    const d = e.currentTarget.dataset.date;
    const app = getApp();
    if (app) app.globalData.selectedDate = d;
    wx.switchTab({ url: '/pages/index/index' });
  },

  onPreviewTracePhoto(e) {
    wx.previewImage({
      current: e.currentTarget.dataset.src,
      urls: e.currentTarget.dataset.list || [e.currentTarget.dataset.src]
    });
  }
});
