const assert = require('assert');
const Parser = require('../js/parser.js');
const Storage = require('../js/storage.js');
const Sync = require('../js/sync.js');

function createMockStorage() {
  const store = {};
  return {
    getItem: (k) => (Object.prototype.hasOwnProperty.call(store, k) ? store[k] : null),
    setItem: (k, v) => { store[k] = String(v); },
    removeItem: (k) => { delete store[k]; }
  };
}

const NOW = new Date('2026-12-23T14:30:00');
let passed = 0;

function test(name, fn) {
  try {
    fn();
    passed += 1;
    console.log(`PASS: ${name}`);
  } catch (err) {
    console.error(`FAIL: ${name}`);
    console.error(err);
    process.exitCode = 1;
  }
}

test('解析多事件完整中文语音：饮食+喝水+睡觉', () => {
  const res = Parser.parseUtterance(
    '今天早上八点半喝了150毫升奶粉，十点喝水30毫升，十点半睡到十二点',
    { now: NOW }
  );
  assert.strictEqual(res.unrecognized, false);
  assert.strictEqual(res.records.length, 3);

  const [diet, water, sleep] = res.records;
  assert.strictEqual(diet.category, 'diet');
  assert.strictEqual(diet.time, '08:30');
  assert.strictEqual(diet.item, '奶粉');
  assert.strictEqual(diet.amount, '150ml');
  assert.deepStrictEqual(diet.missingFields, []);

  assert.strictEqual(water.category, 'water');
  assert.strictEqual(water.time, '10:00');
  assert.strictEqual(water.amount, '30ml');
  assert.deepStrictEqual(water.missingFields, []);

  assert.strictEqual(sleep.category, 'sleep');
  assert.strictEqual(sleep.time, '10:30');
  assert.strictEqual(sleep.endTime, '12:00');
  assert.strictEqual(sleep.durationMinutes, 90);
  assert.strictEqual(sleep.amount, '1小时30分钟');
  assert.deepStrictEqual(sleep.missingFields, []);
});

test('解析模糊或缺失记录并正确标出缺漏字段', () => {
  const r1 = Parser.parseUtterance('喝水了', { now: NOW }).records[0];
  assert.strictEqual(r1.category, 'water');
  assert.deepStrictEqual(r1.missingFields, ['time', 'amount']);
  assert.ok(r1.promptMessage.includes('时间'));
  assert.ok(r1.promptMessage.includes('用量'));

  const r2 = Parser.parseUtterance('喝了奶粉', { now: NOW }).records[0];
  assert.strictEqual(r2.category, 'diet');
  assert.deepStrictEqual(r2.missingFields, ['time', 'amount']);

  const r3 = Parser.parseUtterance('宝宝下午两点睡了', { now: NOW }).records[0];
  assert.strictEqual(r3.category, 'sleep');
  assert.strictEqual(r3.time, '14:00');
  assert.deepStrictEqual(r3.missingFields, ['sleepEndOrDuration']);
});

test('多轮语音补充：先后补齐时间、用量与睡醒时长', () => {
  let waterRec = Parser.parseUtterance('喝水了', { now: NOW }).records[0];
  waterRec = Parser.applySupplement(waterRec, '刚才', NOW);
  assert.strictEqual(waterRec.time, '14:30');
  assert.deepStrictEqual(waterRec.missingFields, ['amount']);

  waterRec = Parser.applySupplement(waterRec, '50毫升', NOW);
  assert.strictEqual(waterRec.amount, '50ml');
  assert.deepStrictEqual(waterRec.missingFields, []);

  let sleepRec = Parser.parseUtterance('下午两点睡了', { now: NOW }).records[0];
  sleepRec = Parser.applySupplement(sleepRec, '睡了一个半小时', NOW);
  assert.strictEqual(sleepRec.time, '14:00');
  assert.strictEqual(sleepRec.endTime, '15:30');
  assert.strictEqual(sleepRec.durationMinutes, 90);
  assert.deepStrictEqual(sleepRec.missingFields, []);

  let stillSleepRec = Parser.parseUtterance('下午两点睡着了', { now: NOW }).records[0];
  assert.strictEqual(stillSleepRec.inProgress, true);
  assert.deepStrictEqual(stillSleepRec.missingFields, []);
});

test('同一句话拆分后的碎片合并：下午两点睡了，睡了一小时', () => {
  const res = Parser.parseUtterance('下午两点睡了，睡了一小时', { now: NOW });
  assert.strictEqual(res.records.length, 1);
  assert.strictEqual(res.records[0].time, '14:00');
  assert.strictEqual(res.records[0].endTime, '15:00');
  assert.strictEqual(res.records[0].durationMinutes, 60);
  assert.deepStrictEqual(res.records[0].missingFields, []);
});

test('口语中文数字：一百二、两百五、半碗、昨天', () => {
  const res = Parser.parseUtterance('昨天晚上七点半喝了一百二毫升奶，中午十二点吃了半碗南瓜泥', { now: NOW });
  assert.strictEqual(res.records.length, 2);
  assert.strictEqual(res.records[0].date, '2026-12-22');
  assert.strictEqual(res.records[0].time, '19:30');
  assert.strictEqual(res.records[0].amount, '120ml');
  assert.strictEqual(res.records[1].date, '2026-12-22');
  assert.strictEqual(res.records[1].time, '12:00');
  assert.strictEqual(res.records[1].item, '南瓜泥');
  assert.strictEqual(res.records[1].amount, '半碗');
});

test('纯本地存储读写、当日大项缺失检测、汇总统计与CSV导出', () => {
  const mem = createMockStorage();
  const parsed = Parser.parseUtterance('早上8点喝了150毫升奶粉', { now: NOW });
  const { added } = Storage.addRecords(parsed.records, mem);
  assert.strictEqual(added.length, 1);

  const state1 = Storage.loadState(mem);
  const sum1 = Storage.summarizeDay(state1.records, '2026-12-23', ['diet', 'water', 'sleep']);
  assert.strictEqual(sum1.totalMilkMl, 150);
  assert.strictEqual(sum1.missingCategories.length, 2);
  assert.deepStrictEqual(sum1.missingCategories.map((c) => c.id), ['water', 'sleep']);
  assert.strictEqual(sum1.isComplete, false);

  const more = Parser.parseUtterance('9点喝水40毫升，10点睡到11点半', { now: NOW });
  Storage.addRecords(more.records, mem);
  const state2 = Storage.loadState(mem);
  const sum2 = Storage.summarizeDay(state2.records, '2026-12-23', ['diet', 'water', 'sleep']);
  assert.strictEqual(sum2.totalWaterMl, 40);
  assert.strictEqual(sum2.totalSleepMinutes, 90);
  assert.strictEqual(sum2.missingCategories.length, 0);
  assert.strictEqual(sum2.isComplete, true);

  const csv = Storage.buildDailyCSV(state2.records, '2026-12-23');
  assert.ok(csv.startsWith('\uFEFF日期,时间,类别,具体内容,用量/时长/度数,完整状态'));
  assert.ok(csv.includes('150ml'));
  assert.ok(csv.includes('40ml'));
  assert.ok(csv.includes('1小时30分钟'));

  const backup = Storage.exportBackupJSON(mem);
  const mem2 = createMockStorage();
  const restored = Storage.importBackupJSON(backup, mem2);
  assert.strictEqual(restored.records.length, 3);
});

test('吃饭与固体辅食单位识别及纯数字按克/份补充（不误用毫升）', () => {
  const res1 = Parser.parseUtterance('中午十二点吃了半碗米饭', { now: NOW });
  assert.strictEqual(res1.records.length, 1);
  assert.strictEqual(res1.records[0].category, 'diet');
  assert.strictEqual(res1.records[0].item, '米饭');
  assert.strictEqual(res1.records[0].amount, '半碗');
  assert.deepStrictEqual(res1.records[0].missingFields, []);

  // "宝宝吃饭了" 缺失时间和分量，补充纯数字 "80" 应按 "80g" 而不是 "80ml"
  let eatRec = Parser.parseUtterance('宝宝吃饭了', { now: NOW }).records[0];
  assert.strictEqual(eatRec.item, '吃饭');
  assert.deepStrictEqual(eatRec.missingFields, ['time', 'amount']);
  eatRec = Parser.applySupplement(eatRec, '刚才', NOW);
  eatRec = Parser.applySupplement(eatRec, '80', NOW);
  assert.strictEqual(eatRec.amount, '80g');
  assert.deepStrictEqual(eatRec.missingFields, []);

  // 喝奶补充纯数字 "150" 仍按 "150ml"
  let milkRec = Parser.parseUtterance('刚才喝了奶粉', { now: NOW }).records[0];
  milkRec = Parser.applySupplement(milkRec, '150', NOW);
  assert.strictEqual(milkRec.amount, '150ml');

  // 喝汤归类为饮食而不是喝水
  const soupRes = Parser.parseUtterance('下午五点喝了一小碗排骨汤', { now: NOW });
  assert.strictEqual(soupRes.records[0].category, 'diet');
  assert.strictEqual(soupRes.records[0].amount, '1小碗');

  // 任意具体菜品识别：番茄炒蛋、油麦菜、红烧排骨、清蒸鲈鱼、吃菜
  const dish1 = Parser.parseUtterance('中午十二点吃了半碗番茄炒蛋和油麦菜', { now: NOW }).records[0];
  assert.strictEqual(dish1.category, 'diet');
  assert.strictEqual(dish1.item, '番茄炒蛋、油麦菜');
  assert.strictEqual(dish1.amount, '半碗');
  assert.deepStrictEqual(dish1.missingFields, []);

  const dish2 = Parser.parseUtterance('刚才宝宝吃了红烧排骨、清蒸鲈鱼', { now: NOW }).records[0];
  assert.strictEqual(dish2.category, 'diet');
  assert.strictEqual(dish2.item, '红烧排骨、清蒸鲈鱼');
  assert.deepStrictEqual(dish2.missingFields, ['amount']);

  const dish3 = Parser.parseUtterance('12:00 宝宝吃菜 半碗', { now: NOW }).records[0];
  assert.strictEqual(dish3.category, 'diet');
  assert.strictEqual(dish3.item, '菜');
  assert.strictEqual(dish3.amount, '半碗');
});

test('解析夜醒、户外、症状体温(含38度5)与吃药护理', () => {
  const nw = Parser.parseUtterance('凌晨两点半夜醒哭闹20分钟', { now: NOW }).records[0];
  assert.strictEqual(nw.category, 'nightWake');
  assert.strictEqual(nw.time, '02:30');
  assert.strictEqual(nw.amount, '20分钟');
  assert.deepStrictEqual(nw.missingFields, []);

  let od = Parser.parseUtterance('下午四点去公园户外', { now: NOW }).records[0];
  assert.strictEqual(od.category, 'outdoor');
  assert.strictEqual(od.time, '16:00');
  assert.deepStrictEqual(od.missingFields, ['duration']);
  od = Parser.applySupplement(od, '45分钟', NOW);
  assert.strictEqual(od.amount, '45分钟');
  assert.deepStrictEqual(od.missingFields, []);

  const sym1 = Parser.parseUtterance('早上九点发烧38度5，流鼻涕', { now: NOW }).records[0];
  assert.strictEqual(sym1.category, 'symptom');
  assert.strictEqual(sym1.temperature, 38.5);
  assert.strictEqual(sym1.amount, '38.5℃');
  assert.deepStrictEqual(sym1.missingFields, []);

  let symMissing = Parser.parseUtterance('刚才发烧了', { now: NOW }).records[0];
  assert.strictEqual(symMissing.category, 'symptom');
  assert.deepStrictEqual(symMissing.missingFields, ['temperature']);
  symMissing = Parser.applySupplement(symMissing, '三十九度二', NOW);
  assert.strictEqual(symMissing.temperature, 39.2);
  assert.strictEqual(symMissing.amount, '39.2℃');
  assert.deepStrictEqual(symMissing.missingFields, []);

  const med = Parser.parseUtterance('九点十五喂了5毫升美林', { now: NOW }).records[0];
  assert.strictEqual(med.category, 'medicine');
  assert.strictEqual(med.time, '09:15');
  assert.strictEqual(med.item, '美林');
  assert.strictEqual(med.amount, '5ml');
  assert.deepStrictEqual(med.missingFields, []);
});

test('多日对比告警、用药间隔核对、48小时溯源时间线与就医摘要', () => {
  const mem = createMockStorage();
  const samples = Storage.getSampleRecords('2026-12-23');
  Storage.addRecords(samples, mem);
  // 再加一次美林，验证间隔计算
  const secondMed = Parser.parseUtterance('下午一点四十五喂了5毫升美林', { now: NOW }).records[0];
  Storage.addRecords([secondMed], mem);

  const state = Storage.loadState(mem);
  const report = Storage.buildComparisonReport(state.records, '2026-12-23', ['diet', 'water', 'sleep']);
  assert.strictEqual(report.current.maxTemp, 38.6);
  assert.strictEqual(report.current.nightWakeCount, 1);
  assert.strictEqual(report.baseline.daysCount, 1);
  assert.strictEqual(report.baseline.avgMilkMl, 160);
  assert.ok(report.alerts.some((a) => a.text.includes('38.6℃')));
  assert.ok(report.alerts.some((a) => a.text.includes('偏稀')));

  const trace = Storage.buildSymptomTrace(state.records, '2026-12-23');
  assert.strictEqual(trace.newFoods.length, 1);
  assert.strictEqual(trace.outdoors.length, 1);
  assert.strictEqual(trace.medicineIntervals.length, 1);
  assert.strictEqual(trace.medicineIntervals[0].medicine, '美林');
  assert.strictEqual(trace.medicineIntervals[0].intervalText, '4小时30分钟');

  const docText = Storage.buildDoctorSummaryText(state.records, '2026-12-23', ['diet', 'water', 'sleep'], '团子');
  assert.ok(docText.includes('团子症状与日常护理记录'));
  assert.ok(docText.includes('38.6℃'));
  assert.ok(docText.includes('近3天新增尝试食物'));
});

test('爸爸妈妈微信口令无损合并与删除同步标记', () => {
  const momStore = createMockStorage();
  const dadStore = createMockStorage();

  const momRec = Parser.parseUtterance('早上八点喝了150毫升奶粉', { now: NOW }).records[0];
  Storage.addRecords([Object.assign({}, momRec, { id: 'mom_1' })], momStore);

  const dadRec = Parser.parseUtterance('下午两点喝水40毫升', { now: NOW }).records[0];
  Storage.addRecords([Object.assign({}, dadRec, { id: 'dad_1' })], dadStore);

  // 妈妈生成口令 -> 爸爸合并
  const momCode = Storage.exportSyncCode(momStore);
  const mergeRes = Storage.importMergeSyncCode(momCode, dadStore);
  assert.strictEqual(mergeRes.addedCount, 1);
  assert.strictEqual(Storage.loadState(dadStore).records.length, 2);

  // 爸爸重复再合并一次 -> 不应重复增加
  const mergeDup = Storage.importMergeSyncCode(momCode, dadStore);
  assert.strictEqual(mergeDup.addedCount, 0);
  assert.strictEqual(Storage.loadState(dadStore).records.length, 2);
});

async function runCloudSyncTests() {
  // 模拟云端存储表
  const cloudRows = {};
  const mockFetch = async (url, init) => {
    const method = (init && init.method) || 'GET';
    if (method === 'GET' && url.includes('limit=1')) {
      return { ok: true, status: 200, json: async () => [] };
    }
    if (method === 'GET') {
      return {
        ok: true,
        status: 200,
        json: async () => Object.values(cloudRows)
      };
    }
    if (method === 'POST') {
      const items = JSON.parse(init.body);
      items.forEach((row) => {
        cloudRows[row.record_id] = row;
      });
      return { ok: true, status: 201, text: async () => '' };
    }
    return { ok: false, status: 400, text: async () => 'bad' };
  };

  const cfg = {
    enabled: true,
    provider: 'memfire',
    url: 'https://demo.memfiredb.com',
    anonKey: 'anon_demo_key',
    familyCode: 'BABY-2026'
  };

  const testOk = await Sync.testCloudConnection(cfg, mockFetch);
  assert.strictEqual(testOk.ok, true);

  const momStore = createMockStorage();
  const dadStore = createMockStorage();
  Storage.addRecords([
    Object.assign({}, Parser.parseUtterance('早上八点喝了150毫升奶粉', { now: NOW }).records[0], { id: 'r_m1' })
  ], momStore);
  Storage.addRecords([
    Object.assign({}, Parser.parseUtterance('下午三点吃半碗米饭', { now: NOW }).records[0], { id: 'r_d1' })
  ], dadStore);

  // 妈妈先同步上传 -> 爸爸同步拉取并上传自己的 -> 妈妈再拉取得到双方全部2条
  const s1 = await Sync.syncWithCloud(cfg, momStore, mockFetch);
  assert.strictEqual(s1.ok, true);
  assert.strictEqual(s1.pushedCount, 1);

  const s2 = await Sync.syncWithCloud(cfg, dadStore, mockFetch);
  assert.strictEqual(s2.ok, true);
  assert.strictEqual(s2.addedCount, 1);
  assert.strictEqual(s2.pushedCount, 1);
  assert.strictEqual(Storage.loadState(dadStore).records.length, 2);

  const s3 = await Sync.syncWithCloud(cfg, momStore, mockFetch);
  assert.strictEqual(s3.ok, true);
  assert.strictEqual(s3.addedCount, 1);
  assert.strictEqual(Storage.loadState(momStore).records.length, 2);

  // 家人共享链接编解码验证
  const inviteUrl = Sync.buildInviteUrl('https://walletu.github.io/baby-voice-log/', cfg, '小团子');
  const hashPart = '#' + inviteUrl.split('#')[1];
  const parsedInvite = Sync.parseInviteHash(hashPart);
  assert.strictEqual(parsedInvite.babyName, '小团子');
  assert.strictEqual(parsedInvite.cloudSync.familyCode, 'BABY-2026');
  assert.strictEqual(parsedInvite.cloudSync.url, 'https://demo.memfiredb.com');

  passed += 1;
  console.log('PASS: 免费云端双向实时同步与家人共享链接编解码');

  // 网页版新增能力：日记本、自定义常用选项、交接倒计时、一键同上与体温走势
  const webExtraStore = createMockStorage();
  Storage.saveDiary({
    id: 'wd_1',
    date: '2026-12-23',
    mood: '开心',
    title: '会叫妈妈了',
    content: '今天清楚地叫了一声妈妈',
    snapshotSummary: '饮食2次(奶300ml)'
  }, webExtraStore);
  assert.strictEqual(Storage.loadState(webExtraStore).diaries.length, 1);

  Storage.addQuickOption('sleep', 'items', '抱睡', webExtraStore);
  Storage.addQuickOption('sleep', 'amounts', '45分钟', webExtraStore);
  const qLists = Storage.getQuickOptionLists('sleep', ['午睡', '小睡', '夜觉'], ['还在睡(计时)', '30分钟'], webExtraStore);
  assert.ok(qLists.items.includes('抱睡') && qLists.amounts.includes('45分钟'));

  Storage.addRecords([
    { date: '2026-12-23', time: '09:00', category: 'diet', item: '配方奶', amount: '150ml' },
    { date: '2026-12-23', time: '10:00', category: 'symptom', item: '发烧', amount: '38.8℃', temperature: 38.8 },
    { date: '2026-12-23', time: '13:00', category: 'symptom', item: '复测体温', amount: '37.4℃', temperature: 37.4 }
  ], webExtraStore);

  const webRecs = Storage.loadState(webExtraStore).records;
  const timers = Storage.buildHandoverTimers(webRecs, new Date('2026-12-23T14:00:00'));
  assert.ok(timers.some((t) => t.key === 'milk' && t.label.includes('5小时')));
  const repeat = Storage.getLastRepeatableRecord(webRecs);
  assert.ok(repeat && repeat.record.item === '配方奶');
  const trace = Storage.buildSymptomTrace(webRecs, '2026-12-23');
  assert.strictEqual(trace.tempSeries.length, 2);
  assert.ok(trace.tempTrendText.includes('降 1.4℃'));

  const partnerStore = createMockStorage();
  const codeV2 = Storage.exportSyncCode(webExtraStore);
  assert.ok(codeV2.startsWith('BABY_SYNC_V2:'));
  const mergeV2 = Storage.importMergeSyncCode(codeV2, partnerStore);
  assert.strictEqual(mergeV2.addedCount, 3);
  assert.strictEqual(mergeV2.diaryAdded, 1);

  passed += 1;
  console.log('PASS: 网页版同步增强：日记本、自定义常用选项、交接倒计时与体温走势');

  // 一次输入多条 & 连续无停顿语音拆解验证
  {
    const rVoice = Parser.parseUtterance('早上8点喝奶150ml 10点喝水50ml 12点吃米饭半碗', { now: NOW });
    assert.strictEqual(rVoice.records.length, 3);
    assert.strictEqual(rVoice.records[0].category, 'diet');
    assert.strictEqual(rVoice.records[0].amount, '150ml');
    assert.strictEqual(rVoice.records[1].category, 'water');
    assert.strictEqual(rVoice.records[1].amount, '50ml');
    assert.strictEqual(rVoice.records[2].category, 'diet');
    assert.strictEqual(rVoice.records[2].item, '米饭');
    assert.strictEqual(rVoice.records[2].amount, '半碗');

    const rChain = Parser.parseUtterance('早上9点发烧38度5喂美林5ml下午2点大便一次', { now: NOW });
    assert.strictEqual(rChain.records.length, 3);
    assert.strictEqual(rChain.records[0].category, 'symptom');
    assert.strictEqual(rChain.records[0].temperature, 38.5);
    assert.strictEqual(rChain.records[1].category, 'medicine');
    assert.strictEqual(rChain.records[1].item, '美林');
    assert.strictEqual(rChain.records[2].category, 'diaper');

    const rLines = Parser.parseUtterance(
      '昨天晚上8点喝奶150ml\n今天10:30 温开水 40ml\n11:00 午睡到 12:30\n12:00 番茄炒蛋 半碗',
      { now: NOW }
    );
    assert.strictEqual(rLines.records.length, 4);
    assert.strictEqual(rLines.records[0].date, '2026-12-22');
    assert.strictEqual(rLines.records[1].date, '2026-12-23');
    assert.strictEqual(rLines.records[1].category, 'water');
    assert.strictEqual(rLines.records[2].category, 'sleep');
    assert.strictEqual(rLines.records[2].endTime, '12:30');
    assert.strictEqual(rLines.records[2].durationMinutes, 90);
    assert.strictEqual(rLines.records[3].category, 'diet');
    assert.strictEqual(rLines.records[3].item, '番茄炒蛋');
  }

  passed += 1;
  console.log('PASS: 多条一次输入（无标点连贯语音 + 多行跨天批量拆解）');

  // 指定默认类型时的多条解析验证（对应各快捷弹窗切入「一次记多条」）
  {
    const rWater = Parser.parseUtterance('08:30 50ml\n10:30 80ml', {
      now: NOW,
      defaultCategory: 'water',
      defaultItem: '温开水'
    });
    assert.strictEqual(rWater.records.length, 2);
    assert.strictEqual(rWater.records[0].category, 'water');
    assert.strictEqual(rWater.records[0].amount, '50ml');
    assert.strictEqual(rWater.records[1].category, 'water');
    assert.strictEqual(rWater.records[1].amount, '80ml');

    const rSleep = Parser.parseUtterance('09:30 到 10:30\n14:00 1小时', {
      now: NOW,
      defaultCategory: 'sleep',
      defaultItem: '小睡'
    });
    assert.strictEqual(rSleep.records.length, 2);
    assert.strictEqual(rSleep.records[0].category, 'sleep');
    assert.strictEqual(rSleep.records[0].durationMinutes, 60);
    assert.strictEqual(rSleep.records[1].category, 'sleep');
    assert.strictEqual(rSleep.records[1].durationMinutes, 60);

    const rMilk = Parser.parseUtterance('08:00 150ml\n11:30 180ml', {
      now: NOW,
      defaultCategory: 'diet',
      defaultItem: '配方奶'
    });
    assert.strictEqual(rMilk.records.length, 2);
    assert.strictEqual(rMilk.records[0].item, '配方奶');
    assert.strictEqual(rMilk.records[0].amount, '150ml');
    assert.strictEqual(rMilk.records[1].item, '配方奶');
    assert.strictEqual(rMilk.records[1].amount, '180ml');

    const rTemp = Parser.parseUtterance('08:00 38.5℃\n12:00 37.9度', {
      now: NOW,
      defaultCategory: 'symptom'
    });
    assert.strictEqual(rTemp.records.length, 2);
    assert.strictEqual(rTemp.records[0].category, 'symptom');
    assert.strictEqual(rTemp.records[0].temperature, 38.5);
    assert.strictEqual(rTemp.records[1].category, 'symptom');
    assert.strictEqual(rTemp.records[1].temperature, 37.9);
  }

  passed += 1;
  console.log('PASS: 各类别快捷弹窗「一次记多条」默认类型批量拆解');

  // 跨零点睡觉与夜醒按凌晨6点分界归属前一天晚上（其他类别仍按真实日期）
  {
    const nightRecs = [
      { id: 'n_sleep_eve', date: '2026-12-25', time: '21:00', endTime: '07:00', durationMinutes: 600, category: 'sleep', item: '夜觉', amount: '10小时' },
      { id: 'n_wake_1', date: '2026-12-26', time: '01:30', durationMinutes: 15, category: 'nightWake', item: '夜醒(哭闹)', amount: '15分钟' },
      { id: 'n_wake_2', date: '2026-12-26', time: '04:20', durationMinutes: 10, category: 'nightWake', item: '夜醒(喝奶)', amount: '10分钟' },
      { id: 'n_late_sleep', date: '2026-12-26', time: '00:20', endTime: '06:20', durationMinutes: 360, category: 'sleep', item: '夜觉', amount: '6小时' },
      { id: 'n_milk_am', date: '2026-12-26', time: '04:25', category: 'diet', item: '夜奶', amount: '120ml' },
      { id: 'n_temp_am', date: '2026-12-26', time: '02:00', category: 'symptom', item: '发烧', amount: '38.5℃', temperature: 38.5 },
      { id: 'n_sleep_6am', date: '2026-12-26', time: '06:00', endTime: '07:00', durationMinutes: 60, category: 'sleep', item: '小睡', amount: '1小时' }
    ];

    assert.strictEqual(Storage.getRecordEffectiveDay(nightRecs[0]), '2026-12-25');
    assert.strictEqual(Storage.getRecordEffectiveDay(nightRecs[1]), '2026-12-25');
    assert.strictEqual(Storage.getRecordEffectiveDay(nightRecs[3]), '2026-12-25');
    assert.strictEqual(Storage.getRecordEffectiveDay(nightRecs[4]), '2026-12-26'); // 夜奶仍按真实日期
    assert.strictEqual(Storage.getRecordEffectiveDay(nightRecs[5]), '2026-12-26'); // 体温仍按真实日期
    assert.strictEqual(Storage.getRecordEffectiveDay(nightRecs[6]), '2026-12-26'); // 06:00整归当天

    const sum25 = Storage.summarizeDay(nightRecs, '2026-12-25', ['diet', 'water', 'sleep']);
    assert.strictEqual(sum25.nightWakeCount, 2);
    assert.strictEqual(sum25.sleepCount, 2);
    assert.strictEqual(sum25.dayRecords[0].id, 'n_sleep_eve');
    assert.strictEqual(sum25.dayRecords[sum25.dayRecords.length - 1].id, 'n_wake_2');
    assert.strictEqual(Storage.formatRecordTimeDisplay(nightRecs[1], '2026-12-25'), '次日 01:30');
    assert.strictEqual(Storage.formatRecordTimeDisplay(nightRecs[0], '2026-12-25'), '21:00-次日07:00');

    const sum26 = Storage.summarizeDay(nightRecs, '2026-12-26', ['diet', 'water', 'sleep']);
    assert.strictEqual(sum26.nightWakeCount, 0);
    assert.strictEqual(sum26.totalMilkMl, 120);
    assert.strictEqual(sum26.maxTemp, 38.5);
    assert.strictEqual(sum26.sleepCount, 1);

    // 语音连说“昨晚9点睡了，凌晨1点半夜醒15分钟” -> 自动推进为次日凌晨真实日期，统一归入昨晚
    const parsedChain = Parser.parseUtterance('昨晚9点睡了8小时，凌晨1点半夜醒15分钟', { now: new Date('2026-12-26T09:00:00') });
    assert.strictEqual(parsedChain.records.length, 2);
    assert.strictEqual(parsedChain.records[0].date, '2026-12-25');
    assert.strictEqual(parsedChain.records[1].date, '2026-12-26');
    assert.strictEqual(Storage.getRecordEffectiveDay(parsedChain.records[0]), '2026-12-25');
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

    const c4 = Parser.parseUtterance('三天前下午3点去公园1小时', { now: baseNow }).records[0];
    assert.strictEqual(c4.date, '2026-12-23');
    assert.strictEqual(c4.time, '15:00');

    const c5 = Parser.parseUtterance('昨天晚上8点睡到今天早上7点', { now: baseNow }).records[0];
    assert.strictEqual(c5.date, '2026-12-25');
    assert.strictEqual(c5.time, '20:00');
    assert.strictEqual(c5.endTime, '07:00');
    assert.strictEqual(c5.durationMinutes, 660);

    const c6 = Parser.parseUtterance('昨晚 9 点半睡觉', { now: baseNow }).records[0];
    assert.strictEqual(c6.date, '2026-12-25');
    assert.strictEqual(c6.time, '21:30');

    const c7 = Parser.parseUtterance('昨天夜里11点喝奶120ml', { now: baseNow }).records[0];
    assert.strictEqual(c7.date, '2026-12-25');
    assert.strictEqual(c7.time, '23:00');
    assert.strictEqual(c7.item, '奶');

    const c8 = Parser.parseUtterance('昨天晚上12点夜醒10分钟', { now: baseNow }).records[0];
    assert.strictEqual(c8.date, '2026-12-26');
    assert.strictEqual(c8.time, '00:00');
    assert.strictEqual(Storage.getRecordEffectiveDay(c8), '2026-12-25');

    const c9 = Parser.parseUtterance('12-24 下午3点喝水40ml', { now: baseNow }).records[0];
    assert.strictEqual(c9.date, '2026-12-24');
    assert.strictEqual(c9.time, '15:00');
  }

  passed += 1;
  console.log('PASS: 口语日期（昨天/前天/大前天/N天前）与24小时制换算（含空格与跨天睡到）');
  console.log(`\n共通过 ${passed} 项测试`);
}

runCloudSyncTests().catch((err) => {
  console.error(err);
  process.exitCode = 1;
});
