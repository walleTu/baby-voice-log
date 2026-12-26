const Storage = require('./utils/storage.js');
const Cloud = require('./utils/cloud.js');

App({
  globalData: {
    selectedDate: '',
    cloudReady: false,
    syncStatusText: '',
    lastSyncOk: true,
    lastSyncMessage: ''
  },

  _syncInFlight: null,
  _syncPending: false,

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

    this.initCloud(true);
  },

  initCloud(forceInit) {
    const st = Storage.loadState();
    const cs = (st.settings && st.settings.cloudSync) || {};
    if (typeof wx !== 'undefined' && wx.cloud && (forceInit || cs.enabled)) {
      try {
        const cleanEnv = String(cs.envId || '').trim();
        wx.cloud.init({
          env: cleanEnv || wx.cloud.DYNAMIC_CURRENT_ENV || undefined,
          traceUser: true
        });
        this.globalData.cloudReady = true;
      } catch (_err) {
        this.globalData.cloudReady = false;
      }
    } else if (!cs.enabled) {
      this.globalData.cloudReady = false;
    }
  },

  async triggerBackgroundSync() {
    const st = Storage.loadState();
    const cs = (st.settings && st.settings.cloudSync) || {};
    if (!cs.enabled || !cs.familyCode) return null;
    if (this._syncInFlight) {
      this._syncPending = true;
      return this._syncInFlight;
    }
    this.initCloud(true);
    const run = async () => {
      try {
        const res = await Cloud.syncAllWithCloud(cs);
        if (res && res.ok) {
          this.globalData.lastSyncOk = true;
          this.globalData.syncStatusText = `云端已同步 (${cs.familyCode})`;
          this.globalData.lastSyncMessage = '';
        } else if (res && !res.ok) {
          this.globalData.lastSyncOk = false;
          this.globalData.lastSyncMessage = res.message || '自动同步失败';
        }
        return res;
      } catch (err) {
        const msg = (err && (err.errMsg || err.message)) || '自动同步失败';
        this.globalData.lastSyncOk = false;
        this.globalData.lastSyncMessage = msg;
        return { ok: false, message: msg };
      } finally {
        this._syncInFlight = null;
        if (this._syncPending) {
          this._syncPending = false;
          setTimeout(() => {
            this.triggerBackgroundSync();
          }, 150);
        }
      }
    };
    this._syncInFlight = run();
    return this._syncInFlight;
  }
});
