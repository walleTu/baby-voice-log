const Parser = require('../../utils/parser.js');
const Storage = require('../../utils/storage.js');
const Voice = require('../../utils/voice.js');

const MOOD_OPTIONS = [
  { label: '开心', icon: '😊' },
  { label: '乖巧', icon: '🥰' },
  { label: '粘人', icon: '🥺' },
  { label: '闹觉', icon: '😴' },
  { label: '不舒服', icon: '🤒' },
  { label: '调皮', icon: '😜' }
];

function computeBabyAge(birthDateYMD, targetYMD) {
  if (!birthDateYMD || !targetYMD) return '';
  const b = new Date(`${birthDateYMD}T00:00:00`);
  const t = new Date(`${targetYMD}T00:00:00`);
  const diffDays = Math.floor((t - b) / 86400000);
  if (Number.isNaN(diffDays) || diffDays < 0) return '';
  if (diffDays < 30) return `出生第${diffDays + 1}天`;
  const months = Math.floor(diffDays / 30.4375);
  const remDays = Math.floor(diffDays - months * 30.4375);
  if (months >= 24) {
    const yrs = Math.floor(months / 12);
    const remM = months % 12;
    return remM > 0 ? `${yrs}岁${remM}个月` : `${yrs}岁`;
  }
  return remDays > 0 ? `${months}个月${remDays}天` : `${months}个月`;
}

Page({
  data: {
    mode: 'write', // 'write' | 'list'
    moodOptions: MOOD_OPTIONS,
    editingId: '',
    form: {
      date: '',
      mood: '开心',
      title: '',
      content: '',
      photos: []
    },
    ageText: '',
    attachSummary: true,
    todayCompactLine: '',
    todayDiaries: [],
    allDiaries: [],
    filteredDiaries: [],
    searchKey: '',
    voiceListening: false,
    voiceStatusText: '',
    voiceLiveText: ''
  },

  voiceSession: null,

  onLoad() {
    const app = getApp();
    const d = (app && app.globalData.selectedDate) || Parser.formatDateYMD(new Date());
    this.setData({ 'form.date': d });
    this.initVoiceSession();
    this.refreshDiaries();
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
        const prev = String(this.data.form.content || '');
        const sep = prev && !/[。！？，、；\n\s]$/.test(prev) ? '，' : '';
        this.setData({ 'form.content': `${prev}${sep}${finalText}` });
        wx.showToast({ title: '已填入日记正文', icon: 'success' });
      },
      onError: (message) => {
        wx.showToast({ title: message || '语音识别失败', icon: 'none' });
      }
    });
  },

  onVoiceTouchStart() {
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
    this.refreshDiaries();
    const app = getApp();
    if (app && typeof app.triggerBackgroundSync === 'function') {
      app.triggerBackgroundSync().then((res) => {
        if (res && res.ok && (res.diaryAdded > 0 || res.diaryUpdated > 0 || res.diaryDeleted > 0 || res.photosCached > 0)) {
          this.refreshDiaries();
        }
      });
    }
  },

  async onPullDownRefresh() {
    const app = getApp();
    try {
      if (app && typeof app.triggerBackgroundSync === 'function') {
        const res = await app.triggerBackgroundSync();
        this.refreshDiaries();
        if (res && res.ok) {
          wx.showToast({ title: '日记已同步最新', icon: 'success' });
        } else if (res && !res.ok) {
          wx.showToast({ title: '同步失败，请去同步设置查看原因', icon: 'none' });
        }
      }
    } finally {
      wx.stopPullDownRefresh();
    }
  },

  refreshDiaries() {
    const state = Storage.loadState();
    const formDate = this.data.form.date || Parser.formatDateYMD(new Date());
    const sum = Storage.summarizeDay(state.records, formDate, state.settings.requiredCategories);
    const birth = state.settings.birthDate || '';
    const allDiaries = (state.diaries || []).map((d) =>
      Object.assign({}, d, { ageAtDate: computeBabyAge(birth, d.date) })
    );
    const todayDiaries = allDiaries.filter((d) => d.date === formDate);
    const kw = this.data.searchKey.trim().toLowerCase();
    const filteredDiaries = kw
      ? allDiaries.filter((d) =>
          (d.title || '').toLowerCase().includes(kw) ||
          (d.content || '').toLowerCase().includes(kw) ||
          (d.mood || '').toLowerCase().includes(kw) ||
          (d.date || '').includes(kw)
        )
      : allDiaries;

    this.setData({
      ageText: computeBabyAge(birth, formDate),
      todayCompactLine: sum.compactLine,
      todayDiaries,
      allDiaries,
      filteredDiaries
    });
  },

  onSwitchMode(e) {
    this.setData({ mode: e.currentTarget.dataset.mode });
  },

  onFormDateChange(e) {
    this.setData({ 'form.date': e.detail.value });
    this.refreshDiaries();
  },

  onSelectMood(e) {
    this.setData({ 'form.mood': e.currentTarget.dataset.mood });
  },

  onInputTitle(e) { this.setData({ 'form.title': e.detail.value }); },
  onInputContent(e) { this.setData({ 'form.content': e.detail.value }); },
  onToggleAttachSummary() { this.setData({ attachSummary: !this.data.attachSummary }); },
  onInputSearch(e) {
    this.setData({ searchKey: e.detail.value });
    this.refreshDiaries();
  },

  onChoosePhotos() {
    const remain = 9 - this.data.form.photos.length;
    if (remain <= 0) return;
    wx.chooseMedia({
      count: remain,
      mediaType: ['image'],
      sourceType: ['album', 'camera'],
      success: (res) => {
        const savedList = Storage.persistLocalPhotos(res.tempFiles || []);
        this.setData({
          'form.photos': this.data.form.photos.concat(savedList)
        });
      }
    });
  },

  onPreviewFormPhoto(e) {
    wx.previewImage({
      current: e.currentTarget.dataset.src,
      urls: this.data.form.photos
    });
  },

  onPreviewListPhoto(e) {
    wx.previewImage({
      current: e.currentTarget.dataset.src,
      urls: e.currentTarget.dataset.list || [e.currentTarget.dataset.src]
    });
  },

  onRemoveFormPhoto(e) {
    const idx = Number(e.currentTarget.dataset.idx);
    const next = this.data.form.photos.filter((_, i) => i !== idx);
    this.setData({ 'form.photos': next });
  },

  onSaveDiary() {
    const f = this.data.form;
    if (!f.title.trim() && !f.content.trim() && f.photos.length === 0) {
      wx.showToast({ title: '先写点内容或选张照片再保存吧', icon: 'none' });
      return;
    }

    const payload = {
      id: this.data.editingId || undefined,
      date: f.date || Parser.formatDateYMD(new Date()),
      mood: f.mood || '开心',
      title: f.title.trim(),
      content: f.content.trim(),
      photos: f.photos,
      snapshotSummary: this.data.attachSummary ? this.data.todayCompactLine : ''
    };

    Storage.saveDiary(payload);
    this.setData({
      editingId: '',
      'form.title': '',
      'form.content': '',
      'form.photos': []
    });
    this.refreshDiaries();
    const app = getApp();
    if (app && typeof app.triggerBackgroundSync === 'function') {
      app.triggerBackgroundSync();
    }
    wx.showToast({ title: '日记已保存', icon: 'success' });
  },

  onEditDiary(e) {
    const id = e.currentTarget.dataset.id;
    const target = Storage.loadState().diaries.find((d) => d.id === id);
    if (!target) return;
    this.setData({
      mode: 'write',
      editingId: target.id,
      form: {
        date: target.date,
        mood: target.mood || '开心',
        title: target.title || '',
        content: target.content || '',
        photos: target.photos || []
      },
      attachSummary: Boolean(target.snapshotSummary)
    });
    this.refreshDiaries();
  },

  onCancelEdit() {
    this.setData({
      editingId: '',
      'form.title': '',
      'form.content': '',
      'form.photos': []
    });
  },

  onCopyDiary(e) {
    const id = e.currentTarget.dataset.id;
    const d = Storage.loadState().diaries.find((x) => x.id === id);
    if (!d) return;
    const name = Storage.loadState().settings.babyName || '宝宝';
    const text = [
      `【${name}日记 · ${d.date} · ${d.mood}】`,
      d.title || '',
      d.content || '',
      d.snapshotSummary ? `今日概况：${d.snapshotSummary}` : ''
    ].filter(Boolean).join('\n');
    wx.setClipboardData({
      data: text,
      success: () => wx.showToast({ title: '已复制日记内容', icon: 'success' })
    });
  },

  onDeleteDiary(e) {
    const id = e.currentTarget.dataset.id;
    wx.showModal({
      title: '删除日记',
      content: '确定要删除这篇宝宝日记吗？',
      success: (res) => {
        if (!res.confirm) return;
        Storage.deleteDiary(id);
        if (this.data.editingId === id) this.onCancelEdit();
        this.refreshDiaries();
        const app = getApp();
        if (app && typeof app.triggerBackgroundSync === 'function') {
          app.triggerBackgroundSync();
        }
        wx.showToast({ title: '已删除', icon: 'none' });
      }
    });
  }
});
