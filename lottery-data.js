/**
 * 宝くじ公式データ・確率モデル・表示ユーティリティ
 * 2026年（令和8年）全国自治宝くじ・スクラッチの実績値に準拠
 */

export const LOTTERIES = {
  nenmatsu: {
    id: 'nenmatsu',
    name: '年末ジャンボ',
    shortName: '年末',
    seasonLabel: '毎年 12月',
    price: 300,
    unitSize: 20_000_000, // 1ユニット = 2,000万枚
    drawsPerYear: 1,
    supportsRenban: true,
    topPrizeLabel: '1等 7億円',
    topOddsLabel: '1 / 2,000万',
    accent: '#b83227',
    // 等級定義（1ユニットあたり本数）。レア度が高い順に並べること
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
  summer: {
    id: 'summer',
    name: 'サマージャンボ',
    shortName: 'サマー',
    seasonLabel: '毎年 8月',
    price: 300,
    unitSize: 10_000_000, // 1ユニット = 1,000万枚
    drawsPerYear: 1,
    supportsRenban: true,
    topPrizeLabel: '1等 5億円',
    topOddsLabel: '1 / 1,000万',
    accent: '#0f766e',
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
  scratch: {
    id: 'scratch',
    name: 'スクラッチ',
    shortName: 'スクラッチ',
    seasonLabel: '通年（頻度選択）',
    price: 200,
    unitSize: 7_000_000, // 1ユニット = 700万枚（200円・1等100万円モデル）
    drawsPerYear: 12, // デフォルト毎月
    supportsRenban: false,
    topPrizeLabel: '1等 100万円',
    topOddsLabel: '約 1 / 16.7万',
    accent: '#b45309',
    tiers: [
      { id: '1st', name: '1等', prize: 1_000_000, count: 42, major: true, isTop: true },
      { id: '2nd', name: '2等', prize: 50_000, count: 420, major: true },
      { id: '3rd', name: '3等', prize: 10_000, count: 32_200, major: false },
      { id: '4th', name: '4等', prize: 2_000, count: 70_000, major: false },
      { id: '5th', name: '5等', prize: 200, count: 700_000, major: false },
    ],
  },
};

export const SCRATCH_FREQUENCIES = [
  { id: 'yearly', label: '年1回', drawsPerYear: 1 },
  { id: 'monthly', label: '毎月（年12回）', drawsPerYear: 12 },
  { id: 'weekly', label: '毎週（年52回）', drawsPerYear: 52 },
];

export const START_YEAR = 2026;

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

  for (const id of config.selectedIds) {
    const lot = LOTTERIES[id];
    if (!lot) continue;
    const draws = id === 'scratch' ? config.scratchDrawsPerYear : lot.drawsPerYear;
    const ticketsPerYear = config.ticketsPerDraw * draws;
    const stats = getLotteryStats(lot);

    annualTickets += ticketsPerYear;
    annualCost += ticketsPerYear * lot.price;
    annualExpectedReturn += ticketsPerYear * stats.expectedPayout;

    // 年間で1回も1等が当たらない確率: (1 - p)^ticketsPerYear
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

  if (compact) {
    if (abs >= 100_000_000) {
      const oku = abs / 100_000_000;
      const digits = oku >= 100 ? 0 : oku >= 10 ? 1 : 2;
      return `${sign}${oku.toFixed(digits).replace(/\.0+$/, '').replace(/(\.\d*[1-9])0+$/, '$1')}億円`;
    }
    if (abs >= 10_000) {
      const man = abs / 10_000;
      const digits = man >= 100 ? 0 : man >= 10 ? 1 : 1;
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
    if (rest === 0) return `${sign}${man.toLocaleString('ja-JP')}万円`;
    if (man >= 100) return `${sign}${man.toLocaleString('ja-JP')}万円`;
    return `${sign}${man.toLocaleString('ja-JP')}万${rest.toLocaleString('ja-JP')}円`;
  }
  return `${sign}${abs.toLocaleString('ja-JP')}円`;
}

/**
 * 経過年数に応じた時代・スケール感ラベル
 */
export function getTimeScaleLabel(years) {
  if (years === 0) return 'スタート前';
  if (years <= 10) return 'まずは10年';
  if (years <= 50) return '働き盛り〜老後';
  if (years <= 100) return '人生100年時代';
  if (years <= 300) return '江戸時代ひと回り超え';
  if (years <= 1_000) return '平安〜現代レベル';
  if (years <= 3_000) return '弥生時代から継続中';
  if (years <= 10_000) return '縄文時代から買い続け';
  if (years <= 50_000) return '氷河期からの挑戦';
  if (years <= 200_000) return 'ホモ・サピエンス誕生級';
  return '地質時代スケール';
}

export function formatYears(years) {
  if (!Number.isFinite(years)) return '—';
  if (years >= 100_000_000) return `約${(years / 100_000_000).toFixed(1)}億年`;
  if (years >= 10_000) return `約${(years / 10_000).toFixed(1)}万年`;
  if (years >= 100) return `約${Math.round(years).toLocaleString('ja-JP')}年`;
  if (years >= 1) return `約${years.toFixed(1)}年`;
  return '1年未満';
}
