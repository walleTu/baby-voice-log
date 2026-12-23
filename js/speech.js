(function (root) {
  'use strict';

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

  root.BabySpeech = {
    isSynthesisSupported,
    speak,
    stopSpeaking
  };
})(typeof window !== 'undefined' ? window : this);
