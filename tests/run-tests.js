const assert = require('assert');
const Parser = require('../js/parser.js');
const Storage = require('../js/storage.js');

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
  assert.ok(csv.startsWith('\uFEFF日期,时间,类别,具体内容,用量/时长,完整状态'));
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
});

console.log(`\n共通过 ${passed} 项测试`);
