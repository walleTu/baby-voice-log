(function (root) {
  'use strict';

  const SpeechRecognitionCtor = root.SpeechRecognition || root.webkitSpeechRecognition || null;
  let activeSession = null;

  function isRecognitionSupported() {
    return Boolean(SpeechRecognitionCtor);
  }

  function isSynthesisSupported() {
    return typeof root.speechSynthesis !== 'undefined' && typeof root.SpeechSynthesisUtterance !== 'undefined';
  }

  function speak(text, enabled) {
    if (!enabled || !text || !isSynthesisSupported()) return;
    try {
      root.speechSynthesis.cancel();
      const utter = new root.SpeechSynthesisUtterance(text);
      utter.lang = 'zh-CN';
      utter.rate = 1.02;
      utter.pitch = 1.05;
      root.speechSynthesis.speak(utter);
    } catch (_err) {
      // 忽略部分移动浏览器的自动播放限制
    }
  }

  function stopSpeaking() {
    if (!isSynthesisSupported()) return;
    try {
      root.speechSynthesis.cancel();
    } catch (_err) {
      // noop
    }
  }

  async function requestMicrophonePermission() {
    const mediaDevices = root.navigator && root.navigator.mediaDevices;
    if (!mediaDevices || typeof mediaDevices.getUserMedia !== 'function') {
      return { granted: true, fallbackDirect: true };
    }

    try {
      const stream = await mediaDevices.getUserMedia({ audio: true });
      if (stream && typeof stream.getTracks === 'function') {
        stream.getTracks().forEach((track) => track.stop());
      }
      return { granted: true, fallbackDirect: false };
    } catch (err) {
      const name = err && err.name;
      if (name === 'NotAllowedError' || name === 'PermissionDeniedError' || name === 'SecurityError') {
        return {
          granted: false,
          message: '没有获得麦克风权限，请在手机“设置 → 应用 → 浏览器 → 权限”中开启麦克风，或点输入框用手机键盘语音输入。'
        };
      }
      if (name === 'NotFoundError' || name === 'DevicesNotFoundError') {
        return {
          granted: false,
          message: '没有检测到可用的麦克风设备，请直接点输入框打字或使用手机键盘语音。'
        };
      }
      if (name === 'NotReadableError' || name === 'TrackStartError') {
        return {
          granted: false,
          message: '麦克风正被其他应用占用，请关闭后再试，或直接点输入框输入。'
        };
      }
      return {
        granted: false,
        message: '未能打开麦克风，请检查浏览器权限设置，或点输入框用手机键盘语音输入。'
      };
    }
  }

  function mapRecognitionError(code, micAlreadyGranted) {
    switch (code) {
      case 'service-not-allowed':
        return '当前手机浏览器未开放网页语音听写服务，请点输入框用手机键盘上的小话筒说话（或换用 Edge / Chrome 浏览器）。';
      case 'not-allowed':
        if (micAlreadyGranted) {
          return '麦克风已开启，但当前手机浏览器不支持网页直接听写；请点左侧输入框用手机键盘自带小话筒说话。';
        }
        return '没有获得麦克风权限，请在浏览器或手机系统设置中允许麦克风，或直接点输入框用手机键盘语音输入。';
      case 'no-speech':
        return '没有听到声音，请靠近手机再说一次，或直接在下方输入。';
      case 'audio-capture':
        return '没有检测到可用的麦克风设备。';
      case 'network':
        return '当前浏览器自带语音识别需要网络连接；您也可以点输入框，用手机键盘自带麦克风或打字记录。';
      case 'aborted':
        return '';
      default:
        return '语音识别暂时不可用，请点击输入框用手机键盘语音或打字录入。';
    }
  }

  function startListening(callbacks) {
    const cb = callbacks || {};
    const micAlreadyGranted = Boolean(cb.micAlreadyGranted);

    if (!SpeechRecognitionCtor) {
      if (cb.onError) {
        cb.onError('当前浏览器暂不支持网页直连录音，请点击下方输入框，使用手机输入法上的麦克风按钮语音输入。');
      }
      return null;
    }

    stopListening();

    const recognition = new SpeechRecognitionCtor();
    recognition.lang = 'zh-CN';
    recognition.interimResults = true;
    recognition.continuous = false;
    recognition.maxAlternatives = 1;

    let finalTranscript = '';
    let latestTranscript = '';
    let hasEnded = false;
    let stopFallbackTimer = null;

    function finalize() {
      if (hasEnded) return;
      hasEnded = true;
      if (stopFallbackTimer) {
        clearTimeout(stopFallbackTimer);
        stopFallbackTimer = null;
      }
      if (activeSession && activeSession.recognition === recognition) {
        activeSession = null;
      }
      if (cb.onEnd) cb.onEnd((finalTranscript || latestTranscript).trim());
    }

    recognition.onresult = function (event) {
      let interim = '';
      let finals = '';
      for (let i = event.resultIndex; i < event.results.length; i++) {
        const res = event.results[i];
        const piece = res[0] ? res[0].transcript : '';
        if (res.isFinal) {
          finals += piece;
        } else {
          interim += piece;
        }
      }
      if (finals) finalTranscript += finals;
      latestTranscript = (finalTranscript + interim).trim();
      if (cb.onInterim) cb.onInterim(latestTranscript, Boolean(finals));
    };

    recognition.onerror = function (event) {
      const code = event && event.error;
      const msg = mapRecognitionError(code, micAlreadyGranted);
      if (msg && cb.onError) cb.onError(msg);
      if (!hasEnded) {
        setTimeout(finalize, 120);
      }
    };

    recognition.onend = function () {
      finalize();
    };

    activeSession = {
      recognition,
      finalize,
      triggerStop: function () {
        if (hasEnded) return;
        try {
          recognition.stop();
        } catch (_err) {
          // noop
        }
        if (stopFallbackTimer) clearTimeout(stopFallbackTimer);
        stopFallbackTimer = setTimeout(() => {
          try {
            recognition.abort();
          } catch (_err) {
            // noop
          }
          finalize();
        }, 180);
      }
    };

    try {
      recognition.start();
    } catch (_err) {
      if (cb.onError) cb.onError('启动语音识别失败，请再试一次或直接输入文字。');
      finalize();
      return null;
    }
    return recognition;
  }

  function stopListening() {
    if (activeSession) {
      const session = activeSession;
      session.triggerStop();
      return true;
    }
    return false;
  }

  root.BabySpeech = {
    isRecognitionSupported,
    isSynthesisSupported,
    requestMicrophonePermission,
    speak,
    stopSpeaking,
    startListening,
    stopListening
  };
})(typeof window !== 'undefined' ? window : this);
