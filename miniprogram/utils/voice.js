/**
 * 微信小程序语音识别封装（基于官方「微信同声传译」插件 WechatSI）
 * 统一处理麦克风权限申请、首次授权被打断提示、松手自动识别、取消保护和友好报错。
 */

const ERROR_MSG_MAP = {
  '-30001': '录音启动失败，请重试',
  '-30002': '录音已在进行中，请稍后再试',
  '-30003': '说话时间太短或声音太小，请按住后再多说一句',
  '-30004': '没有识别到语音内容，请再试一次',
  '-30005': '语音识别服务忙碌，请稍后再试',
  '-30006': '语音识别超时，请缩短单次说话时长',
  '-30008': '网络不太稳定，语音识别失败，请检查网络',
  '-30011': '当前正在识别中，请稍候片刻',
};

function defaultPluginLoader() {
  if (typeof requirePlugin !== 'function') return null;
  return requirePlugin('WechatSI');
}

function getDefaultWx() {
  return typeof wx !== 'undefined' ? wx : null;
}

function createVoiceSession(callbacks = {}, deps = {}) {
  const getWx = () => deps.wx || getDefaultWx();
  const loadPlugin = deps.loadPlugin || defaultPluginLoader;

  let manager = null;
  let bound = false;
  let isPressed = false;
  let authorizing = false;
  let activeRecording = false;
  let ignoreNextResult = false;
  let lastLiveText = '';
  let sessionToken = 0;

  function emitStatus(listening, statusText = '', liveText = '') {
    if (typeof callbacks.onStatusChange === 'function') {
      callbacks.onStatusChange({ listening, statusText, liveText });
    }
  }

  function emitError(message) {
    if (typeof callbacks.onError === 'function') {
      callbacks.onError(message);
    }
  }

  function ensureManager() {
    if (manager) return manager;
    try {
      const plugin = loadPlugin();
      if (!plugin || typeof plugin.getRecordRecognitionManager !== 'function') {
        return null;
      }
      manager = plugin.getRecordRecognitionManager();
      if (manager && !bound) {
        bound = true;
        manager.onStart = () => {
          activeRecording = true;
          lastLiveText = '';
          emitStatus(true, '正在听，请说话（松开自动识别）...', '');
        };
        manager.onRecognize = (res) => {
          const text = (res && res.result ? res.result : '').trim();
          if (text) lastLiveText = text;
          emitStatus(true, '正在听，请说话（松开自动识别）...', lastLiveText);
        };
        manager.onStop = (res) => {
          activeRecording = false;
          isPressed = false;
          const shouldIgnore = ignoreNextResult;
          ignoreNextResult = false;
          const raw = res && typeof res.result === 'string' ? res.result : lastLiveText;
          const finalText = String(raw || '').trim();
          lastLiveText = '';
          emitStatus(false, '', '');
          if (shouldIgnore) return;
          if (finalText) {
            if (typeof callbacks.onResult === 'function') {
              callbacks.onResult(finalText);
            }
          } else {
            emitError('没有听清，请贴近手机话筒再试一次');
          }
        };
        manager.onError = (res) => {
          activeRecording = false;
          isPressed = false;
          ignoreNextResult = false;
          lastLiveText = '';
          emitStatus(false, '', '');
          const code = res && res.retcode !== undefined ? String(res.retcode) : '';
          const mapped = ERROR_MSG_MAP[code];
          emitError(mapped || (res && res.msg ? `语音识别失败：${res.msg}` : '语音识别失败，请稍后重试'));
        };
      }
      return manager;
    } catch (_err) {
      return null;
    }
  }

  function startManager(mgr, token) {
    if (!isPressed || token !== sessionToken) return;
    ignoreNextResult = false;
    lastLiveText = '';
    activeRecording = true;
    emitStatus(true, '正在启动录音，请稍候...', '');
    try {
      mgr.start({
        duration: 60000,
        lang: 'zh_CN',
      });
    } catch (_err) {
      activeRecording = false;
      isPressed = false;
      emitStatus(false, '', '');
      emitError('录音启动失败，请确认设备麦克风可用');
    }
  }

  function promptOpenSetting(wxApi) {
    if (!wxApi || typeof wxApi.showModal !== 'function') {
      emitError('需要开启麦克风权限才能按住说话');
      return;
    }
    wxApi.showModal({
      title: '需要麦克风权限',
      content: '开启麦克风权限后，就可以直接按住说话记饮食、睡眠和日记了。',
      confirmText: '去开启',
      cancelText: '暂不',
      success: (modalRes) => {
        if (modalRes && modalRes.confirm && typeof wxApi.openSetting === 'function') {
          wxApi.openSetting({});
        }
      },
    });
  }

  function holdStart() {
    const wxApi = getWx();
    const mgr = ensureManager();
    if (!mgr) {
      emitError('语音插件暂未就绪，请先用输入法小话筒或稍后重试');
      return;
    }
    if (activeRecording || authorizing) {
      return;
    }

    sessionToken += 1;
    const token = sessionToken;
    isPressed = true;
    ignoreNextResult = false;

    if (!wxApi || typeof wxApi.getSetting !== 'function') {
      startManager(mgr, token);
      return;
    }

    wxApi.getSetting({
      success: (res) => {
        if (!isPressed || token !== sessionToken) return;
        const auth = res && res.authSetting ? res.authSetting : {};
        const status = auth['scope.record'];
        if (status === true) {
          startManager(mgr, token);
          return;
        }
        if (status === false) {
          isPressed = false;
          promptOpenSetting(wxApi);
          return;
        }
        if (typeof wxApi.authorize !== 'function') {
          startManager(mgr, token);
          return;
        }
        authorizing = true;
        wxApi.authorize({
          scope: 'scope.record',
          success: () => {
            authorizing = false;
            if (isPressed && token === sessionToken) {
              startManager(mgr, token);
            } else if (typeof wxApi.showToast === 'function') {
              wxApi.showToast({ title: '已开启麦克风，请再按住说话', icon: 'none' });
            }
          },
          fail: () => {
            authorizing = false;
            isPressed = false;
            emitStatus(false, '', '');
            promptOpenSetting(wxApi);
          },
        });
      },
      fail: () => {
        startManager(mgr, token);
      },
    });
  }

  function holdEnd() {
    if (!isPressed && !activeRecording) return;
    isPressed = false;
    sessionToken += 1;
    if (activeRecording && manager && typeof manager.stop === 'function') {
      emitStatus(true, '正在识别刚才说的话...', lastLiveText);
      try {
        manager.stop();
      } catch (_err) {
        activeRecording = false;
        emitStatus(false, '', '');
      }
    } else if (!authorizing) {
      emitStatus(false, '', '');
    }
  }

  function holdCancel() {
    if (!isPressed && !activeRecording) return;
    isPressed = false;
    sessionToken += 1;
    if (activeRecording && manager && typeof manager.stop === 'function') {
      ignoreNextResult = true;
      try {
        manager.stop();
      } catch (_err) {
        activeRecording = false;
        ignoreNextResult = false;
        emitStatus(false, '', '');
      }
    } else if (!authorizing) {
      emitStatus(false, '', '');
    }
  }

  function destroy() {
    holdCancel();
    if (manager) {
      manager.onStart = null;
      manager.onRecognize = null;
      manager.onStop = null;
      manager.onError = null;
    }
    manager = null;
    bound = false;
  }

  return {
    holdStart,
    holdEnd,
    holdCancel,
    destroy,
    isSupported: () => Boolean(ensureManager()),
    isListening: () => activeRecording,
  };
}

module.exports = {
  createVoiceSession,
  ERROR_MSG_MAP,
};
