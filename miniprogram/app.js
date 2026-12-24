const Storage = require('./utils/storage.js');
const Cloud = require('./utils/cloud.js');

App({
  globalData: {
    selectedDate: '',
    cloudReady: false,
    syncStatusText: ''
  },

  onLaunch(options) {
    const Parser = require('./utils/parser.js');
    this.globalData.selectedDate = Parser.formatDateYMD(new Date());

    // 若从家人转发的同步链接进入，自动带入家庭码与云环境配置
    if (options && options.query && options.query.familyCode) {
      const st = Storage.loadState();
      const cloudSync = Object.assign({}, st.settings.cloudSync, {
        enabled: options.query.cloudEnabled === '1' || st.settings.cloudSync.enabled,
        envId: options.query.envId || st.settings.cloudSync.envId,
        familyCode: decodeURIComponent(options.query.familyCode)
      });
      Storage.updateSettings({ cloudSync });
    }

    this.initCloud();
  },

  initCloud() {
    const st = Storage.loadState();
    const cs = (st.settings && st.settings.cloudSync) || {};
    if (typeof wx !== 'undefined' && wx.cloud && cs.enabled) {
      try {
        wx.cloud.init({
          env: cs.envId || undefined,
          traceUser: true
        });
        this.globalData.cloudReady = true;
      } catch (_err) {
        this.globalData.cloudReady = false;
      }
    } else {
      this.globalData.cloudReady = false;
    }
  },

  async triggerBackgroundSync() {
    const st = Storage.loadState();
    const cs = (st.settings && st.settings.cloudSync) || {};
    if (!cs.enabled || !cs.familyCode) return null;
    if (!this.globalData.cloudReady) this.initCloud();
    if (!this.globalData.cloudReady) return null;
    const res = await Cloud.syncAllWithCloud(cs);
    if (res && res.ok) {
      this.globalData.syncStatusText = `云端已同步 (${cs.familyCode})`;
    }
    return res;
  }
});
