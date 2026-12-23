(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.BabyParser = factory();
  }
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  const CATEGORY_META = {
    diet: { id: 'diet', label: '饮食', badgeClass: 'badge-diet' },
    water: { id: 'water', label: '喝水', badgeClass: 'badge-water' },
    sleep: { id: 'sleep', label: '睡觉', badgeClass: 'badge-sleep' },
    diaper: { id: 'diaper', label: '大小便', badgeClass: 'badge-diaper' },
    other: { id: 'other', label: '其他', badgeClass: 'badge-other' }
  };

  const FIELD_LABELS = {
    time: '时间',
    item: '具体内容',
    amount: '用量/数量',
    sleepEndOrDuration: '醒来时间或睡眠时长',
    sleepStart: '入睡时间'
  };

  const CN_DIGITS = {
    '零': 0, '〇': 0,
    '一': 1, '二': 2, '两': 2, '三': 3, '四': 4,
    '五': 5, '六': 6, '七': 7, '八': 8, '九': 9
  };

  const FOOD_KEYWORDS = [
    '配方奶', '奶粉', '母乳', '牛奶', '酸奶', '夜奶', '喝奶', '吃奶',
    '南瓜泥', '胡萝卜泥', '苹果泥', '香蕉泥', '红薯泥', '土豆泥', '果泥', '菜泥', '肉泥', '鱼泥', '肝泥', '虾泥',
    '米糊', '米粉', '稀饭', '小米粥', '白粥', '米饭', '软饭', '粥', '面条', '烂面', '馄饨', '饺子', '包子', '馒头', '面包',
    '蛋黄', '蒸蛋', '鸡蛋羹', '鸡蛋', '溶豆', '泡芙', '饼干', '奶酪', '小馒头', '豆腐',
    '排骨汤', '鸡汤', '鱼汤', '汤',
    '牛肉', '猪肉', '鸡肉', '鱼肉', '虾仁', '青菜', '西兰花', '菠菜', '胡萝卜', '西红柿', '玉米', '红薯', '土豆',
    '水果', '苹果', '香蕉', '蓝莓', '草莓', '葡萄', '梨', '牛油果',
    '辅食', '吃饭', '饭', '菜', '肉', '鱼', '虾', '钙', '奶'
  ];

  const WATER_KEYWORDS = ['喝水', '饮水', '白开水', '温开水', '温水', '凉白开', '喂水', '水'];
  const SLEEP_KEYWORDS = ['午睡', '小睡', '夜觉', '睡着', '入睡', '睡觉', '睡醒', '醒来', '起床', '睡到', '睡了', '困了睡', '睡'];
  const DIAPER_KEYWORDS = ['大便', '小便', '拉臭臭', '拉粑粑', '拉屎', '便便', '尿尿', '嘘嘘', '换尿不湿', '尿不湿', '纸尿裤', '尿片'];
  const OTHER_KEYWORDS = ['体温', '发烧', '量体温', '洗澡', '晒太阳', '外出', '散步', '吃药', '维生素', 'ad', 'd3', '身高', '体重', '拍嗝', '抚触', '哭闹'];

  function pad2(n) {
    return String(n).padStart(2, '0');
  }

  function formatDateYMD(date) {
    const d = date instanceof Date ? date : new Date(date);
    return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
  }

  function addDaysYMD(ymd, deltaDays) {
    const parts = ymd.split('-').map(Number);
    const d = new Date(parts[0], parts[1] - 1, parts[2] + deltaDays);
    return formatDateYMD(d);
  }

  function formatTimeHM(date) {
    const d = date instanceof Date ? date : new Date(date);
    return `${pad2(d.getHours())}:${pad2(d.getMinutes())}`;
  }

  function chineseIntToNumber(raw) {
    if (raw === null || raw === undefined) return NaN;
    const str = String(raw).trim();
    if (!str) return NaN;
    if (/^\d+(?:\.\d+)?$/.test(str)) return Number(str);

    // 口语简写：一百二 -> 120, 两百五 -> 250
    const spokenHundred = str.match(/^([一二两三四五六七八九])百([一二两三四五六七八九])$/);
    if (spokenHundred) {
      return CN_DIGITS[spokenHundred[1]] * 100 + CN_DIGITS[spokenHundred[2]] * 10;
    }

    let total = 0;
    let current = 0;
    let hasDigit = false;
    for (let i = 0; i < str.length; i++) {
      const ch = str[i];
      if (ch in CN_DIGITS) {
        current = CN_DIGITS[ch];
        hasDigit = true;
      } else if (ch === '十') {
        total += (hasDigit ? current : 1) * 10;
        current = 0;
        hasDigit = false;
      } else if (ch === '百') {
        total += (hasDigit ? current : 1) * 100;
        current = 0;
        hasDigit = false;
      } else {
        return NaN;
      }
    }
    return total + current;
  }

  function parseMinuteToken(token) {
    if (!token) return 0;
    if (token === '半') return 30;
    if (token === '刻' || token === '一刻') return 15;
    if (token === '三刻') return 45;
    const n = chineseIntToNumber(token);
    if (Number.isFinite(n) && n >= 0 && n < 60) return n;
    return 0;
  }

  function applyPeriodToHour(hour, period) {
    if (!Number.isFinite(hour)) return hour;
    if (!period) return hour;
    if (period === '凌晨' || period === '半夜') {
      return hour === 12 ? 0 : hour;
    }
    if (period === '早上' || period === '早晨' || period === '清晨' || period === '上午') {
      return hour === 12 ? 0 : hour;
    }
    if (period === '中午') {
      if (hour >= 1 && hour <= 10) return hour + 12;
      return hour;
    }
    if (period === '午后' || period === '下午' || period === '傍晚' || period === '晚上' || period === '夜间') {
      if (hour >= 1 && hour <= 11) return hour + 12;
      return hour;
    }
    return hour;
  }

  function buildHM(hour, minute) {
    if (!Number.isFinite(hour) || hour < 0 || hour > 23) return '';
    const m = Number.isFinite(minute) && minute >= 0 && minute < 60 ? minute : 0;
    return `${pad2(hour)}:${pad2(m)}`;
  }

  function timeToMinutes(hm) {
    if (!hm || !/^\d{2}:\d{2}$/.test(hm)) return NaN;
    const [h, m] = hm.split(':').map(Number);
    return h * 60 + m;
  }

  function minutesToTime(totalMinutes) {
    const norm = ((Math.round(totalMinutes) % 1440) + 1440) % 1440;
    return `${pad2(Math.floor(norm / 60))}:${pad2(norm % 60)}`;
  }

  function formatDurationText(minutes) {
    if (!Number.isFinite(minutes) || minutes <= 0) return '';
    const m = Math.round(minutes);
    const h = Math.floor(m / 60);
    const rem = m % 60;
    if (h > 0 && rem > 0) return `${h}小时${rem}分钟`;
    if (h > 0) return `${h}小时`;
    return `${rem}分钟`;
  }

  function parseDateOffset(text, nowDate) {
    const baseYMD = formatDateYMD(nowDate);
    if (/前天/.test(text)) return addDaysYMD(baseYMD, -2);
    if (/昨天|昨日/.test(text)) return addDaysYMD(baseYMD, -1);
    if (/今天|今日/.test(text)) return baseYMD;
    return baseYMD;
  }

  function parseTimeAndRange(text, nowDate) {
    const now = nowDate instanceof Date ? nowDate : new Date(nowDate || Date.now());

    // 1. 显式时间段：如 "下午2点半到4点"、"10点睡到11点半"、"13:00-14:30"
    const rangeRegex = /(早上|早晨|清晨|上午|中午|午后|下午|傍晚|晚上|夜间|半夜|凌晨)?\s*(\d{1,2}|[一二两三四五六七八九十]{1,3})\s*(?:[点时]|[:：])\s*(\d{1,2}|半|三刻|一刻|刻|[一二三四五六七八九十]{1,3})?分?\s*(?:到|至|~|—|-|睡到|一直睡到)\s*(早上|早晨|清晨|上午|中午|午后|下午|傍晚|晚上|夜间|半夜|凌晨)?\s*(\d{1,2}|[一二两三四五六七八九十]{1,3})\s*(?:[点时]|[:：])\s*(\d{1,2}|半|三刻|一刻|刻|[一二三四五六七八九十]{1,3})?分?/;
    const rangeMatch = text.match(rangeRegex);
    if (rangeMatch) {
      const p1 = rangeMatch[1] || '';
      const h1Raw = chineseIntToNumber(rangeMatch[2]);
      const m1Raw = parseMinuteToken(rangeMatch[3]);
      let p2 = rangeMatch[4] || '';
      const h2Raw = chineseIntToNumber(rangeMatch[5]);
      const m2Raw = parseMinuteToken(rangeMatch[6]);

      const h1 = applyPeriodToHour(h1Raw, p1);
      if (!p2 && p1 && h1 >= 12 && h2Raw <= 11) {
        p2 = p1;
      }
      let h2 = applyPeriodToHour(h2Raw, p2);
      if (!p2 && !p1 && h2 < h1 && h2 <= 11) {
        // 如 "11点到1点" -> 11:00 - 13:00
        h2 += 12;
      }

      const startTime = buildHM(h1, m1Raw);
      const endTime = buildHM(h2, m2Raw);
      if (startTime && endTime) {
        let diff = timeToMinutes(endTime) - timeToMinutes(startTime);
        if (diff <= 0) diff += 1440; // 跨夜睡眠
        return {
          startTime,
          endTime,
          durationMinutes: diff,
          matchedText: rangeMatch[0]
        };
      }
    }

    // 2. 相对时间："刚才" / "刚刚" / "现在"
    if (/刚才|刚刚|这会儿|现在|刚喝|刚吃|刚睡|刚拉|刚换/.test(text)) {
      return {
        startTime: formatTimeHM(now),
        endTime: '',
        durationMinutes: 0,
        matchedText: '刚才'
      };
    }

    // 3. "XX分钟前" / "半小时前" / "X小时前"
    const agoMinMatch = text.match(/(\d+|半|[一二两三四五六七八九十]+)\s*个?\s*(?:分钟|分)\s*前/);
    if (agoMinMatch) {
      const mins = agoMinMatch[1] === '半' ? 0.5 : chineseIntToNumber(agoMinMatch[1]);
      if (Number.isFinite(mins)) {
        const t = new Date(now.getTime() - mins * 60000);
        return { startTime: formatTimeHM(t), endTime: '', durationMinutes: 0, matchedText: agoMinMatch[0] };
      }
    }
    const agoHourMatch = text.match(/(\d+(?:\.\d+)?|半|[一二两三四五六七八九十]+)\s*个?\s*(?:小时|钟头)\s*前/);
    if (agoHourMatch) {
      const hrs = agoHourMatch[1] === '半' ? 0.5 : chineseIntToNumber(agoHourMatch[1]);
      if (Number.isFinite(hrs)) {
        const t = new Date(now.getTime() - hrs * 3600000);
        return { startTime: formatTimeHM(t), endTime: '', durationMinutes: 0, matchedText: agoHourMatch[0] };
      }
    }

    // 4. 单一时刻：如 "早上8点半"、"下午两点"、"14:20"、"八点"
    const singleRegex = /(早上|早晨|清晨|上午|中午|午后|下午|傍晚|晚上|夜间|半夜|凌晨)?\s*(\d{1,2}|[一二两三四五六七八九十]{1,3})\s*(?:[点时]|[:：])\s*(\d{1,2}|半|三刻|一刻|刻|[一二三四五六七八九十]{1,3})?分?/;
    const singleMatch = text.match(singleRegex);
    if (singleMatch) {
      const period = singleMatch[1] || '';
      const hRaw = chineseIntToNumber(singleMatch[2]);
      const mRaw = parseMinuteToken(singleMatch[3]);
      if (Number.isFinite(hRaw) && hRaw >= 0 && hRaw <= 23) {
        const h = applyPeriodToHour(hRaw, period);
        const hm = buildHM(h, mRaw);
        if (hm) {
          return {
            startTime: hm,
            endTime: '',
            durationMinutes: 0,
            matchedText: singleMatch[0]
          };
        }
      }
    }

    return { startTime: '', endTime: '', durationMinutes: 0, matchedText: '' };
  }

  function parseSleepDuration(text) {
    // 匹配 "1个半小时" / "一个半小时" / "2小时30分钟" / "40分钟" / "半小时"
    const mixedMatch = text.match(/(\d+|[一二两三四五六七八九十]+)\s*个?\s*(?:小时|钟头|h)\s*(\d+|半|[一二三四五六七八九十]+)\s*(?:分钟|分)?/);
    if (mixedMatch) {
      const hrs = chineseIntToNumber(mixedMatch[1]);
      const mins = mixedMatch[2] === '半' ? 30 : chineseIntToNumber(mixedMatch[2]);
      if (Number.isFinite(hrs) && Number.isFinite(mins)) {
        return hrs * 60 + mins;
      }
    }

    const hourAndHalfMatch = text.match(/(\d+|[一二两三四五六七八九十]+)\s*个\s*半\s*(?:小时|钟头)/);
    if (hourAndHalfMatch) {
      const hrs = chineseIntToNumber(hourAndHalfMatch[1]);
      if (Number.isFinite(hrs)) return hrs * 60 + 30;
    }

    if (/半\s*个?\s*(?:小时|钟头)/.test(text) && !/前/.test(text)) {
      return 30;
    }

    const hourMatch = text.match(/(?:睡了?|大约|大概|共|持续)?\s*(\d+(?:\.\d+)?|[一二两三四五六七八九十]+)\s*个?\s*(?:小时|钟头|h)(?!前)/);
    if (hourMatch) {
      const hrs = chineseIntToNumber(hourMatch[1]);
      if (Number.isFinite(hrs) && hrs > 0 && hrs <= 24) {
        return Math.round(hrs * 60);
      }
    }

    const minMatch = text.match(/(?:睡了?|大约|大概|共|持续)?\s*(\d+|[一二两三四五六七八九十]+)\s*(?:分钟|min)(?!前)/);
    if (minMatch) {
      const mins = chineseIntToNumber(minMatch[1]);
      if (Number.isFinite(mins) && mins > 0 && mins <= 720) {
        return mins;
      }
    }

    return 0;
  }

  function detectCategory(text) {
    // 优先级：喝水关键词（避免 "喝" 被饮食抢走）、睡觉、大小便、饮食、其他
    const hasWater = WATER_KEYWORDS.some((kw) => text.includes(kw));
    const hasDietFood = FOOD_KEYWORDS.some((kw) => text.includes(kw)) || /(吃了|喝奶|喂奶|吃辅食|吃饭|吃东西|喂了)/.test(text);
    if (hasWater && !hasDietFood) return 'water';
    if (SLEEP_KEYWORDS.some((kw) => text.includes(kw))) return 'sleep';
    if (DIAPER_KEYWORDS.some((kw) => text.includes(kw))) return 'diaper';
    if (hasDietFood) return 'diet';
    if (hasWater) return 'water';
    if (OTHER_KEYWORDS.some((kw) => text.includes(kw))) return 'other';
    return '';
  }

  function extractDietDetails(text) {
    const foundFoods = [];
    for (const kw of FOOD_KEYWORDS) {
      if (text.includes(kw)) {
        // 避免重复添加子串，如已有 "配方奶" 不再加 "奶"
        const covered = foundFoods.some((existing) => existing.includes(kw));
        if (!covered) {
          // 统一口语词
          if (kw === '喝奶' || kw === '吃奶') {
            if (!foundFoods.includes('奶')) foundFoods.push('奶');
          } else {
            foundFoods.push(kw);
          }
        }
      }
    }

    // 如果只匹配到笼统的 "奶"，看有没有具体修饰；如果有 "奶粉"/"母乳" 则移除单独的 "奶"
    const cleanedFoods = foundFoods.filter((f, _, arr) => {
      if (f === '奶' && arr.some((x) => x !== '奶' && x.includes('奶'))) return false;
      return true;
    });

    // 尝试提取量：优先毫升/ml，其次克/g/碗/勺/个等
    const amounts = [];
    const mlRegex = /(\d+(?:\.\d+)?|[一二两三四五六七八九十百]+)\s*(?:毫升|ml|ML)/g;
    let m;
    while ((m = mlRegex.exec(text)) !== null) {
      const val = chineseIntToNumber(m[1]);
      if (Number.isFinite(val) && val > 0) amounts.push(`${val}ml`);
    }

    const solidUnitRegex = /(半|[一二两三四五六七八九十百]+|\d+(?:\.\d+)?)\s*(克|g|G|碗|小碗|大碗|勺|个|颗|块|片|根|条|袋|盒|份|口|瓣|粒|两)/g;
    while ((m = solidUnitRegex.exec(text)) !== null) {
      const numStr = m[1] === '半' ? '半' : chineseIntToNumber(m[1]);
      const unit = m[2].toLowerCase() === 'g' ? 'g' : m[2];
      if (numStr === '半' || (Number.isFinite(numStr) && numStr > 0)) {
        amounts.push(`${numStr}${unit}`);
      }
    }

    // 特殊表达："吃了一点" / "喝了几口"
    if (amounts.length === 0) {
      const roughMatch = text.match(/(一点点?|几口|少量|大半碗|小半碗)/);
      if (roughMatch) {
        amounts.push(roughMatch[1]);
      }
    }

    // 识别不出具体食物时，检查是否是笼统说法："吃饭" / "吃东西"
    let item = cleanedFoods.join('、');
    let isVagueItem = false;
    if (!item) {
      if (/吃饭|吃东西|吃辅食|喂饭/.test(text)) {
        item = /辅食/.test(text) ? '辅食' : (/吃饭|喂饭/.test(text) ? '吃饭' : '饮食(待明确)');
        isVagueItem = !/吃饭|喂饭/.test(text);
      }
    } else if (item === '饭') {
      item = '米饭';
    }

    return {
      item,
      amount: amounts.join(' + '),
      isVagueItem
    };
  }

  function extractWaterDetails(text) {
    let item = '温开水';
    if (text.includes('白开水')) item = '白开水';
    else if (text.includes('温水')) item = '温水';
    else if (text.includes('温开水')) item = '温开水';

    const amounts = [];
    const mlMatch = text.match(/(\d+(?:\.\d+)?|[一二两三四五六七八九十百]+)\s*(?:毫升|ml|ML)/);
    if (mlMatch) {
      const val = chineseIntToNumber(mlMatch[1]);
      if (Number.isFinite(val) && val > 0) amounts.push(`${val}ml`);
    } else {
      const unitMatch = text.match(/(半|[一二两三四五六七八九十]+|\d+)\s*(口|勺|杯|小杯)/);
      if (unitMatch) {
        const numStr = unitMatch[1] === '半' ? '半' : chineseIntToNumber(unitMatch[1]);
        amounts.push(`${numStr}${unitMatch[2]}`);
      }
    }

    return {
      item,
      amount: amounts.join('')
    };
  }

  function extractSleepDetails(text, timeInfo) {
    let item = '睡觉';
    if (text.includes('午睡')) item = '午睡';
    else if (text.includes('夜觉')) item = '夜觉';
    else if (text.includes('小睡')) item = '小睡';
    else if (timeInfo.startTime) {
      const hour = Number(timeInfo.startTime.split(':')[0]);
      if (hour >= 11 && hour <= 16) item = '午睡';
      else if (hour >= 19 || hour <= 5) item = '夜觉';
      else item = '小睡';
    }

    const inProgress = /(正在睡|睡着了|刚睡着|刚入睡|还没醒)/.test(text) && !timeInfo.endTime;
    const isWakeOnly = /(醒了|睡醒|起床)/.test(text) && !/睡到/.test(text) && !timeInfo.endTime;
    let durationMinutes = timeInfo.durationMinutes || parseSleepDuration(text);
    let startTime = timeInfo.startTime;
    let endTime = timeInfo.endTime;

    if (startTime && !endTime && durationMinutes > 0) {
      endTime = minutesToTime(timeToMinutes(startTime) + durationMinutes);
    } else if (!startTime && endTime && durationMinutes > 0) {
      startTime = minutesToTime(timeToMinutes(endTime) - durationMinutes);
    } else if (isWakeOnly && startTime && !endTime) {
      // 用户只说了 "三点半醒了"
      endTime = startTime;
      startTime = '';
    }

    return {
      item,
      startTime,
      endTime,
      durationMinutes,
      amount: durationMinutes > 0 ? formatDurationText(durationMinutes) : '',
      inProgress
    };
  }

  function extractDiaperDetails(text) {
    const parts = [];
    if (/大便|拉臭臭|拉粑粑|拉屎|便便/.test(text)) parts.push('大便');
    if (/小便|尿尿|嘘嘘/.test(text)) parts.push('小便');
    if (parts.length === 0 && /尿不湿|纸尿裤|尿片/.test(text)) parts.push('换尿不湿');

    const traits = [];
    ['正常', '成形', '金黄', '偏稀', '稀水', '偏干', '干硬', '发绿', '奶瓣'].forEach((t) => {
      if (text.includes(t)) traits.push(t);
    });

    const countMatch = text.match(/(\d+|[一二两三四五]+)\s*次/);
    const count = countMatch ? `${chineseIntToNumber(countMatch[1])}次` : '1次';

    return {
      item: parts.join('、') + (traits.length ? `(${traits.join('/')})` : ''),
      amount: count
    };
  }

  function extractOtherDetails(text) {
    const tempMatch = text.match(/(\d{2}(?:\.\d+)?)\s*(?:度|℃|°C)/);
    if (tempMatch) {
      return { item: '测体温', amount: `${tempMatch[1]}℃` };
    }
    const weightMatch = text.match(/(\d+(?:\.\d+)?)\s*(?:斤|公斤|kg)/);
    if (weightMatch && /体重/.test(text)) {
      return { item: '量体重', amount: weightMatch[0] };
    }
    if (/维生素|ad|d3/i.test(text)) {
      return { item: '补充维生素', amount: '1粒' };
    }
    if (/洗澡/.test(text)) return { item: '洗澡', amount: '1次' };
    if (/晒太阳|外出|散步/.test(text)) return { item: '户外活动', amount: '1次' };
    return { item: text.slice(0, 16), amount: '' };
  }

  function computeMissingFields(record) {
    const missing = [];
    if (record.category === 'diet') {
      if (!record.time) missing.push('time');
      if (!record.item || record.isVagueItem) missing.push('item');
      if (!record.amount) missing.push('amount');
    } else if (record.category === 'water') {
      if (!record.time) missing.push('time');
      if (!record.amount) missing.push('amount');
    } else if (record.category === 'sleep') {
      if (!record.time) missing.push('sleepStart');
      if (!record.endTime && !record.durationMinutes && !record.inProgress) {
        missing.push('sleepEndOrDuration');
      }
    } else if (record.category === 'diaper') {
      if (!record.time) missing.push('time');
    } else if (record.category === 'other') {
      if (!record.time) missing.push('time');
    }
    return missing;
  }

  function buildPromptForMissing(record) {
    if (!record.missingFields || record.missingFields.length === 0) return '';
    const catLabel = CATEGORY_META[record.category] ? CATEGORY_META[record.category].label : '记录';
    const labels = record.missingFields.map((f) => FIELD_LABELS[f] || f);
    if (record.category === 'sleep' && record.missingFields.includes('sleepEndOrDuration')) {
      if (!record.time) {
        return `已记下${catLabel}，还缺入睡时间和睡醒时间（或睡了多久），请补充一下`;
      }
      return `已记下${record.time}开始睡觉，还缺醒来时间或睡了多久（如果宝宝还在睡，可直接点“还在睡”）`;
    }
    return `已记下${catLabel}${record.item ? `（${record.item}）` : ''}，还缺【${labels.join('、')}】，请直接说或点击补充`;
  }

  function parseSingleClause(clause, nowDate, sharedDateYMD) {
    const text = clause.trim();
    if (!text) return null;

    const category = detectCategory(text);
    const timeInfo = parseTimeAndRange(text, nowDate);
    const dateYMD = sharedDateYMD || parseDateOffset(text, nowDate);

    // 如果既没有类别，只是纯时间或纯用量片段，返回一个碎片标记给上层合并
    if (!category) {
      const amountOnly = text.match(/(\d+(?:\.\d+)?|[一二两三四五六七八九十百半]+)\s*(?:毫升|ml|ML|克|g|G|碗|勺|个|次|小时|分钟)/);
      const durationOnly = parseSleepDuration(text);
      if (timeInfo.startTime || amountOnly || durationOnly > 0) {
        return {
          _fragment: true,
          timeInfo,
          durationMinutes: durationOnly,
          rawText: text
        };
      }
      return null;
    }

    let record = {
      id: '',
      date: dateYMD,
      category,
      categoryLabel: CATEGORY_META[category].label,
      time: timeInfo.startTime,
      endTime: timeInfo.endTime,
      durationMinutes: timeInfo.durationMinutes || 0,
      item: '',
      amount: '',
      isVagueItem: false,
      inProgress: false,
      note: '',
      rawText: text,
      missingFields: []
    };

    if (category === 'diet') {
      const d = extractDietDetails(text);
      record.item = d.item;
      record.amount = d.amount;
      record.isVagueItem = d.isVagueItem;
    } else if (category === 'water') {
      const w = extractWaterDetails(text);
      record.item = w.item;
      record.amount = w.amount;
    } else if (category === 'sleep') {
      const s = extractSleepDetails(text, timeInfo);
      record.item = s.item;
      record.time = s.startTime;
      record.endTime = s.endTime;
      record.durationMinutes = s.durationMinutes;
      record.amount = s.amount;
      record.inProgress = s.inProgress;
    } else if (category === 'diaper') {
      const dp = extractDiaperDetails(text);
      record.item = dp.item;
      record.amount = dp.amount;
    } else {
      const ot = extractOtherDetails(text);
      record.item = ot.item;
      record.amount = ot.amount;
    }

    record.missingFields = computeMissingFields(record);
    record.promptMessage = buildPromptForMissing(record);
    return record;
  }

  function mergeClauseIntoRecord(prev, currText, nowDate) {
    const updated = applySupplement(prev, currText, nowDate);
    updated.rawText = `${prev.rawText}，${currText}`;
    return updated;
  }

  function splitClauses(input) {
    return String(input || '')
      .replace(/[。；;！!\n\r]+/g, '，')
      .replace(/(然后|接着|还有|另外|顺便|之后)/g, '，')
      .split(/[，,]+/)
      .map((s) => s.trim())
      .filter(Boolean);
  }

  function parseUtterance(input, options) {
    const opts = options || {};
    const nowDate = opts.now instanceof Date ? opts.now : new Date(opts.now || Date.now());
    const raw = String(input || '').trim();
    if (!raw) {
      return { records: [], unrecognized: false, rawText: '' };
    }

    // 整句话里的日期词共享给后续分句（如 "昨天早上8点喝奶，10点喝水"）
    const sharedDateYMD = /(昨天|昨日|前天|今天|今日)/.test(raw)
      ? parseDateOffset(raw, nowDate)
      : (opts.defaultDate || formatDateYMD(nowDate));

    const clauses = splitClauses(raw);
    const records = [];
    let pendingTimeOnly = null;

    for (const clause of clauses) {
      const parsed = parseSingleClause(clause, nowDate, sharedDateYMD);
      if (!parsed) continue;

      if (parsed._fragment) {
        // 情况1：先说了时间，紧接着下一句说事件（如 "早上8点半，喝了150毫升奶粉"）
        if (parsed.timeInfo.startTime && records.length === 0) {
          pendingTimeOnly = parsed.timeInfo;
          continue;
        }
        // 情况2：紧跟在上一条记录后的补充碎片（如 "喝了水，30毫升" 或 "两点睡了，睡了一小时"）
        if (records.length > 0) {
          const prev = records[records.length - 1];
          records[records.length - 1] = mergeClauseIntoRecord(prev, clause, nowDate);
        }
        continue;
      }

      // 如果上一条是同类别且当前这条没有时间、恰好能补齐上一条缺失字段，则合并
      if (records.length > 0) {
        const prev = records[records.length - 1];
        const canMergeSameCat =
          prev.category === parsed.category &&
          prev.missingFields.length > 0 &&
          (!parsed.time || !prev.time) &&
          !(prev.time && parsed.time && prev.time !== parsed.time);
        if (canMergeSameCat) {
          records[records.length - 1] = mergeClauseIntoRecord(prev, clause, nowDate);
          continue;
        }
      }

      // 吸收前面单独出现的时间片段
      if (pendingTimeOnly && !parsed.time) {
        parsed.time = pendingTimeOnly.startTime;
        if (parsed.category === 'sleep') {
          if (pendingTimeOnly.endTime && !parsed.endTime) {
            parsed.endTime = pendingTimeOnly.endTime;
            parsed.durationMinutes = pendingTimeOnly.durationMinutes;
            parsed.amount = formatDurationText(parsed.durationMinutes);
          } else if (parsed.durationMinutes > 0 && parsed.time && !parsed.endTime) {
            parsed.endTime = minutesToTime(timeToMinutes(parsed.time) + parsed.durationMinutes);
          }
        }
        parsed.missingFields = computeMissingFields(parsed);
        parsed.promptMessage = buildPromptForMissing(parsed);
        pendingTimeOnly = null;
      }

      records.push(parsed);
    }

    return {
      records,
      unrecognized: records.length === 0,
      rawText: raw
    };
  }

  function applySupplement(record, supplementText, nowDate) {
    const now = nowDate instanceof Date ? nowDate : new Date(nowDate || Date.now());
    const text = String(supplementText || '').trim();
    if (!text) return record;

    const next = Object.assign({}, record);
    const timeInfo = parseTimeAndRange(text, now);

    // 特殊快捷表达："还在睡" / "正在睡"
    if (next.category === 'sleep' && /(还在睡|正在睡|没醒)/.test(text)) {
      next.inProgress = true;
      next.missingFields = computeMissingFields(next);
      next.promptMessage = buildPromptForMissing(next);
      return next;
    }

    if (next.category === 'diet') {
      if (!next.time && timeInfo.startTime) {
        next.time = timeInfo.startTime;
      }
      const d = extractDietDetails(text);
      if ((!next.item || next.isVagueItem) && d.item && !d.isVagueItem) {
        next.item = d.item;
        next.isVagueItem = false;
      }
      if (!next.amount && d.amount) {
        next.amount = d.amount;
      }
      // 只有喝奶/液态饮品才把纯数字按 ml 处理；吃饭/辅食按克(g)或份处理
      if (!next.amount && /^\d{1,3}$/.test(text)) {
        const isLiquidDiet = /(奶|母乳|奶粉|牛奶|酸奶|汤)/.test(next.item || '') && !/(米饭|米粉|粥|面|泥|菜|肉|蛋)/.test(next.item || '');
        if (isLiquidDiet) {
          next.amount = `${text}ml`;
        } else {
          const numVal = Number(text);
          next.amount = numVal >= 10 ? `${text}g` : `${text}份`;
        }
      }
    } else if (next.category === 'water') {
      if (!next.time && timeInfo.startTime) {
        next.time = timeInfo.startTime;
      }
      const w = extractWaterDetails(text);
      if (!next.amount && w.amount) {
        next.amount = w.amount;
      }
      if (!next.amount && /^\d{1,3}$/.test(text)) {
        next.amount = `${text}ml`;
      }
    } else if (next.category === 'sleep') {
      const dur = timeInfo.durationMinutes || parseSleepDuration(text);
      if (timeInfo.startTime && timeInfo.endTime) {
        next.time = timeInfo.startTime;
        next.endTime = timeInfo.endTime;
        next.durationMinutes = dur;
        next.amount = formatDurationText(dur);
        next.inProgress = false;
      } else if (!next.time && timeInfo.startTime && !/(醒|起床)/.test(text)) {
        next.time = timeInfo.startTime;
      } else if (next.time && timeInfo.startTime && (!next.endTime || /(醒|起床|到)/.test(text))) {
        next.endTime = timeInfo.startTime;
        let diff = timeToMinutes(next.endTime) - timeToMinutes(next.time);
        if (diff <= 0) diff += 1440;
        next.durationMinutes = diff;
        next.amount = formatDurationText(diff);
        next.inProgress = false;
      }

      if (dur > 0 && !next.durationMinutes) {
        next.durationMinutes = dur;
        next.amount = formatDurationText(dur);
        next.inProgress = false;
        if (next.time && !next.endTime) {
          next.endTime = minutesToTime(timeToMinutes(next.time) + dur);
        } else if (!next.time && next.endTime) {
          next.time = minutesToTime(timeToMinutes(next.endTime) - dur);
        }
      }
    } else {
      if (!next.time && timeInfo.startTime) {
        next.time = timeInfo.startTime;
      }
    }

    next.missingFields = computeMissingFields(next);
    next.promptMessage = buildPromptForMissing(next);
    return next;
  }

  return {
    CATEGORY_META,
    FIELD_LABELS,
    formatDateYMD,
    formatTimeHM,
    formatDurationText,
    chineseIntToNumber,
    parseUtterance,
    applySupplement,
    computeMissingFields,
    buildPromptForMissing
  };
});
