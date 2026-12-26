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
    nightWake: { id: 'nightWake', label: '夜醒', badgeClass: 'badge-nightwake' },
    diaper: { id: 'diaper', label: '拉撒', badgeClass: 'badge-diaper' },
    outdoor: { id: 'outdoor', label: '户外', badgeClass: 'badge-outdoor' },
    symptom: { id: 'symptom', label: '症状', badgeClass: 'badge-symptom' },
    medicine: { id: 'medicine', label: '吃药', badgeClass: 'badge-medicine' },
    other: { id: 'other', label: '其他', badgeClass: 'badge-other' }
  };

  const FIELD_LABELS = {
    time: '时间',
    item: '具体内容',
    amount: '用量/数量',
    sleepEndOrDuration: '醒来时间或睡眠时长',
    sleepStart: '入睡时间',
    temperature: '体温度数',
    duration: '活动时长'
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
  const NIGHT_WAKE_KEYWORDS = ['夜醒', '半夜醒', '凌晨醒', '夜里醒', '夜里哭', '惊醒', '夜哭', '半夜哭'];
  const SLEEP_KEYWORDS = ['午睡', '小睡', '夜觉', '睡着', '入睡', '睡觉', '睡醒', '醒来', '起床', '睡到', '睡了', '困了睡', '睡'];
  const DIAPER_KEYWORDS = ['大便', '小便', '拉臭臭', '拉粑粑', '拉屎', '便便', '尿尿', '嘘嘘', '换尿不湿', '尿不湿', '纸尿裤', '尿片', '排便', '排尿'];
  const OUTDOOR_KEYWORDS = ['户外', '晒太阳', '散步', '逛公园', '去公园', '公园玩', '出门玩', '小区玩', '遛弯', '游泳', '外出', '出去玩'];
  const SYMPTOM_KEYWORDS = [
    '发烧', '发热', '低烧', '高烧', '退烧', '体温', '量体温', '烧到',
    '咳嗽', '干咳', '有痰', '流鼻涕', '流涕', '鼻涕', '鼻塞', '打喷嚏',
    '呕吐', '吐奶', '干呕', '拉肚子', '腹泻', '水样便', '蛋花便',
    '皮疹', '湿疹', '红疹', '荨麻疹', '过敏', '起疹子', '红屁股',
    '精神差', '精神不好', '嗜睡', '烦躁', '哭闹', '食欲差', '不爱吃', '厌奶', '嗓子哑', '出牙', '不舒服', '生病'
  ];
  const MEDICINE_KEYWORDS = [
    '美林', '布洛芬', '泰诺林', '对乙酰氨基酚', '退烧药', '退热贴', '物理降温', '温水擦浴',
    '益生菌', '蒙脱石散', '口服补液盐', '补液盐', '小儿氨酚', '止咳药', '止咳糖浆', '消炎药', '头孢', '阿莫西林',
    '雾化', '海盐水', '洗鼻', '吸鼻器', '涂药膏', '药膏', '炉甘石', '地奈德',
    '维生素d', '维生素ad', '维生素', 'ad', 'd3', '吃药', '喂药', '服药', '用药', '打疫苗', '疫苗'
  ];
  const OTHER_KEYWORDS = ['洗澡', '身高', '体重', '拍嗝', '抚触', '剪指甲'];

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

  const PERIOD_PATTERN = '早上|早晨|清晨|上午|今早|昨早|早起|中午|午后|下午|傍晚|晚上|夜间|晚间|夜里|昨晚|昨夜|前晚|前夜|大前晚|今晚|今夜|半夜|凌晨';

  function applyPeriodToHour(hour, period) {
    if (!Number.isFinite(hour)) return hour;
    if (!period) return hour;
    if (period === '凌晨' || period === '半夜') {
      return hour === 12 ? 0 : hour;
    }
    if (period === '早上' || period === '早晨' || period === '清晨' || period === '上午' || period === '今早' || period === '昨早' || period === '早起') {
      return hour === 12 ? 0 : hour;
    }
    if (period === '中午') {
      if (hour >= 1 && hour <= 10) return hour + 12;
      return hour;
    }
    if (period === '夜里') {
      if (hour === 12) return 0;
      if (hour >= 7 && hour <= 11) return hour + 12;
      return hour;
    }
    if (
      period === '午后' || period === '下午' || period === '傍晚' ||
      period === '晚上' || period === '夜间' || period === '晚间' ||
      period === '昨晚' || period === '昨夜' || period === '前晚' || period === '前夜' || period === '大前晚' ||
      period === '今晚' || period === '今夜'
    ) {
      if (hour === 12 && !/^(午后|下午|傍晚)$/.test(period)) return 0;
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

  function hasExplicitDate(text) {
    return /(?:大前天|大前晚|前天|前晚|前夜|昨天|昨日|昨晚|昨夜|昨早|昨儿|今天|今日|今晚|今夜|今早|(?:\d+|[一二两三四五六七八九十]+)\s*天前|\d{4}[-\/.]\d{1,2}[-\/.]\d{1,2}|(?:^|\s)\d{1,2}[-\/]\d{1,2}(?=\s|$|早|上|中|下|傍|晚|夜|凌|半)|\d{1,2}月\d{1,2}[日号])/.test(text);
  }

  function parseDateOffset(text, nowDate) {
    const base = nowDate instanceof Date ? nowDate : new Date(nowDate || Date.now());
    const baseYMD = formatDateYMD(base);
    const s = String(text || '');
    if (/大前天|大前晚/.test(s)) return addDaysYMD(baseYMD, -3);
    if (/前天|前晚|前夜/.test(s)) return addDaysYMD(baseYMD, -2);
    if (/昨天|昨日|昨晚|昨夜|昨早|昨儿/.test(s)) return addDaysYMD(baseYMD, -1);
    if (/今天|今日|今晚|今夜|今早/.test(s)) return baseYMD;
    const daysAgoMatch = s.match(/(\d+|[一二两三四五六七八九十]+)\s*天前/);
    if (daysAgoMatch) {
      const n = chineseIntToNumber(daysAgoMatch[1]);
      if (Number.isFinite(n) && n > 0 && n <= 365) {
        return addDaysYMD(baseYMD, -n);
      }
    }
    const ymdMatch = s.match(/(\d{4})[-\/.](\d{1,2})[-\/.](\d{1,2})/);
    if (ymdMatch) {
      const y = Number(ymdMatch[1]);
      const m = Number(ymdMatch[2]);
      const d = Number(ymdMatch[3]);
      if (m >= 1 && m <= 12 && d >= 1 && d <= 31) {
        return `${y}-${pad2(m)}-${pad2(d)}`;
      }
    }
    const mdMatch = s.match(/(\d{1,2})月(\d{1,2})[日号]/);
    if (mdMatch) {
      const m = Number(mdMatch[1]);
      const d = Number(mdMatch[2]);
      if (m >= 1 && m <= 12 && d >= 1 && d <= 31) {
        return `${base.getFullYear()}-${pad2(m)}-${pad2(d)}`;
      }
    }
    const slashMd = s.match(/(?:^|\s)(\d{1,2})[-\/](\d{1,2})(?=\s|$|早|上|中|下|傍|晚|夜|凌|半)/);
    if (slashMd) {
      const m = Number(slashMd[1]);
      const d = Number(slashMd[2]);
      if (m >= 1 && m <= 12 && d >= 1 && d <= 31) {
        return `${base.getFullYear()}-${pad2(m)}-${pad2(d)}`;
      }
    }
    return baseYMD;
  }

  function parseTimeAndRange(text, nowDate) {
    const now = nowDate instanceof Date ? nowDate : new Date(nowDate || Date.now());

    const rangeRegex = new RegExp(
      `(${PERIOD_PATTERN})?\\s*(\\d{1,2}|[一二两三四五六七八九十]{1,3})\\s*(?:[点时]|[:：])\\s*(\\d{1,2}|半|三刻|一刻|刻|[一二三四五六七八九十]{1,3})?分?\\s*(?:宝宝)?\\s*(?:午睡|小睡|夜觉|睡觉|户外|玩)?\\s*(?:到|至|~|—|-|睡到|一直睡到|玩到)\\s*(?:今天|今日|次日|第二天|明天)?\\s*(${PERIOD_PATTERN})?\\s*(\\d{1,2}|[一二两三四五六七八九十]{1,3})\\s*(?:[点时]|[:：])\\s*(\\d{1,2}|半|三刻|一刻|刻|[一二三四五六七八九十]{1,3})?分?`
    );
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
        h2 += 12;
      }

      const startTime = buildHM(h1, m1Raw);
      const endTime = buildHM(h2, m2Raw);
      if (startTime && endTime) {
        let diff = timeToMinutes(endTime) - timeToMinutes(startTime);
        if (diff <= 0) diff += 1440;
        const midnightNextDay = Boolean(h1Raw === 12 && h1 === 0 && /^(晚上|夜间|晚间|夜里|昨晚|昨夜|前晚|前夜|大前晚|今晚|今夜)$/.test(p1));
        return { startTime, endTime, durationMinutes: diff, midnightNextDay, matchedText: rangeMatch[0] };
      }
    }

    if (/刚才|刚刚|这会儿|现在|刚喝|刚吃|刚睡|刚拉|刚换|刚醒|刚量|刚喂/.test(text)) {
      return { startTime: formatTimeHM(now), endTime: '', durationMinutes: 0, matchedText: '刚才' };
    }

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

    const singleRegex = new RegExp(
      `(${PERIOD_PATTERN})?\\s*(\\d{1,2}|[一二两三四五六七八九十]{1,3})\\s*(?:[点时]|[:：])\\s*(\\d{1,2}|半|三刻|一刻|刻|[一二三四五六七八九十]{1,3})?分?`
    );
    const singleMatch = text.match(singleRegex);
    if (singleMatch) {
      const period = singleMatch[1] || '';
      const hRaw = chineseIntToNumber(singleMatch[2]);
      const mRaw = parseMinuteToken(singleMatch[3]);
      if (Number.isFinite(hRaw) && hRaw >= 0 && hRaw <= 23) {
        const h = applyPeriodToHour(hRaw, period);
        const hm = buildHM(h, mRaw);
        if (hm) {
          const midnightNextDay = Boolean(hRaw === 12 && h === 0 && /^(晚上|夜间|晚间|夜里|昨晚|昨夜|前晚|前夜|大前晚|今晚|今夜)$/.test(period));
          return { startTime: hm, endTime: '', durationMinutes: 0, midnightNextDay, matchedText: singleMatch[0] };
        }
      }
    }

    return { startTime: '', endTime: '', durationMinutes: 0, matchedText: '' };
  }

  function parseDurationMinutes(text) {
    const mixedMatch = text.match(/(\d+|[一二两三四五六七八九十]+)\s*个?\s*(?:小时|钟头|h)\s*(\d+|半|[一二两三四五六七八九十]+)\s*(?:分钟|分)?/);
    if (mixedMatch) {
      const hrs = chineseIntToNumber(mixedMatch[1]);
      const mins = mixedMatch[2] === '半' ? 30 : chineseIntToNumber(mixedMatch[2]);
      if (Number.isFinite(hrs) && Number.isFinite(mins)) return hrs * 60 + mins;
    }

    const hourAndHalfMatch = text.match(/(\d+|[一二两三四五六七八九十]+)\s*个\s*半\s*(?:小时|钟头)/);
    if (hourAndHalfMatch) {
      const hrs = chineseIntToNumber(hourAndHalfMatch[1]);
      if (Number.isFinite(hrs)) return hrs * 60 + 30;
    }

    if (/半\s*个?\s*(?:小时|钟头)/.test(text) && !/前/.test(text)) {
      return 30;
    }

    const hourMatch = text.match(/(?:睡了?|玩了?|晒了?|持续|大约|大概|共|闹了?|醒了?)?\s*(\d+(?:\.\d+)?|[一二两三四五六七八九十]+)\s*个?\s*(?:小时|钟头|h)(?!前)/);
    if (hourMatch) {
      const hrs = chineseIntToNumber(hourMatch[1]);
      if (Number.isFinite(hrs) && hrs > 0 && hrs <= 24) return Math.round(hrs * 60);
    }

    const minMatch = text.match(/(?:睡了?|玩了?|晒了?|持续|大约|大概|共|闹了?|醒了?)?\s*(\d+|[一二两三四五六七八九十]+)\s*(?:分钟|min)(?!前)/);
    if (minMatch) {
      const mins = chineseIntToNumber(minMatch[1]);
      if (Number.isFinite(mins) && mins > 0 && mins <= 720) return mins;
    }

    return 0;
  }

  function parseTemperature(text) {
    // 匹配 "38.5℃" / "38.5度" / "38度5" / "三十八度五" / "37度"
    const decimalMatch = text.match(/(\d{2}\.\d{1,2})\s*(?:度|℃|°C)?/);
    if (decimalMatch) {
      const val = Number(decimalMatch[1]);
      if (val >= 34 && val <= 43) return val;
    }
    const spokenMatch = text.match(/(\d{2}|[二三四]十[一二三四五六七八九]?)\s*(?:度|℃|°C)\s*(\d|[一二三四五六七八九])?/);
    if (spokenMatch) {
      const integerPart = chineseIntToNumber(spokenMatch[1]);
      if (Number.isFinite(integerPart) && integerPart >= 34 && integerPart <= 43) {
        if (spokenMatch[2]) {
          const frac = chineseIntToNumber(spokenMatch[2]);
          if (Number.isFinite(frac) && frac >= 0 && frac <= 9) {
            return Number(`${integerPart}.${frac}`);
          }
        }
        return integerPart;
      }
    }
    return null;
  }

  function detectCategory(text) {
    const lower = text.toLowerCase();
    // 夜醒优先于普通睡觉
    if (NIGHT_WAKE_KEYWORDS.some((kw) => text.includes(kw))) return 'nightWake';
    // 用药/护理优先（避免 "温水擦浴" 被当喝水，"补液盐" 优先）
    if (MEDICINE_KEYWORDS.some((kw) => lower.includes(kw))) return 'medicine';
    // 症状/体温
    if (SYMPTOM_KEYWORDS.some((kw) => text.includes(kw)) || parseTemperature(text) !== null) return 'symptom';
    // 户外
    if (OUTDOOR_KEYWORDS.some((kw) => text.includes(kw))) return 'outdoor';
    // 大小便
    if (DIAPER_KEYWORDS.some((kw) => text.includes(kw))) return 'diaper';

    const hasWater = WATER_KEYWORDS.some((kw) => text.includes(kw));
    const hasDietFood = FOOD_KEYWORDS.some((kw) => text.includes(kw)) || /(吃了|喝奶|喂奶|吃辅食|吃饭|吃东西|喂了|[炒蒸炖焖煮煎烤拌])/.test(text);
    if (hasWater && !hasDietFood) return 'water';
    if (SLEEP_KEYWORDS.some((kw) => text.includes(kw))) return 'sleep';
    if (hasDietFood) return 'diet';
    if (hasWater) return 'water';
    if (OTHER_KEYWORDS.some((kw) => text.includes(kw))) return 'other';
    if (
      /(半|[一二两三四五六七八九十百]+|\d+(?:\.\d+)?)\s*(克|g|G|碗|小碗|大碗|勺|盘|份|块|片|根)/.test(text) &&
      !/(分钟|小时|次|度|℃|便|尿|睡|醒)/.test(text)
    ) {
      return 'diet';
    }
    return '';
  }

  function extractFreeFormDishNames(text, matchedTimeText) {
    let cleaned = String(text || '');
    if (matchedTimeText) {
      cleaned = cleaned.replace(matchedTimeText, ' ');
    }
    cleaned = cleaned
      .replace(/(大前天|大前晚|前天|前晚|前夜|昨天|昨日|昨晚|昨夜|昨早|昨儿|今天|今日|今晚|今夜|今早)/g, ' ')
      .replace(/(\d+|[一二两三四五六七八九十]+)\s*天前/g, ' ')
      .replace(/\d{4}[-\/.]\d{1,2}[-\/.]\d{1,2}/g, ' ')
      .replace(/\d{1,2}月\d{1,2}[日号]/g, ' ')
      .replace(/(?:^|\s)\d{1,2}[-\/]\d{1,2}(?=\s|$)/g, ' ')
      .replace(/(刚才|刚刚|这会儿|现在)/g, ' ')
      .replace(/(\d+|半|[一二两三四五六七八九十]+)\s*个?\s*(?:分钟|分|小时|钟头)\s*前/g, ' ')
      .replace(/(早上|早晨|清晨|上午|早起|中午|午后|下午|傍晚|晚上|夜间|晚间|夜里|半夜|凌晨)/g, ' ')
      .replace(/(?:小?宝宝|孩子|小朋友|娃)/g, ' ')
      .replace(/(?:第一次吃|首次吃|新加的?|新尝试的?|新辅食)/g, ' ')
      .replace(/(\d+(?:\.\d+)?|[一二两三四五六七八九十百]+)\s*(?:毫升|ml|ML)/g, ' ')
      .replace(/(半|[一二两三四五六七八九十百]+|\d+(?:\.\d+)?)\s*(?:克|g|G|碗|小碗|大碗|勺|个|颗|块|片|根|条|袋|盒|份|口|瓣|粒|两)/g, ' ')
      .replace(/(一点点?|几口|少量|大半碗|小半碗)/g, ' ')
      .replace(/(^|[\s，,、和跟与])(?:稍微|又|还|也)?(?:给|帮|让)?(?:吃(?!饭|东西)|喝|喂(?!饭))(?:了|过|着)?(?:一点点?|点|些|一些)?/g, '$1')
      .replace(/[。；;！!？?\s]+/g, ' ')
      .trim();

    const parts = cleaned
      .split(/(?:和|跟|与|及|还有|以及|[、，,\/])+/)
      .map((s) => s.replace(/^(?:了|的|点|一些|一点)+|(?:了|的|吧|呢|啊|呀)+$/g, '').trim())
      .filter((s) => s && !/^(?:吃饭|吃东西|喂饭|东西|了|的|辅食)$/.test(s));

    const unique = [];
    parts.forEach((p) => {
      if (!unique.includes(p)) unique.push(p);
    });
    return unique;
  }

  function extractDietDetails(text, matchedTimeText) {
    const foundFoods = [];
    for (const kw of FOOD_KEYWORDS) {
      if (text.includes(kw)) {
        const covered = foundFoods.some((existing) => existing.includes(kw));
        if (!covered) {
          if (kw === '喝奶' || kw === '吃奶') {
            if (!foundFoods.includes('奶')) foundFoods.push('奶');
          } else {
            foundFoods.push(kw);
          }
        }
      }
    }

    const cleanedFoods = foundFoods.filter((f, _, arr) => {
      if (f === '奶' && arr.some((x) => x !== '奶' && x.includes('奶'))) return false;
      if (f === '饭' && arr.some((x) => x !== '饭' && x.includes('饭'))) return false;
      if (f === '菜' && arr.some((x) => x !== '菜' && x.includes('菜'))) return false;
      return true;
    });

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

    if (amounts.length === 0) {
      const roughMatch = text.match(/(一点点?|几口|少量|大半碗|小半碗)/);
      if (roughMatch) amounts.push(roughMatch[1]);
    }

    const freeDishes = extractFreeFormDishNames(text, matchedTimeText);
    let item = '';
    if (freeDishes.length > 0 && !/^(?:吃饭|喂饭)$/.test(freeDishes.join(''))) {
      item = freeDishes.join('、');
    } else {
      item = cleanedFoods.join('、');
    }

    let isVagueItem = false;
    if (!item) {
      if (/吃饭|吃东西|吃辅食|喂饭/.test(text)) {
        item = /辅食/.test(text) ? '辅食' : (/吃饭|喂饭/.test(text) ? '吃饭' : '饮食(待明确)');
        isVagueItem = !/吃饭|喂饭/.test(text);
      }
    } else if (item === '饭') {
      item = '米饭';
    }

    const isNewFood = /(第一次吃|首次吃|新加|新尝试|新辅食)/.test(text);

    return {
      item,
      amount: amounts.join(' + '),
      isVagueItem,
      isNewFood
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

    return { item, amount: amounts.join('') };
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
    let durationMinutes = timeInfo.durationMinutes || parseDurationMinutes(text);
    let startTime = timeInfo.startTime;
    let endTime = timeInfo.endTime;

    if (startTime && !endTime && durationMinutes > 0) {
      endTime = minutesToTime(timeToMinutes(startTime) + durationMinutes);
    } else if (!startTime && endTime && durationMinutes > 0) {
      startTime = minutesToTime(timeToMinutes(endTime) - durationMinutes);
    } else if (isWakeOnly && startTime && !endTime) {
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

  function extractNightWakeDetails(text, timeInfo) {
    const reasons = [];
    ['哭闹', '惊醒', '喝奶', '夜奶', '安抚', '翻身', '出汗', '发烧'].forEach((r) => {
      if (text.includes(r)) reasons.push(r);
    });
    const dur = timeInfo.durationMinutes || parseDurationMinutes(text);
    const countMatch = text.match(/(\d+|[一二两三四五]+)\s*次/);
    const countText = countMatch ? `${chineseIntToNumber(countMatch[1])}次` : '1次';

    return {
      item: reasons.length ? `夜醒(${reasons.join('/')})` : '夜醒',
      amount: dur > 0 ? formatDurationText(dur) : countText,
      durationMinutes: dur
    };
  }

  function extractDiaperDetails(text) {
    const parts = [];
    if (/大便|拉臭臭|拉粑粑|拉屎|便便|排便/.test(text)) parts.push('大便');
    if (/小便|尿尿|嘘嘘|排尿/.test(text)) parts.push('小便');
    if (parts.length === 0 && /尿不湿|纸尿裤|尿片/.test(text)) parts.push('换尿不湿');

    const traits = [];
    ['正常', '成形', '金黄', '偏稀', '稀水', '水样', '蛋花', '偏干', '干硬', '发绿', '奶瓣', '粘液'].forEach((t) => {
      if (text.includes(t)) traits.push(t);
    });

    const countMatch = text.match(/(\d+|[一二两三四五]+)\s*次/);
    const count = countMatch ? `${chineseIntToNumber(countMatch[1])}次` : '1次';

    return {
      item: parts.join('、') + (traits.length ? `(${traits.join('/')})` : ''),
      amount: count
    };
  }

  function extractOutdoorDetails(text, timeInfo) {
    let place = '户外活动';
    if (text.includes('晒太阳')) place = '晒太阳';
    else if (text.includes('公园')) place = '公园户外';
    else if (text.includes('游泳')) place = '游泳';
    else if (text.includes('散步') || text.includes('遛弯')) place = '外出散步';

    const dur = timeInfo.durationMinutes || parseDurationMinutes(text);
    return {
      item: place,
      startTime: timeInfo.startTime,
      endTime: timeInfo.endTime,
      durationMinutes: dur,
      amount: dur > 0 ? formatDurationText(dur) : ''
    };
  }

  function extractSymptomDetails(text) {
    const temp = parseTemperature(text);
    const symptoms = [];
    const checkList = [
      '发烧', '发热', '低烧', '高烧', '咳嗽', '有痰', '流鼻涕', '流涕', '鼻塞',
      '打喷嚏', '呕吐', '吐奶', '干呕', '腹泻', '拉肚子', '皮疹', '湿疹', '红疹',
      '红屁股', '精神差', '嗜睡', '哭闹', '烦躁', '食欲差', '不爱吃', '出牙'
    ];
    for (const s of checkList) {
      if (text.includes(s) && !symptoms.includes(s)) {
        symptoms.push(s);
      }
    }

    if (temp !== null && symptoms.length === 0) {
      symptoms.push(temp >= 37.3 ? '发热' : '测体温');
    }

    const needsTemp = /(发烧|发热|低烧|高烧|烧到|量体温|体温)/.test(text) && temp === null;

    return {
      item: symptoms.join('、') || '身体不适',
      amount: temp !== null ? `${temp}℃` : (needsTemp ? '' : '观察中'),
      temperature: temp,
      needsTemp
    };
  }

  function extractMedicineDetails(text) {
    const meds = [];
    const orderedMeds = [
      '美林', '布洛芬', '泰诺林', '对乙酰氨基酚', '退烧药', '退热贴', '物理降温', '温水擦浴',
      '益生菌', '蒙脱石散', '口服补液盐', '补液盐', '止咳糖浆', '消炎药', '头孢', '阿莫西林',
      '雾化', '海盐水洗鼻', '海盐水', '洗鼻', '炉甘石', '地奈德', '药膏',
      '维生素D3', '维生素D', '维生素AD', 'D3', 'AD', '打疫苗', '疫苗'
    ];
    const lower = text.toLowerCase();
    for (const m of orderedMeds) {
      if (lower.includes(m.toLowerCase()) && !meds.some((x) => x.includes(m))) {
        meds.push(m);
      }
    }

    let isVagueMed = false;
    let item = meds.join('、');
    if (!item && /(吃药|喂药|服药|用药)/.test(text)) {
      item = '吃药(待明确药名)';
      isVagueMed = true;
    }

    const amounts = [];
    const mlMatch = text.match(/(\d+(?:\.\d+)?|[一二两三四五六七八九十]+)\s*(?:毫升|ml|ML)/);
    if (mlMatch) amounts.push(`${chineseIntToNumber(mlMatch[1])}ml`);
    const unitMatch = text.match(/(半|[一二两三四五六七八九十]+|\d+(?:\.\d+)?)\s*(袋|包|粒|颗|片|滴|贴|次|支|泵|喷)/);
    if (unitMatch) {
      const n = unitMatch[1] === '半' ? '半' : chineseIntToNumber(unitMatch[1]);
      amounts.push(`${n}${unitMatch[2]}`);
    }

    return {
      item,
      amount: amounts.join(' + ') || (/(退热贴|物理降温|洗鼻|雾化)/.test(item) ? '1次' : ''),
      isVagueItem: isVagueMed
    };
  }

  function extractOtherDetails(text) {
    const weightMatch = text.match(/(\d+(?:\.\d+)?)\s*(?:斤|公斤|kg)/);
    if (weightMatch && /体重/.test(text)) {
      return { item: '量体重', amount: weightMatch[0] };
    }
    if (/洗澡/.test(text)) return { item: '洗澡', amount: '1次' };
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
    } else if (record.category === 'nightWake') {
      if (!record.time) missing.push('time');
    } else if (record.category === 'outdoor') {
      if (!record.time) missing.push('time');
      if (!record.amount && !record.durationMinutes) missing.push('duration');
    } else if (record.category === 'symptom') {
      if (!record.time) missing.push('time');
      if (record.needsTemp && !record.amount) missing.push('temperature');
    } else if (record.category === 'medicine') {
      if (!record.time) missing.push('time');
      if (!record.item || record.isVagueItem) missing.push('item');
      if (!record.amount) missing.push('amount');
    } else if (record.category === 'diaper' || record.category === 'other') {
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
    return `已记下${catLabel}${record.item ? `（${record.item}）` : ''}，还缺【${labels.join('、')}】，请点击或输入补充`;
  }

  function stripTimeAndDateText(text, matchedTimeText) {
    let cleaned = String(text || '');
    if (matchedTimeText) cleaned = cleaned.replace(matchedTimeText, ' ');
    return cleaned
      .replace(/(大前天|大前晚|前天|前晚|前夜|昨天|昨日|昨晚|昨夜|昨早|昨儿|今天|今日|今晚|今夜|今早|刚才|刚刚|这会儿|现在)/g, ' ')
      .replace(/(\d+|[一二两三四五六七八九十]+)\s*天前/g, ' ')
      .replace(/\d{4}[-\/.]\d{1,2}[-\/.]\d{1,2}/g, ' ')
      .replace(/\d{1,2}月\d{1,2}[日号]/g, ' ')
      .replace(/(早上|早晨|清晨|上午|早起|中午|午后|下午|傍晚|晚上|夜间|晚间|夜里|半夜|凌晨)/g, ' ')
      .replace(/[，,。；;！!\s]+/g, '')
      .trim();
  }

  function parseSingleClause(clause, nowDate, sharedDateYMD, forcedCategory, defaultItem) {
    const text = clause.trim();
    if (!text) return null;

    const explicitCategory = detectCategory(text);
    const category = explicitCategory || (forcedCategory && CATEGORY_META[forcedCategory] ? forcedCategory : '');
    const timeInfo = parseTimeAndRange(text, nowDate);
    let dateYMD = sharedDateYMD || parseDateOffset(text, nowDate);
    if (timeInfo.midnightNextDay && dateYMD) {
      dateYMD = addDaysYMD(dateYMD, 1);
    }

    if (!category) {
      const amountOnly = text.match(/(\d+(?:\.\d+)?|[一二两三四五六七八九十百半]+)\s*(?:毫升|ml|ML|克|g|G|碗|勺|个|次|小时|分钟|度|℃|°C|袋|包|粒|颗|片|滴)/);
      const durationOnly = parseDurationMinutes(text);
      const tempOnly = parseTemperature(text);
      if (timeInfo.startTime || amountOnly || durationOnly > 0 || tempOnly !== null) {
        return {
          _fragment: true,
          timeInfo,
          hasAmount: Boolean(amountOnly),
          durationMinutes: durationOnly,
          temperature: tempOnly,
          hasOnlyTime: Boolean(timeInfo.startTime) && !timeInfo.endTime && !amountOnly && !durationOnly && tempOnly === null && !stripTimeAndDateText(text, timeInfo.matchedText),
          rawText: text
        };
      }
      return null;
    }

    const record = {
      id: '',
      date: dateYMD,
      category,
      categoryLabel: CATEGORY_META[category].label,
      time: timeInfo.startTime,
      endTime: timeInfo.endTime,
      durationMinutes: timeInfo.durationMinutes || 0,
      item: '',
      amount: '',
      temperature: null,
      needsTemp: false,
      isNewFood: false,
      isVagueItem: false,
      inProgress: false,
      note: '',
      rawText: text,
      missingFields: []
    };

    if (category === 'diet') {
      const d = extractDietDetails(text, timeInfo.matchedText);
      record.item = d.item;
      record.amount = d.amount;
      record.isVagueItem = d.isVagueItem;
      record.isNewFood = d.isNewFood;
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
    } else if (category === 'nightWake') {
      const nw = extractNightWakeDetails(text, timeInfo);
      record.item = nw.item;
      record.amount = nw.amount;
      record.durationMinutes = nw.durationMinutes;
    } else if (category === 'diaper') {
      const dp = extractDiaperDetails(text);
      record.item = dp.item;
      record.amount = dp.amount;
    } else if (category === 'outdoor') {
      const od = extractOutdoorDetails(text, timeInfo);
      record.item = od.item;
      record.time = od.startTime;
      record.endTime = od.endTime;
      record.durationMinutes = od.durationMinutes;
      record.amount = od.amount;
    } else if (category === 'symptom') {
      const sy = extractSymptomDetails(text);
      record.item = sy.item;
      record.amount = sy.amount;
      record.temperature = sy.temperature;
      record.needsTemp = sy.needsTemp;
    } else if (category === 'medicine') {
      const md = extractMedicineDetails(text);
      record.item = md.item;
      record.amount = md.amount;
      record.isVagueItem = md.isVagueItem;
    } else {
      const ot = extractOtherDetails(text);
      record.item = ot.item;
      record.amount = ot.amount;
    }

    if (!explicitCategory && forcedCategory === category && !record.item && defaultItem) {
      record.item = defaultItem;
      record.isVagueItem = false;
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
      .replace(/(然后|接着|随后|后来|之后|另外|顺便)/g, '，')
      .replace(/还有(?=\s*(?:今天|今日|昨天|昨日|前天|早上|早晨|清晨|上午|中午|午后|下午|傍晚|晚上|夜间|半夜|凌晨|\d{1,2}\s*(?:[:：]|[点时])|[一二两三四五六七八九十]{1,3}\s*[点时]|喝|喂|吃|睡|醒|夜|拉|尿|换|去|户|晒|散|发|量|测|咳|流))/g, '，')
      .replace(/((?:\d+(?:\.\d+)?|[一二三四五六七八九十]+)\s*(?:度|℃|°C)\s*\d?)\s*(?=(?:喂了?|吃了?|喝了?|用了?|贴了?|大便|小便|睡|量|测))/g, '$1，')
      .replace(/(\d+(?:\.\d+)?\s*(?:ml|ML|毫升|g|G|克|小时|分钟|次|碗|小碗|大碗|袋|包|粒|颗|片|滴)|半碗|半袋|几口)\s*(?=(?:大前天|大前晚|前天|前晚|昨天|昨日|昨晚|昨夜|今天|今日|今晚|早上|早晨|清晨|上午|中午|午后|下午|傍晚|晚上|夜间|晚间|夜里|半夜|凌晨|\d{1,2}\s*(?:[:：]|[点时])|[一二两三四五六七八九十]{1,3}\s*[点时]|喝水|喂水|喝奶|喂奶|吃奶|吃饭|吃辅食|吃了|喂了|睡了|睡到|睡觉|午睡|小睡|夜觉|夜醒|半夜醒|大便|小便|拉臭臭|拉粑粑|换尿不湿|去公园|户外|晒太阳|散步|发烧|发热|低烧|高烧|量体温|测体温|咳嗽|流鼻涕|吃美林|喂美林|吃药|喂药))/g, '$1，')
      .replace(/([^到至~—\-从天日号昨今前早晨午晚夜上间里半\d\s])\s+(?=(?:早上|早晨|清晨|上午|今早|昨早|早起|中午|午后|下午|傍晚|晚上|夜间|晚间|夜里|昨晚|昨夜|前晚|今晚|半夜|凌晨)?\s*(?:\d{1,2}\s*(?:[:：]|[点时])|[一二两三四五六七八九十]{1,3}\s*[点时]))/g, '$1，')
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

    let currentDateYMD = opts.defaultDate || formatDateYMD(nowDate);
    const defaultCategory = opts.defaultCategory && CATEGORY_META[opts.defaultCategory] ? opts.defaultCategory : '';
    const defaultItem = String(opts.defaultItem || '').trim();
    const clauses = splitClauses(raw);
    const records = [];
    let pendingTimeOnly = null;

    for (const clause of clauses) {
      const explicitDate = hasExplicitDate(clause);
      if (explicitDate) {
        currentDateYMD = parseDateOffset(clause, nowDate);
      } else if (records.length > 0) {
        const prevRec = records[records.length - 1];
        const prevHourMatch = String(prevRec.time || '').match(/^(\d{1,2}):/);
        const clauseTime = parseTimeAndRange(clause, nowDate);
        const curHourMatch = String(clauseTime.startTime || '').match(/^(\d{1,2}):/);
        if (prevHourMatch && curHourMatch && Number(prevHourMatch[1]) >= 18 && Number(curHourMatch[1]) < 6) {
          currentDateYMD = addDaysYMD(prevRec.date || currentDateYMD, 1);
        }
      }
      let parsed = parseSingleClause(clause, nowDate, currentDateYMD);

      if ((!parsed || parsed._fragment) && defaultCategory) {
        const prev = records.length > 0 ? records[records.length - 1] : null;
        const canSupplementPrev = Boolean(
          parsed &&
          parsed._fragment &&
          prev &&
          prev.missingFields &&
          prev.missingFields.length > 0 &&
          (
            (prev.missingFields.includes('sleepEndOrDuration') && (parsed.durationMinutes > 0 || (parsed.timeInfo.startTime && !parsed.hasAmount))) ||
            (prev.missingFields.includes('amount') && parsed.hasAmount && !parsed.timeInfo.startTime) ||
            (prev.missingFields.includes('duration') && parsed.durationMinutes > 0 && !parsed.timeInfo.startTime) ||
            (prev.missingFields.includes('temperature') && parsed.temperature !== null && !parsed.timeInfo.startTime) ||
            (prev.missingFields.includes('time') && parsed.hasOnlyTime)
          )
        );
        if (!canSupplementPrev) {
          if (parsed && parsed._fragment && parsed.hasOnlyTime && records.length === 0) {
            pendingTimeOnly = parsed.timeInfo;
            continue;
          }
          parsed = parseSingleClause(clause, nowDate, currentDateYMD, defaultCategory, defaultItem);
        }
      }

      if (!parsed) continue;

      if (parsed._fragment) {
        if (parsed.timeInfo.startTime && records.length === 0) {
          pendingTimeOnly = parsed.timeInfo;
          continue;
        }
        if (records.length > 0) {
          const prev = records[records.length - 1];
          records[records.length - 1] = mergeClauseIntoRecord(prev, clause, nowDate);
        }
        continue;
      }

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

      if (pendingTimeOnly && !parsed.time) {
        parsed.time = pendingTimeOnly.startTime;
        if (parsed.category === 'sleep' || parsed.category === 'outdoor') {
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

    if (next.category === 'sleep' && /(还在睡|正在睡|没醒)/.test(text)) {
      next.inProgress = true;
      next.missingFields = computeMissingFields(next);
      next.promptMessage = buildPromptForMissing(next);
      return next;
    }

    if (next.category === 'diet') {
      if (!next.time && timeInfo.startTime) next.time = timeInfo.startTime;
      const d = extractDietDetails(text, timeInfo.matchedText);
      if ((!next.item || next.isVagueItem) && d.item && !d.isVagueItem) {
        next.item = d.item;
        next.isVagueItem = false;
      }
      if (!next.amount && d.amount) next.amount = d.amount;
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
      if (!next.time && timeInfo.startTime) next.time = timeInfo.startTime;
      const w = extractWaterDetails(text);
      if (!next.amount && w.amount) next.amount = w.amount;
      if (!next.amount && /^\d{1,3}$/.test(text)) next.amount = `${text}ml`;
    } else if (next.category === 'sleep') {
      const dur = timeInfo.durationMinutes || parseDurationMinutes(text);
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
    } else if (next.category === 'outdoor') {
      if (!next.time && timeInfo.startTime) next.time = timeInfo.startTime;
      const dur = timeInfo.durationMinutes || parseDurationMinutes(text);
      if (dur > 0 && !next.durationMinutes) {
        next.durationMinutes = dur;
        next.amount = formatDurationText(dur);
      }
    } else if (next.category === 'symptom') {
      if (!next.time && timeInfo.startTime) next.time = timeInfo.startTime;
      const t = parseTemperature(text);
      if (t !== null) {
        next.temperature = t;
        next.amount = `${t}℃`;
        next.needsTemp = false;
      }
    } else if (next.category === 'medicine') {
      if (!next.time && timeInfo.startTime) next.time = timeInfo.startTime;
      const md = extractMedicineDetails(text);
      if ((!next.item || next.isVagueItem) && md.item && !md.isVagueItem) {
        next.item = md.item;
        next.isVagueItem = false;
      }
      if (!next.amount && md.amount) next.amount = md.amount;
    } else {
      if (!next.time && timeInfo.startTime) next.time = timeInfo.startTime;
    }

    next.missingFields = computeMissingFields(next);
    next.promptMessage = buildPromptForMissing(next);
    return next;
  }

  return {
    CATEGORY_META,
    FIELD_LABELS,
    formatDateYMD,
    addDaysYMD,
    formatTimeHM,
    formatDurationText,
    chineseIntToNumber,
    parseTemperature,
    parseUtterance,
    applySupplement,
    computeMissingFields,
    buildPromptForMissing
  };
});
