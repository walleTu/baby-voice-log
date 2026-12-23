(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory(require('./storage.js'));
  } else {
    root.BabySync = factory(root.BabyStorage);
  }
})(typeof self !== 'undefined' ? self : this, function (Storage) {
  'use strict';

  const TABLE_NAME = 'baby_sync_records';

  const SCHEMA_SQL = `create table if not exists public.baby_sync_records (
  record_id text primary key,
  family_code text not null,
  payload jsonb,
  updated_at timestamptz not null default now(),
  deleted boolean not null default false
);
create index if not exists idx_baby_sync_family on public.baby_sync_records (family_code, updated_at);
alter table public.baby_sync_records enable row level security;
drop policy if exists "allow_family_sync" on public.baby_sync_records;
create policy "allow_family_sync" on public.baby_sync_records for all using (true) with check (true);`;

  function resolveFetch(customFetch) {
    if (customFetch) return customFetch;
    if (typeof fetch === 'function') return fetch.bind(typeof window !== 'undefined' ? window : globalThis);
    return null;
  }

  function normalizeCloudConfig(cfg) {
    const c = cfg || {};
    const url = String(c.url || '').trim().replace(/\/+$/, '');
    const anonKey = String(c.anonKey || '').trim();
    const familyCode = String(c.familyCode || '').trim();
    return {
      enabled: Boolean(c.enabled),
      provider: c.provider === 'supabase' ? 'supabase' : 'memfire',
      url,
      anonKey,
      familyCode
    };
  }

  function validateConfig(cfg) {
    const c = normalizeCloudConfig(cfg);
    if (!c.url || !/^https?:\/\/.+/.test(c.url)) {
      return { valid: false, message: '请先填写正确的云端项目地址（以 https:// 开头）' };
    }
    if (!c.anonKey) {
      return { valid: false, message: '请先填写公开访问密钥' };
    }
    if (!c.familyCode) {
      return { valid: false, message: '请填写一个家庭同步码（比如 BABY-2026，爸爸妈妈填一样的）' };
    }
    return { valid: true, config: c };
  }

  function buildHeaders(anonKey, extra) {
    return Object.assign({
      apikey: anonKey,
      Authorization: `Bearer ${anonKey}`,
      'Content-Type': 'application/json'
    }, extra || {});
  }

  async function parseErrorResponse(res) {
    let bodyText = '';
    try {
      bodyText = await res.text();
    } catch (_err) {
      bodyText = '';
    }
    if (res.status === 404 || /PGRST205|does not exist|Could not find the table/i.test(bodyText)) {
      return '已连上云端，但还没有创建数据表，请先点“复制建表语句”到云端后台执行一次。';
    }
    if (res.status === 401 || res.status === 403) {
      return '访问密钥不对或数据表未放开读写权限，请核对密钥和建表语句。';
    }
    return `云端连接返回异常（状态 ${res.status}）`;
  }

  async function testCloudConnection(rawCfg, customFetch) {
    const v = validateConfig(rawCfg);
    if (!v.valid) return { ok: false, message: v.message };

    const fetchFn = resolveFetch(customFetch);
    if (!fetchFn) return { ok: false, message: '当前环境不支持网络请求' };

    const cfg = v.config;
    const endpoint = `${cfg.url}/rest/v1/${TABLE_NAME}?select=record_id&limit=1`;
    try {
      const res = await fetchFn(endpoint, {
        method: 'GET',
        headers: buildHeaders(cfg.anonKey)
      });
      if (!res.ok) {
        return { ok: false, message: await parseErrorResponse(res) };
      }
      return { ok: true, message: '连接成功！现在可以开启自动同步了。' };
    } catch (_err) {
      return {
        ok: false,
        message: '连不上这个云端地址，请检查网络或确认地址是否正确（国内网络推荐使用 MemFire Cloud）。'
      };
    }
  }

  async function syncWithCloud(rawCfg, customStorage, customFetch) {
    const v = validateConfig(rawCfg);
    if (!v.valid) return { ok: false, message: v.message };

    const fetchFn = resolveFetch(customFetch);
    if (!fetchFn) return { ok: false, message: '当前环境不支持网络请求' };

    const cfg = v.config;
    const pullUrl = `${cfg.url}/rest/v1/${TABLE_NAME}?family_code=eq.${encodeURIComponent(cfg.familyCode)}&select=record_id,payload,updated_at,deleted`;

    let remoteRows = [];
    try {
      const res = await fetchFn(pullUrl, {
        method: 'GET',
        headers: buildHeaders(cfg.anonKey)
      });
      if (!res.ok) {
        return { ok: false, message: await parseErrorResponse(res) };
      }
      remoteRows = await res.json();
      if (!Array.isArray(remoteRows)) remoteRows = [];
    } catch (_err) {
      return { ok: false, message: '同步失败：暂时连不上云端，本地记录不受影响。' };
    }

    const remoteMap = {};
    const incomingRecords = [];
    const incomingDeleted = {};

    remoteRows.forEach((row) => {
      if (!row || !row.record_id) return;
      remoteMap[row.record_id] = row;
      if (row.deleted) {
        incomingDeleted[row.record_id] = row.updated_at || new Date().toISOString();
      } else if (row.payload) {
        const rec = Object.assign({}, row.payload, {
          id: row.record_id,
          updatedAt: row.updated_at || row.payload.updatedAt || row.payload.createdAt
        });
        incomingRecords.push(rec);
      }
    });

    const mergeRes = Storage.mergeRecords(incomingRecords, incomingDeleted, customStorage);
    const localState = mergeRes.state;

    // 找出需要推送到云端的本地记录与删除标记
    const rowsToPush = [];
    localState.records.forEach((rec) => {
      const remote = remoteMap[rec.id];
      const localUpdated = String(rec.updatedAt || rec.createdAt || '');
      const remoteUpdated = remote ? String(remote.updated_at || '') : '';
      if (!remote || remote.deleted || localUpdated > remoteUpdated) {
        rowsToPush.push({
          record_id: rec.id,
          family_code: cfg.familyCode,
          payload: rec,
          updated_at: rec.updatedAt || rec.createdAt || new Date().toISOString(),
          deleted: false
        });
      }
    });

    const delMap = localState.deletedRecords || {};
    Object.keys(delMap).forEach((id) => {
      const delAt = String(delMap[id] || '');
      const remote = remoteMap[id];
      const remoteUpdated = remote ? String(remote.updated_at || '') : '';
      if (!remote || (!remote.deleted && delAt >= remoteUpdated)) {
        rowsToPush.push({
          record_id: id,
          family_code: cfg.familyCode,
          payload: null,
          updated_at: delAt || new Date().toISOString(),
          deleted: true
        });
      }
    });

    if (rowsToPush.length > 0) {
      const pushUrl = `${cfg.url}/rest/v1/${TABLE_NAME}?on_conflict=record_id`;
      try {
        const pushRes = await fetchFn(pushUrl, {
          method: 'POST',
          headers: buildHeaders(cfg.anonKey, {
            Prefer: 'resolution=merge-duplicates,return=minimal'
          }),
          body: JSON.stringify(rowsToPush)
        });
        if (!pushRes.ok) {
          return { ok: false, message: await parseErrorResponse(pushRes) };
        }
      } catch (_err) {
        return { ok: false, message: '拉取成功，但上传本地新记录时网络中断。' };
      }
    }

    return {
      ok: true,
      pulledCount: remoteRows.length,
      pushedCount: rowsToPush.length,
      addedCount: mergeRes.addedCount,
      updatedCount: mergeRes.updatedCount,
      deletedCount: mergeRes.deletedCount
    };
  }

  function utf8ToBase64(str) {
    const bytes = encodeURIComponent(str).replace(/%([0-9A-F]{2})/g, (_, p1) => String.fromCharCode(parseInt(p1, 16)));
    if (typeof btoa === 'function') return btoa(bytes);
    return Buffer.from(str, 'utf8').toString('base64');
  }

  function base64ToUtf8(b64) {
    const bin = typeof atob === 'function' ? atob(b64) : Buffer.from(b64, 'base64').toString('binary');
    const pct = Array.prototype.map.call(bin, (ch) => '%' + ('00' + ch.charCodeAt(0).toString(16)).slice(-2)).join('');
    return decodeURIComponent(pct);
  }

  function buildInviteUrl(locationHref, rawCfg, babyName) {
    const v = validateConfig(rawCfg);
    if (!v.valid) throw new Error(v.message);
    const base = String(locationHref || '').split('#')[0];
    const data = {
      p: v.config.provider,
      u: v.config.url,
      k: v.config.anonKey,
      f: v.config.familyCode,
      b: babyName || '宝宝'
    };
    return `${base}#sync=${encodeURIComponent(utf8ToBase64(JSON.stringify(data)))}`;
  }

  function parseInviteHash(hashStr) {
    const h = String(hashStr || '');
    const match = h.match(/#sync=([^&]+)/);
    if (!match) return null;
    try {
      const json = base64ToUtf8(decodeURIComponent(match[1]));
      const d = JSON.parse(json);
      if (!d || !d.u || !d.k || !d.f) return null;
      return {
        babyName: d.b || '宝宝',
        cloudSync: {
          enabled: true,
          provider: d.p === 'supabase' ? 'supabase' : 'memfire',
          url: String(d.u).replace(/\/+$/, ''),
          anonKey: String(d.k),
          familyCode: String(d.f)
        }
      };
    } catch (_err) {
      return null;
    }
  }

  return {
    TABLE_NAME,
    SCHEMA_SQL,
    normalizeCloudConfig,
    testCloudConnection,
    syncWithCloud,
    buildInviteUrl,
    parseInviteHash
  };
});
