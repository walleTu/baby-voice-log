const assert = require('assert');
const Parser = require('../utils/parser.js');
const Storage = require('../utils/storage.js');
const Cloud = require('../utils/cloud.js');
const Voice = require('../utils/voice.js');

function createMockStorage() {
  const store = {};
  return {
    getItem: (k) => (Object.prototype.hasOwnProperty.call(store, k) ? store[k] : null),
    setItem: (k, v) => { store[k] = String(v); },
    removeItem: (k) => { delete store[k]; }
  };
}

const NOW = new Date('2026-12-23T18:00:00');
let passed = 0;

function test(name, fn) {
  fn();
  passed += 1;
  console.log(`PASS: ${name}`);
}

test('小程序解析引擎：多事件、具体菜品、夜醒、体温、吃药', () => {
  const r1 = Parser.parseUtterance('中午十二点吃了半碗番茄炒蛋和油麦菜，下午两点睡到三点半', { now: NOW });
  assert.strictEqual(r1.records.length, 2);
  assert.strictEqual(r1.records[0].item, '番茄炒蛋、油麦菜');
  assert.strictEqual(r1.records[0].amount, '半碗');
  assert.strictEqual(r1.records[1].durationMinutes, 90);

  const r2 = Parser.parseUtterance('凌晨两点半夜醒哭闹20分钟，早上九点发烧38度5喂了5毫升美林', { now: NOW });
  assert.strictEqual(r2.records.length, 3);
  assert.strictEqual(r2.records[0].category, 'nightWake');
  assert.strictEqual(r2.records[1].category, 'symptom');
  assert.strictEqual(r2.records[1].temperature, 38.5);
  assert.strictEqual(r2.records[2].category, 'medicine');
  assert.strictEqual(r2.records[2].item, '美林');
  assert.strictEqual(r2.records[2].amount, '5ml');
});

test('宝宝日记增删改查与微信口令(方式A)双端合表', () => {
  const momStore = createMockStorage();
  const dadStore = createMockStorage();

  const momRec = Parser.parseUtterance('早上八点喝了150毫升奶粉', { now: NOW }).records[0];
  Storage.addRecords([Object.assign({}, momRec, { id: 'm_rec1' })], momStore);
  Storage.saveDiary({
    id: 'm_diary1',
    date: '2026-12-23',
    mood: '开心',
    title: '第一次自己拍手',
    content: '今天听儿歌的时候突然跟着节奏拍手啦，笑得特别开心！',
    snapshotSummary: '饮食1次(奶150ml)'
  }, momStore);

  const dadRec = Parser.parseUtterance('下午两点喝水50毫升', { now: NOW }).records[0];
  Storage.addRecords([Object.assign({}, dadRec, { id: 'd_rec1' })], dadStore);
  Storage.saveDiary({
    id: 'd_diary1',
    date: '2026-12-23',
    mood: '乖巧',
    title: '傍晚出门玩很乖',
    content: '带下楼散步半小时，看着小狗一直笑。',
    snapshotSummary: '喝水50ml'
  }, dadStore);

  const momCode = Storage.exportSyncCode(momStore);
  assert.ok(momCode.startsWith('BABY_SYNC_V2:'));

  const res = Storage.importMergeSyncCode(momCode, dadStore);
  assert.strictEqual(res.addedCount, 1);
  assert.strictEqual(res.diaryAdded, 1);
  const dadState = Storage.loadState(dadStore);
  assert.strictEqual(dadState.records.length, 2);
  assert.strictEqual(dadState.diaries.length, 2);

  // 重复合并不会重复添加
  const dup = Storage.importMergeSyncCode(momCode, dadStore);
  assert.strictEqual(dup.addedCount, 0);
  assert.strictEqual(dup.diaryAdded, 0);

  // 备份文件导出、无损合并与近7天短口令验证
  const backupJson = Storage.exportBackupJSON(momStore);
  const thirdStore = createMockStorage();
  const fileMergeRes = Storage.importMergeBackupJSON(backupJson, thirdStore);
  assert.strictEqual(fileMergeRes.addedCount, 1);
  assert.strictEqual(fileMergeRes.diaryAdded, 1);

  const shortCode = Storage.exportSyncCode(dadStore, 7);
  assert.ok(shortCode.startsWith('BABY_SYNC_V2:'));
});

async function runCloudTests() {
  // 模拟 wx.cloud.database()
  const dbStore = {
    [Cloud.RECORD_COLLECTION]: {},
    [Cloud.DIARY_COLLECTION]: {}
  };

  function makeCollection(colName) {
    const colData = dbStore[colName];
    return {
      where: (query) => ({
        skip: (s) => ({
          limit: (l) => ({
            get: async () => ({
              data: Object.values(colData)
                .filter((doc) => !query.familyCode || doc.familyCode === query.familyCode)
                .slice(s, s + l)
            })
          })
        })
      }),
      limit: (l) => ({
        get: async () => ({ data: Object.values(colData).slice(0, l) })
      }),
      doc: (id) => ({
        get: async () => {
          if (!colData[id]) throw new Error('not found');
          return { data: colData[id] };
        },
        update: async ({ data }) => {
          colData[id] = Object.assign({}, colData[id], data);
        }
      }),
      add: async ({ data }) => {
        colData[data._id] = data;
      }
    };
  }

  const cloudFiles = {};
  let fileSeq = 0;
  const mockWx = {
    getFileSystemManager: () => ({
      saveFileSync: (tmp) => `saved://${String(tmp).replace(/^.*:\/\//, '')}`
    }),
    cloud: {
      database: () => ({
        collection: (name) => makeCollection(name)
      }),
      uploadFile: async ({ cloudPath, filePath }) => {
        fileSeq += 1;
        const fid = `cloud://demo-env/${cloudPath}_${fileSeq}`;
        cloudFiles[fid] = filePath;
        return { fileID: fid };
      },
      downloadFile: async ({ fileID }) => {
        return { tempFilePath: `tmp://dl_${fileID.split('/').pop()}` };
      }
    }
  };

  const cfg = { enabled: true, envId: 'demo-env', familyCode: 'BABY-999' };
  const conn = await Cloud.testCloudConnection(cfg, mockWx);
  assert.strictEqual(conn.ok, true);

  const momStore = createMockStorage();
  const dadStore = createMockStorage();
  Storage.addRecords([Object.assign({}, Parser.parseUtterance('早上8点喝奶150ml', { now: NOW }).records[0], { id: 'c_m1' })], momStore);
  Storage.addRecords([{ id: 'c_m2', date: '2026-12-23', time: '09:30', category: 'diaper', item: '大便(偏稀)', amount: '1次', photos: ['wxfile://mom_poop.jpg'] }], momStore);
  Storage.saveDiary({ id: 'cd_m1', date: '2026-12-23', mood: '开心', title: '早起开心', content: '笑嘻嘻', photos: ['wxfile://mom_diary.jpg'] }, momStore);
  Storage.addRecords([Object.assign({}, Parser.parseUtterance('下午3点吃半碗米饭', { now: NOW }).records[0], { id: 'c_d1' })], dadStore);

  const s1 = await Cloud.syncAllWithCloud(cfg, momStore, mockWx);
  assert.strictEqual(s1.ok, true);
  assert.strictEqual(s1.pushedCount, 3);
  assert.strictEqual(s1.photosUploaded, 2);

  const s2 = await Cloud.syncAllWithCloud(cfg, dadStore, mockWx);
  assert.strictEqual(s2.ok, true);
  assert.strictEqual(s2.addedCount, 2);
  assert.strictEqual(s2.diaryAdded, 1);
  assert.strictEqual(s2.photosCached, 2);

  const dadState = Storage.loadState(dadStore);
  assert.strictEqual(dadState.records.length, 3);
  assert.strictEqual(dadState.diaries.length, 1);
  // 爸爸端照片已自动缓存为本地文件，即使停用云端也能保留全部照片与数据
  assert.ok(dadState.diaries[0].photos[0].startsWith('saved://'));
  const dadPoop = dadState.records.find((r) => r.id === 'c_m2');
  assert.ok(dadPoop.photos[0].startsWith('saved://'));

  // 停用云端后本地数据与缓存照片完好无损
  Storage.updateSettings({ cloudSync: { enabled: false, envId: 'demo-env', familyCode: 'BABY-999' } }, dadStore);
  const afterDisable = Storage.loadState(dadStore);
  assert.strictEqual(afterDisable.settings.cloudSync.enabled, false);
  assert.strictEqual(afterDisable.records.length, 3);
  assert.ok(afterDisable.diaries[0].photos[0].startsWith('saved://'));

  const s3 = await Cloud.syncAllWithCloud(cfg, momStore, mockWx);
  assert.strictEqual(s3.ok, true);
  assert.strictEqual(s3.addedCount, 1);
  assert.strictEqual(Storage.loadState(momStore).records.length, 3);

  passed += 1;
  console.log('PASS: 小程序微信云开发(方式B)双向实时同步日常记录与宝宝日记');

  // Voice tests (mocked WechatSI + wx)
  {
    let startCalls = 0;
    let stopCalls = 0;
    const mgr = {
      start() { startCalls += 1; mgr.onStart && mgr.onStart(); },
      stop() { stopCalls += 1; mgr.onStop && mgr.onStop({ result: '今天中午吃了西红柿炒蛋半碗' }); }
    };
    const results = [];
    const statuses = [];
    const errors = [];
    const session = Voice.createVoiceSession(
      {
        onStatusChange: (s) => statuses.push(s),
        onResult: (txt) => results.push(txt),
        onError: (e) => errors.push(e)
      },
      {
        loadPlugin: () => ({ getRecordRecognitionManager: () => mgr }),
        wx: {
          getSetting: ({ success }) => success({ authSetting: { 'scope.record': true } })
        }
      }
    );
    session.holdStart();
    assert.strictEqual(startCalls, 1);
    mgr.onRecognize({ result: '今天中午吃了' });
    assert.strictEqual(statuses[statuses.length - 1].liveText, '今天中午吃了');
    session.holdEnd();
    assert.strictEqual(stopCalls, 1);
    assert.strictEqual(results[0], '今天中午吃了西红柿炒蛋半碗');
    assert.strictEqual(errors.length, 0);
  }

  {
    let modalShown = false;
    let startCalls = 0;
    const session = Voice.createVoiceSession(
      {},
      {
        loadPlugin: () => ({ getRecordRecognitionManager: () => ({ start: () => { startCalls += 1; }, stop: () => {} }) }),
        wx: {
          getSetting: ({ success }) => success({ authSetting: { 'scope.record': false } }),
          showModal: () => { modalShown = true; }
        }
      }
    );
    session.holdStart();
    assert.strictEqual(modalShown, true);
    assert.strictEqual(startCalls, 0);
  }

  {
    let startCalls = 0;
    let toastMsg = '';
    let authSuccessCb = null;
    const session = Voice.createVoiceSession(
      {},
      {
        loadPlugin: () => ({ getRecordRecognitionManager: () => ({ start: () => { startCalls += 1; }, stop: () => {} }) }),
        wx: {
          getSetting: ({ success }) => success({ authSetting: {} }),
          authorize: ({ success }) => { authSuccessCb = success; },
          showToast: ({ title }) => { toastMsg = title; }
        }
      }
    );
    session.holdStart();
    session.holdCancel(); // 模拟首次弹授权框时触发 touchcancel
    authSuccessCb();
    assert.strictEqual(startCalls, 0);
    assert.ok(toastMsg.includes('请再按住说话'));
  }

  {
    const results = [];
    const mgr = {
      start() { mgr.onStart && mgr.onStart(); },
      stop() { mgr.onStop && mgr.onStop({ result: '误触取消内容' }); }
    };
    const session = Voice.createVoiceSession(
      { onResult: (t) => results.push(t) },
      {
        loadPlugin: () => ({ getRecordRecognitionManager: () => mgr }),
        wx: { getSetting: ({ success }) => success({ authSetting: { 'scope.record': true } }) }
      }
    );
    session.holdStart();
    session.holdCancel();
    assert.strictEqual(results.length, 0);
  }

  passed += 1;
  console.log('PASS: 微信同声传译按住说话封装(权限引导、松开识别、首次弹窗取消保护)');

  // Custom quick options tests
  {
    const optStore = createMockStorage();
    Storage.addQuickOption('sleep', 'items', '抱睡', optStore);
    Storage.addQuickOption('sleep', 'amounts', '45分钟', optStore);
    Storage.removeQuickOption('sleep', 'items', '夜觉', optStore);
    Storage.removeQuickOption('sleep', 'amounts', '还在睡(计时)', optStore); // 受保护不可删

    const sleepLists = Storage.getQuickOptionLists(
      'sleep',
      ['午睡', '小睡', '夜觉'],
      ['还在睡(计时)', '30分钟', '1小时'],
      optStore
    );
    assert.ok(sleepLists.items.includes('抱睡'));
    assert.ok(!sleepLists.items.includes('夜觉'));
    assert.ok(sleepLists.amounts.includes('还在睡(计时)'));
    assert.ok(sleepLists.amounts.includes('45分钟'));
    assert.strictEqual(sleepLists.hasCustom, true);

    Storage.addQuickOption('milk', 'items', '爱他美', optStore);
    Storage.addQuickOption('milk', 'amounts', '135ml', optStore);
    const milkLists = Storage.getQuickOptionLists('milk', ['配方奶', '母乳'], ['120ml', '150ml'], optStore);
    assert.deepStrictEqual(milkLists.items, ['配方奶', '母乳', '爱他美']);
    assert.deepStrictEqual(milkLists.amounts, ['120ml', '150ml', '135ml']);

    Storage.resetQuickOptions('sleep', optStore);
    const resetLists = Storage.getQuickOptionLists(
      'sleep',
      ['午睡', '小睡', '夜觉'],
      ['还在睡(计时)', '30分钟', '1小时'],
      optStore
    );
    assert.deepStrictEqual(resetLists.items, ['午睡', '小睡', '夜觉']);
    assert.strictEqual(resetLists.hasCustom, false);
  }

  passed += 1;
  console.log('PASS: 快捷添加全分类自定义常用选项与自定义时长/用量存储');

  // Handover timers, repeatable record, temp series & record photos tests
  {
    const handStore = createMockStorage();
    Storage.addRecords([
      { date: '2026-12-23', time: '08:00', category: 'diet', item: '配方奶', amount: '150ml' },
      { date: '2026-12-23', time: '10:00', endTime: '11:30', durationMinutes: 90, category: 'sleep', item: '小睡', amount: '1小时30分钟' },
      { date: '2026-12-23', time: '12:00', category: 'diaper', item: '大便(偏稀)', amount: '1次', photos: ['wxfile://poop1.jpg'] },
      { date: '2026-12-23', time: '09:00', category: 'symptom', item: '发烧', amount: '38.6℃', temperature: 38.6, photos: ['wxfile://rash1.jpg'] },
      { date: '2026-12-23', time: '13:00', category: 'symptom', item: '复测体温', amount: '37.5℃', temperature: 37.5 }
    ], handStore);

    const savedRecs = Storage.loadState(handStore).records;
    const timers = Storage.buildHandoverTimers(savedRecs, new Date('2026-12-23T14:00:00'));
    assert.ok(timers.some((t) => t.key === 'milk' && t.label.includes('6小时')));
    assert.ok(timers.some((t) => t.key === 'awake' && t.label.includes('2小时30分')));
    assert.ok(timers.some((t) => t.key === 'poop' && t.label.includes('2小时')));

    const repeat = Storage.getLastRepeatableRecord(savedRecs);
    assert.ok(repeat && repeat.record.category === 'diaper');

    Storage.addRecords([
      { date: '2026-12-23', time: '13:30', category: 'medicine', item: '美林', amount: '5ml' }
    ], handStore);
    const medRepeat = Storage.getLastRepeatableRecord(Storage.loadState(handStore).records);
    assert.ok(medRepeat && medRepeat.record.category === 'medicine' && medRepeat.shortLabel.includes('美林'));

    const poopRec = savedRecs.find((r) => r.category === 'diaper');
    assert.deepStrictEqual(poopRec.photos, ['wxfile://poop1.jpg']);

    const trace = Storage.buildSymptomTrace(savedRecs, '2026-12-23');
    assert.strictEqual(trace.tempSeries.length, 2);
    assert.strictEqual(trace.tempSeries[0].tempStr, '38.6℃');
    assert.strictEqual(trace.tempSeries[1].tempStr, '37.5℃');
    assert.ok(trace.tempTrendText.includes('降 1.1℃'));
  }

  passed += 1;
  console.log('PASS: 交接倒计时、一键同上、异常照片留存与48小时体温走势');

  // 一次输入多条 & 连续无停顿语音拆解验证
  {
    const rVoice = Parser.parseUtterance('早上8点喝奶150ml 10点喝水50ml 12点吃米饭半碗', { now: NOW });
    assert.strictEqual(rVoice.records.length, 3);
    assert.strictEqual(rVoice.records[1].category, 'water');
    assert.strictEqual(rVoice.records[2].item, '米饭');

    const rChain = Parser.parseUtterance('早上9点发烧38度5喂美林5ml下午2点大便一次', { now: NOW });
    assert.strictEqual(rChain.records.length, 3);
    assert.strictEqual(rChain.records[0].temperature, 38.5);
    assert.strictEqual(rChain.records[1].category, 'medicine');
    assert.strictEqual(rChain.records[2].category, 'diaper');

    const rLines = Parser.parseUtterance(
      '昨天晚上8点喝奶150ml\n今天10:30 温开水 40ml\n11:00 午睡到 12:30\n12:00 番茄炒蛋 半碗',
      { now: NOW }
    );
    assert.strictEqual(rLines.records.length, 4);
    assert.strictEqual(rLines.records[0].date, '2026-12-22');
    assert.strictEqual(rLines.records[1].date, '2026-12-23');
    assert.strictEqual(rLines.records[2].endTime, '12:30');
    assert.strictEqual(rLines.records[2].durationMinutes, 90);
    assert.strictEqual(rLines.records[3].item, '番茄炒蛋');
  }

  passed += 1;
  console.log('PASS: 多条一次输入（无标点连贯语音 + 多行跨天批量拆解）');

  // 指定默认类型时的多条解析验证
  {
    const rWater = Parser.parseUtterance('08:30 50ml\n10:30 80ml', {
      now: NOW,
      defaultCategory: 'water',
      defaultItem: '温开水'
    });
    assert.strictEqual(rWater.records.length, 2);
    assert.strictEqual(rWater.records[0].category, 'water');
    assert.strictEqual(rWater.records[1].category, 'water');
    assert.strictEqual(rWater.records[1].amount, '80ml');

    const rSleep = Parser.parseUtterance('09:30 到 10:30\n14:00 1小时', {
      now: NOW,
      defaultCategory: 'sleep',
      defaultItem: '小睡'
    });
    assert.strictEqual(rSleep.records.length, 2);
    assert.strictEqual(rSleep.records[0].category, 'sleep');
    assert.strictEqual(rSleep.records[1].category, 'sleep');
    assert.strictEqual(rSleep.records[1].durationMinutes, 60);

    const rTemp = Parser.parseUtterance('08:00 38.5℃\n12:00 37.9度', {
      now: NOW,
      defaultCategory: 'symptom'
    });
    assert.strictEqual(rTemp.records.length, 2);
    assert.strictEqual(rTemp.records[0].category, 'symptom');
    assert.strictEqual(rTemp.records[1].temperature, 37.9);
  }

  passed += 1;
  console.log('PASS: 各类别快捷弹窗「一次记多条」默认类型批量拆解');
  console.log(`\n小程序核心模块共通过 ${passed} 项测试`);
}

runCloudTests().catch((err) => {
  console.error(err);
  process.exitCode = 1;
});
