(function () {
  'use strict';

  const Parser = window.BabyParser;
  const Storage = window.BabyStorage;
  const Speech = window.BabySpeech;

  let appState = Storage.loadState();
  let selectedDate = Parser.formatDateYMD(new Date());
  let activeTab = 'daily'; // 'daily' | 'overview'
  let activeSupplementRecordId = null;
  let isListening = false;
  let isRequestingPermission = false;
  let stoppedManually = false;
  let listeningWaitTimer = null;
  let deferredInstallPrompt = null;
  let toastTimer = null;

  const els = {
    appTitle: document.getElementById('appTitle'),
    btnVoiceToggle: document.getElementById('btnVoiceToggle'),
    btnInstallHelp: document.getElementById('btnInstallHelp'),
    btnSettings: document.getElementById('btnSettings'),
    btnPrevDay: document.getElementById('btnPrevDay'),
    btnNextDay: document.getElementById('btnNextDay'),
    dateLabelText: document.getElementById('dateLabelText'),
    datePicker: document.getElementById('datePicker'),
    valDiet: document.getElementById('valDiet'),
    subDiet: document.getElementById('subDiet'),
    badgeDiet: document.getElementById('badgeDiet'),
    valWater: document.getElementById('valWater'),
    subWater: document.getElementById('subWater'),
    badgeWater: document.getElementById('badgeWater'),
    valSleep: document.getElementById('valSleep'),
    subSleep: document.getElementById('subSleep'),
    badgeSleep: document.getElementById('badgeSleep'),
    supplementCard: document.getElementById('supplementCard'),
    supplementPrompt: document.getElementById('supplementPrompt'),
    supplementChips: document.getElementById('supplementChips'),
    btnDismissSupplement: document.getElementById('btnDismissSupplement'),
    missingBanner: document.getElementById('missingBanner'),
    missingBannerTitle: document.getElementById('missingBannerTitle'),
    missingBannerBody: document.getElementById('missingBannerBody'),
    tabDaily: document.getElementById('tabDaily'),
    tabOverview: document.getElementById('tabOverview'),
    panelDaily: document.getElementById('panelDaily'),
    panelOverview: document.getElementById('panelOverview'),
    dailyTableBody: document.getElementById('dailyTableBody'),
    overviewTableBody: document.getElementById('overviewTableBody'),
    emptyDailyState: document.getElementById('emptyDailyState'),
    emptyOverviewState: document.getElementById('emptyOverviewState'),
    btnLoadSample: document.getElementById('btnLoadSample'),
    btnSpeakSummary: document.getElementById('btnSpeakSummary'),
    btnCopyTable: document.getElementById('btnCopyTable'),
    btnExportCsv: document.getElementById('btnExportCsv'),
    voiceLiveTip: document.getElementById('voiceLiveTip'),
    voiceLiveText: document.getElementById('voiceLiveText'),
    utteranceInput: document.getElementById('utteranceInput'),
    btnSendText: document.getElementById('btnSendText'),
    btnMic: document.getElementById('btnMic'),
    editModal: document.getElementById('editModal'),
    btnCloseEdit: document.getElementById('btnCloseEdit'),
    editForm: document.getElementById('editForm'),
    editId: document.getElementById('editId'),
    editDate: document.getElementById('editDate'),
    editCategory: document.getElementById('editCategory'),
    editTime: document.getElementById('editTime'),
    editEndTime: document.getElementById('editEndTime'),
    editTimeLabel: document.getElementById('editTimeLabel'),
    editEndTimeWrap: document.getElementById('editEndTimeWrap'),
    editInProgressWrap: document.getElementById('editInProgressWrap'),
    editInProgress: document.getElementById('editInProgress'),
    editItem: document.getElementById('editItem'),
    editAmount: document.getElementById('editAmount'),
    editNote: document.getElementById('editNote'),
    btnDeleteRecord: document.getElementById('btnDeleteRecord'),
    settingsModal: document.getElementById('settingsModal'),
    btnCloseSettings: document.getElementById('btnCloseSettings'),
    settingBabyName: document.getElementById('settingBabyName'),
    settingVoicePrompt: document.getElementById('settingVoicePrompt'),
    btnExportBackup: document.getElementById('btnExportBackup'),
    importBackupInput: document.getElementById('importBackupInput'),
    btnExportAllCsv: document.getElementById('btnExportAllCsv'),
    btnClearAllData: document.getElementById('btnClearAllData'),
    btnSaveSettings: document.getElementById('btnSaveSettings'),
    installModal: document.getElementById('installModal'),
    btnCloseInstall: document.getElementById('btnCloseInstall'),
    btnTriggerNativeInstall: document.getElementById('btnTriggerNativeInstall'),
    toast: document.getElementById('toast')
  };

  function showToast(message) {
    if (!message) return;
    els.toast.textContent = message;
    els.toast.classList.remove('hidden');
    if (toastTimer) clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
      els.toast.classList.add('hidden');
    }, 2800);
  }

  function formatFriendlyDate(ymd) {
    const today = Parser.formatDateYMD(new Date());
    if (ymd === today) return '今天';
    const dToday = new Date();
    const yesterday = Parser.formatDateYMD(new Date(dToday.getFullYear(), dToday.getMonth(), dToday.getDate() - 1));
    if (ymd === yesterday) return '昨天';
    const parts = ymd.split('-');
    return `${Number(parts[1])}月${Number(parts[2])}日`;
  }

  function shiftSelectedDate(deltaDays) {
    const parts = selectedDate.split('-').map(Number);
    const next = new Date(parts[0], parts[1] - 1, parts[2] + deltaDays);
    selectedDate = Parser.formatDateYMD(next);
    activeSupplementRecordId = null;
    renderAll();
  }

  function escapeHtml(str) {
    return String(str || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function buildQuickChipsForRecord(rec) {
    const chips = [];
    const missing = rec.missingFields || [];

    if (missing.includes('time') || missing.includes('sleepStart')) {
      chips.push('现在', '10分钟前', '半小时前', '1小时前');
    }

    if (rec.category === 'diet') {
      if (missing.includes('item')) {
        chips.push('配方奶', '母乳', '米粉', '鸡蛋羹', '南瓜泥');
      }
      if (missing.includes('amount')) {
        chips.push('90ml', '120ml', '150ml', '180ml', '半碗');
      }
    } else if (rec.category === 'water') {
      if (missing.includes('amount')) {
        chips.push('20ml', '30ml', '50ml', '80ml', '100ml');
      }
    } else if (rec.category === 'sleep') {
      if (missing.includes('sleepEndOrDuration')) {
        chips.push('还在睡', '睡了30分钟', '睡了1小时', '睡了1个半小时', '刚刚醒了');
      }
    }
    return chips;
  }

  function renderHeaderAndDate() {
    const babyName = (appState.settings && appState.settings.babyName) || '宝宝';
    els.appTitle.textContent = `${babyName}语音日记表`;
    const voiceOn = appState.settings.voicePromptEnabled !== false;
    els.btnVoiceToggle.textContent = voiceOn ? '🔊' : '🔇';
    els.btnVoiceToggle.classList.toggle('muted', !voiceOn);

    els.datePicker.value = selectedDate;
    els.dateLabelText.textContent = formatFriendlyDate(selectedDate);
  }

  function renderSummaryCards(summary) {
    const reqSet = new Set(appState.settings.requiredCategories || ['diet', 'water', 'sleep']);

    // 饮食
    const dietCard = document.querySelector('[data-quick-cat="diet"]');
    const dietMissing = reqSet.has('diet') && summary.dietCount === 0;
    dietCard.classList.toggle('missing', dietMissing);
    els.valDiet.textContent = summary.dietCount ? `${summary.dietCount}次` : '未记录';
    els.subDiet.textContent = summary.dietCount
      ? (summary.totalMilkMl > 0 ? `奶量 ${summary.totalMilkMl}ml` : (summary.dietNotes[0] || '已记录'))
      : '点此说饮食';
    els.badgeDiet.textContent = dietMissing ? '缺' : (summary.dietCount ? '✓' : '');
    els.badgeDiet.style.color = dietMissing ? '#D97706' : '#15803D';

    // 喝水
    const waterCard = document.querySelector('[data-quick-cat="water"]');
    const waterMissing = reqSet.has('water') && summary.waterCount === 0;
    waterCard.classList.toggle('missing', waterMissing);
    els.valWater.textContent = summary.waterCount ? `${summary.waterCount}次` : '未记录';
    els.subWater.textContent = summary.waterCount
      ? (summary.totalWaterMl > 0 ? `共 ${summary.totalWaterMl}ml` : '已记录')
      : '点此说喝水';
    els.badgeWater.textContent = waterMissing ? '缺' : (summary.waterCount ? '✓' : '');
    els.badgeWater.style.color = waterMissing ? '#D97706' : '#15803D';

    // 睡觉
    const sleepCard = document.querySelector('[data-quick-cat="sleep"]');
    const sleepMissing = reqSet.has('sleep') && summary.sleepCount === 0;
    sleepCard.classList.toggle('missing', sleepMissing);
    els.valSleep.textContent = summary.totalSleepText;
    els.subSleep.textContent = summary.sleepCount ? `共 ${summary.sleepCount} 觉` : '点此说睡觉';
    els.badgeSleep.textContent = sleepMissing ? '缺' : (summary.sleepCount ? '✓' : '');
    els.badgeSleep.style.color = sleepMissing ? '#D97706' : '#15803D';
  }

  function renderSupplementAndMissing(summary) {
    let target = null;
    if (activeSupplementRecordId) {
      target = summary.dayRecords.find((r) => r.id === activeSupplementRecordId && r.missingFields && r.missingFields.length > 0) || null;
      if (!target) activeSupplementRecordId = null;
    }

    if (target) {
      els.supplementCard.classList.remove('hidden');
      els.supplementPrompt.textContent = target.promptMessage || Parser.buildPromptForMissing(target);
      const chips = buildQuickChipsForRecord(target);
      els.supplementChips.innerHTML = chips
        .map((c) => `<button type="button" class="quick-chip" data-chip="${escapeHtml(c)}">${escapeHtml(c)}</button>`)
        .join('');
    } else {
      els.supplementCard.classList.add('hidden');
      els.supplementChips.innerHTML = '';
    }

    // 每日缺失总提示条
    const parts = [];
    if (summary.missingCategories.length > 0) {
      const catBtns = summary.missingCategories
        .map((c) => `<button type="button" class="missing-link-btn" data-add-cat="${c.id}">+ 补充${escapeHtml(c.label)}</button>`)
        .join('');
      parts.push(`<span>还缺大项：</span>${catBtns}`);
    }

    const otherIncomplete = summary.incompleteRecords.filter((r) => r.id !== activeSupplementRecordId);
    if (otherIncomplete.length > 0) {
      const recBtns = otherIncomplete
        .map((r) => `<button type="button" class="missing-link-btn" data-focus-rec="${escapeHtml(r.id)}">补全：${escapeHtml(r.categoryLabel)}${r.item ? `(${escapeHtml(r.item)})` : ''}</button>`)
        .join('');
      parts.push(`<span>待补细节：</span>${recBtns}`);
    }

    if (parts.length > 0) {
      els.missingBanner.classList.remove('hidden');
      els.missingBannerTitle.textContent = `${formatFriendlyDate(selectedDate)}有信息待补充`;
      els.missingBannerBody.innerHTML = parts.join('');
    } else {
      els.missingBanner.classList.add('hidden');
      els.missingBannerBody.innerHTML = '';
    }
  }

  function renderDailyTable(summary) {
    const records = summary.dayRecords;
    if (records.length === 0) {
      els.dailyTableBody.innerHTML = '';
      els.emptyDailyState.classList.remove('hidden');
      return;
    }

    els.emptyDailyState.classList.add('hidden');
    els.dailyTableBody.innerHTML = records.map((r) => {
      const meta = Parser.CATEGORY_META[r.category] || Parser.CATEGORY_META.other;
      const timeStr = Storage.formatRecordTimeDisplay(r);
      const isIncomplete = r.missingFields && r.missingFields.length > 0;
      const statusText = Storage.formatRecordStatusDisplay(r);

      return `
        <tr data-record-id="${escapeHtml(r.id)}" class="${isIncomplete ? 'row-incomplete' : ''}">
          <td class="${!r.time && r.category !== 'sleep' ? 'missing-cell' : ''}">${escapeHtml(timeStr)}</td>
          <td><span class="cat-badge ${meta.badgeClass}">${escapeHtml(r.categoryLabel)}</span></td>
          <td class="${!r.item || r.isVagueItem ? 'missing-cell' : ''}">${escapeHtml(r.item || '待补充')}</td>
          <td class="${!r.amount && !r.inProgress && (r.category === 'diet' || r.category === 'water' || r.category === 'sleep') ? 'missing-cell' : ''}">${escapeHtml(r.amount || (r.inProgress ? '进行中' : '待补充'))}</td>
          <td><span class="${isIncomplete ? 'status-warn' : 'status-ok'}">${escapeHtml(statusText)}</span></td>
        </tr>
      `;
    }).join('');
  }

  function renderOverviewTable() {
    const summaries = Storage.summarizeAllDays(appState.records, appState.settings.requiredCategories);
    if (summaries.length === 0) {
      els.overviewTableBody.innerHTML = '';
      els.emptyOverviewState.classList.remove('hidden');
      return;
    }

    els.emptyOverviewState.classList.add('hidden');
    els.overviewTableBody.innerHTML = summaries.map((s) => {
      const extraParts = [];
      if (s.diaperCount > 0) extraParts.push(s.diaperSummaryText);
      if (s.otherSummaryText && s.otherSummaryText !== '—') extraParts.push(s.otherSummaryText);
      const extraText = extraParts.join('；') || '—';

      const missingCount = s.missingCategories.length + s.incompleteRecords.length;
      const statusLabel = s.isComplete
        ? '<span class="status-ok">已齐全</span>'
        : `<span class="status-warn">缺${missingCount}处</span>`;

      return `
        <tr data-overview-date="${escapeHtml(s.date)}">
          <td><strong>${escapeHtml(formatFriendlyDate(s.date))}</strong><br /><small style="color:#84726A">${escapeHtml(s.date)}</small></td>
          <td>${escapeHtml(s.dietSummaryText)}</td>
          <td>${escapeHtml(s.waterSummaryText)}</td>
          <td>${escapeHtml(s.sleepSummaryText)}</td>
          <td>${escapeHtml(extraText)}</td>
          <td>${statusLabel}</td>
        </tr>
      `;
    }).join('');
  }

  function renderAll() {
    appState = Storage.loadState();
    const summary = Storage.summarizeDay(appState.records, selectedDate, appState.settings.requiredCategories);
    renderHeaderAndDate();
    renderSummaryCards(summary);
    renderSupplementAndMissing(summary);
    renderDailyTable(summary);
    renderOverviewTable();
  }

  function handleSubmitUtterance(rawInput) {
    const text = String(rawInput || '').trim();
    if (!text) {
      showToast('请先说话或输入宝宝今天的情况');
      return;
    }

    const voiceOn = appState.settings.voicePromptEnabled !== false;

    // 如果当前正处于某条缺失记录的追问补充上下文
    if (activeSupplementRecordId) {
      const currentTarget = appState.records.find((r) => r.id === activeSupplementRecordId);
      if (currentTarget) {
        const beforeSig = JSON.stringify({
          time: currentTarget.time,
          endTime: currentTarget.endTime,
          item: currentTarget.item,
          amount: currentTarget.amount,
          inProgress: currentTarget.inProgress,
          missing: currentTarget.missingFields
        });
        const supplemented = Parser.applySupplement(currentTarget, text, new Date());
        const afterSig = JSON.stringify({
          time: supplemented.time,
          endTime: supplemented.endTime,
          item: supplemented.item,
          amount: supplemented.amount,
          inProgress: supplemented.inProgress,
          missing: supplemented.missingFields
        });

        if (beforeSig !== afterSig) {
          Storage.updateRecord(currentTarget.id, supplemented);
          els.utteranceInput.value = '';
          autoResizeTextarea();
          renderAll();

          if (supplemented.missingFields.length === 0) {
            const summaryAfter = Storage.summarizeDay(Storage.loadState().records, selectedDate, appState.settings.requiredCategories);
            const nextIncomplete = summaryAfter.incompleteRecords[0];
            if (nextIncomplete) {
              activeSupplementRecordId = nextIncomplete.id;
              renderAll();
              showToast('已补充完成，还有下一条待完善');
              Speech.speak(`已补全。${nextIncomplete.promptMessage}`, voiceOn);
            } else {
              activeSupplementRecordId = null;
              renderAll();
              if (summaryAfter.missingCategories.length > 0) {
                const missingNames = summaryAfter.missingCategories.map((c) => c.label).join('、');
                showToast(`已补全！今日还缺：${missingNames}`);
                Speech.speak(`已补充完整。今天还缺${missingNames}的记录`, voiceOn);
              } else {
                showToast('这条记录已补充完整！');
                Speech.speak('已补充完整，表格已更新', voiceOn);
              }
            }
          } else {
            showToast('已部分补充，还差一点信息');
            Speech.speak(supplemented.promptMessage, voiceOn);
          }
          return;
        }
      }
    }

    // 作为新记录解析
    const parsed = Parser.parseUtterance(text, { now: new Date(), defaultDate: selectedDate });
    if (parsed.unrecognized || parsed.records.length === 0) {
      showToast('没有听出饮食、喝水或睡觉内容，请换个说法试试');
      Speech.speak('没识别到吃喝或睡觉信息，您可以说，早上八点喝了150毫升奶粉', voiceOn);
      return;
    }

    const res = Storage.addRecords(parsed.records);
    els.utteranceInput.value = '';
    autoResizeTextarea();

    // 若记录落在了昨天等其他日期，自动切过去展示
    if (res.added.length > 0 && res.added[0].date) {
      selectedDate = res.added[0].date;
    }

    const firstIncomplete = res.added.find((r) => r.missingFields && r.missingFields.length > 0);
    if (firstIncomplete) {
      activeSupplementRecordId = firstIncomplete.id;
      renderAll();
      showToast(`已生成 ${res.added.length} 条表格记录，请补充缺失信息`);
      Speech.speak(firstIncomplete.promptMessage, voiceOn);
    } else {
      activeSupplementRecordId = null;
      renderAll();
      const summary = Storage.summarizeDay(Storage.loadState().records, selectedDate, appState.settings.requiredCategories);
      if (summary.missingCategories.length > 0) {
        const missingNames = summary.missingCategories.map((c) => c.label).join('、');
        showToast(`已记入表格！今日还缺：${missingNames}`);
        Speech.speak(`已记入表格。今天还没有记录${missingNames}`, voiceOn);
      } else {
        showToast(`已记入表格，今日核心项目已齐全`);
        Speech.speak('已记入表格，今日记录已齐全', voiceOn);
      }
    }
  }

  function autoResizeTextarea() {
    els.utteranceInput.style.height = 'auto';
    const nextHeight = Math.min(els.utteranceInput.scrollHeight, 96);
    els.utteranceInput.style.height = `${Math.max(nextHeight, 44)}px`;
    els.utteranceInput.style.overflowY = els.utteranceInput.scrollHeight > 96 ? 'auto' : 'hidden';
  }

  function switchTab(tab) {
    activeTab = tab;
    const isDaily = tab === 'daily';
    els.tabDaily.classList.toggle('active', isDaily);
    els.tabOverview.classList.toggle('active', !isDaily);
    els.tabDaily.setAttribute('aria-selected', String(isDaily));
    els.tabOverview.setAttribute('aria-selected', String(!isDaily));
    els.panelDaily.classList.toggle('hidden', !isDaily);
    els.panelOverview.classList.toggle('hidden', isDaily);
  }

  function openEditModal(recordId) {
    const rec = appState.records.find((r) => r.id === recordId);
    if (!rec) return;

    els.editId.value = rec.id;
    els.editDate.value = rec.date;
    els.editCategory.value = rec.category;
    els.editTime.value = rec.time || '';
    els.editEndTime.value = rec.endTime || '';
    els.editItem.value = rec.item || '';
    els.editAmount.value = rec.amount || '';
    els.editInProgress.checked = Boolean(rec.inProgress);
    els.editNote.value = rec.note || rec.rawText || '';

    syncEditModalCategoryFields();
    els.editModal.classList.remove('hidden');
  }

  function syncEditModalCategoryFields() {
    const isSleep = els.editCategory.value === 'sleep';
    els.editTimeLabel.textContent = isSleep ? '入睡时间' : '时间';
    els.editEndTimeWrap.classList.toggle('hidden', !isSleep);
    els.editInProgressWrap.classList.toggle('hidden', !isSleep);
  }

  function computeSleepMinutesFromInputs(startHM, endHM) {
    if (!startHM || !endHM) return 0;
    const [sh, sm] = startHM.split(':').map(Number);
    const [eh, em] = endHM.split(':').map(Number);
    let diff = (eh * 60 + em) - (sh * 60 + sm);
    if (diff <= 0) diff += 1440;
    return diff;
  }

  function openSettingsModal() {
    const s = appState.settings;
    els.settingBabyName.value = s.babyName || '宝宝';
    els.settingVoicePrompt.checked = s.voicePromptEnabled !== false;
    const reqSet = new Set(s.requiredCategories || ['diet', 'water', 'sleep']);
    document.querySelectorAll('.req-cat-check').forEach((cb) => {
      cb.checked = reqSet.has(cb.value);
    });
    els.settingsModal.classList.remove('hidden');
  }

  function downloadTextFile(filename, content, mimeType) {
    const blob = new Blob([content], { type: mimeType || 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  function resetListeningUI() {
    isListening = false;
    if (listeningWaitTimer) {
      clearTimeout(listeningWaitTimer);
      listeningWaitTimer = null;
    }
    els.btnMic.classList.remove('listening');
    els.btnMic.querySelector('.mic-label').textContent = '说话';
    els.voiceLiveTip.classList.add('hidden');
  }

  async function handleVoiceButtonClick() {
    if (isRequestingPermission) return;

    if (isListening) {
      stoppedManually = true;
      resetListeningUI();
      const stopped = Speech.stopListening();
      if (!stopped) {
        const draft = els.utteranceInput.value.trim();
        if (draft) {
          handleSubmitUtterance(draft);
        } else {
          showToast('没有收到语音文字，请点输入框用键盘麦克风或直接打字');
        }
      }
      return;
    }

    if (window.isSecureContext === false) {
      els.utteranceInput.focus();
      showToast('局域网普通网址无法直接开麦克风，请点输入框用手机键盘小话筒说话');
      return;
    }

    if (!Speech.isRecognitionSupported()) {
      els.utteranceInput.focus();
      showToast('当前手机浏览器不支持网页直接听写，请点输入框用键盘小话筒说话');
      return;
    }

    isRequestingPermission = true;
    els.voiceLiveTip.classList.remove('hidden');
    els.voiceLiveText.textContent = '请在弹出提示中点击“允许”开启麦克风...';

    const perm = await Speech.requestMicrophonePermission();
    isRequestingPermission = false;

    if (!perm.granted) {
      els.voiceLiveTip.classList.add('hidden');
      els.utteranceInput.focus();
      showToast(perm.message);
      return;
    }

    let sessionSubmitted = false;
    let hadSpeechError = false;
    stoppedManually = false;
    isListening = true;
    els.btnMic.classList.add('listening');
    els.btnMic.querySelector('.mic-label').textContent = '完成';
    els.voiceLiveTip.classList.remove('hidden');
    els.voiceLiveText.textContent = activeSupplementRecordId
      ? '请直接说出要补充的内容...'
      : '正在听，请说宝宝饮食、喝水、睡觉情况...';

    listeningWaitTimer = setTimeout(() => {
      if (isListening && !els.utteranceInput.value.trim()) {
        els.voiceLiveText.textContent = '暂未识别出文字，可点输入框用键盘语音，或点完成退出';
      }
    }, 3500);

    const started = Speech.startListening({
      micAlreadyGranted: !perm.fallbackDirect,
      onInterim: (transcript) => {
        if (transcript) {
          els.voiceLiveText.textContent = transcript;
          els.utteranceInput.value = transcript;
          autoResizeTextarea();
        }
      },
      onError: (msg) => {
        hadSpeechError = true;
        showToast(msg);
      },
      onEnd: (finalText) => {
        const wasManualStop = stoppedManually;
        stoppedManually = false;
        resetListeningUI();
        if (sessionSubmitted) return;
        const textToSubmit = (finalText || els.utteranceInput.value || '').trim();
        if (textToSubmit) {
          sessionSubmitted = true;
          els.utteranceInput.value = textToSubmit;
          handleSubmitUtterance(textToSubmit);
        } else if (wasManualStop && !hadSpeechError) {
          showToast('没有收到语音文字，请点输入框用键盘麦克风或直接打字');
        }
      }
    });

    if (!started) {
      resetListeningUI();
    }
  }

  function bindEvents() {
    els.btnPrevDay.addEventListener('click', () => shiftSelectedDate(-1));
    els.btnNextDay.addEventListener('click', () => shiftSelectedDate(1));
    els.datePicker.addEventListener('change', (e) => {
      if (e.target.value) {
        selectedDate = e.target.value;
        activeSupplementRecordId = null;
        renderAll();
      }
    });

    els.btnVoiceToggle.addEventListener('click', () => {
      const next = !(appState.settings.voicePromptEnabled !== false);
      Storage.updateSettings({ voicePromptEnabled: next });
      renderAll();
      showToast(next ? '已开启语音提醒' : '已静音语音提醒');
      if (!next) Speech.stopSpeaking();
    });

    // 快捷卡片点击：如果当天有该类别未完整记录则追问，否则在输入框给提示引导说话
    document.querySelectorAll('.summary-card').forEach((card) => {
      card.addEventListener('click', () => {
        const cat = card.getAttribute('data-quick-cat');
        const summary = Storage.summarizeDay(appState.records, selectedDate, appState.settings.requiredCategories);
        const incomplete = summary.incompleteRecords.find((r) => r.category === cat);
        if (incomplete) {
          activeSupplementRecordId = incomplete.id;
          renderAll();
          Speech.speak(incomplete.promptMessage, appState.settings.voicePromptEnabled !== false);
          return;
        }
        const hints = {
          diet: '例如：刚才喝了150毫升奶粉',
          water: '例如：刚才喝水30毫升',
          sleep: '例如：下午两点睡到三点半'
        };
        els.utteranceInput.placeholder = hints[cat] || '请说或输入宝宝记录...';
        els.utteranceInput.focus();
        showToast(hints[cat] || '请说话或输入记录');
      });
    });

    els.supplementChips.addEventListener('click', (e) => {
      const chipBtn = e.target.closest('[data-chip]');
      if (!chipBtn) return;
      handleSubmitUtterance(chipBtn.getAttribute('data-chip'));
    });

    els.btnDismissSupplement.addEventListener('click', () => {
      activeSupplementRecordId = null;
      renderAll();
    });

    els.missingBannerBody.addEventListener('click', (e) => {
      const catBtn = e.target.closest('[data-add-cat]');
      if (catBtn) {
        const cat = catBtn.getAttribute('data-add-cat');
        const prompts = {
          diet: '请说说宝宝几点吃了什么、吃了多少',
          water: '请说说宝宝几点喝了多少毫升水',
          sleep: '请说说宝宝几点睡的、睡了多久',
          diaper: '请说说宝宝几点大小便的'
        };
        els.utteranceInput.focus();
        showToast(prompts[cat] || '请说话补充');
        Speech.speak(prompts[cat] || '', appState.settings.voicePromptEnabled !== false);
        return;
      }
      const focusBtn = e.target.closest('[data-focus-rec]');
      if (focusBtn) {
        activeSupplementRecordId = focusBtn.getAttribute('data-focus-rec');
        renderAll();
      }
    });

    els.tabDaily.addEventListener('click', () => switchTab('daily'));
    els.tabOverview.addEventListener('click', () => switchTab('overview'));

    els.dailyTableBody.addEventListener('click', (e) => {
      const row = e.target.closest('tr[data-record-id]');
      if (row) openEditModal(row.getAttribute('data-record-id'));
    });

    els.overviewTableBody.addEventListener('click', (e) => {
      const row = e.target.closest('tr[data-overview-date]');
      if (row) {
        selectedDate = row.getAttribute('data-overview-date');
        activeSupplementRecordId = null;
        switchTab('daily');
        renderAll();
      }
    });

    els.btnLoadSample.addEventListener('click', () => {
      const samples = Storage.getSampleRecords(selectedDate);
      Storage.addRecords(samples);
      renderAll();
      showToast('已填入示例数据，点击表格任意行可修改');
    });

    els.btnSpeakSummary.addEventListener('click', () => {
      const summary = Storage.summarizeDay(appState.records, selectedDate, appState.settings.requiredCategories);
      const name = appState.settings.babyName || '宝宝';
      const missingText = summary.missingCategories.length
        ? `另外今天还缺${summary.missingCategories.map((c) => c.label).join('、')}记录。`
        : '今日核心项目已记录齐全。';
      const msg = `${formatFriendlyDate(selectedDate)}${name}记录汇总：饮食${summary.dietSummaryText}，喝水${summary.waterSummaryText}，睡觉${summary.sleepSummaryText}。${missingText}`;
      Speech.speak(msg, true);
      showToast('正在语音播报今日总结');
    });

    els.btnCopyTable.addEventListener('click', async () => {
      const text = Storage.buildShareText(
        appState.records,
        selectedDate,
        appState.settings.requiredCategories,
        appState.settings.babyName
      );
      try {
        await navigator.clipboard.writeText(text);
        showToast('已复制今日表格文本，可粘贴发微信');
      } catch (_err) {
        const ta = document.createElement('textarea');
        ta.value = text;
        document.body.appendChild(ta);
        ta.select();
        document.execCommand('copy');
        document.body.removeChild(ta);
        showToast('已复制今日表格文本');
      }
    });

    els.btnExportCsv.addEventListener('click', () => {
      if (activeTab === 'overview') {
        const csv = Storage.buildAllDaysSummaryCSV(appState.records, appState.settings.requiredCategories);
        downloadTextFile('宝宝每日汇总总表.csv', csv, 'text/csv;charset=utf-8');
        showToast('已导出多日汇总表格');
      } else {
        const csv = Storage.buildDailyCSV(appState.records, selectedDate);
        downloadTextFile(`宝宝记录_${selectedDate}.csv`, csv, 'text/csv;charset=utf-8');
        showToast(`已导出 ${selectedDate} 明细表格`);
      }
    });

    document.querySelectorAll('.phrase-chip').forEach((btn) => {
      btn.addEventListener('click', () => {
        const phrase = btn.getAttribute('data-phrase');
        els.utteranceInput.value = phrase;
        autoResizeTextarea();
        handleSubmitUtterance(phrase);
      });
    });

    els.utteranceInput.addEventListener('input', autoResizeTextarea);
    els.utteranceInput.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' && !e.shiftKey) {
        e.preventDefault();
        handleSubmitUtterance(els.utteranceInput.value);
      }
    });

    els.btnSendText.addEventListener('click', () => handleSubmitUtterance(els.utteranceInput.value));
    els.btnMic.addEventListener('click', handleVoiceButtonClick);

    // 编辑弹窗
    els.editCategory.addEventListener('change', syncEditModalCategoryFields);
    els.btnCloseEdit.addEventListener('click', () => els.editModal.classList.add('hidden'));
    els.editModal.addEventListener('click', (e) => {
      if (e.target === els.editModal) els.editModal.classList.add('hidden');
    });

    els.editForm.addEventListener('submit', (e) => {
      e.preventDefault();
      const id = els.editId.value;
      const category = els.editCategory.value;
      const time = els.editTime.value;
      const endTime = category === 'sleep' ? els.editEndTime.value : '';
      const inProgress = category === 'sleep' ? els.editInProgress.checked : false;
      let amount = els.editAmount.value.trim();
      let durationMinutes = 0;

      if (category === 'sleep' && time && endTime) {
        durationMinutes = computeSleepMinutesFromInputs(time, endTime);
        if (durationMinutes > 0) {
          amount = Parser.formatDurationText(durationMinutes);
        }
      } else if (category === 'sleep' && amount) {
        const existing = appState.records.find((r) => r.id === id);
        if (existing && existing.durationMinutes && amount === existing.amount) {
          durationMinutes = existing.durationMinutes;
        }
      }

      Storage.updateRecord(id, {
        date: els.editDate.value || selectedDate,
        category,
        time,
        endTime,
        durationMinutes,
        item: els.editItem.value.trim(),
        amount,
        isVagueItem: false,
        inProgress,
        note: els.editNote.value.trim()
      });

      els.editModal.classList.add('hidden');
      renderAll();
      showToast('记录已更新');
    });

    els.btnDeleteRecord.addEventListener('click', () => {
      const id = els.editId.value;
      Storage.deleteRecord(id);
      if (activeSupplementRecordId === id) activeSupplementRecordId = null;
      els.editModal.classList.add('hidden');
      renderAll();
      showToast('已删除该条记录');
    });

    // 设置弹窗
    els.btnSettings.addEventListener('click', openSettingsModal);
    els.btnCloseSettings.addEventListener('click', () => els.settingsModal.classList.add('hidden'));
    els.settingsModal.addEventListener('click', (e) => {
      if (e.target === els.settingsModal) els.settingsModal.classList.add('hidden');
    });

    els.btnSaveSettings.addEventListener('click', () => {
      const reqCats = [];
      document.querySelectorAll('.req-cat-check:checked').forEach((cb) => reqCats.push(cb.value));
      Storage.updateSettings({
        babyName: els.settingBabyName.value.trim() || '宝宝',
        requiredCategories: reqCats.length ? reqCats : ['diet', 'water', 'sleep'],
        voicePromptEnabled: els.settingVoicePrompt.checked
      });
      els.settingsModal.classList.add('hidden');
      renderAll();
      showToast('设置已保存到本机');
    });

    els.btnExportBackup.addEventListener('click', () => {
      const json = Storage.exportBackupJSON();
      downloadTextFile(`宝宝日记备份_${Parser.formatDateYMD(new Date())}.json`, json, 'application/json');
      showToast('已导出本地备份文件');
    });

    els.importBackupInput.addEventListener('change', (e) => {
      const file = e.target.files && e.target.files[0];
      if (!file) return;
      const reader = new FileReader();
      reader.onload = () => {
        try {
          Storage.importBackupJSON(String(reader.result || ''));
          els.settingsModal.classList.add('hidden');
          renderAll();
          showToast('备份数据已恢复');
        } catch (_err) {
          showToast('备份文件格式不对，未能导入');
        }
      };
      reader.readAsText(file, 'utf-8');
      e.target.value = '';
    });

    els.btnExportAllCsv.addEventListener('click', () => {
      const csv = Storage.buildAllDaysSummaryCSV(appState.records, appState.settings.requiredCategories);
      downloadTextFile('宝宝每日汇总总表.csv', csv, 'text/csv;charset=utf-8');
      showToast('已导出多日汇总表格');
    });

    els.btnClearAllData.addEventListener('click', () => {
      if (!window.confirm('确定要清空本机存储的全部宝宝记录吗？建议先导出备份。')) return;
      Storage.saveState({ version: 1, records: [], settings: appState.settings });
      activeSupplementRecordId = null;
      els.settingsModal.classList.add('hidden');
      renderAll();
      showToast('已清空本机全部记录');
    });

    // 安装指引弹窗
    els.btnInstallHelp.addEventListener('click', () => {
      els.btnTriggerNativeInstall.classList.toggle('hidden', !deferredInstallPrompt);
      els.installModal.classList.remove('hidden');
    });
    els.btnCloseInstall.addEventListener('click', () => els.installModal.classList.add('hidden'));
    els.installModal.addEventListener('click', (e) => {
      if (e.target === els.installModal) els.installModal.classList.add('hidden');
    });
    els.btnTriggerNativeInstall.addEventListener('click', async () => {
      if (!deferredInstallPrompt) return;
      deferredInstallPrompt.prompt();
      await deferredInstallPrompt.userChoice;
      deferredInstallPrompt = null;
      els.btnTriggerNativeInstall.classList.add('hidden');
      els.installModal.classList.add('hidden');
    });
  }

  function initPWA() {
    window.addEventListener('beforeinstallprompt', (e) => {
      e.preventDefault();
      deferredInstallPrompt = e;
    });

    if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost' || location.hostname === '127.0.0.1')) {
      navigator.serviceWorker.addEventListener('controllerchange', () => {
        if (!sessionStorage.getItem('sw_reloaded_v5')) {
          sessionStorage.setItem('sw_reloaded_v5', '1');
          window.location.reload();
        }
      });
      navigator.serviceWorker.register('./sw.js').then((reg) => reg.update()).catch(() => {});
    }
  }

  bindEvents();
  initPWA();
  renderAll();
})();
