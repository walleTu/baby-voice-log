const Storage = require('./storage.js');

const RECORD_COLLECTION = 'baby_sync_records';
const DIARY_COLLECTION = 'baby_sync_diaries';

function getDatabase(envId, customWx) {
  const wxRef = customWx || (typeof wx !== 'undefined' ? wx : null);
  if (!wxRef || !wxRef.cloud) return null;
  return envId ? wxRef.cloud.database({ env: envId }) : wxRef.cloud.database();
}

async function fetchAllByFamily(col, familyCode) {
  const MAX_LIMIT = 100;
  let all = [];
  let skip = 0;
  while (true) {
    const res = await col.where({ familyCode }).skip(skip).limit(MAX_LIMIT).get();
    const list = (res && res.data) || [];
    all = all.concat(list);
    if (list.length < MAX_LIMIT) break;
    skip += MAX_LIMIT;
  }
  return all;
}

async function upsertDoc(col, docId, data) {
  try {
    const existing = await col.doc(docId).get();
    if (existing && existing.data) {
      await col.doc(docId).update({ data });
      return;
    }
  } catch (_err) {
    // doc 不存在时走 add
  }
  await col.add({
    data: Object.assign({ _id: docId }, data)
  });
}

async function testCloudConnection(cloudCfg, customWx) {
  const cfg = cloudCfg || {};
  if (!cfg.familyCode || !String(cfg.familyCode).trim()) {
    return { ok: false, message: '请先填写家庭同步码（比如 BABY-2026）' };
  }
  const db = getDatabase(cfg.envId, customWx);
  if (!db) {
    return { ok: false, message: '当前未开通微信云开发，请先在微信开发者工具顶部点“云开发”开通免费环境。' };
  }
  try {
    await db.collection(RECORD_COLLECTION).limit(1).get();
    await db.collection(DIARY_COLLECTION).limit(1).get();
    return { ok: true, message: '微信云开发连接成功！爸爸妈妈填同一个家庭码即可实时同步。' };
  } catch (err) {
    const msg = (err && (err.errMsg || err.message)) || '';
    if (/not exist|collection/i.test(msg)) {
      return {
        ok: false,
        message: '已连上云开发，但缺少数据集合。请在云开发控制台数据库新建 baby_sync_records 和 baby_sync_diaries 两个集合（权限选“所有用户可读，仅创建者可读写”或自定义安全规则/测试模式）。'
      };
    }
    return { ok: false, message: `连接云开发失败：${msg || '请检查环境 ID 和网络'}` };
  }
}

async function syncAllWithCloud(cloudCfg, customStorage, customWx) {
  const cfg = cloudCfg || {};
  const familyCode = String(cfg.familyCode || '').trim();
  if (!familyCode) {
    return { ok: false, message: '请先填写家庭同步码' };
  }
  const db = getDatabase(cfg.envId, customWx);
  if (!db) {
    return { ok: false, message: '未检测到微信云开发能力' };
  }

  const recCol = db.collection(RECORD_COLLECTION);
  const diaryCol = db.collection(DIARY_COLLECTION);

  try {
    // 1. 拉取并合并日常记录
    const remoteRecRows = await fetchAllByFamily(recCol, familyCode);
    const remoteRecMap = {};
    const incomingRecs = [];
    const incomingDelRecs = {};

    remoteRecRows.forEach((row) => {
      const id = row.recordId || row._id;
      if (!id) return;
      remoteRecMap[id] = row;
      if (row.deleted) {
        incomingDelRecs[id] = row.updatedAt || new Date().toISOString();
      } else if (row.payload) {
        incomingRecs.push(Object.assign({}, row.payload, {
          id,
          updatedAt: row.updatedAt || row.payload.updatedAt || row.payload.createdAt
        }));
      }
    });

    const recMerge = Storage.mergeRecords(incomingRecs, incomingDelRecs, customStorage);

    // 2. 拉取并合并宝宝日记
    const remoteDiaryRows = await fetchAllByFamily(diaryCol, familyCode);
    const remoteDiaryMap = {};
    const incomingDiaries = [];
    const incomingDelDiaries = {};

    remoteDiaryRows.forEach((row) => {
      const id = row.diaryId || row._id;
      if (!id) return;
      remoteDiaryMap[id] = row;
      if (row.deleted) {
        incomingDelDiaries[id] = row.updatedAt || new Date().toISOString();
      } else if (row.payload) {
        incomingDiaries.push(Object.assign({}, row.payload, {
          id,
          updatedAt: row.updatedAt || row.payload.updatedAt || row.payload.createdAt
        }));
      }
    });

    const diaryMerge = Storage.mergeDiaries(incomingDiaries, incomingDelDiaries, customStorage);
    const localState = diaryMerge.state;

    // 3. 推送本地新增/更新的日常记录
    let pushedCount = 0;
    for (const rec of localState.records) {
      const docId = `${familyCode}__${rec.id}`;
      const remote = remoteRecMap[rec.id];
      const localUpd = String(rec.updatedAt || rec.createdAt || '');
      const remoteUpd = remote ? String(remote.updatedAt || '') : '';
      if (!remote || remote.deleted || localUpd > remoteUpd) {
        await upsertDoc(recCol, docId, {
          recordId: rec.id,
          familyCode,
          payload: rec,
          updatedAt: rec.updatedAt || rec.createdAt || new Date().toISOString(),
          deleted: false
        });
        pushedCount += 1;
      }
    }

    const delRecMap = localState.deletedRecords || {};
    for (const id of Object.keys(delRecMap)) {
      const delAt = String(delRecMap[id] || '');
      const remote = remoteRecMap[id];
      const remoteUpd = remote ? String(remote.updatedAt || '') : '';
      if (!remote || (!remote.deleted && delAt >= remoteUpd)) {
        await upsertDoc(recCol, `${familyCode}__${id}`, {
          recordId: id,
          familyCode,
          payload: null,
          updatedAt: delAt,
          deleted: true
        });
        pushedCount += 1;
      }
    }

    // 4. 推送本地新增/更新的日记
    for (const d of localState.diaries) {
      const docId = `${familyCode}__${d.id}`;
      const remote = remoteDiaryMap[d.id];
      const localUpd = String(d.updatedAt || d.createdAt || '');
      const remoteUpd = remote ? String(remote.updatedAt || '') : '';
      if (!remote || remote.deleted || localUpd > remoteUpd) {
        await upsertDoc(diaryCol, docId, {
          diaryId: d.id,
          familyCode,
          payload: {
            id: d.id,
            date: d.date,
            mood: d.mood,
            title: d.title,
            content: d.content,
            cloudPhotos: d.cloudPhotos || [],
            snapshotSummary: d.snapshotSummary,
            createdAt: d.createdAt,
            updatedAt: d.updatedAt
          },
          updatedAt: d.updatedAt || d.createdAt || new Date().toISOString(),
          deleted: false
        });
        pushedCount += 1;
      }
    }

    const delDiaryMap = localState.deletedDiaries || {};
    for (const id of Object.keys(delDiaryMap)) {
      const delAt = String(delDiaryMap[id] || '');
      const remote = remoteDiaryMap[id];
      const remoteUpd = remote ? String(remote.updatedAt || '') : '';
      if (!remote || (!remote.deleted && delAt >= remoteUpd)) {
        await upsertDoc(diaryCol, `${familyCode}__${id}`, {
          diaryId: id,
          familyCode,
          payload: null,
          updatedAt: delAt,
          deleted: true
        });
        pushedCount += 1;
      }
    }

    return {
      ok: true,
      addedCount: recMerge.addedCount,
      updatedCount: recMerge.updatedCount,
      diaryAdded: diaryMerge.diaryAdded,
      diaryUpdated: diaryMerge.diaryUpdated,
      pushedCount
    };
  } catch (err) {
    const msg = (err && (err.errMsg || err.message)) || '云端同步遇到网络或权限问题';
    return { ok: false, message: msg };
  }
}

module.exports = {
  RECORD_COLLECTION,
  DIARY_COLLECTION,
  testCloudConnection,
  syncAllWithCloud
};
