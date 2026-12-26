const Parser = require('../../utils/parser.js');
const Storage = require('../../utils/storage.js');
const Cloud = require('../../utils/cloud.js');

const REQ_ITEMS = [
  { id: 'diet', label: '饮食' },
  { id: 'water', label: '喝水' },
  { id: 'sleep', label: '睡觉' },
  { id: 'diaper', label: '拉撒' },
  { id: 'outdoor', label: '户外' }
];

Page({
  data: {
    pasteCode: '',
    showCloudGuide: false,
    cloudForm: {
      enabled: false,
      envId: '',
      familyCode: ''
    },
    cloudStatusMsg: '',
    cloudStatusOk: true,
    syncing: false,
    babyName: '宝宝',
    birthDate: '',
    reqOptions: []
  },

  onShow() {
    this.loadForm();
  },

  loadForm() {
    const st = Storage.loadState();
    const s = st.settings || {};
    const cs = s.cloudSync || {};
    const reqSet = new Set(s.requiredCategories || ['diet', 'water', 'sleep']);
    this._draftFamilyCode = cs.familyCode || '';
    this._draftEnvId = cs.envId || '';
    const app = getApp();
    const bgErr = (app && !app.globalData.lastSyncOk && app.globalData.lastSyncMessage) ? app.globalData.lastSyncMessage : '';
    const patch = {
      cloudForm: {
        enabled: Boolean(cs.enabled),
        envId: cs.envId || '',
        familyCode: cs.familyCode || ''
      },
      babyName: s.babyName || '宝宝',
      birthDate: s.birthDate || '',
      reqOptions: REQ_ITEMS.map((it) => ({ id: it.id, label: it.label, checked: reqSet.has(it.id) }))
    };
    if (bgErr && !this.data.cloudStatusMsg) {
      patch.cloudStatusOk = false;
      patch.cloudStatusMsg = `上次自动同步未成功：${bgErr}`;
    }
    this.setData(patch);
  },

  onCopyRecentSyncCode() {
    const code = Storage.exportSyncCode(null, 7);
    wx.setClipboardData({
      data: code,
      success: () => wx.showToast({ title: '已复制近7天短口令', icon: 'success' })
    });
  },

  onCopyAllSyncCode() {
    const code = Storage.exportSyncCode();
    wx.setClipboardData({
      data: code,
      success: () => wx.showToast({ title: '已复制全部口令', icon: 'success' })
    });
  },

  onExportFileToWechat() {
    const json = Storage.exportBackupJSON();
    const fileName = `宝宝日记备份_${Parser.formatDateYMD(new Date())}.json`;
    const filePath = `${wx.env.USER_DATA_PATH}/${fileName}`;
    try {
      const fs = wx.getFileSystemManager();
      fs.writeFileSync(filePath, json, 'utf8');
      if (typeof wx.shareFileMessage === 'function') {
        wx.shareFileMessage({
          filePath,
          fileName,
          success: () => wx.showToast({ title: '已发送备份文件', icon: 'success' }),
          fail: () => {
            wx.setClipboardData({
              data: json,
              success: () => wx.showToast({ title: '当前环境不支持发文件，已复制备份内容', icon: 'none' })
            });
          }
        });
      } else {
        wx.setClipboardData({
          data: json,
          success: () => wx.showToast({ title: '已复制完整备份内容', icon: 'none' })
        });
      }
    } catch (_err) {
      wx.showToast({ title: '生成备份文件失败', icon: 'none' });
    }
  },

  readChosenWechatJson(onContent) {
    if (typeof wx.chooseMessageFile !== 'function') {
      wx.showToast({ title: '当前基础库不支持从聊天选文件', icon: 'none' });
      return;
    }
    wx.chooseMessageFile({
      count: 1,
      type: 'file',
      extension: ['json'],
      success: (res) => {
        const file = res.tempFiles && res.tempFiles[0];
        if (!file) return;
        try {
          const fs = wx.getFileSystemManager();
          const content = fs.readFileSync(file.path, 'utf8');
          onContent(content);
        } catch (_err) {
          wx.showToast({ title: '读取文件失败，请确认是 .json 备份文件', icon: 'none' });
        }
      }
    });
  },

  onImportMergeFile() {
    this.readChosenWechatJson((content) => {
      try {
        const res = Storage.importMergeBackupJSON(content);
        const app = getApp();
        if (app && typeof app.triggerBackgroundSync === 'function') app.triggerBackgroundSync();
        wx.showToast({
          title: `合并成功：+${res.addedCount}条记录 +${res.diaryAdded}篇日记`,
          icon: 'success'
        });
      } catch (err) {
        wx.showToast({ title: err.message || '文件格式不对', icon: 'none' });
      }
    });
  },

  onImportRestoreFile() {
    this.readChosenWechatJson((content) => {
      wx.showModal({
        title: '确认覆盖恢复',
        content: '这会用所选文件替换当前手机里的记录和日记，确定吗？',
        success: (r) => {
          if (!r.confirm) return;
          try {
            Storage.importRestoreBackupJSON(content);
            this.loadForm();
            wx.showToast({ title: '已从文件恢复', icon: 'success' });
          } catch (err) {
            wx.showToast({ title: err.message || '文件格式不对', icon: 'none' });
          }
        }
      });
    });
  },

  onInputPasteCode(e) { this.setData({ pasteCode: e.detail.value }); },

  onMergeSyncCode() {
    const raw = this.data.pasteCode.trim();
    if (!raw) {
      wx.showToast({ title: '请先粘贴同步口令', icon: 'none' });
      return;
    }
    try {
      const res = Storage.importMergeSyncCode(raw);
      this.setData({ pasteCode: '' });
      const app = getApp();
      if (app && typeof app.triggerBackgroundSync === 'function') app.triggerBackgroundSync();
      wx.showToast({
        title: `合并完成：+${res.addedCount}条记录 +${res.diaryAdded}篇日记`,
        icon: 'success'
      });
    } catch (err) {
      wx.showToast({ title: err.message || '口令格式不对', icon: 'none' });
    }
  },

  onToggleGuide() { this.setData({ showCloudGuide: !this.data.showCloudGuide }); },

  onInputEnvId(e) {
    const val = String((e && e.detail && e.detail.value) || '');
    this._draftEnvId = val;
    const trimmed = val.trim();
    this.data.cloudForm.envId = trimmed;
    Storage.updateSettings({ cloudSync: { envId: trimmed } });
  },

  onBlurEnvId(e) {
    const val = String((e && e.detail && e.detail.value) || this._draftEnvId || '').trim();
    this._draftEnvId = val;
    this.setData({ 'cloudForm.envId': val });
    Storage.updateSettings({ cloudSync: { envId: val } });
  },

  onInputFamilyCode(e) {
    const val = String((e && e.detail && e.detail.value) || '');
    this._draftFamilyCode = val;
    const trimmed = val.trim();
    this.data.cloudForm.familyCode = trimmed;
    Storage.updateSettings({ cloudSync: { familyCode: trimmed } });
  },

  onBlurFamilyCode(e) {
    const val = String((e && e.detail && e.detail.value) || this._draftFamilyCode || '').trim();
    this._draftFamilyCode = val;
    this.setData({ 'cloudForm.familyCode': val });
    Storage.updateSettings({ cloudSync: { familyCode: val } });
  },

  onSaveFamilyCodeOnly() {
    const val = String(this._draftFamilyCode !== undefined ? this._draftFamilyCode : (this.data.cloudForm.familyCode || '')).trim();
    if (!val) {
      wx.showToast({ title: '请先输入同步暗号（或点“随机”）', icon: 'none' });
      return;
    }
    this._draftFamilyCode = val;
    this.setData({ 'cloudForm.familyCode': val });
    Storage.updateSettings({ cloudSync: { familyCode: val } });
    wx.showToast({ title: `暗号已保存：${val}`, icon: 'success' });
  },

  onCloudSwitchChange(e) {
    const nextEnabled = Boolean(e && e.detail && e.detail.value);
    if (!nextEnabled) {
      this.disableCloudSyncNow();
    } else {
      const code = String(this._draftFamilyCode !== undefined ? this._draftFamilyCode : (this.data.cloudForm.familyCode || '')).trim();
      if (!code) {
        this.setData({ 'cloudForm.enabled': false });
        wx.showToast({ title: '请先输入同步暗号（或点“随机”）', icon: 'none' });
        return;
      }
      this.setData({ 'cloudForm.enabled': true, 'cloudForm.familyCode': code });
      this.onSaveAndSyncCloud();
    }
  },

  onDisableCloudSync() {
    wx.showModal({
      title: '停用云端同步',
      content: '停用后，已同步到手机上的全部记录、宝宝日记和照片都会完整保留在本地，之后可继续纯本地或微信口令使用，随时也可以再重新开启。确定停用吗？',
      success: (res) => {
        if (!res.confirm) return;
        this.disableCloudSyncNow();
      }
    });
  },

  disableCloudSyncNow() {
    const code = String(this._draftFamilyCode !== undefined ? this._draftFamilyCode : (this.data.cloudForm.familyCode || '')).trim();
    const envId = String(this._draftEnvId !== undefined ? this._draftEnvId : (this.data.cloudForm.envId || '')).trim();
    const form = Object.assign({}, this.data.cloudForm, { enabled: false, familyCode: code, envId });
    this.setData({
      cloudForm: form,
      cloudStatusOk: true,
      cloudStatusMsg: '已停用云端同步，全部本地记录与照片已安全保留，可随时转为纯本地使用。'
    });
    Storage.updateSettings({ cloudSync: form });
    const app = getApp();
    if (app) {
      app.globalData.cloudReady = false;
      app.globalData.syncStatusText = '';
    }
    wx.showToast({ title: '已停用云端（本地数据保留）', icon: 'none' });
  },

  onGenFamilyCode() {
    const rand = Math.random().toString(36).slice(2, 6).toUpperCase();
    const code = `BABY-${rand}`;
    this._draftFamilyCode = code;
    this.setData({ 'cloudForm.familyCode': code });
    Storage.updateSettings({ cloudSync: { familyCode: code } });
    wx.showToast({ title: `已生成并保存：${code}`, icon: 'none' });
  },

  async onTestCloud() {
    if (this.data.syncing) return;
    const code = String(this._draftFamilyCode !== undefined ? this._draftFamilyCode : (this.data.cloudForm.familyCode || '')).trim();
    const envId = String(this._draftEnvId !== undefined ? this._draftEnvId : (this.data.cloudForm.envId || '')).trim();
    const form = Object.assign({}, this.data.cloudForm, { familyCode: code, envId });
    this.setData({ cloudForm: form, syncing: true, cloudStatusOk: true, cloudStatusMsg: '正在测试云端连接...' });
    Storage.updateSettings({ cloudSync: form });
    wx.showLoading({ title: '测试连接中...' });
    try {
      const app = getApp();
      if (app) app.initCloud(true);
      const res = await Cloud.testCloudConnection(form);
      const hm = Parser.formatTimeHM(new Date());
      this.setData({ cloudStatusOk: res.ok, cloudStatusMsg: `[${hm}] ${res.message}` });
      wx.showToast({ title: res.ok ? '连接成功' : '连接未成功，请看下方提示', icon: res.ok ? 'success' : 'none' });
    } catch (err) {
      const msg = (err && (err.errMsg || err.message)) || '测试连接出现异常';
      this.setData({ cloudStatusOk: false, cloudStatusMsg: msg });
      wx.showToast({ title: '连接出错，请看提示', icon: 'none' });
    } finally {
      wx.hideLoading();
      this.setData({ syncing: false });
    }
  },

  async onSaveAndSyncCloud() {
    await this.runManualSync(false);
  },

  async onFullSyncCloud() {
    await this.runManualSync(true);
  },

  async runManualSync(forceFull) {
    if (this.data.syncing) return;
    const code = String(this._draftFamilyCode !== undefined ? this._draftFamilyCode : (this.data.cloudForm.familyCode || '')).trim();
    const envId = String(this._draftEnvId !== undefined ? this._draftEnvId : (this.data.cloudForm.envId || '')).trim();
    if (!code) {
      this.setData({ 'cloudForm.enabled': false });
      wx.showToast({ title: '请先输入同步暗号（或点“随机”）', icon: 'none' });
      return;
    }
    const form = Object.assign({}, this.data.cloudForm, {
      familyCode: code,
      envId,
      enabled: true
    });
    this._draftFamilyCode = code;
    this._draftEnvId = envId;
    this.setData({
      cloudForm: form,
      syncing: true,
      cloudStatusOk: true,
      cloudStatusMsg: forceFull ? '正在进行完整全量核对同步...' : '正在与云端增量同步，请稍候...'
    });
    Storage.updateSettings({ cloudSync: form });
    wx.showLoading({ title: forceFull ? '全量核对中...' : '正在同步...' });

    try {
      const app = getApp();
      if (app) app.initCloud(true);
      const res = await Cloud.syncAllWithCloud(form, null, null, { forceFull: Boolean(forceFull) });
      const hm = Parser.formatTimeHM(new Date());
      if (res && res.ok) {
        if (app) {
          app.globalData.lastSyncOk = true;
          app.globalData.lastSyncMessage = '';
          app.globalData.syncStatusText = `云端已同步 (${code})`;
        }
        const modeLabel = res.syncMode === 'incremental' ? '增量同步' : '全量同步';
        const photoInfo = (res.photosUploaded || res.photosCached)
          ? `，照片上传${res.photosUploaded || 0}张/缓存${res.photosCached || 0}张`
          : '';
        const changeSummary = `新增${res.addedCount}条记录、更新${res.updatedCount || 0}条、${res.diaryAdded}篇日记，上传${res.pushedCount}项${photoInfo}`;
        this.setData({
          cloudStatusOk: true,
          cloudStatusMsg: `[${hm}] ${modeLabel}成功！${changeSummary}`
        });
        wx.showToast({ title: `${modeLabel}完成`, icon: 'success' });
      } else {
        const errMsg = (res && res.message) || '同步失败，请检查网络或环境 ID';
        if (app) {
          app.globalData.lastSyncOk = false;
          app.globalData.lastSyncMessage = errMsg;
        }
        this.setData({ cloudStatusOk: false, cloudStatusMsg: `[${hm}] ${errMsg}` });
        wx.showToast({ title: '同步未成功，请看提示', icon: 'none' });
      }
    } catch (err) {
      const msg = (err && (err.errMsg || err.message)) || '同步出现异常';
      this.setData({ cloudStatusOk: false, cloudStatusMsg: msg });
      wx.showToast({ title: '同步出错，请看提示', icon: 'none' });
    } finally {
      wx.hideLoading();
      this.setData({ syncing: false });
    }
  },

  onShareAppMessage() {
    const code = String(this._draftFamilyCode !== undefined ? this._draftFamilyCode : (this.data.cloudForm.familyCode || '')).trim();
    const envId = String(this._draftEnvId !== undefined ? this._draftEnvId : (this.data.cloudForm.envId || '')).trim();
    const query = code
      ? `?familyCode=${encodeURIComponent(code)}&envId=${encodeURIComponent(envId)}&cloudEnabled=${this.data.cloudForm.enabled ? '1' : '0'}`
      : '';
    return {
      title: `${this.data.babyName || '宝宝'}的日常与日记本`,
      path: `/pages/index/index${query}`
    };
  },

  onInputBabyName(e) { this.setData({ babyName: e.detail.value }); },
  onBirthDateChange(e) { this.setData({ birthDate: e.detail.value }); },

  onToggleReqCat(e) {
    const id = e.currentTarget.dataset.id;
    this.setData({
      reqOptions: this.data.reqOptions.map((it) => (it.id === id ? Object.assign({}, it, { checked: !it.checked }) : it))
    });
  },

  onSaveProfile() {
    const req = this.data.reqOptions.filter((o) => o.checked).map((o) => o.id);
    Storage.updateSettings({
      babyName: this.data.babyName.trim() || '宝宝',
      birthDate: this.data.birthDate,
      requiredCategories: req.length ? req : ['diet', 'water', 'sleep']
    });
    wx.showToast({ title: '设置已保存', icon: 'success' });
  },

  onLoadSample() {
    const today = Parser.formatDateYMD(new Date());
    Storage.addRecords(Storage.getSampleRecords(today));
    Storage.saveDiary({
      date: today,
      mood: '不舒服',
      title: '早上有点低烧，喝了美林后精神好多了',
      content: '早上九点量体温38.6度还流鼻涕，喂完5毫升美林后到中午退到37.3度，睡了一个半小时。',
      snapshotSummary: '饮食2次(奶120ml) · 喝水50ml · 最高38.6℃'
    });
    wx.showToast({ title: '已填入示例数据与日记', icon: 'success' });
  },

  onCopyAllReport() {
    const st = Storage.loadState();
    const today = Parser.formatDateYMD(new Date());
    const text = Storage.buildDoctorSummaryText(st.records, today, st.settings.requiredCategories, st.settings.babyName);
    wx.setClipboardData({
      data: text,
      success: () => wx.showToast({ title: '已复制汇总报告', icon: 'success' })
    });
  },

  onClearAll() {
    wx.showModal({
      title: '确认清空',
      content: '确定要清空手机本地的全部日常记录与宝宝日记吗？',
      success: (res) => {
        if (!res.confirm) return;
        const st = Storage.loadState();
        const nextSettings = Object.assign({}, st.settings, { cloudCursors: {} });
        Storage.saveState({ version: 1, records: [], diaries: [], deletedRecords: {}, deletedDiaries: {}, settings: nextSettings });
        wx.showToast({ title: '已全部清空', icon: 'none' });
      }
    });
  }
});
