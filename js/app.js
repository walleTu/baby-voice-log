(function () {
  'use strict';

  const Parser = window.BabyParser;
  const Storage = window.BabyStorage;
  const Sync = window.BabySync;
  const Speech = window.BabySpeech;

  let appState = Storage.loadState();
  let selectedDate = Parser.formatDateYMD(new Date());
  let activeTab = 'daily'; // 'daily' | 'overview' | 'trace'
  let dailyFilter = 'all'; // 'all' | 'intake' | 'rest' | 'diaper' | 'outdoor' | 'health'
  let activeSupplementRecordId = null;
  let quickAddMode = null;
  let quickAddDraft = {};
  let syncInFlight = false;
  let syncDebounceTimer = null;
  let syncStatusText = '';
  let deferredInstallPrompt = null;
  let toastTimer = null;

  const els = {
    appTitle: document.getElementById('appTitle'),
    storageStatusPill: document.getElementById('storageStatusPill'),
    btnSync: document.getElementById('btnSync'),
    btnVoiceToggle: document.getElementById('btnVoiceToggle'),
    btnInstallHelp: document.getElementById('btnInstallHelp'),
    btnSettings: document.getElementById('btnSettings'),
    btnPrevDay: document.getElementById('btnPrevDay'),
    btnNextDay: document.getElementById('btnNextDay'),
    dateLabelText: document.getElementById('dateLabelText'),
    datePicker: document.getElementById('datePicker'),
    activeSleepBanner: document.getElementById('activeSleepBanner'),
    activeSleepText: document.getElementById('activeSleepText'),
    btnWakeUpNow: document.getElementById('btnWakeUpNow'),
    valDiet: document.getElementById('valDiet'),
    subDiet: document.getElementById('subDiet'),
    badgeDiet: document.getElementById('badgeDiet'),
    valWater: document.getElementById('valWater'),
    subWater: document.getElementById('subWater'),
    badgeWater: document.getElementById('badgeWater'),
    valSleep: document.getElementById('valSleep'),
    subSleep: document.getElementById('subSleep'),
    badgeSleep: document.getElementById('badgeSleep'),
    valDiaper: document.getElementById('valDiaper'),
    subDiaper: document.getElementById('subDiaper'),
    badgeDiaper: document.getElementById('badgeDiaper'),
    valOutdoor: document.getElementById('valOutdoor'),
    subOutdoor: document.getElementById('subOutdoor'),
    badgeOutdoor: document.getElementById('badgeOutdoor'),
    valSymptom: document.getElementById('valSymptom'),
    subSymptom: document.getElementById('subSymptom'),
    badgeSymptom: document.getElementById('badgeSymptom'),
    supplementCard: document.getElementById('supplementCard'),
    supplementPrompt: document.getElementById('supplementPrompt'),
    supplementChips: document.getElementById('supplementChips'),
    btnDismissSupplement: document.getElementById('btnDismissSupplement'),
    missingBanner: document.getElementById('missingBanner'),
    missingBannerTitle: document.getElementById('missingBannerTitle'),
    missingBannerBody: document.getElementById('missingBannerBody'),
    tabDaily: document.getElementById('tabDaily'),
    tabOverview: document.getElementById('tabOverview'),
    tabTrace: document.getElementById('tabTrace'),
    panelDaily: document.getElementById('panelDaily'),
    panelOverview: document.getElementById('panelOverview'),
    panelTrace: document.getElementById('panelTrace'),
    dailyFilterBar: document.getElementById('dailyFilterBar'),
    dailyTableBody: document.getElementById('dailyTableBody'),
    overviewTableBody: document.getElementById('overviewTableBody'),
    emptyDailyState: document.getElementById('emptyDailyState'),
    emptyOverviewState: document.getElementById('emptyOverviewState'),
    btnLoadSample: document.getElementById('btnLoadSample'),
    btnSpeakSummary: document.getElementById('btnSpeakSummary'),
    btnCopyTable: document.getElementById('btnCopyTable'),
    btnExportCsv: document.getElementById('btnExportCsv'),
    traceRangeLabel: document.getElementById('traceRangeLabel'),
    btnCopyDoctorReport: document.getElementById('btnCopyDoctorReport'),
    traceAlertsBox: document.getElementById('traceAlertsBox'),
    baselineGrid: document.getElementById('baselineGrid'),
    medIntervalBlock: document.getElementById('medIntervalBlock'),
    medIntervalList: document.getElementById('medIntervalList'),
    traceTimeline: document.getElementById('traceTimeline'),
    quickAddStrip: document.getElementById('quickAddStrip'),
    utteranceInput: document.getElementById('utteranceInput'),
    btnSendText: document.getElementById('btnSendText'),
    quickAddModal: document.getElementById('quickAddModal'),
    quickAddTitle: document.getElementById('quickAddTitle'),
    btnCloseQuickAdd: document.getElementById('btnCloseQuickAdd'),
    qaDate: document.getElementById('qaDate'),
    qaTime: document.getElementById('qaTime'),
    qaDynamicBody: document.getElementById('qaDynamicBody'),
    btnConfirmQuickAdd: document.getElementById('btnConfirmQuickAdd'),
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
    editNewFoodWrap: document.getElementById('editNewFoodWrap'),
    editNewFood: document.getElementById('editNewFood'),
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
    btnLoadSampleInSettings: document.getElementById('btnLoadSampleInSettings'),
    btnClearAllData: document.getElementById('btnClearAllData'),
    btnSaveSettings: document.getElementById('btnSaveSettings'),
    installModal: document.getElementById('installModal'),
    btnCloseInstall: document.getElementById('btnCloseInstall'),
    btnTriggerNativeInstall: document.getElementById('btnTriggerNativeInstall'),
    syncModal: document.getElementById('syncModal'),
    btnCloseSync: document.getElementById('btnCloseSync'),
    btnCopySyncCode: document.getElementById('btnCopySyncCode'),
    mergeBackupInput: document.getElementById('mergeBackupInput'),
    syncCodeInput: document.getElementById('syncCodeInput'),
    btnMergeSyncCode: document.getElementById('btnMergeSyncCode'),
    btnCopySchemaSql: document.getElementById('btnCopySchemaSql'),
    cloudProvider: document.getElementById('cloudProvider'),
    cloudFamilyCode: document.getElementById('cloudFamilyCode'),
    btnGenFamilyCode: document.getElementById('btnGenFamilyCode'),
    cloudUrl: document.getElementById('cloudUrl'),
    cloudAnonKey: document.getElementById('cloudAnonKey'),
    cloudSyncEnabled: document.getElementById('cloudSyncEnabled'),
    cloudTestStatus: document.getElementById('cloudTestStatus'),
    btnTestCloud: document.getElementById('btnTestCloud'),
    btnCopyInviteLink: document.getElementById('btnCopyInviteLink'),
    btnSaveCloudAndSync: document.getElementById('btnSaveCloudAndSync'),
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
    selectedDate = Parser.addDaysYMD(selectedDate, deltaDays);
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

  function copyPlainText(text, successMessage) {
    if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
      navigator.clipboard.writeText(text).then(
        () => showToast(successMessage),
        () => fallbackCopy(text, successMessage)
      );
    } else {
      fallbackCopy(text, successMessage);
    }
  }

  function fallbackCopy(text, successMessage) {
    const ta = document.createElement('textarea');
    ta.value = text;
    document.body.appendChild(ta);
    ta.select();
    document.execCommand('copy');
    document.body.removeChild(ta);
    showToast(successMessage);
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

      if (missing.includes('item')) {
        chips.push('配方奶', '母乳', '米饭', '米粉', '鸡蛋羹', '南瓜泥');
      }
      if (missing.includes('amount')) {
        if (isMilk) {
          chips.push('90ml', '120ml', '150ml', '180ml');
        } else if (isSolid) {
          chips.push('半碗', '1小碗', '1碗', '几口', '50g', '100g');
        } else if (/吃|饭|辅食/.test(rec.rawText || '')) {
          chips.push('半碗', '1小碗', '1碗', '50g', '几口');
        } else {
          chips.push('120ml', '150ml', '半碗', '1碗', '50g');
        }
      }
    } else if (rec.category === 'water') {
      if (missing.includes('amount')) {
        chips.push('20ml', '30ml', '50ml', '80ml', '100ml');
      }
    } else if (rec.category === 'sleep') {
      if (missing.includes('sleepEndOrDuration')) {
        chips.push('还在睡', '睡了30分钟', '睡了1小时', '睡了1个半小时', '刚刚醒了');
      }
    } else if (rec.category === 'outdoor') {
      if (missing.includes('duration')) {
        chips.push('20分钟', '30分钟', '45分钟', '1小时');
      }
    } else if (rec.category === 'symptom') {
      if (missing.includes('temperature')) {
        chips.push('37.5度', '38.0度', '38.5度', '39.0度');
      }
    } else if (rec.category === 'medicine') {
      if (missing.includes('item')) {
        chips.push('美林', '泰诺林', '益生菌', '蒙脱石散', '退热贴');
      }
      if (missing.includes('amount')) {
        chips.push('2.5ml', '5ml', '1袋', '半袋', '1次');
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

    const cs = (appState.settings && appState.settings.cloudSync) || {};
    const cloudActive = Boolean(cs.enabled && cs.url && cs.anonKey && cs.familyCode);
    els.btnSync.classList.toggle('synced', cloudActive);
    if (cloudActive) {
      els.storageStatusPill.textContent = syncStatusText || `☁️ 云端同步中 (${cs.familyCode})`;
    } else {
      els.storageStatusPill.textContent = '纯本地存储 · 隐私安全';
    }

    els.datePicker.value = selectedDate;
    els.dateLabelText.textContent = formatFriendlyDate(selectedDate);
  }

  function renderActiveSleepBanner(summary) {
    const rec = summary.activeSleepRecord;
    if (!rec) {
      els.activeSleepBanner.classList.add('hidden');
      return;
    }
    let elapsedText = '';
    if (rec.time && selectedDate === Parser.formatDateYMD(new Date())) {
      const mins = computeSleepMinutesFromInputs(rec.time, Parser.formatTimeHM(new Date()));
      if (mins > 0 && mins < 720) {
        elapsedText = `，已睡 ${Parser.formatDurationText(mins)}`;
      }
    }
    els.activeSleepText.textContent = `宝宝正在${rec.item || '睡觉'}（${rec.time || '刚才'}入睡${elapsedText}）`;
    els.activeSleepBanner.classList.remove('hidden');
  }

  function renderSummaryCards(summary) {
    const reqSet = new Set(appState.settings.requiredCategories || ['diet', 'water', 'sleep']);

    // 饮食
    const dietCard = document.querySelector('[data-quick-cat="diet"]');
    const dietMissing = reqSet.has('diet') && summary.dietCount === 0;
    dietCard.classList.toggle('missing', dietMissing);
    els.valDiet.textContent = summary.dietCount ? `${summary.dietCount}次` : '未记录';
    els.subDiet.textContent = summary.dietCount
      ? (summary.totalMilkMl > 0 ? `奶${summary.totalMilkMl}ml` : (summary.dietNotes[0] || '已记录'))
      : '点此快捷记';
    els.badgeDiet.textContent = dietMissing ? '缺' : (summary.dietCount ? '✓' : '');
    els.badgeDiet.style.color = dietMissing ? '#D97706' : '#15803D';

    // 喝水
    const waterCard = document.querySelector('[data-quick-cat="water"]');
    const waterMissing = reqSet.has('water') && summary.waterCount === 0;
    waterCard.classList.toggle('missing', waterMissing);
    els.valWater.textContent = summary.waterCount ? `${summary.waterCount}次` : '未记录';
    els.subWater.textContent = summary.waterCount
      ? (summary.totalWaterMl > 0 ? `共 ${summary.totalWaterMl}ml` : '已记录')
      : '点此快捷记';
    els.badgeWater.textContent = waterMissing ? '缺' : (summary.waterCount ? '✓' : '');
    els.badgeWater.style.color = waterMissing ? '#D97706' : '#15803D';

    // 睡觉 & 夜醒
    const sleepCard = document.querySelector('[data-quick-cat="sleep"]');
    const sleepMissing = reqSet.has('sleep') && summary.sleepCount === 0;
    sleepCard.classList.toggle('missing', sleepMissing);
    els.valSleep.textContent = summary.totalSleepText;
    els.subSleep.textContent = `共${summary.sleepCount}觉 · 夜醒${summary.nightWakeCount}次`;
    els.badgeSleep.textContent = sleepMissing ? '缺' : (summary.sleepCount ? '✓' : '');
    els.badgeSleep.style.color = sleepMissing ? '#D97706' : '#15803D';

    // 拉撒
    const diaperCard = document.querySelector('[data-quick-cat="diaper"]');
    const diaperMissing = reqSet.has('diaper') && summary.diaperCount === 0;
    diaperCard.classList.toggle('missing', diaperMissing);
    els.valDiaper.textContent = summary.diaperCount ? `便${summary.poopCount} 尿${summary.peeCount}` : '未记录';
    els.subDiaper.textContent = summary.hasAbnormalDiaper ? '注意：大便性状异常' : (summary.diaperCount ? '性状已记' : '点此快捷记');
    els.badgeDiaper.textContent = summary.hasAbnormalDiaper ? '!' : (diaperMissing ? '缺' : (summary.diaperCount ? '✓' : ''));
    els.badgeDiaper.style.color = summary.hasAbnormalDiaper ? '#DC2626' : (diaperMissing ? '#D97706' : '#15803D');

    // 户外
    const outdoorCard = document.querySelector('[data-quick-cat="outdoor"]');
    const outdoorMissing = reqSet.has('outdoor') && summary.outdoorCount === 0;
    outdoorCard.classList.toggle('missing', outdoorMissing);
    els.valOutdoor.textContent = summary.outdoorSummaryText;
    els.subOutdoor.textContent = summary.outdoorCount ? `外出 ${summary.outdoorCount} 次` : '点此快捷记';
    els.badgeOutdoor.textContent = outdoorMissing ? '缺' : (summary.outdoorCount ? '✓' : '');
    els.badgeOutdoor.style.color = outdoorMissing ? '#D97706' : '#15803D';

    // 症状/用药
    const symCard = document.querySelector('[data-quick-cat="symptom"]');
    const hasAlert = summary.symptomCount > 0 || summary.medicineCount > 0;
    symCard.classList.toggle('alert-card', summary.maxTemp !== null && summary.maxTemp >= 37.3);
    els.valSymptom.textContent = summary.symptomCount
      ? (summary.maxTemp !== null ? `最高${summary.maxTemp}℃` : `${summary.symptomCount}项症状`)
      : '无异常';
    els.subSymptom.textContent = summary.medicineCount ? `用药 ${summary.medicineCount} 次` : (hasAlert ? '已记录观察' : '点此记体温/吃药');
    els.badgeSymptom.textContent = summary.maxTemp >= 38.5 ? '高热' : (summary.symptomCount ? `${summary.symptomCount}` : '');
    els.badgeSymptom.style.color = '#DC2626';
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

  function matchesDailyFilter(rec) {
    if (dailyFilter === 'all') return true;
    if (dailyFilter === 'intake') return rec.category === 'diet' || rec.category === 'water';
    if (dailyFilter === 'rest') return rec.category === 'sleep' || rec.category === 'nightWake';
    if (dailyFilter === 'diaper') return rec.category === 'diaper';
    if (dailyFilter === 'outdoor') return rec.category === 'outdoor';
    if (dailyFilter === 'health') return rec.category === 'symptom' || rec.category === 'medicine';
    return true;
  }

  function renderDailyTable(summary) {
    const records = summary.dayRecords.filter(matchesDailyFilter);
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
      const newBadge = r.isNewFood ? '<span class="new-food-tag">新</span>' : '';
      const isFever = r.category === 'symptom' && r.temperature >= 37.3;

      return `
        <tr data-record-id="${escapeHtml(r.id)}" class="${isIncomplete ? 'row-incomplete' : ''}">
          <td class="${!r.time && r.category !== 'sleep' ? 'missing-cell' : ''}">${escapeHtml(timeStr)}</td>
          <td><span class="cat-badge ${meta.badgeClass}">${escapeHtml(r.categoryLabel)}</span></td>
          <td class="${!r.item || r.isVagueItem ? 'missing-cell' : ''}">${escapeHtml(r.item || '待补充')}${newBadge}</td>
          <td class="${isFever ? 'fever-val' : (!r.amount && !r.inProgress ? 'missing-cell' : '')}">${escapeHtml(r.amount || (r.inProgress ? '进行中' : '待补充'))}</td>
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
      const missingCount = s.missingCategories.length + s.incompleteRecords.length;
      const statusLabel = s.isComplete
        ? '<span class="status-ok">已齐全</span>'
        : `<span class="status-warn">缺${missingCount}处</span>`;

      return `
        <tr data-overview-date="${escapeHtml(s.date)}">
          <td><strong>${escapeHtml(formatFriendlyDate(s.date))}</strong><br /><small style="color:#84726A">${escapeHtml(s.date)}</small></td>
          <td>${escapeHtml(s.dietSummaryText)}</td>
          <td>${escapeHtml(s.waterSummaryText)}</td>
          <td>${escapeHtml(s.sleepSummaryText)}<br /><small style="color:#84726A">夜醒${escapeHtml(s.nightWakeSummaryText)}</small></td>
          <td>${escapeHtml(s.diaperSummaryText)}</td>
          <td>${escapeHtml(s.outdoorSummaryText)}</td>
          <td class="${s.maxTemp >= 37.3 ? 'fever-val' : ''}">${escapeHtml(s.symptomSummaryText)}</td>
          <td>${escapeHtml(s.medicineCount ? s.medicineNotes.join('；') : '无')}</td>
          <td>${statusLabel}</td>
        </tr>
      `;
    }).join('');
  }

  function renderTracePanel() {
    const report = Storage.buildComparisonReport(appState.records, selectedDate, appState.settings.requiredCategories);
    const trace = Storage.buildSymptomTrace(appState.records, selectedDate);
    const c = report.current;
    const b = report.baseline;

    els.traceRangeLabel.textContent = `${trace.startYMD.slice(5)} 至 ${trace.endYMD.slice(5)}（含前48小时）`;

    if (report.alerts.length > 0) {
      els.traceAlertsBox.classList.remove('hidden');
      els.traceAlertsBox.innerHTML = report.alerts
        .map((a) => `<div class="trace-alert-item ${a.level}">${escapeHtml(a.text)}</div>`)
        .join('');
    } else {
      els.traceAlertsBox.classList.add('hidden');
      els.traceAlertsBox.innerHTML = '';
    }

    const baseLabel = b ? `平时(前${b.daysCount}天)` : '暂无前几日对比';
    const items = [
      {
        label: '喝奶总量',
        today: `${c.totalMilkMl}ml`,
        compare: b ? `${baseLabel}均值 ${b.avgMilkMl}ml` : baseLabel
      },
      {
        label: '喝水量',
        today: `${c.totalWaterMl}ml`,
        compare: b ? `${baseLabel}均值 ${b.avgWaterMl}ml` : baseLabel
      },
      {
        label: '总睡眠与夜醒',
        today: `${c.totalSleepText} / 醒${c.nightWakeCount}次`,
        compare: b ? `平时醒 ${b.avgNightWake}次` : baseLabel
      },
      {
        label: '大便与小便',
        today: `便${c.poopCount}次 · 尿${c.peeCount}次`,
        compare: b ? `平时大便 ${b.avgPoopCount}次` : baseLabel
      },
      {
        label: '户外时长',
        today: c.outdoorSummaryText,
        compare: b ? `平时均值 ${Parser.formatDurationText(b.avgOutdoorMinutes) || '0分钟'}` : baseLabel
      },
      {
        label: '最高体温 / 用药',
        today: c.maxTemp !== null ? `${c.maxTemp}℃` : (c.symptomCount ? `${c.symptomCount}项症状` : '无异常'),
        compare: c.medicineCount ? `用药 ${c.medicineCount} 次` : '今日未用药'
      }
    ];

    els.baselineGrid.innerHTML = items.map((it) => `
      <div class="baseline-item">
        <div class="baseline-label">${escapeHtml(it.label)}</div>
        <div class="baseline-today">${escapeHtml(it.today)}</div>
        <div class="baseline-compare">${escapeHtml(it.compare)}</div>
      </div>
    `).join('');

    if (trace.medicineIntervals.length > 0) {
      els.medIntervalBlock.classList.remove('hidden');
      els.medIntervalList.innerHTML = trace.medicineIntervals.map((mi) => `
        <div class="med-interval-item">
          <strong>${escapeHtml(mi.medicine)}</strong>：${escapeHtml(mi.prevTime)} → ${escapeHtml(mi.currTime)}（间隔 <strong>${escapeHtml(mi.intervalText)}</strong>）
        </div>
      `).join('');
    } else {
      els.medIntervalBlock.classList.add('hidden');
      els.medIntervalList.innerHTML = '';
    }

    if (trace.timelineEvents.length === 0) {
      els.traceTimeline.innerHTML = '<div class="trace-empty">近48小时暂无症状、用药、夜醒、户外或新食物事件记录。</div>';
    } else {
      els.traceTimeline.innerHTML = trace.timelineEvents.map((r) => {
        const meta = Parser.CATEGORY_META[r.category] || Parser.CATEGORY_META.other;
        const rowClass = r.category === 'symptom' ? 'is-symptom' : (r.category === 'medicine' ? 'is-medicine' : '');
        const newTag = r.isNewFood ? '<span class="new-food-tag">新尝试食物</span>' : '';
        return `
          <div class="timeline-row ${rowClass}">
            <div class="timeline-meta">
              <span>${escapeHtml(r.date.slice(5))} ${escapeHtml(Storage.formatRecordTimeDisplay(r))}</span>
              <span class="cat-badge ${meta.badgeClass}">${escapeHtml(r.categoryLabel)}</span>
            </div>
            <div class="timeline-main">${escapeHtml(r.item || '')} ${escapeHtml(r.amount || '')}${newTag}</div>
          </div>
        `;
      }).join('');
    }
  }

  function renderAll() {
    appState = Storage.loadState();
    const summary = Storage.summarizeDay(appState.records, selectedDate, appState.settings.requiredCategories);
    renderHeaderAndDate();
    renderActiveSleepBanner(summary);
    renderSummaryCards(summary);
    renderSupplementAndMissing(summary);
    renderDailyTable(summary);
    renderOverviewTable();
    renderTracePanel();
  }

  /* ---------- 1秒快捷记一笔弹窗 ---------- */

  const QUICK_CONFIG = {
    milk: {
      title: '🍼 快捷记喝奶',
      category: 'diet',
      items: ['配方奶', '母乳', '牛奶', '夜奶'],
      amounts: ['60ml', '90ml', '120ml', '150ml', '180ml', '210ml'],
      defaultItem: '配方奶',
      defaultAmount: '150ml'
    },
    meal: {
      title: '🍚 快捷记吃饭/辅食',
      category: 'diet',
      items: ['米饭', '米粉', '面条', '小米粥', '鸡蛋羹', '青菜', '肉菜', '果泥'],
      amounts: ['半碗', '1小碗', '1碗', '几口', '50g', '100g'],
      defaultItem: '米饭',
      defaultAmount: '半碗',
      multiSelectItem: true,
      supportNewFood: true
    },
    water: {
      title: '💧 快捷记喝水',
      category: 'water',
      items: ['温开水', '白开水', '温水'],
      amounts: ['20ml', '30ml', '50ml', '80ml', '100ml'],
      defaultItem: '温开水',
      defaultAmount: '30ml'
    },
    sleep: {
      title: '😴 快捷记睡觉',
      category: 'sleep',
      items: ['午睡', '小睡', '夜觉'],
      amounts: ['还在睡(计时)', '30分钟', '1小时', '1小时30分钟', '2小时'],
      defaultItem: '小睡',
      defaultAmount: '还在睡(计时)'
    },
    nightWake: {
      title: '🌙 快捷记夜醒',
      category: 'nightWake',
      items: ['夜醒(哭闹)', '夜醒(喝奶)', '夜醒(惊醒)', '夜醒(翻身)', '夜醒'],
      amounts: ['5分钟', '15分钟', '30分钟', '1小时', '1次'],
      defaultItem: '夜醒(哭闹)',
      defaultAmount: '15分钟'
    },
    diaper: {
      title: '💩 快捷记拉撒',
      category: 'diaper',
      items: ['大便(正常成形)', '大便(金黄)', '大便(偏稀)', '大便(水样)', '大便(干硬)', '大便(发绿)', '小便'],
      amounts: ['1次', '少量', '较多'],
      defaultItem: '大便(正常成形)',
      defaultAmount: '1次'
    },
    outdoor: {
      title: '🌳 快捷记户外',
      category: 'outdoor',
      items: ['户外活动', '晒太阳', '公园户外', '外出散步', '游泳'],
      amounts: ['20分钟', '30分钟', '45分钟', '1小时', '1小时30分钟'],
      defaultItem: '户外活动',
      defaultAmount: '30分钟'
    },
    symptom: {
      title: '🤒 快捷记体温/症状',
      category: 'symptom',
      isSymptom: true,
      symptoms: ['发烧', '咳嗽', '流鼻涕', '鼻塞', '呕吐', '腹泻', '皮疹', '精神差', '出牙'],
      temps: ['不量体温', '36.8℃', '37.3℃', '37.8℃', '38.2℃', '38.5℃', '39.0℃', '39.5℃'],
      defaultTemp: '38.0℃'
    },
    medicine: {
      title: '💊 快捷记吃药/护理',
      category: 'medicine',
      items: ['美林', '泰诺林', '退热贴', '益生菌', '蒙脱石散', '补液盐', '海盐水洗鼻', '雾化', '维生素D'],
      amounts: ['2.5ml', '5ml', '半袋', '1袋', '1粒', '1次'],
      defaultItem: '美林',
      defaultAmount: '5ml'
    }
  };

  function openQuickAdd(mode) {
    const cfg = QUICK_CONFIG[mode];
    if (!cfg) return;
    quickAddMode = mode;
    els.quickAddTitle.textContent = cfg.title;
    els.qaDate.value = selectedDate;
    els.qaTime.value = Parser.formatTimeHM(new Date());

    if (cfg.isSymptom) {
      quickAddDraft = {
        selectedSymptoms: ['发烧'],
        temp: 38.0,
        noTemp: false,
        note: ''
      };
    } else {
      quickAddDraft = {
        item: cfg.defaultItem,
        amount: cfg.defaultAmount,
        isNewFood: false,
        note: ''
      };
    }

    renderQuickAddBody();
    els.quickAddModal.classList.remove('hidden');
  }

  function renderQuickAddBody() {
    const cfg = QUICK_CONFIG[quickAddMode];
    if (!cfg) return;

    if (cfg.isSymptom) {
      const tempVal = quickAddDraft.noTemp ? '不量体温' : `${quickAddDraft.temp.toFixed(1)}℃`;
      els.qaDynamicBody.innerHTML = `
        <div>
          <span class="qa-section-label">症状表现（可多选）</span>
          <div class="qa-chip-group">
            ${cfg.symptoms.map((s) => `
              <button type="button" class="qa-chip ${quickAddDraft.selectedSymptoms.includes(s) ? 'selected' : ''}" data-qa-sym="${escapeHtml(s)}">${escapeHtml(s)}</button>
            `).join('')}
          </div>
        </div>
        <div>
          <span class="qa-section-label">体温选择（当前：${escapeHtml(tempVal)}）</span>
          <div class="qa-chip-group">
            ${cfg.temps.map((t) => {
              const active = (t === '不量体温' && quickAddDraft.noTemp) || (!quickAddDraft.noTemp && t === `${quickAddDraft.temp.toFixed(1)}℃`);
              return `<button type="button" class="qa-chip ${active ? 'selected' : ''}" data-qa-temp="${escapeHtml(t)}">${escapeHtml(t)}</button>`;
            }).join('')}
          </div>
          <div class="temp-stepper">
            <button type="button" class="step-btn" data-temp-step="-0.1">-0.1℃</button>
            <strong id="qaTempReadout">${escapeHtml(tempVal)}</strong>
            <button type="button" class="step-btn" data-temp-step="0.1">+0.1℃</button>
          </div>
        </div>
        <label class="form-row">
          <span>补充说明（可选）</span>
          <input type="text" id="qaCustomNote" value="${escapeHtml(quickAddDraft.note)}" placeholder="如：手脚凉、精神还可以" />
        </label>
      `;
      return;
    }

    const newFoodHtml = cfg.supportNewFood
      ? `<label class="checkbox-row"><input type="checkbox" id="qaNewFoodCheck" ${quickAddDraft.isNewFood ? 'checked' : ''} /> <span>第一次吃的新食物（便于排查过敏/腹泻）</span></label>`
      : '';

    const selectedItems = cfg.multiSelectItem
      ? String(quickAddDraft.item || '').split(/[、，,]+/).map((s) => s.trim()).filter(Boolean)
      : [quickAddDraft.item];

    els.qaDynamicBody.innerHTML = `
      <div>
        <span class="qa-section-label">常用选项（${cfg.multiSelectItem ? '可多选' : '点选'}）</span>
        <div class="qa-chip-group">
          ${cfg.items.map((it) => `
            <button type="button" class="qa-chip ${selectedItems.includes(it) ? 'selected' : ''}" data-qa-item="${escapeHtml(it)}">${escapeHtml(it)}</button>
          `).join('')}
        </div>
      </div>
      <label class="form-row">
        <span>表格“内容”列显示（可直接输入具体菜品/内容）</span>
        <input type="text" id="qaCustomItem" value="${escapeHtml(quickAddDraft.item)}" placeholder="${cfg.multiSelectItem ? '如：番茄炒蛋、油麦菜、米饭' : '可点上方或直接输入'}" />
      </label>
      <div>
        <span class="qa-section-label">用量 / 时长</span>
        <div class="qa-chip-group">
          ${cfg.amounts.map((am) => `
            <button type="button" class="qa-chip ${quickAddDraft.amount === am ? 'selected' : ''}" data-qa-amount="${escapeHtml(am)}">${escapeHtml(am)}</button>
          `).join('')}
        </div>
      </div>
      ${newFoodHtml}
      <label class="form-row">
        <span>备注（可选）</span>
        <input type="text" id="qaCustomNote" value="${escapeHtml(quickAddDraft.note)}" placeholder="如：胃口很好、吃得比较慢" />
      </label>
    `;
  }

  function parseChineseDurationLabel(label) {
    if (!label) return 0;
    let total = 0;
    const h = label.match(/(\d+)小时/);
    const m = label.match(/(\d+)分钟/);
    if (h) total += Number(h[1]) * 60;
    if (m) total += Number(m[1]);
    return total;
  }

  function submitQuickAdd() {
    const cfg = QUICK_CONFIG[quickAddMode];
    if (!cfg) return;
    const date = els.qaDate.value || selectedDate;
    const time = els.qaTime.value || Parser.formatTimeHM(new Date());
    const itemEl = document.getElementById('qaCustomItem');
    const customItem = itemEl ? itemEl.value.trim() : '';
    const noteEl = document.getElementById('qaCustomNote');
    const note = noteEl ? noteEl.value.trim() : '';
    const resolvedItem = customItem || quickAddDraft.item || cfg.defaultItem;

    let record = {
      date,
      time,
      category: cfg.category,
      note
    };

    if (cfg.isSymptom) {
      const item = quickAddDraft.selectedSymptoms.join('、') || '身体不适';
      if (quickAddDraft.noTemp) {
        record.item = item;
        record.amount = '观察中';
        record.temperature = null;
      } else {
        const t = Number(quickAddDraft.temp.toFixed(1));
        record.item = item;
        record.amount = `${t}℃`;
        record.temperature = t;
      }
    } else if (cfg.category === 'sleep') {
      record.item = resolvedItem;
      if (quickAddDraft.amount === '还在睡(计时)') {
        record.inProgress = true;
        record.amount = '';
      } else {
        const mins = parseChineseDurationLabel(quickAddDraft.amount);
        record.durationMinutes = mins;
        record.amount = quickAddDraft.amount;
        if (time && mins > 0) {
          const [hh, mm] = time.split(':').map(Number);
          const endTotal = (hh * 60 + mm + mins) % 1440;
          record.endTime = `${String(Math.floor(endTotal / 60)).padStart(2, '0')}:${String(endTotal % 60).padStart(2, '0')}`;
        }
      }
    } else if (cfg.category === 'outdoor' || cfg.category === 'nightWake') {
      record.item = resolvedItem;
      record.amount = quickAddDraft.amount;
      record.durationMinutes = parseChineseDurationLabel(quickAddDraft.amount);
    } else {
      record.item = resolvedItem;
      record.amount = quickAddDraft.amount;
      if (cfg.supportNewFood) {
        const newFoodCheck = document.getElementById('qaNewFoodCheck');
        record.isNewFood = Boolean(newFoodCheck && newFoodCheck.checked);
      }
    }

    Storage.addRecords([record]);
    selectedDate = date;
    activeSupplementRecordId = null;
    els.quickAddModal.classList.add('hidden');
    renderAll();
    scheduleCloudSync();
    showToast(`已记入：${record.item}${record.amount ? ` ${record.amount}` : ''}`);
  }

  /* ---------- 口语/文本输入解析 ---------- */

  function handleSubmitUtterance(rawInput) {
    const text = String(rawInput || '').trim();
    if (!text) {
      showToast('请先输入内容或用快捷标签记录');
      return;
    }

    const voiceOn = appState.settings.voicePromptEnabled !== false;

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
          scheduleCloudSync();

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

    const parsed = Parser.parseUtterance(text, { now: new Date(), defaultDate: selectedDate });
    if (parsed.unrecognized || parsed.records.length === 0) {
      showToast('没有听出宝宝日常或症状信息，也可以直接点上方快捷标签录入');
      return;
    }

    const res = Storage.addRecords(parsed.records);
    els.utteranceInput.value = '';
    autoResizeTextarea();
    scheduleCloudSync();

    if (res.added.length > 0 && res.added[0].date) {
      selectedDate = res.added[0].date;
    }

    const firstIncomplete = res.added.find((r) => r.missingFields && r.missingFields.length > 0);
    if (firstIncomplete) {
      activeSupplementRecordId = firstIncomplete.id;
      renderAll();
      showToast(`已生成 ${res.added.length} 条记录，请补充缺失信息`);
      Speech.speak(firstIncomplete.promptMessage, voiceOn);
    } else {
      activeSupplementRecordId = null;
      renderAll();
      const summary = Storage.summarizeDay(Storage.loadState().records, selectedDate, appState.settings.requiredCategories);
      if (summary.missingCategories.length > 0) {
        const missingNames = summary.missingCategories.map((c) => c.label).join('、');
        showToast(`已记入表格！今日还缺：${missingNames}`);
      } else {
        showToast('已记入表格，今日核心项目已齐全');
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
    els.tabDaily.classList.toggle('active', tab === 'daily');
    els.tabOverview.classList.toggle('active', tab === 'overview');
    els.tabTrace.classList.toggle('active', tab === 'trace');
    els.tabDaily.setAttribute('aria-selected', String(tab === 'daily'));
    els.tabOverview.setAttribute('aria-selected', String(tab === 'overview'));
    els.tabTrace.setAttribute('aria-selected', String(tab === 'trace'));
    els.panelDaily.classList.toggle('hidden', tab !== 'daily');
    els.panelOverview.classList.toggle('hidden', tab !== 'overview');
    els.panelTrace.classList.toggle('hidden', tab !== 'trace');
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
    els.editNewFood.checked = Boolean(rec.isNewFood);
    els.editNote.value = rec.note || rec.rawText || '';

    syncEditModalCategoryFields();
    els.editModal.classList.remove('hidden');
  }

  function syncEditModalCategoryFields() {
    const cat = els.editCategory.value;
    const isSleep = cat === 'sleep';
    const isDiet = cat === 'diet';
    els.editTimeLabel.textContent = isSleep ? '入睡时间' : '时间';
    els.editEndTimeWrap.classList.toggle('hidden', !isSleep);
    els.editInProgressWrap.classList.toggle('hidden', !isSleep);
    els.editNewFoodWrap.classList.toggle('hidden', !isDiet);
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

  function loadTwoDaySample() {
    const samples = Storage.getSampleRecords(selectedDate);
    Storage.addRecords(samples);
    renderAll();
    scheduleCloudSync();
    showToast('已填入2天示例（可点“多日对比”和“溯源与就医”查看）');
  }

  function readCloudFormConfig() {
    return Sync.normalizeCloudConfig({
      enabled: els.cloudSyncEnabled.checked,
      provider: els.cloudProvider.value,
      url: els.cloudUrl.value,
      anonKey: els.cloudAnonKey.value,
      familyCode: els.cloudFamilyCode.value
    });
  }

  function setCloudStatusBanner(ok, msg) {
    if (!msg) {
      els.cloudTestStatus.classList.add('hidden');
      return;
    }
    els.cloudTestStatus.textContent = msg;
    els.cloudTestStatus.className = `cloud-status ${ok ? 'ok' : 'err'}`;
  }

  function openSyncModal() {
    const cs = (appState.settings && appState.settings.cloudSync) || {};
    els.cloudProvider.value = cs.provider === 'memfire' ? 'memfire' : 'supabase';
    els.cloudFamilyCode.value = cs.familyCode || '';
    els.cloudUrl.value = cs.url || '';
    els.cloudAnonKey.value = cs.anonKey || '';
    els.cloudSyncEnabled.checked = Boolean(cs.enabled);
    els.cloudTestStatus.classList.add('hidden');
    els.syncModal.classList.remove('hidden');
  }

  async function runCloudSyncNow(opts) {
    const options = opts || {};
    const stateNow = Storage.loadState();
    const cs = (stateNow.settings && stateNow.settings.cloudSync) || {};
    if (!cs.enabled || !cs.url || !cs.anonKey || !cs.familyCode) return;
    if (syncInFlight) return;

    syncInFlight = true;
    syncStatusText = '☁️ 正在同步...';
    renderHeaderAndDate();

    const res = await Sync.syncWithCloud(cs);
    syncInFlight = false;

    if (res.ok) {
      const hm = Parser.formatTimeHM(new Date());
      syncStatusText = `☁️ 已同步 ${hm} (${cs.familyCode})`;
      renderAll();
      if (!options.silent) {
        showToast(`同步完成：新增 ${res.addedCount} 条，更新 ${res.updatedCount} 条`);
      }
    } else {
      syncStatusText = '☁️ 离线暂存中（连网后自动同步）';
      renderHeaderAndDate();
      if (!options.silent) {
        showToast(res.message);
      }
    }
  }

  function scheduleCloudSync() {
    const cs = (appState.settings && appState.settings.cloudSync) || {};
    if (!cs.enabled || !cs.url || !cs.anonKey || !cs.familyCode) return;
    if (syncDebounceTimer) clearTimeout(syncDebounceTimer);
    syncDebounceTimer = setTimeout(() => {
      runCloudSyncNow({ silent: true });
    }, 350);
  }

  function checkInviteLinkOnLoad() {
    const parsed = Sync.parseInviteHash(window.location.hash);
    if (!parsed) return;
    const current = Storage.loadState();
    const nextSettings = Object.assign({}, current.settings, {
      cloudSync: parsed.cloudSync
    });
    if (!current.settings.babyName || current.settings.babyName === '宝宝') {
      nextSettings.babyName = parsed.babyName || '宝宝';
    }
    Storage.updateSettings(nextSettings);
    try {
      window.history.replaceState(null, '', window.location.pathname + window.location.search);
    } catch (_err) {
      // noop
    }
    renderAll();
    showToast(`已加入家庭同步（${parsed.cloudSync.familyCode}），正在拉取记录...`);
    runCloudSyncNow({ silent: false });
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

    els.btnWakeUpNow.addEventListener('click', () => {
      const summary = Storage.summarizeDay(appState.records, selectedDate, appState.settings.requiredCategories);
      const rec = summary.activeSleepRecord;
      if (!rec) return;
      const nowHM = Parser.formatTimeHM(new Date());
      const mins = rec.time ? computeSleepMinutesFromInputs(rec.time, nowHM) : 0;
      Storage.updateRecord(rec.id, {
        endTime: nowHM,
        durationMinutes: mins,
        amount: mins > 0 ? Parser.formatDurationText(mins) : '已醒',
        inProgress: false
      });
      renderAll();
      scheduleCloudSync();
      showToast(`已记录醒来时间 ${nowHM}${mins > 0 ? `（共睡 ${Parser.formatDurationText(mins)}）` : ''}`);
    });

    els.btnVoiceToggle.addEventListener('click', () => {
      const next = !(appState.settings.voicePromptEnabled !== false);
      Storage.updateSettings({ voicePromptEnabled: next });
      renderAll();
      showToast(next ? '已开启语音播报' : '已静音语音播报');
      if (!next) Speech.stopSpeaking();
    });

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
        const mapMode = { diet: 'milk', water: 'water', sleep: 'sleep', diaper: 'diaper', outdoor: 'outdoor', symptom: 'symptom' };
        openQuickAdd(mapMode[cat] || 'milk');
      });
    });

    els.quickAddStrip.addEventListener('click', (e) => {
      const btn = e.target.closest('[data-open-quick]');
      if (btn) openQuickAdd(btn.getAttribute('data-open-quick'));
    });

    els.qaDynamicBody.addEventListener('click', (e) => {
      const itemBtn = e.target.closest('[data-qa-item]');
      if (itemBtn) {
        const picked = itemBtn.getAttribute('data-qa-item');
        const cfg = QUICK_CONFIG[quickAddMode];
        if (cfg && cfg.multiSelectItem) {
          const current = String(quickAddDraft.item || '').split(/[、，,]+/).map((s) => s.trim()).filter(Boolean);
          const idx = current.indexOf(picked);
          if (idx >= 0) current.splice(idx, 1);
          else current.push(picked);
          quickAddDraft.item = current.join('、');
        } else {
          quickAddDraft.item = picked;
        }
        renderQuickAddBody();
        return;
      }
      const amtBtn = e.target.closest('[data-qa-amount]');
      if (amtBtn) {
        quickAddDraft.amount = amtBtn.getAttribute('data-qa-amount');
        renderQuickAddBody();
        return;
      }
      const symBtn = e.target.closest('[data-qa-sym]');
      if (symBtn) {
        const sym = symBtn.getAttribute('data-qa-sym');
        const idx = quickAddDraft.selectedSymptoms.indexOf(sym);
        if (idx >= 0) quickAddDraft.selectedSymptoms.splice(idx, 1);
        else quickAddDraft.selectedSymptoms.push(sym);
        renderQuickAddBody();
        return;
      }
      const tempBtn = e.target.closest('[data-qa-temp]');
      if (tempBtn) {
        const val = tempBtn.getAttribute('data-qa-temp');
        if (val === '不量体温') {
          quickAddDraft.noTemp = true;
        } else {
          quickAddDraft.noTemp = false;
          quickAddDraft.temp = parseFloat(val);
        }
        renderQuickAddBody();
        return;
      }
      const stepBtn = e.target.closest('[data-temp-step]');
      if (stepBtn) {
        quickAddDraft.noTemp = false;
        const delta = parseFloat(stepBtn.getAttribute('data-temp-step'));
        quickAddDraft.temp = Math.min(42.0, Math.max(35.0, Number((quickAddDraft.temp + delta).toFixed(1))));
        renderQuickAddBody();
      }
    });

    els.qaDynamicBody.addEventListener('input', (e) => {
      if (e.target.id === 'qaCustomItem') {
        quickAddDraft.item = e.target.value;
      } else if (e.target.id === 'qaCustomNote') {
        quickAddDraft.note = e.target.value;
      } else if (e.target.id === 'qaNewFoodCheck') {
        quickAddDraft.isNewFood = e.target.checked;
      }
    });

    els.btnConfirmQuickAdd.addEventListener('click', submitQuickAdd);
    els.btnCloseQuickAdd.addEventListener('click', () => els.quickAddModal.classList.add('hidden'));
    els.quickAddModal.addEventListener('click', (e) => {
      if (e.target === els.quickAddModal) els.quickAddModal.classList.add('hidden');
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
        const mapMode = { diet: 'milk', water: 'water', sleep: 'sleep', diaper: 'diaper', outdoor: 'outdoor' };
        openQuickAdd(mapMode[cat] || 'milk');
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
    els.tabTrace.addEventListener('click', () => switchTab('trace'));

    els.dailyFilterBar.addEventListener('click', (e) => {
      const pill = e.target.closest('[data-filter]');
      if (!pill) return;
      dailyFilter = pill.getAttribute('data-filter');
      els.dailyFilterBar.querySelectorAll('.filter-pill').forEach((p) => {
        p.classList.toggle('active', p === pill);
      });
      renderAll();
    });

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

    els.btnLoadSample.addEventListener('click', loadTwoDaySample);
    els.btnLoadSampleInSettings.addEventListener('click', () => {
      els.settingsModal.classList.add('hidden');
      loadTwoDaySample();
    });

    els.btnSpeakSummary.addEventListener('click', () => {
      const summary = Storage.summarizeDay(appState.records, selectedDate, appState.settings.requiredCategories);
      const name = appState.settings.babyName || '宝宝';
      const missingText = summary.missingCategories.length
        ? `另外今天还缺${summary.missingCategories.map((c) => c.label).join('、')}记录。`
        : '今日核心项目已记录齐全。';
      const msg = `${formatFriendlyDate(selectedDate)}${name}汇总：饮食${summary.dietSummaryText}，喝水${summary.waterSummaryText}，睡觉${summary.sleepSummaryText}，夜醒${summary.nightWakeSummaryText}。${missingText}`;
      Speech.speak(msg, true);
      showToast('正在语音播报今日总结');
    });

    els.btnCopyTable.addEventListener('click', () => {
      const text = Storage.buildShareText(
        appState.records,
        selectedDate,
        appState.settings.requiredCategories,
        appState.settings.babyName
      );
      copyPlainText(text, '已复制今日记录文本，可粘贴发微信');
    });

    els.btnCopyDoctorReport.addEventListener('click', () => {
      const text = Storage.buildDoctorSummaryText(
        appState.records,
        selectedDate,
        appState.settings.requiredCategories,
        appState.settings.babyName
      );
      copyPlainText(text, '已复制就医溯源摘要，可直接发给医生或微信');
    });

    els.btnExportCsv.addEventListener('click', () => {
      if (activeTab === 'overview' || activeTab === 'trace') {
        const csv = Storage.buildAllDaysSummaryCSV(appState.records, appState.settings.requiredCategories);
        downloadTextFile('宝宝每日对比汇总表.csv', csv, 'text/csv;charset=utf-8');
        showToast('已导出多日对比表格');
      } else {
        const csv = Storage.buildDailyCSV(appState.records, selectedDate);
        downloadTextFile(`宝宝记录_${selectedDate}.csv`, csv, 'text/csv;charset=utf-8');
        showToast(`已导出 ${selectedDate} 明细表格`);
      }
    });

    els.utteranceInput.addEventListener('input', autoResizeTextarea);
    els.utteranceInput.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' && !e.shiftKey) {
        e.preventDefault();
        handleSubmitUtterance(els.utteranceInput.value);
      }
    });

    els.btnSendText.addEventListener('click', () => handleSubmitUtterance(els.utteranceInput.value));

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
      const isNewFood = category === 'diet' ? els.editNewFood.checked : false;
      let amount = els.editAmount.value.trim();
      let durationMinutes = 0;

      if (category === 'sleep' && time && endTime) {
        durationMinutes = computeSleepMinutesFromInputs(time, endTime);
        if (durationMinutes > 0) amount = Parser.formatDurationText(durationMinutes);
      } else if (category === 'sleep' && amount) {
        const existing = appState.records.find((r) => r.id === id);
        if (existing && existing.durationMinutes && amount === existing.amount) {
          durationMinutes = existing.durationMinutes;
        }
      }

      const tempParsed = category === 'symptom' ? Parser.parseTemperature(amount) : null;

      Storage.updateRecord(id, {
        date: els.editDate.value || selectedDate,
        category,
        time,
        endTime,
        durationMinutes,
        item: els.editItem.value.trim(),
        amount,
        temperature: tempParsed,
        needsTemp: false,
        isNewFood,
        isVagueItem: false,
        inProgress,
        note: els.editNote.value.trim()
      });

      els.editModal.classList.add('hidden');
      renderAll();
      scheduleCloudSync();
      showToast('记录已更新');
    });

    els.btnDeleteRecord.addEventListener('click', () => {
      const id = els.editId.value;
      Storage.deleteRecord(id);
      if (activeSupplementRecordId === id) activeSupplementRecordId = null;
      els.editModal.classList.add('hidden');
      renderAll();
      scheduleCloudSync();
      showToast('已删除该条记录');
    });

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
      downloadTextFile('宝宝每日对比汇总表.csv', csv, 'text/csv;charset=utf-8');
      showToast('已导出多日对比表格');
    });

    els.btnClearAllData.addEventListener('click', () => {
      if (!window.confirm('确定要清空本机存储的全部宝宝记录吗？建议先导出备份。')) return;
      Storage.saveState({ version: 1, records: [], settings: appState.settings });
      activeSupplementRecordId = null;
      els.settingsModal.classList.add('hidden');
      renderAll();
      showToast('已清空本机全部记录');
    });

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

    // 家庭同步弹窗
    els.btnSync.addEventListener('click', openSyncModal);
    els.btnCloseSync.addEventListener('click', () => els.syncModal.classList.add('hidden'));
    els.syncModal.addEventListener('click', (e) => {
      if (e.target === els.syncModal) els.syncModal.classList.add('hidden');
    });

    els.btnCopySyncCode.addEventListener('click', () => {
      const code = Storage.exportSyncCode();
      copyPlainText(code, '已复制同步口令，发给爸爸/妈妈粘贴合并即可');
    });

    els.btnMergeSyncCode.addEventListener('click', () => {
      const raw = els.syncCodeInput.value.trim();
      if (!raw) {
        showToast('请先粘贴对方发来的同步口令');
        return;
      }
      try {
        const res = Storage.importMergeSyncCode(raw);
        els.syncCodeInput.value = '';
        renderAll();
        scheduleCloudSync();
        showToast(`合并完成：新增 ${res.addedCount} 条，更新 ${res.updatedCount} 条`);
      } catch (err) {
        showToast(err.message || '口令格式不对，未能合并');
      }
    });

    els.mergeBackupInput.addEventListener('change', (e) => {
      const file = e.target.files && e.target.files[0];
      if (!file) return;
      const reader = new FileReader();
      reader.onload = () => {
        try {
          const res = Storage.importMergeBackupJSON(String(reader.result || ''));
          renderAll();
          scheduleCloudSync();
          showToast(`文件合表完成：新增 ${res.addedCount} 条，更新 ${res.updatedCount} 条`);
        } catch (_err) {
          showToast('备份文件格式不对，未能合并');
        }
      };
      reader.readAsText(file, 'utf-8');
      e.target.value = '';
    });

    els.btnCopySchemaSql.addEventListener('click', () => {
      copyPlainText(Sync.SCHEMA_SQL, '已复制建表语句，去云端后台 SQL 编辑器粘贴运行一次即可');
    });

    els.btnGenFamilyCode.addEventListener('click', () => {
      const rand = Math.random().toString(36).slice(2, 6).toUpperCase();
      els.cloudFamilyCode.value = `BABY-${rand}`;
    });

    els.btnTestCloud.addEventListener('click', async () => {
      const cfg = readCloudFormConfig();
      setCloudStatusBanner(true, '正在测试连接...');
      const res = await Sync.testCloudConnection(cfg);
      setCloudStatusBanner(res.ok, res.message);
    });

    els.btnSaveCloudAndSync.addEventListener('click', async () => {
      const cfg = readCloudFormConfig();
      if (!cfg.familyCode) {
        const rand = Math.random().toString(36).slice(2, 6).toUpperCase();
        cfg.familyCode = `BABY-${rand}`;
        els.cloudFamilyCode.value = cfg.familyCode;
      }
      cfg.enabled = els.cloudSyncEnabled.checked || Boolean(cfg.url && cfg.anonKey);
      els.cloudSyncEnabled.checked = cfg.enabled;

      Storage.updateSettings({ cloudSync: cfg });
      renderAll();

      if (cfg.enabled) {
        setCloudStatusBanner(true, '正在同步数据...');
        const res = await Sync.syncWithCloud(cfg);
        setCloudStatusBanner(res.ok, res.ok ? `同步成功！新增 ${res.addedCount} 条，上传 ${res.pushedCount} 条` : res.message);
        if (res.ok) {
          syncStatusText = `☁️ 已同步 (${cfg.familyCode})`;
          renderAll();
        }
      } else {
        setCloudStatusBanner(true, '已保存，暂未开启自动同步');
      }
    });

    els.btnCopyInviteLink.addEventListener('click', () => {
      const cfg = readCloudFormConfig();
      try {
        const url = Sync.buildInviteUrl(window.location.href, cfg, appState.settings.babyName);
        copyPlainText(url, '已复制家人共享链接，发微信给另一半点开就能同步');
      } catch (err) {
        setCloudStatusBanner(false, err.message);
      }
    });
  }

  function initPWA() {
    window.addEventListener('beforeinstallprompt', (e) => {
      e.preventDefault();
      deferredInstallPrompt = e;
    });

    if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost' || location.hostname === '127.0.0.1')) {
      navigator.serviceWorker.addEventListener('controllerchange', () => {
        if (!sessionStorage.getItem('sw_reloaded_v9')) {
          sessionStorage.setItem('sw_reloaded_v9', '1');
          window.location.reload();
        }
      });
      navigator.serviceWorker.register('./sw.js').then((reg) => reg.update()).catch(() => {});
    }

    // 定期自动拉取另一半更新（仅在开启云同步且页面可见时）
    setInterval(() => {
      if (document.visibilityState === 'visible') {
        runCloudSyncNow({ silent: true });
      }
    }, 15000);
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible') {
        runCloudSyncNow({ silent: true });
      }
    });
  }

  bindEvents();
  initPWA();
  renderAll();
  checkInviteLinkOnLoad();
  runCloudSyncNow({ silent: true });
})();
