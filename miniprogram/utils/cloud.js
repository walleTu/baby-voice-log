const Storage = require('./storage.js');

const RECORD_COLLECTION = 'baby_sync_records';
const DIARY_COLLECTION = 'baby_sync_diaries';

function isCloudFileId(path) {
  return typeof path === 'string' && path.startsWith('cloud://');
}

function getFileExtension(filePath) {
  const clean = String(filePath || '').split('?')[0];
  const m = clean.match(/\.(jpg|jpeg|png|webp|gif)$/i);
  return m ? `.${m[1].toLowerCase()}` : '.jpg';
}

function formatCloudErrorMessage(err) {
  const raw = String((err && (err.errMsg || err.message || err.errCode)) || '').trim();
  if (/not exist|collection/i.test(raw)) {
    return '已连上云开发，但未找到数据表。请确认在「文档型数据库」新建了 baby_sync_records 和 baby_sync_diaries。';
  }
  if (/env|INVALID_ENV|-501000|init first|Cloud API isn't enabled/i.test(raw)) {
    return `未找到对应的云环境（${raw || '请检查环境 ID'}）。请点开下方「首次使用自动同步」，把云开发控制台左上角带随机后缀的完整环境 ID（如 walletu-xxxx）填进去后再试。`;
  }
  if (/permission|auth|denied/i.test(raw)) {
    return `云端权限不足（${raw}）。请检查两个表的权限是否为「读取全部数据，修改本人数据」。`;
  }
  return raw ? `同步失败：${raw}` : '云端同步遇到网络或环境配置问题，请稍后重试';
}

function getDatabase(envId, customWx) {
  const wxRef = customWx || (typeof wx !== 'undefined' ? wx : null);
  if (!wxRef || !wxRef.cloud) return null;
  const cleanEnv = String(envId || '').trim();
  if (typeof wxRef.cloud.init === 'function') {
    try {
      wxRef.cloud.init({
        env: cleanEnv || wxRef.cloud.DYNAMIC_CURRENT_ENV || undefined,
        traceUser: true
      });
    } catch (_err) {
      // 已初始化或自定义 mock 环境忽略 init 异常
    }
  }
  return cleanEnv ? wxRef.cloud.database({ env: cleanEnv }) : wxRef.cloud.database();
}

const CLOCK_SKEW_BUFFER_MS = 5 * 60 * 1000; // 5 分钟容错窗口，防止两台手机系统时间略有偏差漏拉记录

function minusBufferISO(isoStr, bufferMs) {
  if (!isoStr) return '';
  const ts = Date.parse(isoStr);
  if (!Number.isFinite(ts)) return isoStr;
  return new Date(Math.max(0, ts - (bufferMs || CLOCK_SKEW_BUFFER_MS))).toISOString();
}

function getFamilyCursor(localState, familyCode) {
  const all = (localState && localState.settings && localState.settings.cloudCursors) || {};
  const raw = all[familyCode] || {};
  return {
    lastRecUpdatedAt: String(raw.lastRecUpdatedAt || ''),
    lastDiaryUpdatedAt: String(raw.lastDiaryUpdatedAt || ''),
    pushedRecVersions: Object.assign({}, raw.pushedRecVersions || {}),
    pushedDiaryVersions: Object.assign({}, raw.pushedDiaryVersions || {}),
    pushedDelRecs: Object.assign({}, raw.pushedDelRecs || {}),
    pushedDelDiaries: Object.assign({}, raw.pushedDelDiaries || {})
  };
}

function saveFamilyCursor(localState, familyCode, cursor) {
  if (!localState.settings) localState.settings = {};
  if (!localState.settings.cloudCursors || typeof localState.settings.cloudCursors !== 'object') {
    localState.settings.cloudCursors = {};
  }
  localState.settings.cloudCursors[familyCode] = cursor;
}

function makeItemVersionKey(updatedAt, cloudPhotos) {
  return `${String(updatedAt || '')}|${JSON.stringify(Array.isArray(cloudPhotos) ? cloudPhotos : [])}`;
}

function maxIsoString(a, b) {
  const sa = String(a || '');
  const sb = String(b || '');
  return sb > sa ? sb : sa;
}

async function fetchFamilyRows(db, col, familyCode, sinceIso) {
  // 微信小程序客户端数据库单次查询上限为 20 条，必须按 20 条分页拉取
  const MAX_LIMIT = 20;
  const cmd = db && db.command;
  const useIncremental = Boolean(sinceIso && cmd && typeof cmd.gte === 'function');
  const query = useIncremental
    ? { familyCode, updatedAt: cmd.gte(minusBufferISO(sinceIso, CLOCK_SKEW_BUFFER_MS)) }
    : { familyCode };

  let all = [];
  let skip = 0;
  for (let page = 0; page < 200; page += 1) {
    const res = await col.where(query).skip(skip).limit(MAX_LIMIT).get();
    const list = (res && res.data) || [];
    all = all.concat(list);
    if (list.length < MAX_LIMIT) break;
    skip += list.length;
  }
  return { rows: all, incremental: useIncremental };
}

function getOrCreateWriterId(localState, customStorage) {
  const existing = localState && localState.settings && localState.settings.cloudWriterId;
  if (existing) return existing;
  const generated = `u_${Math.random().toString(36).slice(2, 8)}`;
  if (localState && localState.settings) {
    localState.settings.cloudWriterId = generated;
    Storage.saveState(localState, customStorage);
  }
  return generated;
}

function reduceLatestRemoteRows(rows, idField) {
  const map = {};
  (rows || []).forEach((row) => {
    const id = row[idField] || row._id;
    if (!id) return;
    const prev = map[id];
    const nextUpd = String(row.updatedAt || '');
    const prevUpd = prev ? String(prev.updatedAt || '') : '';
    if (!prev || nextUpd > prevUpd || (nextUpd === prevUpd && row.deleted && !prev.deleted)) {
      map[id] = row;
    }
  });
  return map;
}

async function upsertSingleDoc(col, docId, data) {
  let exists = false;
  try {
    const existing = await col.doc(docId).get();
    exists = Boolean(existing && existing.data);
  } catch (_err) {
    exists = false;
  }
  if (exists) {
    const res = await col.doc(docId).update({ data });
    if (res && res.stats && res.stats.updated === 0) {
      return false;
    }
    return true;
  }
  await col.add({
    data: Object.assign({ _id: docId }, data)
  });
  return true;
}

async function upsertDoc(col, primaryDocId, data, writerId) {
  try {
    const ok = await upsertSingleDoc(col, primaryDocId, data);
    if (ok) return;
  } catch (_err) {
    // 默认权限“读取全部数据，修改本人数据”下，修改另一半创建的记录会触发无权或 updated=0
  }
  const fallbackId = `${primaryDocId}__${writerId || 'u'}`;
  await upsertSingleDoc(col, fallbackId, data);
}

async function uploadPendingPhotosForItem(item, kind, familyCode, wxRef) {
  const photos = Array.isArray(item.photos) ? item.photos : [];
  if (photos.length === 0) {
    return {
      cloudPhotos: [],
      cloudPhotoMap: {},
      uploadedCount: 0,
      changed: Boolean((item.cloudPhotos && item.cloudPhotos.length) || (item.cloudPhotoMap && Object.keys(item.cloudPhotoMap).length))
    };
  }

  const prevMap = Object.assign({}, item.cloudPhotoMap || {});
  const nextMap = {};
  const nextCloudPhotos = [];
  let uploadedCount = 0;
  const canUpload = Boolean(wxRef && wxRef.cloud && typeof wxRef.cloud.uploadFile === 'function');

  for (let i = 0; i < photos.length; i += 1) {
    const p = photos[i];
    if (!p) continue;
    if (isCloudFileId(p)) {
      nextCloudPhotos.push(p);
      continue;
    }
    if (prevMap[p]) {
      nextMap[p] = prevMap[p];
      nextCloudPhotos.push(prevMap[p]);
      continue;
    }
    if (!canUpload) continue;
    try {
      const ext = getFileExtension(p);
      const cloudPath = `baby-sync/${familyCode}/${kind}_${item.id}_${i}_${Date.now()}${ext}`;
      const upRes = await wxRef.cloud.uploadFile({ cloudPath, filePath: p });
      if (upRes && upRes.fileID) {
        nextMap[p] = upRes.fileID;
        nextCloudPhotos.push(upRes.fileID);
        uploadedCount += 1;
      }
    } catch (_err) {
      // 单张照片上传失败不阻断整体数据同步
    }
  }

  const prevCloudJson = JSON.stringify(item.cloudPhotos || []);
  const nextCloudJson = JSON.stringify(nextCloudPhotos);
  const changed = uploadedCount > 0 || prevCloudJson !== nextCloudJson;

  return {
    cloudPhotos: nextCloudPhotos,
    cloudPhotoMap: nextMap,
    uploadedCount,
    changed
  };
}

async function cacheRemotePhotosLocally(item, wxRef) {
  const photos = Array.isArray(item.photos) ? item.photos : [];
  if (!wxRef || !wxRef.cloud || typeof wxRef.cloud.downloadFile !== 'function') {
    return { photos, cloudPhotoMap: item.cloudPhotoMap || {}, cachedCount: 0 };
  }
  const nextMap = Object.assign({}, item.cloudPhotoMap || {});
  const nextPhotos = photos.slice();
  let cachedCount = 0;

  for (let i = 0; i < nextPhotos.length; i += 1) {
    const p = nextPhotos[i];
    if (!isCloudFileId(p)) continue;
    try {
      const dl = await wxRef.cloud.downloadFile({ fileID: p });
      if (dl && dl.tempFilePath) {
        const persisted = Storage.persistLocalPhotos([dl.tempFilePath], wxRef);
        const finalLocal = persisted[0] || dl.tempFilePath;
        nextPhotos[i] = finalLocal;
        nextMap[finalLocal] = p;
        cachedCount += 1;
      }
    } catch (_err) {
      // 下载失败保留 cloud:// 占位，不影响展示其它记录
    }
  }

  return { photos: nextPhotos, cloudPhotoMap: nextMap, cachedCount };
}

function buildRecordCloudPayload(rec, cloudPhotos) {
  const copy = Object.assign({}, rec, {
    cloudPhotos: Array.isArray(cloudPhotos) ? cloudPhotos : []
  });
  delete copy.photos;
  delete copy.cloudPhotoMap;
  return copy;
}

async function testCloudConnection(cloudCfg, customWx) {
  const cfg = cloudCfg || {};
  if (!cfg.familyCode || !String(cfg.familyCode).trim()) {
    return { ok: false, message: '请先填写家庭同步暗号（比如 TU-2026）' };
  }
  try {
    const db = getDatabase(cfg.envId, customWx);
    if (!db) {
      return { ok: false, message: '当前未开通微信云开发，请先在微信开发者工具顶部点“云开发”开通免费环境。' };
    }
    await db.collection(RECORD_COLLECTION).limit(1).get();
    await db.collection(DIARY_COLLECTION).limit(1).get();
    return { ok: true, message: '微信云开发连接成功！记录、日记和照片都能双端同步。' };
  } catch (err) {
    return { ok: false, message: formatCloudErrorMessage(err) };
  }
}

async function syncAllWithCloud(cloudCfg, customStorage, customWx, options) {
  const cfg = cloudCfg || {};
  const opts = options || {};
  const forceFull = Boolean(opts.forceFull);
  const familyCode = String(cfg.familyCode || '').trim();
  if (!familyCode) {
    return { ok: false, message: '请先填写家庭同步暗号' };
  }
  const wxRef = customWx || (typeof wx !== 'undefined' ? wx : null);

  try {
    const db = getDatabase(cfg.envId, wxRef);
    if (!db) {
      return { ok: false, message: '未检测到微信云开发能力，请先确认小程序已开通云开发并升级基础库' };
    }

    const recCol = db.collection(RECORD_COLLECTION);
    const diaryCol = db.collection(DIARY_COLLECTION);
    const initialState = Storage.loadState(customStorage);
    const cursor = forceFull
      ? {
          lastRecUpdatedAt: '',
          lastDiaryUpdatedAt: '',
          pushedRecVersions: {},
          pushedDiaryVersions: {},
          pushedDelRecs: {},
          pushedDelDiaries: {}
        }
      : getFamilyCursor(initialState, familyCode);

    // 1. 拉取并合并日常记录（有游标时只拉上次同步后变更的增量记录，新手机/全量核对时才拉全量）
    const recFetch = await fetchFamilyRows(db, recCol, familyCode, forceFull ? '' : cursor.lastRecUpdatedAt);
    const remoteRecRows = recFetch.rows;
    const remoteRecMap = reduceLatestRemoteRows(remoteRecRows, 'recordId');
    const incomingRecs = [];
    const incomingDelRecs = {};
    let nextRecCursor = cursor.lastRecUpdatedAt;

    Object.keys(remoteRecMap).forEach((id) => {
      const row = remoteRecMap[id];
      nextRecCursor = maxIsoString(nextRecCursor, row.updatedAt);
      if (row.deleted) {
        incomingDelRecs[id] = row.updatedAt || new Date().toISOString();
        cursor.pushedDelRecs[id] = maxIsoString(cursor.pushedDelRecs[id], incomingDelRecs[id]);
        delete cursor.pushedRecVersions[id];
      } else if (row.payload) {
        const upd = row.updatedAt || row.payload.updatedAt || row.payload.createdAt;
        incomingRecs.push(Object.assign({}, row.payload, { id, updatedAt: upd }));
        cursor.pushedRecVersions[id] = makeItemVersionKey(upd, row.payload.cloudPhotos);
      }
    });

    const recMerge = Storage.mergeRecords(incomingRecs, incomingDelRecs, customStorage);

    // 2. 拉取并合并宝宝日记（同样优先走增量拉取）
    const diaryFetch = await fetchFamilyRows(db, diaryCol, familyCode, forceFull ? '' : cursor.lastDiaryUpdatedAt);
    const remoteDiaryRows = diaryFetch.rows;
    const remoteDiaryMap = reduceLatestRemoteRows(remoteDiaryRows, 'diaryId');
    const incomingDiaries = [];
    const incomingDelDiaries = {};
    let nextDiaryCursor = cursor.lastDiaryUpdatedAt;

    Object.keys(remoteDiaryMap).forEach((id) => {
      const row = remoteDiaryMap[id];
      nextDiaryCursor = maxIsoString(nextDiaryCursor, row.updatedAt);
      if (row.deleted) {
        incomingDelDiaries[id] = row.updatedAt || new Date().toISOString();
        cursor.pushedDelDiaries[id] = maxIsoString(cursor.pushedDelDiaries[id], incomingDelDiaries[id]);
        delete cursor.pushedDiaryVersions[id];
      } else if (row.payload) {
        const upd = row.updatedAt || row.payload.updatedAt || row.payload.createdAt;
        incomingDiaries.push(Object.assign({}, row.payload, { id, updatedAt: upd }));
        cursor.pushedDiaryVersions[id] = makeItemVersionKey(upd, row.payload.cloudPhotos);
      }
    });

    const diaryMerge = Storage.mergeDiaries(incomingDiaries, incomingDelDiaries, customStorage);
    const localState = diaryMerge.state;
    const writerId = getOrCreateWriterId(localState, customStorage);

    // 3. 把云端拉来的新照片缓存到本地（这样以后即使停用云端，照片也全留在手机本地）
    let photosCached = 0;

    for (let i = 0; i < localState.records.length; i += 1) {
      const r = localState.records[i];
      if ((r.photos || []).some(isCloudFileId)) {
        const cached = await cacheRemotePhotosLocally(r, wxRef);
        if (cached.cachedCount > 0) {
          localState.records[i] = Object.assign({}, r, {
            photos: cached.photos,
            cloudPhotoMap: cached.cloudPhotoMap
          });
          photosCached += cached.cachedCount;
        }
      }
    }

    for (let i = 0; i < localState.diaries.length; i += 1) {
      const d = localState.diaries[i];
      if ((d.photos || []).some(isCloudFileId)) {
        const cached = await cacheRemotePhotosLocally(d, wxRef);
        if (cached.cachedCount > 0) {
          localState.diaries[i] = Object.assign({}, d, {
            photos: cached.photos,
            cloudPhotoMap: cached.cloudPhotoMap
          });
          photosCached += cached.cachedCount;
        }
      }
    }

    // 4. 增量上传本地新增/修改的日常记录（仅传版本有变化的条目，旧数据零重复上传）
    let pushedCount = 0;
    let photosUploaded = 0;

    for (let i = 0; i < localState.records.length; i += 1) {
      let rec = localState.records[i];
      const up = await uploadPendingPhotosForItem(rec, 'rec', familyCode, wxRef);
      if (up.changed) {
        photosUploaded += up.uploadedCount;
        rec = Object.assign({}, rec, {
          cloudPhotos: up.cloudPhotos,
          cloudPhotoMap: up.cloudPhotoMap
        });
        localState.records[i] = rec;
      }

      const localUpd = String(rec.updatedAt || rec.createdAt || new Date().toISOString());
      const versionKey = makeItemVersionKey(localUpd, rec.cloudPhotos);
      const remote = remoteRecMap[rec.id];
      const remoteUpd = remote ? String(remote.updatedAt || '') : '';
      const remoteCloudStr = JSON.stringify((remote && remote.payload && remote.payload.cloudPhotos) || []);
      const localCloudStr = JSON.stringify(rec.cloudPhotos || []);
      const needsPush = remote
        ? (remote.deleted || localUpd > remoteUpd || (localCloudStr !== remoteCloudStr && localUpd >= remoteUpd))
        : (cursor.pushedRecVersions[rec.id] !== versionKey);

      if (needsPush) {
        const docId = `${familyCode}__${rec.id}`;
        await upsertDoc(recCol, docId, {
          recordId: rec.id,
          familyCode,
          payload: buildRecordCloudPayload(rec, rec.cloudPhotos),
          updatedAt: localUpd,
          deleted: false
        }, writerId);
        cursor.pushedRecVersions[rec.id] = versionKey;
        delete cursor.pushedDelRecs[rec.id];
        nextRecCursor = maxIsoString(nextRecCursor, localUpd);
        pushedCount += 1;
      }
    }

    const delRecMap = localState.deletedRecords || {};
    for (const id of Object.keys(delRecMap)) {
      const delAt = String(delRecMap[id] || '');
      const remote = remoteRecMap[id];
      const remoteUpd = remote ? String(remote.updatedAt || '') : '';
      const needsPushDel = remote
        ? (!remote.deleted && delAt >= remoteUpd)
        : (cursor.pushedDelRecs[id] !== delAt);
      if (needsPushDel) {
        await upsertDoc(recCol, `${familyCode}__${id}`, {
          recordId: id,
          familyCode,
          payload: null,
          updatedAt: delAt,
          deleted: true
        }, writerId);
        cursor.pushedDelRecs[id] = delAt;
        delete cursor.pushedRecVersions[id];
        nextRecCursor = maxIsoString(nextRecCursor, delAt);
        pushedCount += 1;
      }
    }

    // 5. 增量上传本地新增/修改的宝宝日记
    for (let i = 0; i < localState.diaries.length; i += 1) {
      let d = localState.diaries[i];
      const up = await uploadPendingPhotosForItem(d, 'diary', familyCode, wxRef);
      if (up.changed) {
        photosUploaded += up.uploadedCount;
        d = Object.assign({}, d, {
          cloudPhotos: up.cloudPhotos,
          cloudPhotoMap: up.cloudPhotoMap
        });
        localState.diaries[i] = d;
      }

      const localUpd = String(d.updatedAt || d.createdAt || new Date().toISOString());
      const versionKey = makeItemVersionKey(localUpd, d.cloudPhotos);
      const remote = remoteDiaryMap[d.id];
      const remoteUpd = remote ? String(remote.updatedAt || '') : '';
      const remoteCloudStr = JSON.stringify((remote && remote.payload && remote.payload.cloudPhotos) || []);
      const localCloudStr = JSON.stringify(d.cloudPhotos || []);
      const needsPush = remote
        ? (remote.deleted || localUpd > remoteUpd || (localCloudStr !== remoteCloudStr && localUpd >= remoteUpd))
        : (cursor.pushedDiaryVersions[d.id] !== versionKey);

      if (needsPush) {
        const docId = `${familyCode}__${d.id}`;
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
          updatedAt: localUpd,
          deleted: false
        }, writerId);
        cursor.pushedDiaryVersions[d.id] = versionKey;
        delete cursor.pushedDelDiaries[d.id];
        nextDiaryCursor = maxIsoString(nextDiaryCursor, localUpd);
        pushedCount += 1;
      }
    }

    const delDiaryMap = localState.deletedDiaries || {};
    for (const id of Object.keys(delDiaryMap)) {
      const delAt = String(delDiaryMap[id] || '');
      const remote = remoteDiaryMap[id];
      const remoteUpd = remote ? String(remote.updatedAt || '') : '';
      const needsPushDel = remote
        ? (!remote.deleted && delAt >= remoteUpd)
        : (cursor.pushedDelDiaries[id] !== delAt);
      if (needsPushDel) {
        await upsertDoc(diaryCol, `${familyCode}__${id}`, {
          diaryId: id,
          familyCode,
          payload: null,
          updatedAt: delAt,
          deleted: true
        }, writerId);
        cursor.pushedDelDiaries[id] = delAt;
        delete cursor.pushedDiaryVersions[id];
        nextDiaryCursor = maxIsoString(nextDiaryCursor, delAt);
        pushedCount += 1;
      }
    }

    // 6. 保存本次同步游标，下一次进入直接走增量拉取
    const fallbackNow = new Date().toISOString();
    cursor.lastRecUpdatedAt = nextRecCursor || fallbackNow;
    cursor.lastDiaryUpdatedAt = nextDiaryCursor || fallbackNow;
    saveFamilyCursor(localState, familyCode, cursor);
    Storage.saveState(localState, customStorage);

    const isIncremental = recFetch.incremental || diaryFetch.incremental;

    return {
      ok: true,
      syncMode: isIncremental ? 'incremental' : 'full',
      pulledRawCount: remoteRecRows.length + remoteDiaryRows.length,
      addedCount: recMerge.addedCount,
      updatedCount: recMerge.updatedCount,
      deletedCount: recMerge.deletedCount || 0,
      diaryAdded: diaryMerge.diaryAdded,
      diaryUpdated: diaryMerge.diaryUpdated,
      diaryDeleted: diaryMerge.diaryDeleted || 0,
      pushedCount,
      photosUploaded,
      photosCached
    };
  } catch (err) {
    return { ok: false, message: formatCloudErrorMessage(err) };
  }
}

module.exports = {
  RECORD_COLLECTION,
  DIARY_COLLECTION,
  testCloudConnection,
  syncAllWithCloud
};
