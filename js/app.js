(function () {
  'use strict';

  const Parser = window.BabyParser;
  const Storage = window.BabyStorage;
  const Sync = window.BabySync;
  const Speech = window.BabySpeech;

  let appState = Storage.loadState();
  let selectedDate = Parser.formatDateYMD(new Date());
  let activeTab = 'daily'; // 'daily' | 'overview' | 'trace' | 'diary'
  let dailyFilter = 'all'; // 'all' | 'intake' | 'rest' | 'diaper' | 'outdoor' | 'health'
  let activeSupplementRecordId = null;
  let quickAddMode = null;
  let quickAddDraft = {};
  let editDraftPhotos = [];
  let diaryDraft = { editingId: '', date: '', mood: '开心', title: '', content: '', photos: [] };
  let batchRows = [];
  let batchDefaultCategory = 'diet';
  let batchDefaultMode = '';
  let batchDefaultItem = '';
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
    handoverStrip: document.getElementById('handoverStrip'),
    activeSleepBanner: document.getElementById('activeSleepBanner'),
    activeSleepText: document.getElementById('activeSleepText'),
    btnWakeUpNow: document.getElementById('btnWakeUpNow'),
    btnCardQuickMed: document.getElementById('btnCardQuickMed'),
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
    tabDiary: document.getElementById('tabDiary'),
    panelDaily: document.getElementById('panelDaily'),
    panelOverview: document.getElementById('panelOverview'),
    panelTrace: document.getElementById('panelTrace'),
    panelDiary: document.getElementById('panelDiary'),
    diaryDateInput: document.getElementById('diaryDateInput'),
    diaryAgeBadge: document.getElementById('diaryAgeBadge'),
    btnCancelDiaryEdit: document.getElementById('btnCancelDiaryEdit'),
    diaryMoodRow: document.getElementById('diaryMoodRow'),
    diaryTitleInput: document.getElementById('diaryTitleInput'),
    diaryContentInput: document.getElementById('diaryContentInput'),
    diaryFormPhotos: document.getElementById('diaryFormPhotos'),
    diaryPhotoInput: document.getElementById('diaryPhotoInput'),
    diaryAttachSnap: document.getElementById('diaryAttachSnap'),
    diarySnapPreview: document.getElementById('diarySnapPreview'),
    btnSaveDiary: document.getElementById('btnSaveDiary'),
    diarySearchInput: document.getElementById('diarySearchInput'),
    diaryTimelineList: document.getElementById('diaryTimelineList'),
    dailyFilterBar: document.getElementById('dailyFilterBar'),
    dailyTableBody: document.getElementById('dailyTableBody'),
    overviewTableBody: document.getElementById('overviewTableBody'),
    emptyDailyState: document.getElementById('emptyDailyState'),
    emptyOverviewState: document.getElementById('emptyOverviewState'),
    btnLoadSample: document.getElementById('btnLoadSample'),
    btnOpenBatch: document.getElementById('btnOpenBatch'),
    btnSpeakSummary: document.getElementById('btnSpeakSummary'),
    btnCopyTable: document.getElementById('btnCopyTable'),
    btnExportCsv: document.getElementById('btnExportCsv'),
    batchModal: document.getElementById('batchModal'),
    batchModalTitle: document.getElementById('batchModalTitle'),
    btnCloseBatch: document.getElementById('btnCloseBatch'),
    batchDate: document.getElementById('batchDate'),
    batchTextInput: document.getElementById('batchTextInput'),
    btnParseBatchText: document.getElementById('btnParseBatchText'),
    btnAddBatchRow: document.getElementById('btnAddBatchRow'),
    batchRowsWrap: document.getElementById('batchRowsWrap'),
    btnConfirmBatchSave: document.getElementById('btnConfirmBatchSave'),
    traceRangeLabel: document.getElementById('traceRangeLabel'),
    btnCopyDoctorReport: document.getElementById('btnCopyDoctorReport'),
    traceAlertsBox: document.getElementById('traceAlertsBox'),
    tempTrendBlock: document.getElementById('tempTrendBlock'),
    tempTrendBadge: document.getElementById('tempTrendBadge'),
    tempTrendBars: document.getElementById('tempTrendBars'),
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
    qaTimeLabel: document.getElementById('qaTimeLabel'),
    qaNightHint: document.getElementById('qaNightHint'),
    qaModeSwitchBar: document.getElementById('qaModeSwitchBar'),
    qaRepeatBar: document.getElementById('qaRepeatBar'),
    qaDynamicBody: document.getElementById('qaDynamicBody'),
    btnQuickToBatch: document.getElementById('btnQuickToBatch'),
    btnQuickAddContinue: document.getElementById('btnQuickAddContinue'),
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
    editPhotosWrap: document.getElementById('editPhotosWrap'),
    editPhotosList: document.getElementById('editPhotosList'),
    editPhotoInput: document.getElementById('editPhotoInput'),
    editNote: document.getElementById('editNote'),
    btnDeleteRecord: document.getElementById('btnDeleteRecord'),
    btnDuplicateRecord: document.getElementById('btnDuplicateRecord'),
    settingsModal: document.getElementById('settingsModal'),
    btnCloseSettings: document.getElementById('btnCloseSettings'),
    settingBabyName: document.getElementById('settingBabyName'),
    settingBirthDate: document.getElementById('settingBirthDate'),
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

  function resizeImageFileToDataUrl(file, maxEdge = 720, quality = 0.72) {
    return new Promise((resolve) => {
      const reader = new FileReader();
      reader.onerror = () => resolve('');
      reader.onload = () => {
        const img = new Image();
        img.onerror = () => resolve(String(reader.result || ''));
        img.onload = () => {
          const w = img.width || 1;
          const h = img.height || 1;
          const scale = Math.min(1, maxEdge / Math.max(w, h));
          const canvas = document.createElement('canvas');
          canvas.width = Math.max(1, Math.round(w * scale));
          canvas.height = Math.max(1, Math.round(h * scale));
          const ctx = canvas.getContext('2d');
          ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
          try {
            resolve(canvas.toDataURL('image/jpeg', quality));
          } catch (_err) {
            resolve(String(reader.result || ''));
          }
        };
        img.src = String(reader.result || '');
      };
      reader.readAsDataURL(file);
    });
  }

  function computeBabyAgeText(birthDateYMD, targetYMD) {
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

  function openPhotoPreview(src) {
    if (!src) return;
    const overlay = document.createElement('div');
    overlay.style.cssText = 'position:fixed;inset:0;background:rgba(0,0,0,0.85);z-index:999;display:flex;align-items:center;justify-content:center;padding:16px;';
    overlay.innerHTML = `<img src="${escapeHtml(src)}" style="max-width:100%;max-height:90vh;border-radius:12px;object-fit:contain;" />`;
    overlay.addEventListener('click', () => document.body.removeChild(overlay));
    document.body.appendChild(overlay);
  }

  function renderHandoverAndQuickGrid() {
    const now = new Date();
    const isToday = selectedDate === Parser.formatDateYMD(now);
    const timers = isToday ? Storage.buildHandoverTimers(appState.records, now) : [];
    if (timers.length > 0) {
      els.handoverStrip.classList.remove('hidden');
      els.handoverStrip.innerHTML = timers.map((t) => `<span class="handover-pill">${escapeHtml(t.label)}</span>`).join('');
    } else {
      els.handoverStrip.classList.add('hidden');
      els.handoverStrip.innerHTML = '';
    }

    const repeatHint = Storage.getLastRepeatableRecord(appState.records);
    const pills = [
      repeatHint ? `<button class="quick-add-pill repeat-pill" type="button" id="btnRepeatLastQuick">⚡${escapeHtml(repeatHint.shortLabel)}</button>` : '',
      '<button class="quick-add-pill" type="button" data-open-quick="milk">🍼 喝奶</button>',
      '<button class="quick-add-pill" type="button" data-open-quick="meal">🍚 吃饭</button>',
      '<button class="quick-add-pill" type="button" data-open-quick="water">💧 喝水</button>',
      '<button class="quick-add-pill" type="button" data-open-quick="sleep">😴 睡觉</button>',
      '<button class="quick-add-pill" type="button" data-open-quick="diaper">💩 拉撒</button>',
      '<button class="quick-add-pill med-pill" type="button" data-open-quick="medicine">💊 吃药</button>',
      '<button class="quick-add-pill alert-pill" type="button" data-open-quick="symptom">🤒 症状</button>',
      '<button class="quick-add-pill" type="button" data-open-quick="nightWake">🌙 夜醒</button>',
      '<button class="quick-add-pill" type="button" data-open-quick="outdoor">🌳 户外</button>'
    ].filter(Boolean).join('');
    els.quickAddStrip.innerHTML = `<div class="qa-grid">${pills}</div>`;
  }

  function renderSummaryCards(summary) {
    const reqSet = new Set(appState.settings.requiredCategories || ['diet', 'water', 'sleep']);
    const now = new Date();
    const isGentle = selectedDate === Parser.formatDateYMD(now) && now.getHours() < 18;

    // 饮食
    const dietCard = document.querySelector('[data-quick-cat="diet"]');
    const dietMissing = reqSet.has('diet') && summary.dietCount === 0;
    dietCard.classList.toggle('missing', dietMissing && !isGentle);
    const milkCount = summary.dayRecords.filter((r) => r.category === 'diet' && /(奶|乳)/.test(r.item || '')).length;
    const solidCount = Math.max(0, summary.dietCount - milkCount);
    els.valDiet.textContent = summary.dietCount
      ? (summary.totalMilkMl > 0 ? `${summary.totalMilkMl}ml` : `${summary.dietCount}次`)
      : '未记录';
    els.subDiet.textContent = summary.dietCount
      ? (summary.totalMilkMl > 0
          ? (solidCount > 0 ? `奶${milkCount}次 · 辅食${solidCount}次` : `喝奶共${milkCount}次`)
          : (summary.dietNotes[0] || `共${summary.dietCount}次`))
      : '点此记奶/吃饭';
    els.badgeDiet.textContent = dietMissing ? (isGentle ? '待记' : '缺') : (summary.dietCount ? '✓' : '');
    els.badgeDiet.style.color = dietMissing ? (isGentle ? '#A6958E' : '#D97706') : '#15803D';

    // 喝水
    const waterCard = document.querySelector('[data-quick-cat="water"]');
    const waterMissing = reqSet.has('water') && summary.waterCount === 0;
    waterCard.classList.toggle('missing', waterMissing && !isGentle);
    els.valWater.textContent = summary.waterCount
      ? (summary.totalWaterMl > 0 ? `${summary.totalWaterMl}ml` : `${summary.waterCount}次`)
      : '未记录';
    els.subWater.textContent = summary.waterCount ? `共${summary.waterCount}次` : '点此快捷记';
    els.badgeWater.textContent = waterMissing ? (isGentle ? '待记' : '缺') : (summary.waterCount ? '✓' : '');
    els.badgeWater.style.color = waterMissing ? (isGentle ? '#A6958E' : '#D97706') : '#15803D';

    // 睡觉 & 夜醒
    const sleepCard = document.querySelector('[data-quick-cat="sleep"]');
    const sleepMissing = reqSet.has('sleep') && summary.sleepCount === 0;
    sleepCard.classList.toggle('missing', sleepMissing && !isGentle);
    els.valSleep.textContent = summary.totalSleepText;
    els.subSleep.textContent = `共${summary.sleepCount}觉 · 夜醒${summary.nightWakeCount}次`;
    els.badgeSleep.textContent = sleepMissing ? (isGentle ? '待记' : '缺') : (summary.sleepCount ? '✓' : '');
    els.badgeSleep.style.color = sleepMissing ? (isGentle ? '#A6958E' : '#D97706') : '#15803D';

    // 拉撒
    const diaperCard = document.querySelector('[data-quick-cat="diaper"]');
    const diaperMissing = reqSet.has('diaper') && summary.diaperCount === 0;
    diaperCard.classList.toggle('missing', diaperMissing && !isGentle);
    els.valDiaper.textContent = summary.diaperCount ? `便${summary.poopCount} 尿${summary.peeCount}` : '未记录';
    els.subDiaper.textContent = summary.hasAbnormalDiaper ? '注意：大便性状异常' : (summary.diaperCount ? '性状已记' : '点此快捷记');
    els.badgeDiaper.textContent = summary.hasAbnormalDiaper ? '!' : (diaperMissing ? (isGentle ? '待记' : '缺') : (summary.diaperCount ? '✓' : ''));
    els.badgeDiaper.style.color = summary.hasAbnormalDiaper ? '#DC2626' : (diaperMissing ? (isGentle ? '#A6958E' : '#D97706') : '#15803D');

    // 户外
    const outdoorCard = document.querySelector('[data-quick-cat="outdoor"]');
    const outdoorMissing = reqSet.has('outdoor') && summary.outdoorCount === 0;
    outdoorCard.classList.toggle('missing', outdoorMissing && !isGentle);
    els.valOutdoor.textContent = summary.outdoorSummaryText;
    els.subOutdoor.textContent = summary.outdoorCount ? `外出 ${summary.outdoorCount} 次` : '点此快捷记';
    els.badgeOutdoor.textContent = outdoorMissing ? (isGentle ? '待记' : '缺') : (summary.outdoorCount ? '✓' : '');
    els.badgeOutdoor.style.color = outdoorMissing ? (isGentle ? '#A6958E' : '#D97706') : '#15803D';

    // 症状/用药
    const symCard = document.querySelector('[data-quick-cat="symptom"]');
    const hasAlert = summary.symptomCount > 0 || summary.medicineCount > 0;
    symCard.classList.toggle('alert-card', summary.maxTemp !== null && summary.maxTemp >= 37.3);
    els.valSymptom.textContent = summary.symptomCount
      ? (summary.maxTemp !== null ? `最高${summary.maxTemp}℃` : `${summary.symptomCount}项症状`)
      : '无异常';
    els.subSymptom.textContent = summary.medicineCount ? `用药 ${summary.medicineCount} 次` : (hasAlert ? '已记录观察' : '体温点卡片 · 吃药点右上');
    els.badgeSymptom.textContent = summary.maxTemp >= 38.5 ? '高热' : '';
    els.badgeSymptom.style.color = '#DC2626';
    if (els.btnCardQuickMed) {
      els.btnCardQuickMed.classList.toggle('hidden', summary.maxTemp >= 38.5);
    }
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

    const now = new Date();
    const isGentle = selectedDate === Parser.formatDateYMD(now) && now.getHours() < 18 && otherIncomplete.length === 0;
    if (parts.length > 0) {
      els.missingBanner.classList.remove('hidden');
      els.missingBanner.classList.toggle('gentle', isGentle);
      els.missingBannerTitle.textContent = isGentle
        ? `${formatFriendlyDate(selectedDate)}待记（点一下直接记）`
        : `${formatFriendlyDate(selectedDate)}有信息待补充`;
      els.missingBannerBody.innerHTML = parts.join('');
    } else {
      els.missingBanner.classList.add('hidden');
      els.missingBanner.classList.remove('gentle');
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
      const timeStr = Storage.formatRecordTimeDisplay(r, selectedDate);
      const isIncomplete = r.missingFields && r.missingFields.length > 0;
      const statusText = Storage.formatRecordStatusDisplay(r);
      const newBadge = r.isNewFood ? '<span class="new-food-tag">新</span>' : '';
      const photoTag = r.photos && r.photos.length > 0 ? '<span style="margin-left:4px">📷</span>' : '';
      const isFever = r.category === 'symptom' && r.temperature >= 37.3;

      return `
        <tr data-record-id="${escapeHtml(r.id)}" class="${isIncomplete ? 'row-incomplete' : ''}">
          <td class="${!r.time && r.category !== 'sleep' ? 'missing-cell' : ''}">${escapeHtml(timeStr)}</td>
          <td><span class="cat-badge ${meta.badgeClass}">${escapeHtml(r.categoryLabel)}</span></td>
          <td class="${!r.item || r.isVagueItem ? 'missing-cell' : ''}">${escapeHtml(r.item || '待补充')}${newBadge}${photoTag}</td>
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

    if (trace.tempSeries && trace.tempSeries.length > 0) {
      els.tempTrendBlock.classList.remove('hidden');
      els.tempTrendBadge.textContent = trace.tempTrendText || '';
      els.tempTrendBars.innerHTML = trace.tempSeries.map((pt) => `
        <div class="temp-col">
          <span class="temp-col-val ${pt.level}">${escapeHtml(pt.tempStr)}</span>
          <div class="temp-bar-track"><div class="temp-bar-fill ${pt.level}" style="height:${pt.barPct}%"></div></div>
          <span class="temp-col-time">${escapeHtml(pt.time)}</span>
          <span class="temp-col-date">${escapeHtml(pt.shortDate)}</span>
        </div>
      `).join('');
    } else {
      els.tempTrendBlock.classList.add('hidden');
      els.tempTrendBars.innerHTML = '';
    }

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
        const photoHtml = (r.photos && r.photos.length > 0)
          ? `<div class="mini-photo-row">${r.photos.map((p) => `<div class="mini-photo-item"><img src="${escapeHtml(p)}" data-preview-src="${escapeHtml(p)}" alt="记录照片" /></div>`).join('')}</div>`
          : '';
        return `
          <div class="timeline-row ${rowClass}">
            <div class="timeline-meta">
              <span>${escapeHtml(r.date.slice(5))} ${escapeHtml(Storage.formatRecordTimeDisplay(r))}</span>
              <span class="cat-badge ${meta.badgeClass}">${escapeHtml(r.categoryLabel)}</span>
            </div>
            <div class="timeline-main">${escapeHtml(r.item || '')} ${escapeHtml(r.amount || '')}${newTag}</div>
            ${photoHtml}
          </div>
        `;
      }).join('');
    }
  }

  const DIARY_MOODS = ['😊 开心', '🥰 乖巧', '🥺 粘人', '😴 闹觉', '🤒 不舒服', '😜 调皮'];

  function renderDiaryPanel() {
    if (!diaryDraft.date) diaryDraft.date = selectedDate;
    els.diaryDateInput.value = diaryDraft.date;
    const age = computeBabyAgeText(appState.settings.birthDate, diaryDraft.date);
    els.diaryAgeBadge.textContent = age;
    els.diaryAgeBadge.classList.toggle('hidden', !age);
    els.btnCancelDiaryEdit.classList.toggle('hidden', !diaryDraft.editingId);
    els.btnSaveDiary.textContent = diaryDraft.editingId ? '保存修改' : '保存这篇日记';

    els.diaryMoodRow.innerHTML = DIARY_MOODS.map((m) => {
      const label = m.split(' ')[1];
      return `<button type="button" class="qa-chip ${diaryDraft.mood === label ? 'selected' : ''}" data-diary-mood="${escapeHtml(label)}">${escapeHtml(m)}</button>`;
    }).join('');

    const sum = Storage.summarizeDay(appState.records, diaryDraft.date, appState.settings.requiredCategories);
    els.diarySnapPreview.textContent = sum.compactLine;

    els.diaryFormPhotos.innerHTML = (diaryDraft.photos || []).map((p, idx) => `
      <div class="mini-photo-item">
        <img src="${escapeHtml(p)}" data-preview-src="${escapeHtml(p)}" alt="日记照片" />
        <button type="button" class="mini-photo-del" data-diary-del-photo="${idx}">×</button>
      </div>
    `).join('');

    const kw = (els.diarySearchInput.value || '').trim().toLowerCase();
    const list = (appState.diaries || []).filter((d) => {
      if (!kw) return true;
      return (d.title || '').toLowerCase().includes(kw) ||
        (d.content || '').toLowerCase().includes(kw) ||
        (d.mood || '').toLowerCase().includes(kw) ||
        (d.date || '').includes(kw);
    });

    if (list.length === 0) {
      els.diaryTimelineList.innerHTML = '<div class="trace-empty" style="text-align:center">还没有日记记录，写下今天宝宝的可爱瞬间吧。</div>';
      return;
    }

    els.diaryTimelineList.innerHTML = list.map((d) => {
      const dAge = computeBabyAgeText(appState.settings.birthDate, d.date);
      const photosHtml = d.photos && d.photos.length
        ? `<div class="mini-photo-row">${d.photos.map((p) => `<div class="mini-photo-item"><img src="${escapeHtml(p)}" data-preview-src="${escapeHtml(p)}" alt="照片" /></div>`).join('')}</div>`
        : '';
      const snapHtml = d.snapshotSummary ? `<div class="diary-card-snap">📊 ${escapeHtml(d.snapshotSummary)}</div>` : '';
      return `
        <div class="diary-card">
          <div class="diary-card-head">
            <span>${escapeHtml(d.date)}${dAge ? ` · ${escapeHtml(dAge)}` : ''}</span>
            <span class="diary-mood-tag">${escapeHtml(d.mood || '开心')}</span>
          </div>
          ${d.title ? `<div class="diary-card-title">${escapeHtml(d.title)}</div>` : ''}
          <div class="diary-card-body">${escapeHtml(d.content)}</div>
          ${photosHtml}
          ${snapHtml}
          <div class="diary-card-actions">
            <button type="button" class="qa-link-btn" data-diary-edit="${escapeHtml(d.id)}">编辑</button>
            <button type="button" class="qa-link-btn" data-diary-copy="${escapeHtml(d.id)}">复制</button>
            <button type="button" class="qa-link-btn muted" data-diary-del="${escapeHtml(d.id)}">删除</button>
          </div>
        </div>
      `;
    }).join('');
  }

  function renderAll() {
    appState = Storage.loadState();
    const summary = Storage.summarizeDay(appState.records, selectedDate, appState.settings.requiredCategories);
    renderHeaderAndDate();
    renderHandoverAndQuickGrid();
    renderActiveSleepBanner(summary);
    renderSummaryCards(summary);
    renderSupplementAndMissing(summary);
    renderDailyTable(summary);
    renderOverviewTable();
    renderTracePanel();
    renderDiaryPanel();
  }

  /* ---------- 1秒快捷记一笔弹窗 ---------- */

  const QUICK_CONFIG = {
    milk: {
      title: '🍼 快捷记喝奶',
      category: 'diet',
      timeLabel: '喝奶时间',
      itemLabel: '奶类名称（可点选或自己改写）',
      itemPlaceholder: '如：配方奶、母乳、爱他美',
      amountLabel: '喝奶量（点选常用或自己填）',
      amountPlaceholder: '自定义奶量，如 135ml',
      unitKind: 'ml',
      items: ['配方奶', '母乳', '牛奶', '夜奶'],
      amounts: ['60ml', '90ml', '120ml', '150ml', '180ml', '210ml'],
      defaultItem: '配方奶',
      defaultAmount: '150ml'
    },
    meal: {
      title: '🍚 快捷记吃饭/辅食',
      category: 'diet',
      timeLabel: '吃饭时间',
      itemLabel: '吃了什么（可直接填具体菜品）',
      itemPlaceholder: '如：番茄炒蛋、山药粥、油麦菜',
      amountLabel: '食量（点选常用或自己填）',
      amountPlaceholder: '自定义食量，如 1小半碗、80g',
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
      timeLabel: '喝水时间',
      itemLabel: '饮水类型（可点选或自己改写）',
      itemPlaceholder: '如：温开水、梨水',
      amountLabel: '喝水量（点选常用或自己填）',
      amountPlaceholder: '自定义水量，如 45ml',
      unitKind: 'ml',
      items: ['温开水', '白开水', '温水'],
      amounts: ['20ml', '30ml', '50ml', '80ml', '100ml'],
      defaultItem: '温开水',
      defaultAmount: '30ml'
    },
    sleep: {
      title: '😴 快捷记睡觉',
      category: 'sleep',
      isSleep: true,
      timeLabel: '入睡时间',
      itemLabel: '睡眠描述（表格“内容”列显示）',
      itemPlaceholder: '如：午睡、小睡、夜觉、抱睡',
      amountLabel: '睡眠时长（点选、自己填或按醒来时间算）',
      amountPlaceholder: '自定义时长，如 45分钟、1小时20分钟',
      unitKind: 'duration',
      items: ['午睡', '小睡', '夜觉'],
      amounts: ['还在睡(计时)', '30分钟', '1小时', '1小时30分钟', '2小时'],
      defaultItem: '小睡',
      defaultAmount: '还在睡(计时)'
    },
    nightWake: {
      title: '🌙 快捷记夜醒',
      category: 'nightWake',
      timeLabel: '夜醒时间',
      itemLabel: '夜醒表现（可点选或自己改写）',
      itemPlaceholder: '如：夜醒哭闹、喝夜奶、翻身哼唧',
      amountLabel: '清醒/安抚时长（点选常用或自己填）',
      amountPlaceholder: '自定义时长，如 10分钟、25分钟',
      unitKind: 'duration',
      items: ['夜醒(哭闹)', '夜醒(喝奶)', '夜醒(惊醒)', '夜醒(翻身)', '夜醒'],
      amounts: ['5分钟', '15分钟', '30分钟', '1小时', '1次'],
      defaultItem: '夜醒(哭闹)',
      defaultAmount: '15分钟'
    },
    diaper: {
      title: '💩 快捷记拉撒',
      category: 'diaper',
      timeLabel: '记录时间',
      itemLabel: '大小便性状（可点选或自己改写）',
      itemPlaceholder: '如：大便金黄偏软、小便较多',
      amountLabel: '次数 / 分量（点选常用或自己填）',
      amountPlaceholder: '自定义分量，如 2次、较多',
      supportPhotos: true,
      items: ['大便(正常成形)', '大便(金黄)', '大便(偏稀)', '大便(水样)', '大便(干硬)', '大便(发绿)', '小便'],
      amounts: ['1次', '少量', '较多'],
      defaultItem: '大便(正常成形)',
      defaultAmount: '1次'
    },
    outdoor: {
      title: '🌳 快捷记户外',
      category: 'outdoor',
      timeLabel: '外出时间',
      itemLabel: '户外活动内容（可点选或自己改写）',
      itemPlaceholder: '如：公园散步、小区晒太阳',
      amountLabel: '户外时长（点选常用或自己填）',
      amountPlaceholder: '自定义时长，如 40分钟、1小时15分钟',
      unitKind: 'duration',
      items: ['户外活动', '晒太阳', '公园户外', '外出散步', '游泳'],
      amounts: ['20分钟', '30分钟', '45分钟', '1小时', '1小时30分钟'],
      defaultItem: '户外活动',
      defaultAmount: '30分钟'
    },
    symptom: {
      title: '🤒 快捷记体温/症状',
      category: 'symptom',
      timeLabel: '发生时间',
      isSymptom: true,
      supportPhotos: true,
      items: ['发烧', '咳嗽', '流鼻涕', '鼻塞', '呕吐', '腹泻', '皮疹', '精神差', '出牙'],
      temps: ['不量体温', '36.8℃', '37.3℃', '37.8℃', '38.2℃', '38.5℃', '39.0℃', '39.5℃'],
      defaultTemp: '38.0℃'
    },
    medicine: {
      title: '💊 快捷记吃药/护理',
      category: 'medicine',
      timeLabel: '用药/护理时间',
      itemLabel: '药品/护理名称（可点选或自己改写）',
      itemPlaceholder: '如：美林、泰诺林、海盐水洗鼻',
      amountLabel: '每次用量（点选常用或自己填）',
      amountPlaceholder: '自定义用量，如 3.5ml、1袋',
      items: ['美林', '泰诺林', '退热贴', '益生菌', '蒙脱石散', '补液盐', '海盐水洗鼻', '雾化', '维生素D'],
      amounts: ['2.5ml', '5ml', '半袋', '1袋', '1粒', '1次'],
      defaultItem: '美林',
      defaultAmount: '5ml'
    }
  };

  function normalizeQuickAmountValue(cfg, rawValue) {
    const val = String(rawValue || '').trim();
    if (!val || val === '还在睡(计时)') return val;
    if (/^\d+(?:\.\d+)?$/.test(val)) {
      if (cfg && cfg.unitKind === 'duration') return Parser.formatDurationText(Math.round(Number(val)));
      if (cfg && cfg.unitKind === 'ml') return `${val}ml`;
    }
    return val;
  }

  function addMinutesToHM(startHM, mins) {
    if (!startHM || !mins || mins <= 0) return '';
    const parts = startHM.split(':').map(Number);
    if (parts.length < 2 || Number.isNaN(parts[0]) || Number.isNaN(parts[1])) return '';
    const endT = (parts[0] * 60 + parts[1] + mins) % 1440;
    return `${String(Math.floor(endT / 60)).padStart(2, '0')}:${String(endT % 60).padStart(2, '0')}`;
  }

  function findLastRecordForMode(mode) {
    const cfg = QUICK_CONFIG[mode];
    if (!cfg) return null;
    const all = Storage.loadState().records || [];
    const sorted = all.slice().sort((a, b) => {
      if (a.date !== b.date) return b.date.localeCompare(a.date);
      const ta = a.time || '00:00';
      const tb = b.time || '00:00';
      if (ta !== tb) return tb.localeCompare(ta);
      return (b.createdAt || '').localeCompare(a.createdAt || '');
    });
    const rec = sorted.find((r) => {
      if (r.category !== cfg.category || !r.item || r.inProgress) return false;
      if (mode === 'milk') return /(奶|乳)/.test(r.item);
      if (mode === 'meal') return !/(奶|乳)/.test(r.item);
      return true;
    });
    if (!rec) return null;
    return { record: rec, label: `${rec.item}${rec.amount ? ` · ${rec.amount}` : ''}` };
  }

  function saveQuickRepeatSource(src, closeModal) {
    const now = new Date();
    const isToday = selectedDate === Parser.formatDateYMD(now);
    const date = isToday ? Parser.formatDateYMD(now) : (selectedDate || Parser.formatDateYMD(now));
    const time = Parser.formatTimeHM(now);
    const rec = {
      date,
      time,
      category: src.category,
      item: src.item || '',
      amount: src.amount || '',
      durationMinutes: Number(src.durationMinutes) || 0,
      temperature: src.temperature !== undefined ? src.temperature : null,
      isNewFood: false,
      note: ''
    };
    if (src.category === 'sleep' && rec.durationMinutes > 0) {
      rec.endTime = addMinutesToHM(time, rec.durationMinutes);
    }
    Storage.addRecords([rec]);
    selectedDate = Storage.getRecordEffectiveDay(rec) || date;
    if (closeModal) els.quickAddModal.classList.add('hidden');
    renderAll();
    scheduleCloudSync();
    const crossHint = selectedDate !== date ? `（已归入${selectedDate.slice(5)}夜间）` : '';
    showToast(`已照着再记：${rec.item}${rec.amount ? ` ${rec.amount}` : ''}${crossHint}`);
  }

  function updateQaNightHint() {
    if (!els.qaNightHint) return;
    const cfg = QUICK_CONFIG[quickAddMode];
    if (!cfg || (cfg.category !== 'sleep' && cfg.category !== 'nightWake')) {
      els.qaNightHint.classList.add('hidden');
      els.qaNightHint.textContent = '';
      return;
    }
    const sample = { category: cfg.category, date: els.qaDate.value || selectedDate, time: els.qaTime.value || '' };
    if (Storage.isCrossMidnightNightRecord(sample)) {
      const effDay = Storage.getRecordEffectiveDay(sample);
      els.qaNightHint.textContent = `🌙 凌晨0~6点的睡觉/夜醒按前晚统计，本条将归入 ${effDay} 夜间（显示为“次日 ${sample.time}”）`;
      els.qaNightHint.classList.remove('hidden');
    } else {
      els.qaNightHint.classList.add('hidden');
      els.qaNightHint.textContent = '';
    }
  }

  function openQuickAdd(mode) {
    const cfg = QUICK_CONFIG[mode];
    if (!cfg) return;
    quickAddMode = mode;
    els.quickAddTitle.textContent = cfg.title;
    els.qaDate.value = selectedDate;
    els.qaTime.value = Parser.formatTimeHM(new Date());
    els.qaTimeLabel.textContent = cfg.timeLabel || '时间';
    updateQaNightHint();

    // 成对入口顶部切换
    let switchHtml = '';
    if (mode === 'milk' || mode === 'meal') {
      switchHtml = `
        <button type="button" class="diet-switch-btn ${mode === 'milk' ? 'active' : ''}" data-switch-mode="milk">🍼 喝奶</button>
        <button type="button" class="diet-switch-btn ${mode === 'meal' ? 'active' : ''}" data-switch-mode="meal">🍚 吃饭/辅食</button>
      `;
    } else if (mode === 'sleep' || mode === 'nightWake') {
      switchHtml = `
        <button type="button" class="diet-switch-btn ${mode === 'sleep' ? 'active' : ''}" data-switch-mode="sleep">😴 记睡觉</button>
        <button type="button" class="diet-switch-btn ${mode === 'nightWake' ? 'active' : ''}" data-switch-mode="nightWake">🌙 记夜醒</button>
      `;
    } else if (mode === 'symptom' || mode === 'medicine') {
      switchHtml = `
        <button type="button" class="diet-switch-btn ${mode === 'symptom' ? 'active' : ''}" data-switch-mode="symptom">🤒 体温/症状</button>
        <button type="button" class="diet-switch-btn ${mode === 'medicine' ? 'active' : ''}" data-switch-mode="medicine">💊 吃药/护理</button>
      `;
    }
    els.qaModeSwitchBar.innerHTML = switchHtml;
    els.qaModeSwitchBar.classList.toggle('hidden', !switchHtml);

    const lastRep = findLastRecordForMode(mode);
    if (lastRep) {
      els.qaRepeatBar.classList.remove('hidden');
      els.qaRepeatBar.innerHTML = `
        <span style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">上次：${escapeHtml(lastRep.label)}</span>
        <button type="button" id="btnRepeatModeLast" class="qa-repeat-btn">↻ 照着再记一笔</button>
      `;
    } else {
      els.qaRepeatBar.classList.add('hidden');
      els.qaRepeatBar.innerHTML = '';
    }

    const lists = Storage.getQuickOptionLists(mode, cfg.items || [], cfg.amounts || []);
    if (cfg.isSymptom) {
      const defSym = lists.items.includes('发烧') ? '发烧' : (lists.items[0] || '');
      quickAddDraft = {
        selectedSymptoms: defSym ? [defSym] : [],
        temp: 38.0,
        noTemp: false,
        photos: [],
        manageMode: false,
        addingField: '',
        newOptionText: '',
        note: ''
      };
    } else {
      const defItem = lists.items.includes(cfg.defaultItem) ? cfg.defaultItem : (lists.items[0] || cfg.defaultItem);
      const defAmt = lists.amounts.includes(cfg.defaultAmount) ? cfg.defaultAmount : (lists.amounts[0] || cfg.defaultAmount);
      quickAddDraft = {
        item: defItem,
        amount: defAmt,
        customAmount: '',
        wakeTime: cfg.isSleep && defAmt !== '还在睡(计时)' ? addMinutesToHM(els.qaTime.value, parseChineseDurationLabel(defAmt)) : '',
        isNewFood: false,
        photos: [],
        manageMode: false,
        addingField: '',
        newOptionText: '',
        note: ''
      };
    }

    renderQuickAddBody();
    els.quickAddModal.classList.remove('hidden');
  }

  function renderQuickAddBody() {
    const cfg = QUICK_CONFIG[quickAddMode];
    if (!cfg) return;
    const lists = Storage.getQuickOptionLists(quickAddMode, cfg.items || [], cfg.amounts || []);

    const photosBlockHtml = cfg.supportPhotos ? `
      <div>
        <span class="qa-section-label">附照片留证（大便/红疹，最多2张，可选）</span>
        <div class="mini-photo-row">
          ${(quickAddDraft.photos || []).map((p, idx) => `
            <div class="mini-photo-item">
              <img src="${escapeHtml(p)}" data-preview-src="${escapeHtml(p)}" alt="留证" />
              <button type="button" class="mini-photo-del" data-qa-del-photo="${idx}">×</button>
            </div>
          `).join('')}
        </div>
        ${(quickAddDraft.photos || []).length < 2 ? '<label class="mini-photo-add">📷 拍/选照片<input type="file" id="qaPhotoInput" accept="image/*" multiple hidden /></label>' : ''}
      </div>
    ` : '';

    if (cfg.isSymptom) {
      const tempVal = quickAddDraft.noTemp ? '不量体温' : `${quickAddDraft.temp.toFixed(1)}℃`;
      els.qaDynamicBody.innerHTML = `
        <div>
          <div class="qa-lbl-row">
            <span class="qa-section-label">症状表现（可多选）</span>
            <div class="qa-actions-links">
              ${quickAddDraft.manageMode && lists.hasCustom ? '<button type="button" class="qa-link-btn muted" id="btnResetQaOptions">恢复默认</button>' : ''}
              <button type="button" class="qa-link-btn" id="btnToggleQaManage">${quickAddDraft.manageMode ? '完成' : '编辑常用'}</button>
            </div>
          </div>
          <div class="qa-chip-group">
            ${lists.items.map((s) => `
              <button type="button" class="qa-chip ${quickAddDraft.selectedSymptoms.includes(s) ? 'selected' : ''}" data-qa-sym="${escapeHtml(s)}">
                <span>${escapeHtml(s)}</span>
                ${quickAddDraft.manageMode ? `<span class="chip-del" data-qa-del-opt="items" data-qa-del-val="${escapeHtml(s)}">×</span>` : ''}
              </button>
            `).join('')}
            <button type="button" class="qa-chip qa-chip-add" data-qa-add-opt="items">+ 自定义</button>
          </div>
          ${quickAddDraft.addingField === 'items' ? `
            <div class="inline-add-row">
              <input type="text" id="qaNewOptInput" value="${escapeHtml(quickAddDraft.newOptionText || '')}" placeholder="输入新的常用症状，如：红屁股" />
              <button type="button" class="mini-btn primary" id="btnConfirmQaNewOpt">添加</button>
              <button type="button" class="mini-btn" id="btnCancelQaNewOpt">取消</button>
            </div>
          ` : ''}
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
        ${photosBlockHtml}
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

    const normCustom = normalizeQuickAmountValue(cfg, quickAddDraft.customAmount || '');
    const canSaveAmt = Boolean(normCustom && normCustom !== '还在睡(计时)' && !lists.amounts.includes(normCustom));

    els.qaDynamicBody.innerHTML = `
      <div>
        <div class="qa-lbl-row">
          <span class="qa-section-label">常用选项（${cfg.multiSelectItem ? '可多选' : '点选'}）</span>
          <div class="qa-actions-links">
            ${quickAddDraft.manageMode && lists.hasCustom ? '<button type="button" class="qa-link-btn muted" id="btnResetQaOptions">恢复默认</button>' : ''}
            <button type="button" class="qa-link-btn" id="btnToggleQaManage">${quickAddDraft.manageMode ? '完成' : '编辑常用'}</button>
          </div>
        </div>
        <div class="qa-chip-group">
          ${lists.items.map((it) => `
            <button type="button" class="qa-chip ${selectedItems.includes(it) ? 'selected' : ''}" data-qa-item="${escapeHtml(it)}">
              <span>${escapeHtml(it)}</span>
              ${quickAddDraft.manageMode ? `<span class="chip-del" data-qa-del-opt="items" data-qa-del-val="${escapeHtml(it)}">×</span>` : ''}
            </button>
          `).join('')}
          <button type="button" class="qa-chip qa-chip-add" data-qa-add-opt="items">+ 自定义</button>
        </div>
        ${quickAddDraft.addingField === 'items' ? `
          <div class="inline-add-row">
            <input type="text" id="qaNewOptInput" value="${escapeHtml(quickAddDraft.newOptionText || '')}" placeholder="输入新的常用选项，加入后点一下即可" />
            <button type="button" class="mini-btn primary" id="btnConfirmQaNewOpt">添加</button>
            <button type="button" class="mini-btn" id="btnCancelQaNewOpt">取消</button>
          </div>
        ` : ''}
      </div>
      <label class="form-row">
        <span>${escapeHtml(cfg.itemLabel || '记录内容（表格“内容”列显示）')}</span>
        <input type="text" id="qaCustomItem" value="${escapeHtml(quickAddDraft.item)}" placeholder="${escapeHtml(cfg.itemPlaceholder || '可点上方或直接输入')}" />
      </label>
      <div>
        <div class="qa-lbl-row">
          <span class="qa-section-label">${escapeHtml(cfg.amountLabel || '用量 / 时长')}</span>
          <button type="button" class="qa-link-btn ${canSaveAmt ? '' : 'hidden'}" id="btnSaveCustomAmtPreset">+ 存为常用</button>
        </div>
        <div class="qa-chip-group">
          ${lists.amounts.map((am) => `
            <button type="button" class="qa-chip ${quickAddDraft.amount === am ? 'selected' : ''}" data-qa-amount="${escapeHtml(am)}">
              <span>${escapeHtml(am)}</span>
              ${(quickAddDraft.manageMode && !(cfg.isSleep && am === '还在睡(计时)')) ? `<span class="chip-del" data-qa-del-opt="amounts" data-qa-del-val="${escapeHtml(am)}">×</span>` : ''}
            </button>
          `).join('')}
          <button type="button" class="qa-chip qa-chip-add" data-qa-add-opt="amounts">+ 自定义</button>
        </div>
        ${quickAddDraft.addingField === 'amounts' ? `
          <div class="inline-add-row">
            <input type="text" id="qaNewOptInput" value="${escapeHtml(quickAddDraft.newOptionText || '')}" placeholder="${escapeHtml(cfg.amountPlaceholder || '输入新的常用数值')}" />
            <button type="button" class="mini-btn primary" id="btnConfirmQaNewOpt">添加</button>
            <button type="button" class="mini-btn" id="btnCancelQaNewOpt">取消</button>
          </div>
        ` : ''}
        <div class="custom-amount-wrap">
          <input type="text" id="qaCustomAmountInput" value="${escapeHtml(quickAddDraft.customAmount || '')}" placeholder="${escapeHtml(cfg.amountPlaceholder || '也可直接自己填写')}" />
          ${cfg.isSleep ? `
            <label class="wake-inline-box">
              <span>醒来</span>
              <input type="time" id="qaWakeTimeInput" value="${escapeHtml(quickAddDraft.wakeTime || '')}" />
            </label>
          ` : ''}
        </div>
      </div>
      ${newFoodHtml}
      ${photosBlockHtml}
      <label class="form-row">
        <span>备注（可选）</span>
        <input type="text" id="qaCustomNote" value="${escapeHtml(quickAddDraft.note)}" placeholder="如需更细说明可写在这里" />
      </label>
    `;
  }

  function parseChineseDurationLabel(label) {
    if (!label) return 0;
    const text = String(label).trim();
    if (/^\d+$/.test(text)) return Number(text);
    let total = 0;
    let matched = false;
    const halfH = text.match(/(\d+)个半小时/);
    if (halfH) {
      total += Number(halfH[1]) * 60 + 30;
      matched = true;
    } else {
      const h = text.match(/(\d+(?:\.\d+)?)\s*(?:小时|h)/i);
      if (h) {
        total += Math.round(Number(h[1]) * 60);
        matched = true;
      }
    }
    const m = text.match(/(\d+)\s*(?:分钟|分|min)/i);
    if (m) {
      total += Number(m[1]);
      matched = true;
    }
    if (!matched && /半小时/.test(text)) total += 30;
    return total;
  }

  function buildQuickAddRecordFromDraft(cfg) {
    const date = els.qaDate.value || selectedDate;
    const time = els.qaTime.value || Parser.formatTimeHM(new Date());
    const itemEl = document.getElementById('qaCustomItem');
    const customItem = itemEl ? itemEl.value.trim() : '';
    const noteEl = document.getElementById('qaCustomNote');
    const note = noteEl ? noteEl.value.trim() : '';
    const resolvedItem = customItem || quickAddDraft.item || cfg.defaultItem;

    const record = {
      date,
      time,
      category: cfg.category,
      photos: cfg.supportPhotos ? (quickAddDraft.photos || []) : [],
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
      const finalAmt = normalizeQuickAmountValue(cfg, quickAddDraft.amount);
      if (finalAmt === '还在睡(计时)' || (!finalAmt && !quickAddDraft.wakeTime)) {
        record.inProgress = true;
        record.amount = '';
      } else {
        const mins = parseChineseDurationLabel(finalAmt);
        record.durationMinutes = mins;
        record.amount = finalAmt || (mins > 0 ? Parser.formatDurationText(mins) : '');
        if (quickAddDraft.wakeTime) {
          record.endTime = quickAddDraft.wakeTime;
        } else if (time && mins > 0) {
          record.endTime = addMinutesToHM(time, mins);
        }
      }
    } else if (cfg.category === 'outdoor' || cfg.category === 'nightWake') {
      const finalAmt = normalizeQuickAmountValue(cfg, quickAddDraft.amount);
      record.item = resolvedItem;
      record.amount = finalAmt;
      record.durationMinutes = parseChineseDurationLabel(finalAmt);
    } else {
      record.item = resolvedItem;
      record.amount = normalizeQuickAmountValue(cfg, quickAddDraft.amount);
      if (cfg.supportNewFood) {
        const newFoodCheck = document.getElementById('qaNewFoodCheck');
        record.isNewFood = Boolean(newFoodCheck && newFoodCheck.checked);
      }
    }
    return record;
  }

  function submitQuickAdd(keepOpen) {
    const cfg = QUICK_CONFIG[quickAddMode];
    if (!cfg) return;
    const record = buildQuickAddRecordFromDraft(cfg);

    Storage.addRecords([record]);
    const effDay = Storage.getRecordEffectiveDay(record) || record.date;
    const isCross = effDay !== record.date;
    selectedDate = effDay;
    activeSupplementRecordId = null;
    if (keepOpen) {
      quickAddDraft.note = '';
      quickAddDraft.photos = [];
      quickAddDraft.isNewFood = false;
      els.qaRepeatBar.classList.remove('hidden');
      els.qaRepeatBar.innerHTML = `
        <span style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">上次：${escapeHtml(record.item)}${record.amount ? ` · ${escapeHtml(record.amount)}` : ''}</span>
        <button type="button" id="btnRepeatModeLast" class="qa-repeat-btn">↻ 照着再记一笔</button>
      `;
      renderQuickAddBody();
      renderAll();
      scheduleCloudSync();
      showToast(isCross ? `已归入 ${effDay.slice(5)} 夜间，可继续记下一条` : `已记入：${record.item}，可继续记下一条`);
      return;
    }
    els.quickAddModal.classList.add('hidden');
    renderAll();
    scheduleCloudSync();
    showToast(isCross ? `已归入 ${effDay.slice(5)} 夜间（次日 ${record.time}）` : `已记入：${record.item}${record.amount ? ` ${record.amount}` : ''}`);
  }

  /* ---------- 口语/文本输入解析 ---------- */

  function handleSubmitUtterance(rawInput) {
    const text = String(rawInput || '').trim();
    if (!text) {
      showToast('请先输入内容或用快捷标签记录');
      return;
    }

    const voiceOn = appState.settings.voicePromptEnabled !== false;
    const preParsed = Parser.parseUtterance(text, { now: new Date(), defaultDate: selectedDate });

    if (activeSupplementRecordId && preParsed.records.length < 2) {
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

    const parsed = preParsed;
    if (parsed.unrecognized || parsed.records.length === 0) {
      showToast('没有听出宝宝日常或症状信息，也可点“+ 记多条”或快捷标签录入');
      return;
    }

    const res = Storage.addRecords(parsed.records);
    els.utteranceInput.value = '';
    autoResizeTextarea();
    scheduleCloudSync();

    if (res.added.length > 0 && res.added[0].date) {
      selectedDate = Storage.getRecordEffectiveDay(res.added[0]) || res.added[0].date;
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
        showToast(res.added.length > 1
          ? `已一次记入 ${res.added.length} 条记录！今日还缺：${missingNames}`
          : `已记入表格！今日还缺：${missingNames}`);
      } else {
        showToast(res.added.length > 1
          ? `已一次记入 ${res.added.length} 条记录，今日核心项目已齐全`
          : '已记入表格，今日核心项目已齐全');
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
    els.tabDiary.classList.toggle('active', tab === 'diary');
    els.tabDaily.setAttribute('aria-selected', String(tab === 'daily'));
    els.tabOverview.setAttribute('aria-selected', String(tab === 'overview'));
    els.tabTrace.setAttribute('aria-selected', String(tab === 'trace'));
    els.tabDiary.setAttribute('aria-selected', String(tab === 'diary'));
    els.panelDaily.classList.toggle('hidden', tab !== 'daily');
    els.panelOverview.classList.toggle('hidden', tab !== 'overview');
    els.panelTrace.classList.toggle('hidden', tab !== 'trace');
    els.panelDiary.classList.toggle('hidden', tab !== 'diary');
  }

  function renderEditPhotosList() {
    els.editPhotosList.innerHTML = (editDraftPhotos || []).map((p, idx) => `
      <div class="mini-photo-item">
        <img src="${escapeHtml(p)}" data-preview-src="${escapeHtml(p)}" alt="留证照片" />
        <button type="button" class="mini-photo-del" data-edit-del-photo="${idx}">×</button>
      </div>
    `).join('');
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
    editDraftPhotos = Array.isArray(rec.photos) ? rec.photos.slice() : [];
    renderEditPhotosList();

    syncEditModalCategoryFields();
    els.editModal.classList.remove('hidden');
  }

  function syncEditModalCategoryFields() {
    const cat = els.editCategory.value;
    const isSleep = cat === 'sleep';
    const isDiet = cat === 'diet';
    const hasPhoto = cat === 'diaper' || cat === 'symptom';
    els.editTimeLabel.textContent = isSleep ? '入睡时间' : '时间';
    els.editEndTimeWrap.classList.toggle('hidden', !isSleep);
    els.editInProgressWrap.classList.toggle('hidden', !isSleep);
    els.editNewFoodWrap.classList.toggle('hidden', !isDiet);
    els.editPhotosWrap.classList.toggle('hidden', !hasPhoto);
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
    els.settingBirthDate.value = s.birthDate || '';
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

  const BATCH_CATS = [
    { id: 'diet', label: '饮食' },
    { id: 'water', label: '喝水' },
    { id: 'sleep', label: '睡觉' },
    { id: 'nightWake', label: '夜醒' },
    { id: 'diaper', label: '拉撒' },
    { id: 'outdoor', label: '户外' },
    { id: 'symptom', label: '症状' },
    { id: 'medicine', label: '吃药' },
    { id: 'other', label: '其他' }
  ];

  const BATCH_DEFAULT_TEXT_PLACEHOLDER = '每行一条或连续输入，例如：\n08:00 喝配方奶 150ml\n10:30 喝水 40ml\n11:00 午睡到 12:30';

  function getBatchPresetMeta(category, mode) {
    const map = {
      milk: {
        shortLabel: '喝奶',
        itemPlaceholder: '内容（如：配方奶、母乳）',
        amountPlaceholder: '奶量（如：150ml）',
        textPlaceholder: '每行一条或语音连着说，默认记「喝奶」：\n08:00 150ml\n11:30 母乳 120ml\n15:00 180ml'
      },
      meal: {
        shortLabel: '吃饭/辅食',
        itemPlaceholder: '内容（如：米饭、鸡蛋羹）',
        amountPlaceholder: '食量（如：半碗、80g）',
        textPlaceholder: '每行一条或语音连着说，默认记「吃饭/辅食」：\n08:30 米粉 半碗\n12:00 番茄炒蛋 1小碗'
      },
      diet: {
        shortLabel: '饮食',
        itemPlaceholder: '内容（如：配方奶/米饭）',
        amountPlaceholder: '量（如：150ml/半碗）',
        textPlaceholder: BATCH_DEFAULT_TEXT_PLACEHOLDER
      },
      water: {
        shortLabel: '喝水',
        itemPlaceholder: '内容（如：温开水、白开水）',
        amountPlaceholder: '水量（如：30ml、50ml）',
        textPlaceholder: '每行一条或语音连着说，默认记「喝水」：\n09:00 30ml\n11:30 50ml\n16:00 温水 40ml'
      },
      sleep: {
        shortLabel: '睡觉',
        itemPlaceholder: '内容（如：午睡、小睡、夜觉）',
        amountPlaceholder: '时长（如：1小时、还在睡）',
        textPlaceholder: '每行一条或语音连着说，默认记「睡觉」：\n09:30 45分钟\n13:30 到 15:00'
      },
      nightWake: {
        shortLabel: '夜醒',
        itemPlaceholder: '内容（如：夜醒哭闹、喝夜奶）',
        amountPlaceholder: '时长/次数（如：15分钟、1次）',
        textPlaceholder: '每行一条或语音连着说，默认记「夜醒」：\n01:30 10分钟\n04:00 喝奶 15分钟'
      },
      diaper: {
        shortLabel: '拉撒',
        itemPlaceholder: '内容（如：大便正常、小便）',
        amountPlaceholder: '次数/分量（如：1次、较多）',
        textPlaceholder: '每行一条或语音连着说，默认记「拉撒」：\n08:30 大便正常 1次\n11:00 小便 较多'
      },
      outdoor: {
        shortLabel: '户外',
        itemPlaceholder: '内容（如：公园散步、晒太阳）',
        amountPlaceholder: '时长（如：30分钟、1小时）',
        textPlaceholder: '每行一条或语音连着说，默认记「户外」：\n09:30 晒太阳 30分钟\n16:00 公园散步 1小时'
      },
      symptom: {
        shortLabel: '体温/症状',
        itemPlaceholder: '内容（如：发烧、咳嗽）',
        amountPlaceholder: '体温/情况（如：38.5℃）',
        textPlaceholder: '每行一条或语音连着说，默认记「体温/症状」：\n08:00 38.5℃\n12:00 咳嗽 37.6℃'
      },
      medicine: {
        shortLabel: '吃药/护理',
        itemPlaceholder: '内容（如：美林、益生菌）',
        amountPlaceholder: '用量（如：5ml、1袋）',
        textPlaceholder: '每行一条或语音连着说，默认记「吃药/护理」：\n08:00 美林 5ml\n14:00 益生菌 1袋'
      }
    };
    if (mode && map[mode]) return map[mode];
    if (category && map[category]) return map[category];
    return {
      shortLabel: '其他',
      itemPlaceholder: '内容（如：洗澡、拍嗝）',
      amountPlaceholder: '数量/备注（如：1次）',
      textPlaceholder: BATCH_DEFAULT_TEXT_PLACEHOLDER
    };
  }

  function makeEmptyBatchRow(timeStr, defaultCategory) {
    const cat = defaultCategory || batchDefaultCategory || 'diet';
    return {
      date: '',
      category: cat,
      time: timeStr || Parser.formatTimeHM(new Date()),
      endTime: '',
      durationMinutes: 0,
      item: '',
      amount: '',
      inProgress: false,
      isNewFood: false
    };
  }

  function renderBatchRows() {
    els.batchRowsWrap.innerHTML = batchRows.map((row, idx) => {
      const meta = getBatchPresetMeta(row.category, row.category === batchDefaultCategory ? batchDefaultMode : '');
      return `
      <div class="batch-row-card" data-batch-idx="${idx}">
        <div class="batch-row-top">
          <strong style="color:#84726A">第${idx + 1}条${row.date && row.date !== els.batchDate.value ? ` (${escapeHtml(row.date.slice(5))})` : ''}</strong>
          <select data-batch-field="category" data-batch-idx="${idx}">
            ${BATCH_CATS.map((c) => `<option value="${c.id}" ${row.category === c.id ? 'selected' : ''}>${c.label}</option>`).join('')}
          </select>
          <input type="time" data-batch-field="time" data-batch-idx="${idx}" value="${escapeHtml(row.time || '')}" />
          ${batchRows.length > 1 ? `<button type="button" class="qa-link-btn muted" style="margin-left:auto;color:#DC2626" data-batch-del="${idx}">删</button>` : ''}
        </div>
        <div class="batch-row-inputs">
          <input type="text" data-batch-field="item" data-batch-idx="${idx}" value="${escapeHtml(row.item)}" placeholder="${escapeHtml(meta.itemPlaceholder)}" />
          <input type="text" data-batch-field="amount" data-batch-idx="${idx}" value="${escapeHtml(row.amount)}" placeholder="${escapeHtml(meta.amountPlaceholder)}" />
        </div>
      </div>
    `;
    }).join('');
  }

  function applyWebBatchTextParse(rawText) {
    const txt = String(rawText || '').trim();
    if (!txt) {
      showToast('请先输入或说出多条记录');
      return 0;
    }
    const parsed = Parser.parseUtterance(txt, {
      now: new Date(),
      defaultDate: els.batchDate.value || selectedDate,
      defaultCategory: batchDefaultMode ? batchDefaultCategory : '',
      defaultItem: batchDefaultMode ? batchDefaultItem : ''
    });
    if (!parsed.records || parsed.records.length === 0) {
      showToast('暂未拆出记录，可直接在下方手动填');
      return 0;
    }
    const newRows = parsed.records.map((r) => ({
      date: r.date || '',
      category: r.category,
      time: r.time || Parser.formatTimeHM(new Date()),
      endTime: r.endTime || '',
      durationMinutes: Number(r.durationMinutes) || 0,
      item: r.item || '',
      amount: r.amount || (r.inProgress ? '还在睡(计时)' : ''),
      inProgress: Boolean(r.inProgress),
      isNewFood: Boolean(r.isNewFood)
    }));
    const kept = batchRows.filter((r) => r.item.trim() || r.amount.trim());
    batchRows = kept.concat(newRows);
    els.batchTextInput.value = '';
    renderBatchRows();
    showToast(`已拆出 ${newRows.length} 条，可核对修改`);
    return newRows.length;
  }

  function openBatchModal(options) {
    const opts = (options && options.category) ? options : {};
    const nowHM = Parser.formatTimeHM(new Date());
    batchDefaultMode = opts.mode || '';
    batchDefaultCategory = opts.category || 'diet';
    batchDefaultItem = opts.defaultItem || '';
    const meta = getBatchPresetMeta(batchDefaultCategory, batchDefaultMode);
    if (els.batchModalTitle) {
      els.batchModalTitle.textContent = batchDefaultMode
        ? `📋 一次记多条 · 默认「${meta.shortLabel}」`
        : '📋 一次记多条';
    }
    els.batchTextInput.placeholder = batchDefaultMode ? meta.textPlaceholder : BATCH_DEFAULT_TEXT_PLACEHOLDER;
    els.batchDate.value = opts.baseDate || selectedDate || Parser.formatDateYMD(new Date());
    els.batchTextInput.value = '';
    batchRows = Array.isArray(opts.initialRows) && opts.initialRows.length
      ? opts.initialRows
      : [makeEmptyBatchRow(nowHM, batchDefaultCategory), makeEmptyBatchRow(nowHM, batchDefaultCategory)];
    renderBatchRows();
    els.batchModal.classList.remove('hidden');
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
      card.addEventListener('click', (e) => {
        if (e.target && e.target.id === 'btnCardQuickMed') {
          e.stopPropagation();
          openQuickAdd('medicine');
          return;
        }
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
      if (e.target.closest('#btnRepeatLastQuick')) {
        const hint = Storage.getLastRepeatableRecord(appState.records);
        if (hint && hint.record) saveQuickRepeatSource(hint.record, false);
        return;
      }
      const btn = e.target.closest('[data-open-quick]');
      if (btn) openQuickAdd(btn.getAttribute('data-open-quick'));
    });

    els.qaModeSwitchBar.addEventListener('click', (e) => {
      const btn = e.target.closest('[data-switch-mode]');
      if (btn) openQuickAdd(btn.getAttribute('data-switch-mode'));
    });

    els.qaRepeatBar.addEventListener('click', (e) => {
      if (e.target.closest('#btnRepeatModeLast')) {
        const rep = findLastRecordForMode(quickAddMode);
        if (rep && rep.record) saveQuickRepeatSource(rep.record, true);
      }
    });

    els.qaDate.addEventListener('change', updateQaNightHint);

    els.qaTime.addEventListener('change', () => {
      updateQaNightHint();
      const cfg = QUICK_CONFIG[quickAddMode];
      if (cfg && cfg.isSleep && quickAddDraft.amount && quickAddDraft.amount !== '还在睡(计时)') {
        const mins = parseChineseDurationLabel(normalizeQuickAmountValue(cfg, quickAddDraft.amount));
        if (mins > 0) {
          quickAddDraft.wakeTime = addMinutesToHM(els.qaTime.value, mins);
          renderQuickAddBody();
        }
      }
    });

    els.qaDynamicBody.addEventListener('click', (e) => {
      const previewImg = e.target.closest('[data-preview-src]');
      if (previewImg) {
        openPhotoPreview(previewImg.getAttribute('data-preview-src'));
        return;
      }
      const delPhotoBtn = e.target.closest('[data-qa-del-photo]');
      if (delPhotoBtn) {
        const idx = Number(delPhotoBtn.getAttribute('data-qa-del-photo'));
        quickAddDraft.photos = (quickAddDraft.photos || []).filter((_, i) => i !== idx);
        renderQuickAddBody();
        return;
      }
      const delOpt = e.target.closest('[data-qa-del-opt]');
      if (delOpt) {
        e.stopPropagation();
        const field = delOpt.getAttribute('data-qa-del-opt');
        const val = delOpt.getAttribute('data-qa-del-val');
        Storage.removeQuickOption(quickAddMode, field, val);
        renderQuickAddBody();
        showToast('已移除常用项');
        return;
      }
      if (e.target.id === 'btnToggleQaManage') {
        quickAddDraft.manageMode = !quickAddDraft.manageMode;
        quickAddDraft.addingField = '';
        renderQuickAddBody();
        return;
      }
      if (e.target.id === 'btnResetQaOptions') {
        Storage.resetQuickOptions(quickAddMode);
        renderQuickAddBody();
        showToast('已恢复默认选项');
        return;
      }
      const addOptBtn = e.target.closest('[data-qa-add-opt]');
      if (addOptBtn) {
        quickAddDraft.addingField = addOptBtn.getAttribute('data-qa-add-opt');
        quickAddDraft.newOptionText = '';
        renderQuickAddBody();
        const ipt = document.getElementById('qaNewOptInput');
        if (ipt) ipt.focus();
        return;
      }
      if (e.target.id === 'btnCancelQaNewOpt') {
        quickAddDraft.addingField = '';
        quickAddDraft.newOptionText = '';
        renderQuickAddBody();
        return;
      }
      if (e.target.id === 'btnConfirmQaNewOpt') {
        const cfg = QUICK_CONFIG[quickAddMode];
        const field = quickAddDraft.addingField;
        let val = String(quickAddDraft.newOptionText || '').trim();
        if (!val) {
          showToast('请先输入内容');
          return;
        }
        if (field === 'amounts') val = normalizeQuickAmountValue(cfg, val);
        Storage.addQuickOption(quickAddMode, field, val);
        if (cfg.isSymptom) {
          if (!quickAddDraft.selectedSymptoms.includes(val)) quickAddDraft.selectedSymptoms.push(val);
        } else if (field === 'items') {
          if (cfg.multiSelectItem) {
            const curr = String(quickAddDraft.item || '').split(/[、，,]+/).map((s) => s.trim()).filter(Boolean);
            if (!curr.includes(val)) curr.push(val);
            quickAddDraft.item = curr.join('、');
          } else {
            quickAddDraft.item = val;
          }
        } else if (field === 'amounts') {
          quickAddDraft.amount = val;
          quickAddDraft.customAmount = val === '还在睡(计时)' ? '' : val;
          if (cfg.isSleep && val !== '还在睡(计时)') {
            const mins = parseChineseDurationLabel(val);
            if (mins > 0) quickAddDraft.wakeTime = addMinutesToHM(els.qaTime.value, mins);
          }
        }
        quickAddDraft.addingField = '';
        quickAddDraft.newOptionText = '';
        renderQuickAddBody();
        showToast('已加入常用选项');
        return;
      }
      if (e.target.id === 'btnSaveCustomAmtPreset') {
        const cfg = QUICK_CONFIG[quickAddMode];
        const norm = normalizeQuickAmountValue(cfg, quickAddDraft.customAmount || '');
        if (!norm || norm === '还在睡(计时)') return;
        Storage.addQuickOption(quickAddMode, 'amounts', norm);
        quickAddDraft.amount = norm;
        quickAddDraft.customAmount = norm;
        renderQuickAddBody();
        showToast('已存为常用');
        return;
      }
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
        const amt = amtBtn.getAttribute('data-qa-amount');
        const cfg = QUICK_CONFIG[quickAddMode];
        quickAddDraft.amount = amt;
        quickAddDraft.customAmount = amt === '还在睡(计时)' ? '' : amt;
        if (cfg && cfg.isSleep) {
          if (amt === '还在睡(计时)') quickAddDraft.wakeTime = '';
          else {
            const mins = parseChineseDurationLabel(amt);
            quickAddDraft.wakeTime = mins > 0 ? addMinutesToHM(els.qaTime.value, mins) : '';
          }
        }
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
      } else if (e.target.id === 'qaNewOptInput') {
        quickAddDraft.newOptionText = e.target.value;
      } else if (e.target.id === 'qaCustomAmountInput') {
        const raw = e.target.value;
        const cfg = QUICK_CONFIG[quickAddMode];
        const norm = normalizeQuickAmountValue(cfg, raw);
        quickAddDraft.customAmount = raw;
        quickAddDraft.amount = norm || raw;
        if (cfg && cfg.isSleep) {
          const mins = parseChineseDurationLabel(norm);
          quickAddDraft.wakeTime = mins > 0 ? addMinutesToHM(els.qaTime.value, mins) : '';
          const wakeEl = document.getElementById('qaWakeTimeInput');
          if (wakeEl) wakeEl.value = quickAddDraft.wakeTime;
        }
        const saveBtn = document.getElementById('btnSaveCustomAmtPreset');
        const lists = Storage.getQuickOptionLists(quickAddMode, (cfg && cfg.items) || [], (cfg && cfg.amounts) || []);
        const canSave = Boolean(norm && norm !== '还在睡(计时)' && !lists.amounts.includes(norm));
        if (saveBtn) saveBtn.classList.toggle('hidden', !canSave);
      }
    });

    els.qaDynamicBody.addEventListener('change', async (e) => {
      if (e.target.id === 'qaWakeTimeInput') {
        const wakeHM = e.target.value;
        const mins = computeSleepMinutesFromInputs(els.qaTime.value, wakeHM);
        const label = mins > 0 ? Parser.formatDurationText(mins) : '';
        quickAddDraft.wakeTime = wakeHM;
        quickAddDraft.amount = label;
        quickAddDraft.customAmount = label;
        renderQuickAddBody();
      } else if (e.target.id === 'qaPhotoInput') {
        const files = Array.from(e.target.files || []).slice(0, 2 - (quickAddDraft.photos || []).length);
        for (const f of files) {
          const dataUrl = await resizeImageFileToDataUrl(f);
          if (dataUrl) quickAddDraft.photos.push(dataUrl);
        }
        renderQuickAddBody();
      }
    });

    els.btnConfirmQuickAdd.addEventListener('click', () => submitQuickAdd(false));
    els.btnQuickAddContinue.addEventListener('click', () => submitQuickAdd(true));
    els.btnQuickToBatch.addEventListener('click', () => {
      const cfg = QUICK_CONFIG[quickAddMode];
      const baseDate = els.qaDate.value || selectedDate || Parser.formatDateYMD(new Date());
      const targetCat = cfg ? cfg.category : 'diet';
      const rows = [];
      if (cfg) {
        const rec = buildQuickAddRecordFromDraft(cfg);
        rows.push({
          date: rec.date || '',
          category: rec.category,
          time: rec.time || Parser.formatTimeHM(new Date()),
          endTime: rec.endTime || '',
          durationMinutes: Number(rec.durationMinutes) || 0,
          item: rec.item || '',
          amount: rec.amount || (rec.inProgress ? '还在睡(计时)' : ''),
          inProgress: Boolean(rec.inProgress),
          isNewFood: Boolean(rec.isNewFood)
        });
      }
      rows.push(makeEmptyBatchRow(Parser.formatTimeHM(new Date()), targetCat));
      els.quickAddModal.classList.add('hidden');
      openBatchModal({
        mode: quickAddMode || '',
        category: targetCat,
        defaultItem: cfg ? (cfg.defaultItem || '') : '',
        baseDate,
        initialRows: rows
      });
    });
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
    els.tabDiary.addEventListener('click', () => switchTab('diary'));

    els.traceTimeline.addEventListener('click', (e) => {
      const img = e.target.closest('[data-preview-src]');
      if (img) openPhotoPreview(img.getAttribute('data-preview-src'));
    });

    els.diaryDateInput.addEventListener('change', (e) => {
      diaryDraft.date = e.target.value || selectedDate;
      renderDiaryPanel();
    });
    els.diaryMoodRow.addEventListener('click', (e) => {
      const btn = e.target.closest('[data-diary-mood]');
      if (btn) {
        diaryDraft.mood = btn.getAttribute('data-diary-mood');
        renderDiaryPanel();
      }
    });
    els.diaryTitleInput.addEventListener('input', (e) => { diaryDraft.title = e.target.value; });
    els.diaryContentInput.addEventListener('input', (e) => { diaryDraft.content = e.target.value; });
    els.diaryPhotoInput.addEventListener('change', async (e) => {
      const files = Array.from(e.target.files || []).slice(0, 6 - (diaryDraft.photos || []).length);
      for (const f of files) {
        const dataUrl = await resizeImageFileToDataUrl(f);
        if (dataUrl) diaryDraft.photos.push(dataUrl);
      }
      e.target.value = '';
      renderDiaryPanel();
    });
    els.diaryFormPhotos.addEventListener('click', (e) => {
      const delBtn = e.target.closest('[data-diary-del-photo]');
      if (delBtn) {
        const idx = Number(delBtn.getAttribute('data-diary-del-photo'));
        diaryDraft.photos = (diaryDraft.photos || []).filter((_, i) => i !== idx);
        renderDiaryPanel();
        return;
      }
      const img = e.target.closest('[data-preview-src]');
      if (img) openPhotoPreview(img.getAttribute('data-preview-src'));
    });
    els.btnCancelDiaryEdit.addEventListener('click', () => {
      diaryDraft = { editingId: '', date: selectedDate, mood: '开心', title: '', content: '', photos: [] };
      els.diaryTitleInput.value = '';
      els.diaryContentInput.value = '';
      renderDiaryPanel();
    });
    els.btnSaveDiary.addEventListener('click', () => {
      const content = String(els.diaryContentInput.value || '').trim();
      const title = String(els.diaryTitleInput.value || '').trim();
      if (!content && !title && (!diaryDraft.photos || diaryDraft.photos.length === 0)) {
        showToast('请先写点日记内容或选张照片');
        return;
      }
      const d = els.diaryDateInput.value || selectedDate;
      const sum = Storage.summarizeDay(appState.records, d, appState.settings.requiredCategories);
      Storage.saveDiary({
        id: diaryDraft.editingId || undefined,
        date: d,
        mood: diaryDraft.mood || '开心',
        title,
        content,
        photos: diaryDraft.photos || [],
        snapshotSummary: els.diaryAttachSnap.checked ? sum.compactLine : ''
      });
      diaryDraft = { editingId: '', date: d, mood: '开心', title: '', content: '', photos: [] };
      els.diaryTitleInput.value = '';
      els.diaryContentInput.value = '';
      renderAll();
      showToast('日记已保存到本机');
    });
    els.diarySearchInput.addEventListener('input', renderDiaryPanel);
    els.diaryTimelineList.addEventListener('click', (e) => {
      const img = e.target.closest('[data-preview-src]');
      if (img) {
        openPhotoPreview(img.getAttribute('data-preview-src'));
        return;
      }
      const editBtn = e.target.closest('[data-diary-edit]');
      if (editBtn) {
        const d = (appState.diaries || []).find((x) => x.id === editBtn.getAttribute('data-diary-edit'));
        if (!d) return;
        diaryDraft = {
          editingId: d.id,
          date: d.date,
          mood: d.mood || '开心',
          title: d.title || '',
          content: d.content || '',
          photos: Array.isArray(d.photos) ? d.photos.slice() : []
        };
        els.diaryTitleInput.value = diaryDraft.title;
        els.diaryContentInput.value = diaryDraft.content;
        renderDiaryPanel();
        return;
      }
      const copyBtn = e.target.closest('[data-diary-copy]');
      if (copyBtn) {
        const d = (appState.diaries || []).find((x) => x.id === copyBtn.getAttribute('data-diary-copy'));
        if (!d) return;
        const name = (appState.settings && appState.settings.babyName) || '宝宝';
        const txt = [`【${name}日记 · ${d.date} · ${d.mood}】`, d.title, d.content, d.snapshotSummary ? `今日概况：${d.snapshotSummary}` : ''].filter(Boolean).join('\n');
        copyPlainText(txt, '已复制日记内容');
        return;
      }
      const delBtn = e.target.closest('[data-diary-del]');
      if (delBtn) {
        if (!window.confirm('确定删除这篇宝宝日记吗？')) return;
        const id = delBtn.getAttribute('data-diary-del');
        Storage.deleteDiary(id);
        if (diaryDraft.editingId === id) {
          diaryDraft = { editingId: '', date: selectedDate, mood: '开心', title: '', content: '', photos: [] };
          els.diaryTitleInput.value = '';
          els.diaryContentInput.value = '';
        }
        renderAll();
        showToast('已删除日记');
      }
    });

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
    els.btnOpenBatch.addEventListener('click', () => openBatchModal());
    els.btnCloseBatch.addEventListener('click', () => els.batchModal.classList.add('hidden'));
    els.batchModal.addEventListener('click', (e) => {
      if (e.target === els.batchModal) els.batchModal.classList.add('hidden');
    });
    els.btnParseBatchText.addEventListener('click', () => applyWebBatchTextParse(els.batchTextInput.value));
    els.btnAddBatchRow.addEventListener('click', () => {
      batchRows.push(makeEmptyBatchRow(Parser.formatTimeHM(new Date()), batchDefaultCategory));
      renderBatchRows();
    });
    els.batchRowsWrap.addEventListener('click', (e) => {
      const del = e.target.closest('[data-batch-del]');
      if (del) {
        const idx = Number(del.getAttribute('data-batch-del'));
        batchRows = batchRows.filter((_, i) => i !== idx);
        if (batchRows.length === 0) batchRows = [makeEmptyBatchRow('', batchDefaultCategory)];
        renderBatchRows();
      }
    });
    els.batchRowsWrap.addEventListener('input', (e) => {
      const field = e.target.getAttribute('data-batch-field');
      const idx = Number(e.target.getAttribute('data-batch-idx'));
      if (field && batchRows[idx]) batchRows[idx][field] = e.target.value;
    });
    els.batchRowsWrap.addEventListener('change', (e) => {
      const field = e.target.getAttribute('data-batch-field');
      const idx = Number(e.target.getAttribute('data-batch-idx'));
      if (field && batchRows[idx]) {
        batchRows[idx][field] = e.target.value;
        if (field === 'category') renderBatchRows();
      }
    });
    els.btnConfirmBatchSave.addEventListener('click', () => {
      if (els.batchTextInput.value.trim()) {
        applyWebBatchTextParse(els.batchTextInput.value);
      }
      const baseDate = els.batchDate.value || selectedDate || Parser.formatDateYMD(new Date());
      const toAdd = [];
      batchRows.forEach((row) => {
        const item = String(row.item || '').trim();
        let amount = String(row.amount || '').trim();
        if (!item && !amount) return;
        const cat = row.category || 'diet';
        const time = row.time || Parser.formatTimeHM(new Date());
        const rec = {
          date: row.date || baseDate,
          time,
          category: cat,
          item: item || (cat === 'water' ? '温开水' : (cat === 'sleep' ? '小睡' : '记录')),
          amount,
          durationMinutes: Number(row.durationMinutes) || 0,
          endTime: row.endTime || '',
          inProgress: Boolean(row.inProgress) || amount === '还在睡(计时)',
          isNewFood: Boolean(row.isNewFood),
          note: ''
        };
        if (cat === 'sleep') {
          if (rec.inProgress) {
            rec.amount = '';
          } else {
            if (!rec.durationMinutes && amount) rec.durationMinutes = parseChineseDurationLabel(amount);
            if (rec.durationMinutes > 0 && !rec.endTime && time) {
              rec.endTime = addMinutesToHM(time, rec.durationMinutes);
            }
            if (/^\d+$/.test(amount)) rec.amount = Parser.formatDurationText(Number(amount));
          }
        } else if (cat === 'outdoor' || cat === 'nightWake') {
          if (!rec.durationMinutes && amount) rec.durationMinutes = parseChineseDurationLabel(amount);
          if (/^\d+$/.test(amount)) rec.amount = Parser.formatDurationText(Number(amount));
        } else if ((cat === 'water' || (cat === 'diet' && /(奶|乳)/.test(rec.item))) && /^\d+(?:\.\d+)?$/.test(amount)) {
          rec.amount = `${amount}ml`;
        } else if (cat === 'symptom' && amount) {
          rec.temperature = Parser.parseTemperature(amount);
        }
        toAdd.push(rec);
      });
      if (toAdd.length === 0) {
        showToast('请先填写至少一条记录');
        return;
      }
      const res = Storage.addRecords(toAdd);
      const firstInc = res.added.find((r) => r.missingFields && r.missingFields.length > 0);
      activeSupplementRecordId = firstInc ? firstInc.id : null;
      selectedDate = Storage.getRecordEffectiveDay(toAdd[0]) || toAdd[0].date || baseDate;
      els.batchModal.classList.add('hidden');
      renderAll();
      scheduleCloudSync();
      showToast(`已一次记入 ${toAdd.length} 条记录`);
    });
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

      const editedDate = els.editDate.value || selectedDate;
      Storage.updateRecord(id, {
        date: editedDate,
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
        photos: (category === 'diaper' || category === 'symptom') ? editDraftPhotos : [],
        note: els.editNote.value.trim()
      });

      const effDay = Storage.getRecordEffectiveDay({ date: editedDate, category, time }) || editedDate;
      selectedDate = effDay;
      els.editModal.classList.add('hidden');
      renderAll();
      scheduleCloudSync();
      showToast(effDay !== editedDate ? `已更新（归入 ${effDay.slice(5)} 夜间）` : '记录已更新');
    });

    els.editPhotoInput.addEventListener('change', async (e) => {
      const files = Array.from(e.target.files || []).slice(0, 2 - editDraftPhotos.length);
      for (const f of files) {
        const dataUrl = await resizeImageFileToDataUrl(f);
        if (dataUrl) editDraftPhotos.push(dataUrl);
      }
      e.target.value = '';
      renderEditPhotosList();
    });

    els.editPhotosList.addEventListener('click', (e) => {
      const del = e.target.closest('[data-edit-del-photo]');
      if (del) {
        const idx = Number(del.getAttribute('data-edit-del-photo'));
        editDraftPhotos = editDraftPhotos.filter((_, i) => i !== idx);
        renderEditPhotosList();
        return;
      }
      const img = e.target.closest('[data-preview-src]');
      if (img) openPhotoPreview(img.getAttribute('data-preview-src'));
    });

    els.btnDuplicateRecord.addEventListener('click', () => {
      const category = els.editCategory.value;
      const now = new Date();
      const date = Parser.formatDateYMD(now);
      const time = Parser.formatTimeHM(now);
      const amount = els.editAmount.value.trim();
      const durationMinutes = category === 'sleep' ? parseChineseDurationLabel(amount) : 0;
      const rec = {
        date,
        time,
        category,
        item: els.editItem.value.trim(),
        amount,
        durationMinutes,
        temperature: category === 'symptom' ? Parser.parseTemperature(amount) : null,
        isNewFood: false,
        note: ''
      };
      if (category === 'sleep' && durationMinutes > 0) {
        rec.endTime = addMinutesToHM(time, durationMinutes);
      }
      Storage.addRecords([rec]);
      selectedDate = Storage.getRecordEffectiveDay(rec) || date;
      els.editModal.classList.add('hidden');
      renderAll();
      scheduleCloudSync();
      showToast(selectedDate !== date ? `已归入 ${selectedDate.slice(5)} 夜间` : `已照此再记 (${time})`);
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
        birthDate: els.settingBirthDate.value || '',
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
        if (!sessionStorage.getItem('sw_reloaded_v15')) {
          sessionStorage.setItem('sw_reloaded_v15', '1');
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
