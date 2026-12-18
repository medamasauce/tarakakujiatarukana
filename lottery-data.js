/**
 * 宝くじ公式データ・全等級確率モデル・表示ユーティリティ
 * 2026年（令和8年）全国自治宝くじ・ロト・ナンバーズ・スクラッチの公式確率・理論値に準拠
 * 1等から末等（200円/300円/1,000円等）まで全等級を網羅
 */

export const LOTTERY_CATEGORIES = [
  { id: 'jumbo', label: 'ジャンボ系' },
  { id: 'numbers', label: 'ロト・ナンバーズ' },
  { id: 'scratch', label: 'スクラッチ' },
];

export const LOTTERIES = {
  // === ジャンボ系（年5大ジャンボ＋ミニ） ===
  nenmatsu: {
    id: 'nenmatsu',
    category: 'jumbo',
    name: '年末ジャンボ',
    shortName: '年末',
    seasonLabel: '毎年 12月',
    price: 300,
    unitSize: 20_000_000,
    drawsPerYear: 1,
    flexiblePace: false,
    supportsRenban: true,
    topPrizeLabel: '1等 7億円',
    topOddsLabel: '1 / 2,000万',
    tiers: [
      { id: '1st', name: '1等', prize: 700_000_000, count: 1, major: true, isTop: true },
      { id: '1st_adj', name: '1等の前後賞', prize: 150_000_000, count: 2, major: true, isAdjacent: true },
      { id: '2nd', name: '2等', prize: 100_000_000, count: 1, major: true },
      { id: '3rd', name: '3等', prize: 10_000_000, count: 2, major: true },
      { id: '4th', name: '4等', prize: 1_000_000, count: 60, major: true },
      { id: '1st_kumi', name: '1等の組違い賞', prize: 100_000, count: 199, major: true },
      { id: '5th', name: '5等', prize: 10_000, count: 60_000, major: false },
      { id: '6th', name: '6等', prize: 3_000, count: 200_000, major: false },
      { id: '7th', name: '7等', prize: 300, count: 2_000_000, major: false, isLastDigit: true },
    ],
  },
  nenmatsu_mini: {
    id: 'nenmatsu_mini',
    category: 'jumbo',
    name: '年末ジャンボミニ',
    shortName: '年末ミニ',
    seasonLabel: '毎年 12月',
    price: 300,
    unitSize: 10_000_000,
    drawsPerYear: 1,
    flexiblePace: false,
    supportsRenban: true,
    topPrizeLabel: '1等 3,000万円',
    topOddsLabel: '1 / 100万',
    tiers: [
      { id: '1st', name: '1等', prize: 30_000_000, count: 10, major: true, isTop: true },
      { id: '1st_adj', name: '1等の前後賞', prize: 10_000_000, count: 20, major: true, isAdjacent: true },
      { id: '2nd', name: '2等', prize: 1_000_000, count: 10, major: true },
      { id: '3rd', name: '3等', prize: 30_000, count: 3_000, major: false },
      { id: '4th', name: '4等', prize: 10_000, count: 30_000, major: false },
      { id: '5th', name: '5等', prize: 3_000, count: 100_000, major: false },
      { id: '6th', name: '6等', prize: 300, count: 1_000_000, major: false, isLastDigit: true },
    ],
  },
  summer: {
    id: 'summer',
    category: 'jumbo',
    name: 'サマージャンボ',
    shortName: 'サマー',
    seasonLabel: '毎年 8月',
    price: 300,
    unitSize: 10_000_000,
    drawsPerYear: 1,
    flexiblePace: false,
    supportsRenban: true,
    topPrizeLabel: '1等 5億円',
    topOddsLabel: '1 / 1,000万',
    tiers: [
      { id: '1st', name: '1等', prize: 500_000_000, count: 1, major: true, isTop: true },
      { id: '1st_adj', name: '1等の前後賞', prize: 100_000_000, count: 2, major: true, isAdjacent: true },
      { id: '2nd', name: '2等', prize: 1_000_000, count: 10, major: true },
      { id: '1st_kumi', name: '1等の組違い賞', prize: 100_000, count: 99, major: true },
      { id: '3rd', name: '3等', prize: 10_000, count: 10_000, major: false },
      { id: '4th', name: '4等', prize: 3_000, count: 100_000, major: false },
      { id: '5th', name: '5等', prize: 300, count: 1_000_000, major: false, isLastDigit: true },
    ],
  },
  dream: {
    id: 'dream',
    category: 'jumbo',
    name: 'ドリームジャンボ',
    shortName: 'ドリーム',
    seasonLabel: '毎年 5月',
    price: 300,
    unitSize: 10_000_000,
    drawsPerYear: 1,
    flexiblePace: false,
    supportsRenban: true,
    topPrizeLabel: '1等 3億円',
    topOddsLabel: '1 / 1,000万',
    tiers: [
      { id: '1st', name: '1等', prize: 300_000_000, count: 1, major: true, isTop: true },
      { id: '1st_adj', name: '1等の前後賞', prize: 100_000_000, count: 2, major: true, isAdjacent: true },
      { id: '2nd', name: '2等', prize: 1_000_000, count: 10, major: true },
      { id: '1st_kumi', name: '1等の組違い賞', prize: 100_000, count: 99, major: true },
      { id: '3rd', name: '3等', prize: 10_000, count: 30_000, major: false },
      { id: '4th', name: '4等', prize: 3_000, count: 100_000, major: false },
      { id: '5th', name: '5等', prize: 300, count: 1_000_000, major: false, isLastDigit: true },
    ],
  },
  halloween: {
    id: 'halloween',
    category: 'jumbo',
    name: 'ハロウィンジャンボ',
    shortName: 'ハロウィン',
    seasonLabel: '毎年 10月',
    price: 300,
    unitSize: 10_000_000,
    drawsPerYear: 1,
    flexiblePace: false,
    supportsRenban: true,
    topPrizeLabel: '1等 2億円',
    topOddsLabel: '1 / 1,000万',
    tiers: [
      { id: '1st', name: '1等', prize: 200_000_000, count: 1, major: true, isTop: true },
      { id: '1st_adj', name: '1等の前後賞', prize: 50_000_000, count: 2, major: true, isAdjacent: true },
      { id: '2nd', name: '2等', prize: 100_000_000, count: 2, major: true },
      { id: '3rd', name: '3等', prize: 1_000_000, count: 10, major: true },
      { id: '1st_kumi', name: '1等の組違い賞', prize: 100_000, count: 99, major: true },
      { id: '4th', name: '4等', prize: 10_000, count: 20_000, major: false },
      { id: '5th', name: '5等', prize: 3_000, count: 100_000, major: false },
      { id: '6th', name: '6等', prize: 300, count: 1_000_000, major: false, isLastDigit: true },
    ],
  },
  valentine: {
    id: 'valentine',
    category: 'jumbo',
    name: 'バレンタインジャンボ',
    shortName: 'バレンタイン',
    seasonLabel: '毎年 2月',
    price: 300,
    unitSize: 10_000_000,
    drawsPerYear: 1,
    flexiblePace: false,
    supportsRenban: true,
    topPrizeLabel: '1等 2億円',
    topOddsLabel: '1 / 1,000万',
    tiers: [
      { id: '1st', name: '1等', prize: 200_000_000, count: 1, major: true, isTop: true },
      { id: '1st_adj', name: '1等の前後賞', prize: 50_000_000, count: 2, major: true, isAdjacent: true },
      { id: '2nd', name: '2等', prize: 10_000_000, count: 2, major: true },
      { id: '3rd', name: '3等', prize: 1_000_000, count: 100, major: true },
      { id: '1st_kumi', name: '1等の組違い賞', prize: 100_000, count: 99, major: true },
      { id: '4th', name: '4等', prize: 50_000, count: 1_000, major: false },
      { id: '5th', name: '5等', prize: 10_000, count: 30_000, major: false },
      { id: '6th', name: '6等', prize: 3_000, count: 100_000, major: false },
      { id: '7th', name: '7等', prize: 300, count: 1_000_000, major: false, isLastDigit: true },
    ],
  },

  // === ロト・ナンバーズ（数字選択式・全等級設定） ===
  loto7: {
    id: 'loto7',
    category: 'numbers',
    name: 'ロト7',
    shortName: 'ロト7',
    seasonLabel: '毎週金曜（年52回）',
    price: 300,
    unitSize: 10_295_472, // C(37, 7)
    drawsPerYear: 52,
    flexiblePace: true,
    supportsRenban: false,
    topPrizeLabel: '1等 7億円',
    topOddsLabel: '1 / 1,030万',
    tiers: [
      { id: '1st', name: '1等', prize: 700_000_000, count: 1, major: true, isTop: true },
      { id: '2nd', name: '2等', prize: 6_100_000, count: 14, major: true },
      { id: '3rd', name: '3等', prize: 500_000, count: 196, major: true },
      { id: '4th', name: '4等', prize: 6_500, count: 9_135, major: false },
      { id: '5th', name: '5等', prize: 1_400, count: 142_100, major: false },
      { id: '6th', name: '6等', prize: 1_000, count: 242_550, major: false },
    ],
  },
  loto6: {
    id: 'loto6',
    category: 'numbers',
    name: 'ロト6',
    shortName: 'ロト6',
    seasonLabel: '毎週月・木（年104回）',
    price: 200,
    unitSize: 6_096_454, // C(43, 6)
    drawsPerYear: 104,
    flexiblePace: true,
    supportsRenban: false,
    topPrizeLabel: '1等 2億円',
    topOddsLabel: '1 / 610万',
    tiers: [
      { id: '1st', name: '1等', prize: 200_000_000, count: 1, major: true, isTop: true },
      { id: '2nd', name: '2等', prize: 10_000_000, count: 6, major: true },
      { id: '3rd', name: '3等', prize: 300_000, count: 216, major: true },
      { id: '4th', name: '4等', prize: 6_800, count: 9_990, major: false },
      { id: '5th', name: '5等', prize: 1_000, count: 155_400, major: false },
    ],
  },
  miniloto: {
    id: 'miniloto',
    category: 'numbers',
    name: 'ミニロト',
    shortName: 'ミニロト',
    seasonLabel: '毎週火曜（年52回）',
    price: 200,
    unitSize: 169_911, // C(31, 5)
    drawsPerYear: 52,
    flexiblePace: true,
    supportsRenban: false,
    topPrizeLabel: '1等 約1,000万円',
    topOddsLabel: '1 / 17万',
    tiers: [
      { id: '1st', name: '1等', prize: 10_000_000, count: 1, major: true, isTop: true },
      { id: '2nd', name: '2等', prize: 150_000, count: 5, major: true },
      { id: '3rd', name: '3等', prize: 10_000, count: 125, major: false },
      { id: '4th', name: '4等', prize: 1_000, count: 3_250, major: false },
    ],
  },
  numbers4: {
    id: 'numbers4',
    category: 'numbers',
    name: 'ナンバーズ4',
    shortName: 'ナン4',
    seasonLabel: '平日毎日・年260回',
    price: 200,
    unitSize: 10_000,
    drawsPerYear: 260,
    flexiblePace: true,
    supportsRenban: false,
    topPrizeLabel: 'ストレート 約46.9万円',
    topOddsLabel: '1 / 1万',
    tiers: [
      { id: '1st', name: 'セットストレート', prize: 468_700, count: 1, major: true, isTop: true },
      { id: '2nd', name: 'セットボックス', prize: 18_700, count: 23, major: false },
    ],
  },
  numbers3: {
    id: 'numbers3',
    category: 'numbers',
    name: 'ナンバーズ3',
    shortName: 'ナン3',
    seasonLabel: '平日毎日・年260回',
    price: 200,
    unitSize: 1_000,
    drawsPerYear: 260,
    flexiblePace: true,
    supportsRenban: false,
    topPrizeLabel: 'ストレート 約5.3万円',
    topOddsLabel: '1 / 1,000',
    tiers: [
      { id: '1st', name: 'セットストレート', prize: 52_500, count: 1, major: true, isTop: true },
      { id: '2nd', name: 'セットボックス', prize: 7_500, count: 5, major: false },
    ],
  },

  // === スクラッチ（200円・300円） ===
  scratch: {
    id: 'scratch',
    category: 'scratch',
    name: 'スクラッチ（200円）',
    shortName: 'スク200',
    seasonLabel: '通年（標準: 毎月）',
    price: 200,
    unitSize: 7_000_000,
    drawsPerYear: 12,
    flexiblePace: true,
    supportsRenban: false,
    topPrizeLabel: '1等 100万円',
    topOddsLabel: '約 1 / 16.7万',
    tiers: [
      { id: '1st', name: '1等', prize: 1_000_000, count: 42, major: true, isTop: true },
      { id: '2nd', name: '2等', prize: 50_000, count: 420, major: false },
      { id: '3rd', name: '3等', prize: 10_000, count: 32_200, major: false },
      { id: '4th', name: '4等', prize: 2_000, count: 70_000, major: false },
      { id: '5th', name: '5等', prize: 200, count: 700_000, major: false },
    ],
  },
  scratch300: {
    id: 'scratch300',
    category: 'scratch',
    name: '高額スクラッチ（300円）',
    shortName: 'スク300',
    seasonLabel: '通年（標準: 毎月）',
    price: 300,
    unitSize: 10_000_000,
    drawsPerYear: 12,
    flexiblePace: true,
    supportsRenban: false,
    topPrizeLabel: '1等 500万円',
    topOddsLabel: '1 / 100万',
    tiers: [
      { id: '1st', name: '1等', prize: 5_000_000, count: 10, major: true, isTop: true },
      { id: '2nd', name: '2等', prize: 100_000, count: 500, major: true },
      { id: '3rd', name: '3等', prize: 10_000, count: 42_500, major: false },
      { id: '4th', name: '4等', prize: 1_000, count: 600_000, major: false },
      { id: '5th', name: '5等', prize: 300, count: 1_000_000, major: false },
    ],
  },
};

export const LOTTERY_LIST = Object.values(LOTTERIES);

export const PACE_OPTIONS = [
  { id: 'standard', label: '各くじ標準' },
  { id: 'monthly', label: '月1回' },
  { id: 'yearly', label: '年1回' },
];

export const START_YEAR = 2026;

/**
 * 選択した購入ペースに応じた年間抽選回数を返す
 */
export function getDrawsPerYear(lottery, paceMode = 'standard') {
  if (!lottery.flexiblePace) return lottery.drawsPerYear;
  if (paceMode === 'monthly') return 12;
  if (paceMode === 'yearly') return 1;
  return lottery.drawsPerYear;
}

/**
 * 1枚あたりの理論期待値と還元率を計算
 */
export function getLotteryStats(lottery) {
  let expectedPayout = 0;
  let topProb = 0;
  for (const tier of lottery.tiers) {
    const p = tier.count / lottery.unitSize;
    expectedPayout += tier.prize * p;
    if (tier.isTop) topProb += p;
  }
  return {
    expectedPayout,
    returnRate: expectedPayout / lottery.price,
    topProb,
  };
}

/**
 * 選択構成に対する年間コスト・年間1等当選確率・平均待機年数を計算
 */
export function getPlanSummary(config) {
  let annualCost = 0;
  let annualExpectedReturn = 0;
  let probNoTopInYear = 1;
  let annualTickets = 0;
  const paceMode = config.paceMode || 'standard';

  for (const id of config.selectedIds) {
    const lot = LOTTERIES[id];
    if (!lot) continue;
    const draws = getDrawsPerYear(lot, paceMode);
    const ticketsPerYear = config.ticketsPerDraw * draws;
    const stats = getLotteryStats(lot);

    annualTickets += ticketsPerYear;
    annualCost += ticketsPerYear * lot.price;
    annualExpectedReturn += ticketsPerYear * stats.expectedPayout;

    const pTop = stats.topProb;
    if (pTop > 0) {
      probNoTopInYear *= Math.exp(ticketsPerYear * Math.log1p(-pTop));
    }
  }

  const annualTopProb = 1 - probNoTopInYear;
  const expectedYearsToTop = annualTopProb > 0 ? 1 / annualTopProb : Infinity;
  const returnRate = annualCost > 0 ? annualExpectedReturn / annualCost : 0;

  return {
    annualTickets,
    annualCost,
    annualExpectedReturn,
    returnRate,
    annualTopProb,
    expectedYearsToTop,
  };
}

/**
 * 金額を日本語の読みやすい表記にフォーマット
 */
export function formatYen(amount, { showSign = false, compact = false } = {}) {
  if (!Number.isFinite(amount)) return '—';
  const sign = amount > 0 ? (showSign ? '+' : '') : amount < 0 ? '-' : '';
  const abs = Math.abs(Math.round(amount));

  if (abs === 0) return '0円';

  if (abs >= 1_000_000_000_000) {
    const cho = abs / 1_000_000_000_000;
    const digits = cho >= 100 ? 0 : cho >= 10 ? 1 : 2;
    return `${sign}${cho.toFixed(digits).replace(/\.0+$/, '').replace(/(\.\d*[1-9])0+$/, '$1')}兆円`;
  }

  if (compact) {
    if (abs >= 100_000_000) {
      const oku = abs / 100_000_000;
      const digits = oku >= 100 ? 0 : oku >= 10 ? 1 : 2;
      return `${sign}${oku.toFixed(digits).replace(/\.0+$/, '').replace(/(\.\d*[1-9])0+$/, '$1')}億円`;
    }
    if (abs >= 10_000) {
      const man = abs / 10_000;
      const digits = man >= 100 ? 0 : 1;
      return `${sign}${man.toFixed(digits).replace(/\.0+$/, '')}万円`;
    }
    return `${sign}${abs.toLocaleString('ja-JP')}円`;
  }

  if (abs >= 100_000_000) {
    const oku = Math.floor(abs / 100_000_000);
    const man = Math.floor((abs % 100_000_000) / 10_000);
    if (man === 0) return `${sign}${oku.toLocaleString('ja-JP')}億円`;
    return `${sign}${oku.toLocaleString('ja-JP')}億${man.toLocaleString('ja-JP')}万円`;
  }
  if (abs >= 10_000) {
    const man = Math.floor(abs / 10_000);
    const rest = abs % 10_000;
    if (rest === 0 || man >= 100) return `${sign}${man.toLocaleString('ja-JP')}万円`;
    return `${sign}${man.toLocaleString('ja-JP')}万${rest.toLocaleString('ja-JP')}円`;
  }
  return `${sign}${abs.toLocaleString('ja-JP')}円`;
}

/**
 * 西暦表記（4桁はカンマなし、1万年超えは読みやすくカンマあり）
 */
export function formatCalendarYear(calYear) {
  if (calYear < 10_000) return `西暦 ${calYear}年`;
  return `西暦 ${calYear.toLocaleString('ja-JP')}年`;
}

/**
 * 経過年数に応じた時代・スケール感ラベル
 */
export function getTimeScaleLabel(years) {
  if (years === 0) return '待機中';
  if (years <= 10) return 'まずは10年';
  if (years <= 50) return '働き盛り';
  if (years <= 100) return '人生100年';
  if (years <= 300) return '江戸超え';
  if (years <= 1_000) return '千年紀級';
  if (years <= 3_000) return '弥生時代級';
  if (years <= 10_000) return '縄文時代級';
  if (years <= 50_000) return '氷河期級';
  if (years <= 200_000) return '人類史級';
  return '地質時代級';
}

export function formatYears(years) {
  if (!Number.isFinite(years)) return '—';
  if (years >= 100_000_000) return `約${(years / 100_000_000).toFixed(1)}億年`;
  if (years >= 10_000) return `約${(years / 10_000).toFixed(1)}万年`;
  if (years >= 100) return `約${Math.round(years).toLocaleString('ja-JP')}年`;
  if (years >= 1) return `約${years.toFixed(1)}年`;
  return '1年未満';
}

export const DEFAULT_SITE_URL = 'https://medamasauce.github.io/tarakakujiatarukana/';

/**
 * X（旧Twitter）投稿用の文面と Intent URL を生成
 */
export function buildSharePayload(sim, config, siteUrl = DEFAULT_SITE_URL) {
  const summary = getPlanSummary(config);
  const annualText = formatYen(summary.annualCost, {
    compact: summary.annualCost >= 100_000_000,
  });

  const ids = config.selectedIds;
  let lotLabel = '宝くじ';
  if (ids.length === LOTTERY_LIST.length) {
    lotLabel = '全13種';
  } else if (ids.length === 1) {
    lotLabel = LOTTERIES[ids[0]]?.name || '宝くじ';
  } else if (ids.length === 2) {
    lotLabel = ids.map((id) => LOTTERIES[id]?.shortName).join('・');
  } else {
    lotLabel = `${LOTTERIES[ids[0]]?.shortName}など${ids.length}種`;
  }

  const balanceText = formatYen(sim.balance, {
    showSign: true,
    compact: Math.abs(sim.balance) >= 100_000_000,
  });

  const hasNumbersOnly = ids.every((id) => id === 'numbers3' || id === 'numbers4');
  const topLabel = hasNumbersOnly ? 'ストレート' : '1等';

  let text;
  if (sim.topWinCount > 0 && sim.firstTopWinYear !== null) {
    const hitYear = sim.firstTopWinYear;
    const calText = formatCalendarYear(START_YEAR + hitYear - 1).replace(' ', '');
    text = `毎年${annualText}分の宝くじ（${lotLabel}）を買い続け、${calText}（${hitYear.toLocaleString('ja-JP')}年目）に${topLabel}が当たりました！収支は${balanceText}です。 #宝くじ当たるかな`;
  } else {
    const calText = formatCalendarYear(START_YEAR + Math.max(0, sim.year - 1)).replace(' ', '');
    text = `毎年${annualText}分の宝くじ（${lotLabel}）を${sim.year.toLocaleString('ja-JP')}年間（${calText}まで）買い続けましたが${topLabel}ならず。収支は${balanceText}です。 #宝くじ当たるかな`;
  }

  const intentUrl = `https://x.com/intent/tweet?text=${encodeURIComponent(text)}&url=${encodeURIComponent(siteUrl)}`;
  const copyText = `${text}\n${siteUrl}`;
  return { text, copyText, intentUrl, siteUrl };
}

