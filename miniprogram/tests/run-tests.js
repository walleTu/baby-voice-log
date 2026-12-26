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

  // 严格模拟微信云开发默认权限“读取全部数据，修改本人数据”下的双账号互改/互删
  {
    const sharedDb = { baby_sync_records: {}, baby_sync_diaries: {} };
    const makeOwnerScopedWx = (openid) => ({
      cloud: {
        database() {
          return {
            collection(name) {
              const bucket = sharedDb[name];
              return {
                limit() { return { get: async () => ({ data: Object.values(bucket).slice(0, 1) }) }; },
                where(q) {
                  return {
                    skip(s) {
                      return {
                        limit(l) {
                          return {
                            get: async () => ({
                              data: Object.values(bucket)
                                .filter((d) => !q.familyCode || d.familyCode === q.familyCode)
                                .slice(s, s + l)
                            })
                          };
                        }
                      };
                    }
                  };
                },
                doc(id) {
                  return {
                    get: async () => {
                      if (!bucket[id]) throw new Error('not found');
                      return { data: bucket[id] };
                    },
                    update: async ({ data }) => {
                      if (!bucket[id]) throw new Error('not found');
                      if (bucket[id]._openid !== openid) {
                        return { stats: { updated: 0 } }; // 严格模拟不能修改他人文档
                      }
                      bucket[id] = Object.assign({}, bucket[id], data);
                      return { stats: { updated: 1 } };
                    }
                  };
                },
                add: async ({ data }) => {
                  const id = data._id || `doc_${Date.now()}`;
                  if (bucket[id]) throw new Error('duplicate id');
                  bucket[id] = Object.assign({ _openid: openid }, data, { _id: id });
                  return { _id: id };
                }
              };
            }
          };
        }
      }
    });

    const cfg = { enabled: true, envId: 'walletu', familyCode: 'TU-2026' };
    const dadWx = makeOwnerScopedWx('openid_dad');
    const momWx = makeOwnerScopedWx('openid_mom');
    const dadStore = createMockStorage();
    const momStore = createMockStorage();

    // 1) 爸爸记了一条“还在睡”并同步
    Storage.addRecords([{
      id: 'sleep_shared_1',
      date: '2026-12-25',
      time: '13:00',
      category: 'sleep',
      item: '午睡',
      amount: '',
      inProgress: true,
      createdAt: '2026-12-25T13:00:00.000Z',
      updatedAt: '2026-12-25T13:00:00.000Z'
    }], dadStore);
    const r1 = await Cloud.syncAllWithCloud(cfg, dadStore, dadWx);
    assert.strictEqual(r1.ok, true);

    // 2) 妈妈拉取同步 -> 看到爸爸的“还在睡”
    const r2 = await Cloud.syncAllWithCloud(cfg, momStore, momWx);
    assert.strictEqual(r2.ok, true);
    assert.strictEqual(Storage.loadState(momStore).records[0].inProgress, true);

    // 3) 妈妈在默认权限下修改爸爸这条记录为“14:30醒了” -> 自动落入本人覆盖文档
    const momState = Storage.loadState(momStore);
    momState.records[0].inProgress = false;
    momState.records[0].endTime = '14:30';
    momState.records[0].durationMinutes = 90;
    momState.records[0].amount = '1小时30分钟';
    momState.records[0].updatedAt = '2026-12-25T14:30:00.000Z';
    Storage.saveState(momState, momStore);
    const r3 = await Cloud.syncAllWithCloud(cfg, momStore, momWx);
    assert.strictEqual(r3.ok, true);

    // 4) 爸爸再次同步 -> 看到妈妈修改后的“1小时30分钟”
    const r4 = await Cloud.syncAllWithCloud(cfg, dadStore, dadWx);
    assert.strictEqual(r4.ok, true);
    const dadRec = Storage.loadState(dadStore).records[0];
    assert.strictEqual(dadRec.inProgress, false);
    assert.strictEqual(dadRec.amount, '1小时30分钟');

    // 5) 妈妈删除爸爸创建的记录 -> 爸爸同步后同样消失
    Storage.deleteRecord('sleep_shared_1', momStore);
    const momDelState = Storage.loadState(momStore);
    momDelState.deletedRecords.sleep_shared_1 = '2026-12-25T15:00:00.000Z';
    Storage.saveState(momDelState, momStore);
    await Cloud.syncAllWithCloud(cfg, momStore, momWx);
    await Cloud.syncAllWithCloud(cfg, dadStore, dadWx);
    assert.strictEqual(Storage.loadState(dadStore).records.length, 0);
  }

  passed += 1;
  console.log('PASS: 微信云默认权限（读取全部、仅改本人）下的双账号互改与互删同步');

  // 严格模拟微信客户端单次 limit 最多返回 20 条（验证 >20 条分页拉取不丢今日新记录 + 异常兜底不静默）
  {
    const sharedDb = { baby_sync_records: {}, baby_sync_diaries: {} };
    const makeCappedWx = () => ({
      cloud: {
        init() {},
        database() {
          return {
            collection(name) {
              const bucket = sharedDb[name];
              return {
                limit(l) { return { get: async () => ({ data: Object.values(bucket).slice(0, Math.min(l, 20)) }) }; },
                where(q) {
                  return {
                    skip(s) {
                      return {
                        limit(l) {
                          const realLimit = Math.min(l, 20); // 微信客户端硬上限 20 条
                          return {
                            get: async () => ({
                              data: Object.values(bucket)
                                .filter((d) => !q.familyCode || d.familyCode === q.familyCode)
                                .slice(s, s + realLimit)
                            })
                          };
                        }
                      };
                    }
                  };
                },
                doc(id) {
                  return {
                    get: async () => {
                      if (!bucket[id]) throw new Error('not found');
                      return { data: bucket[id] };
                    },
                    update: async ({ data }) => {
                      bucket[id] = Object.assign({}, bucket[id], data);
                      return { stats: { updated: 1 } };
                    }
                  };
                },
                add: async ({ data }) => {
                  const id = data._id;
                  bucket[id] = Object.assign({}, data, { _id: id });
                  return { _id: id };
                }
              };
            }
          };
        }
      }
    });

    const cfg = { enabled: true, envId: '', familyCode: 'BIG-FAM' };
    const cappedWx = makeCappedWx();
    const phoneA = createMockStorage();
    const phoneB = createMockStorage();
    const batch25 = [];
    for (let i = 1; i <= 25; i += 1) {
      const hh = String(Math.floor(i / 2)).padStart(2, '0');
      const mm = i % 2 === 0 ? '00' : '30';
      batch25.push({
        id: `bulk_${i}`,
        date: i <= 20 ? '2026-12-25' : '2026-12-26',
        time: `${hh}:${mm}`,
        category: 'water',
        item: `温开水#${i}`,
        amount: `${20 + i}ml`
      });
    }
    Storage.addRecords(batch25, phoneA);
    const pushRes = await Cloud.syncAllWithCloud(cfg, phoneA, cappedWx);
    assert.strictEqual(pushRes.ok, true);
    assert.strictEqual(pushRes.pushedCount, 25);

    const pullRes = await Cloud.syncAllWithCloud(cfg, phoneB, cappedWx);
    assert.strictEqual(pullRes.ok, true);
    assert.strictEqual(pullRes.addedCount, 25);
    const phoneBRecs = Storage.loadState(phoneB).records;
    assert.strictEqual(phoneBRecs.length, 25);
    assert.ok(phoneBRecs.some((r) => r.date === '2026-12-26' && r.item === '温开水#25'));

    // database() 抛异常时必须友好返回错误对象，绝不能未捕获导致按钮“点不动没反应”
    const brokenWx = {
      cloud: {
        init() {},
        database() {
          throw new Error("Cloud API isn't enabled, please call wx.cloud.init first");
        }
      }
    };
    const errRes = await Cloud.syncAllWithCloud(cfg, phoneB, brokenWx);
    assert.strictEqual(errRes.ok, false);
    assert.ok(errRes.message.includes('环境 ID'));
  }

  passed += 1;
  console.log('PASS: 微信客户端20条上限分页拉取（25条跨天完整同步）与异常友好提示');

  // 双向真增量同步验证（首次全量建立游标 -> 后续只拉取/只上传变更的 1 条，绝不重复全量拉旧数据）
  {
    const sharedDb = { baby_sync_records: {}, baby_sync_diaries: {} };
    let totalDocsRead = 0;
    const makeIncrementalWx = () => ({
      cloud: {
        init() {},
        database() {
          return {
            command: {
              gte: (val) => ({ $gte: val })
            },
            collection(name) {
              const bucket = sharedDb[name];
              return {
                where(q) {
                  return {
                    skip(s) {
                      return {
                        limit(l) {
                          const realLimit = Math.min(l, 20);
                          return {
                            get: async () => {
                              const filtered = Object.values(bucket).filter((d) => {
                                if (q.familyCode && d.familyCode !== q.familyCode) return false;
                                if (q.updatedAt && q.updatedAt.$gte) {
                                  return String(d.updatedAt || '') >= String(q.updatedAt.$gte);
                                }
                                return true;
                              });
                              const page = filtered.slice(s, s + realLimit);
                              totalDocsRead += page.length;
                              return { data: page };
                            }
                          };
                        }
                      };
                    }
                  };
                },
                doc(id) {
                  return {
                    get: async () => {
                      if (!bucket[id]) throw new Error('not found');
                      return { data: bucket[id] };
                    },
                    update: async ({ data }) => {
                      bucket[id] = Object.assign({}, bucket[id], data);
                      return { stats: { updated: 1 } };
                    }
                  };
                },
                add: async ({ data }) => {
                  const id = data._id;
                  bucket[id] = Object.assign({}, data, { _id: id });
                  return { _id: id };
                }
              };
            }
          };
        }
      }
    });

    const cfg = { enabled: true, envId: '', familyCode: 'INC-FAM' };
    const incWx = makeIncrementalWx();
    const phoneA = createMockStorage();
    const phoneB = createMockStorage();

    // 1) 昨天 25 条历史记录（时间固定在 12-25）
    const old25 = [];
    for (let i = 1; i <= 25; i += 1) {
      const hh = String(Math.floor(i / 2)).padStart(2, '0');
      const mm = i % 2 === 0 ? '00' : '30';
      const ts = `2026-12-25T${hh}:${mm}:00.000Z`;
      old25.push({
        id: `old_${i}`,
        date: '2026-12-25',
        time: `${hh}:${mm}`,
        category: 'water',
        item: `昨日温水#${i}`,
        amount: '30ml',
        createdAt: ts,
        updatedAt: ts
      });
    }
    Storage.addRecords(old25, phoneA);
    const firstA = await Cloud.syncAllWithCloud(cfg, phoneA, incWx);
    assert.strictEqual(firstA.ok, true);
    assert.strictEqual(firstA.syncMode, 'full');
    assert.strictEqual(firstA.pushedCount, 25);

    const firstB = await Cloud.syncAllWithCloud(cfg, phoneB, incWx);
    assert.strictEqual(firstB.ok, true);
    assert.strictEqual(firstB.syncMode, 'full');
    assert.strictEqual(firstB.addedCount, 25);
    assert.strictEqual(firstB.pushedCount, 0);

    // 2) 今天手机 A 只新增 1 条记录 -> 手机 A 增量同步只传 1 条、不重传旧的 25 条
    totalDocsRead = 0;
    const todayTs = '2026-12-26T09:00:00.000Z';
    Storage.addRecords([{
      id: 'today_new_1',
      date: '2026-12-26',
      time: '09:00',
      category: 'diet',
      item: '配方奶',
      amount: '150ml',
      createdAt: todayTs,
      updatedAt: todayTs
    }], phoneA);

    const incA = await Cloud.syncAllWithCloud(cfg, phoneA, incWx);
    assert.strictEqual(incA.ok, true);
    assert.strictEqual(incA.syncMode, 'incremental');
    assert.strictEqual(incA.pushedCount, 1);
    assert.ok(totalDocsRead <= 2, `手机A增量拉取应几乎零旧数据，实际读取 ${totalDocsRead} 条`);

    // 3) 手机 B 增量同步 -> 只拉到今天新增的 1 条（不重拉昨天的 25 条），且不重复上传任何旧数据
    totalDocsRead = 0;
    const incB = await Cloud.syncAllWithCloud(cfg, phoneB, incWx);
    assert.strictEqual(incB.ok, true);
    assert.strictEqual(incB.syncMode, 'incremental');
    assert.strictEqual(incB.addedCount, 1);
    assert.strictEqual(incB.pushedCount, 0);
    assert.ok(totalDocsRead <= 3, `手机B增量拉取应仅拉最新变更，不应全量重拉25条，实际读取 ${totalDocsRead} 条`);
    assert.strictEqual(Storage.loadState(phoneB).records.length, 26);

    // 4) 无变更时再同步一次 -> 0 上传、0 新增
    totalDocsRead = 0;
    const idleB = await Cloud.syncAllWithCloud(cfg, phoneB, incWx);
    assert.strictEqual(idleB.ok, true);
    assert.strictEqual(idleB.syncMode, 'incremental');
    assert.strictEqual(idleB.addedCount, 0);
    assert.strictEqual(idleB.pushedCount, 0);
    assert.ok(totalDocsRead <= 2);
  }

  passed += 1;
  console.log('PASS: 双向真增量同步（首次全量建游标 + 后续仅拉/仅传新变更，旧25条零重复读取上传）');

  // 跨零点睡觉与夜醒按凌晨6点分界归属前一天晚上（其他类别仍按真实日期）
  {
    const nightRecs = [
      { id: 'mp_sleep_eve', date: '2026-12-25', time: '21:00', endTime: '07:00', durationMinutes: 600, category: 'sleep', item: '夜觉', amount: '10小时' },
      { id: 'mp_wake_1', date: '2026-12-26', time: '01:30', durationMinutes: 15, category: 'nightWake', item: '夜醒(哭闹)', amount: '15分钟' },
      { id: 'mp_milk_am', date: '2026-12-26', time: '02:00', category: 'diet', item: '夜奶', amount: '120ml' },
      { id: 'mp_sleep_6am', date: '2026-12-26', time: '06:00', endTime: '07:00', durationMinutes: 60, category: 'sleep', item: '小睡', amount: '1小时' }
    ];
    assert.strictEqual(Storage.getRecordEffectiveDay(nightRecs[0]), '2026-12-25');
    assert.strictEqual(Storage.getRecordEffectiveDay(nightRecs[1]), '2026-12-25');
    assert.strictEqual(Storage.getRecordEffectiveDay(nightRecs[2]), '2026-12-26');
    assert.strictEqual(Storage.getRecordEffectiveDay(nightRecs[3]), '2026-12-26');

    const sum25 = Storage.summarizeDay(nightRecs, '2026-12-25', ['diet', 'water', 'sleep']);
    assert.strictEqual(sum25.nightWakeCount, 1);
    assert.strictEqual(sum25.sleepCount, 1);
    assert.strictEqual(sum25.dayRecords[1].id, 'mp_wake_1');
    assert.strictEqual(Storage.formatRecordTimeDisplay(nightRecs[1], '2026-12-25'), '次日 01:30');

    const sum26 = Storage.summarizeDay(nightRecs, '2026-12-26', ['diet', 'water', 'sleep']);
    assert.strictEqual(sum26.nightWakeCount, 0);
    assert.strictEqual(sum26.totalMilkMl, 120);

    const parsedChain = Parser.parseUtterance('昨晚9点睡了8小时，凌晨1点半夜醒15分钟', { now: new Date('2026-12-26T09:00:00') });
    assert.strictEqual(parsedChain.records.length, 2);
    assert.strictEqual(parsedChain.records[0].date, '2026-12-25');
    assert.strictEqual(parsedChain.records[1].date, '2026-12-26');
    assert.strictEqual(Storage.getRecordEffectiveDay(parsedChain.records[1]), '2026-12-25');
  }

  passed += 1;
  console.log('PASS: 跨零点睡觉与夜醒按凌晨6点分界归属前晚（其他类别保持真实日期）');

  // 口语日期（昨天/前天/大前天/N天前/12-24/昨晚/前晚）与带空格24小时制换算验证
  {
    const baseNow = new Date('2026-12-26T09:11:00');
    const c1 = Parser.parseUtterance('昨天下午 3:30 喝奶 150ml', { now: baseNow }).records[0];
    assert.strictEqual(c1.date, '2026-12-25');
    assert.strictEqual(c1.time, '15:30');

    const c2 = Parser.parseUtterance('前天 晚上 7:40 吃美林 5ml', { now: baseNow }).records[0];
    assert.strictEqual(c2.date, '2026-12-24');
    assert.strictEqual(c2.time, '19:40');

    const c3 = Parser.parseUtterance('大前天下午4点吃美林5ml', { now: baseNow }).records[0];
    assert.strictEqual(c3.date, '2026-12-23');
    assert.strictEqual(c3.time, '16:00');

    const c4 = Parser.parseUtterance('昨天晚上8点睡到今天早上7点', { now: baseNow }).records[0];
    assert.strictEqual(c4.date, '2026-12-25');
    assert.strictEqual(c4.time, '20:00');
    assert.strictEqual(c4.endTime, '07:00');
    assert.strictEqual(c4.durationMinutes, 660);

    const c5 = Parser.parseUtterance('昨晚 9 点半睡觉', { now: baseNow }).records[0];
    assert.strictEqual(c5.date, '2026-12-25');
    assert.strictEqual(c5.time, '21:30');

    const c6 = Parser.parseUtterance('昨天夜里11点喝奶120ml', { now: baseNow }).records[0];
    assert.strictEqual(c6.date, '2026-12-25');
    assert.strictEqual(c6.time, '23:00');
  }

  passed += 1;
  console.log('PASS: 口语日期（昨天/前天/大前天/N天前）与24小时制换算（含空格与跨天睡到）');
  console.log(`\n小程序核心模块共通过 ${passed} 项测试`);
}

runCloudTests().catch((err) => {
  console.error(err);
  process.exitCode = 1;
});
