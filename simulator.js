/**
 * 高速・厳密な宝くじシミュレーションエンジン
 * - 幾何スキップ法 + 正規近似による O(等級数) の二項/多項サンプリング
 * - ジャンボ宝くじの「バラ / 連番（前後賞連動・末等10枚に1枚確定）」に対応
 * - 長期（数万〜数十万年）でもピークを欠損させない時系列圧縮
 */

import { LOTTERIES, START_YEAR } from './lottery-data.js';

/**
 * 標準正規分布乱数（Box-Muller法）
 */
function randNormal() {
  let u = 0;
  let v = 0;
  while (u === 0) u = Math.random();
  while (v === 0) v = Math.random();
  return Math.sqrt(-2.0 * Math.log(u)) * Math.cos(2.0 * Math.PI * v);
}

/**
 * Binomial(n, p) からの高速サンプリング
 * - n * p が小さいときは幾何分布の待ち時間スキップ法で完全厳密に計算
 * - n * p >= 25 かつ n * (1 - p) >= 25 のときは正規近似で O(1)
 */
export function sampleBinomial(n, p) {
  if (n <= 0 || p <= 0) return 0;
  if (p >= 1) return n;

  const mean = n * p;
  if (mean >= 15 && n * (1 - p) >= 15) {
    const std = Math.sqrt(mean * (1 - p));
    const val = Math.round(mean + std * randNormal());
    return Math.max(0, Math.min(n, val));
  }

  // 幾何スキップ法（厳密な二項分布）
  const log1mp = p < 1e-4 ? -p - 0.5 * p * p : Math.log1p(-p);
  if (log1mp === 0) return 0;

  let hits = 0;
  let remaining = n;
  while (remaining > 0) {
    let u = Math.random();
    if (u === 0) u = 1e-16;
    const skip = Math.floor(Math.log(u) / log1mp);
    if (skip >= remaining) break;
    hits += 1;
    remaining -= skip + 1;
  }
  return hits;
}

/**
 * 1回の購入（指定くじ・指定枚数）を抽選する（高速配列ベース）
 */
function simulateDraw(lottery, tickets, buyMode) {
  const tiers = lottery.tiers;
  const counts = new Int32Array(tiers.length);
  let totalWin = 0;

  const useRenban = buyMode === 'renban' && lottery.supportsRenban && tickets >= 10;
  let renbanBlocks = 0;
  let looseTickets = tickets;

  if (useRenban) {
    renbanBlocks = Math.floor(tickets / 10);
    looseTickets = tickets % 10;
  }

  // 1) 連番ブロック（10枚単位）の抽選
  if (renbanBlocks > 0) {
    const unit = lottery.unitSize;
    const pBlock1st = 10 / unit;
    const pBlockBoundaryAdj = 2 / unit;

    const firstHits = sampleBinomial(renbanBlocks, pBlock1st);
    const boundaryAdjHits = sampleBinomial(
      renbanBlocks - firstHits,
      pBlockBoundaryAdj / (1 - pBlock1st),
    );

    let adjHits = boundaryAdjHits;
    if (firstHits > 0) {
      const bothAdj = sampleBinomial(firstHits, 0.8);
      adjHits += bothAdj * 2 + (firstHits - bothAdj);
    }

    let firstIdx = -1;
    let adjIdx = -1;
    let lastIdx = -1;
    for (let i = 0; i < tiers.length; i++) {
      if (tiers[i].isTop) firstIdx = i;
      else if (tiers[i].isAdjacent) adjIdx = i;
      else if (tiers[i].isLastDigit) lastIdx = i;
    }

    if (firstHits > 0 && firstIdx >= 0) {
      counts[firstIdx] += firstHits;
      totalWin += firstHits * tiers[firstIdx].prize;
    }
    if (adjHits > 0 && adjIdx >= 0) {
      counts[adjIdx] += adjHits;
      totalWin += adjHits * tiers[adjIdx].prize;
    }

    const renbanTotalTickets = renbanBlocks * 10;
    const guaranteedLast = Math.max(0, renbanBlocks - firstHits);
    if (guaranteedLast > 0 && lastIdx >= 0) {
      counts[lastIdx] += guaranteedLast;
      totalWin += guaranteedLast * tiers[lastIdx].prize;
    }

    let remTickets = Math.max(0, renbanTotalTickets - firstHits - adjHits - guaranteedLast);
    let remProb =
      1 -
      (firstIdx >= 0 ? tiers[firstIdx].count / unit : 0) -
      (adjIdx >= 0 ? tiers[adjIdx].count / unit : 0) -
      (lastIdx >= 0 ? tiers[lastIdx].count / unit : 0);

    for (let i = 0; i < tiers.length; i++) {
      const tier = tiers[i];
      if (tier.isTop || tier.isAdjacent || tier.isLastDigit) continue;
      if (remTickets <= 0) break;
      const p = tier.count / unit;
      const q = p / remProb;
      const hits = sampleBinomial(remTickets, q > 1 ? 1 : q);
      if (hits > 0) {
        counts[i] += hits;
        totalWin += hits * tier.prize;
        remTickets -= hits;
      }
      remProb -= p;
    }
  }

  // 2) バラ（または端数枚数）の厳密な多項抽選
  if (looseTickets > 0) {
    const unit = lottery.unitSize;
    let remTickets = looseTickets;
    let remProb = 1.0;

    for (let i = 0; i < tiers.length; i++) {
      if (remTickets <= 0) break;
      const tier = tiers[i];
      const p = tier.count / unit;
      const q = p / remProb;
      const hits = sampleBinomial(remTickets, q > 1 ? 1 : q);
      if (hits > 0) {
        counts[i] += hits;
        totalWin += hits * tier.prize;
        remTickets -= hits;
      }
      remProb -= p;
    }
  }

  return { totalWin, counts };
}

/**
 * シミュレーター本体クラス
 */
export class LotterySimulator {
  constructor(config) {
    this.setConfig(config);
    this.reset();
  }

  setConfig(config) {
    this.config = {
      selectedIds: [...config.selectedIds],
      ticketsPerDraw: Math.max(1, Math.floor(config.ticketsPerDraw)),
      buyMode: config.buyMode || 'bara',
      scratchDrawsPerYear: config.scratchDrawsPerYear || 12,
      stopCondition: config.stopCondition || 'none',
    };
  }

  reset() {
    this.year = 0; // 経過年数
    this.totalCost = 0;
    this.totalWin = 0;
    this.totalTickets = 0;
    this.balance = 0;

    this.maxBalance = 0;
    this.minBalance = 0;
    this.maxSingleWin = 0;
    this.bestWinRecord = null;

    this.firstTopWinYear = null;
    this.topWinCount = 0;
    this.everPositiveAfterStart = false;
    this.firstPositiveYear = null;
    this.stoppedReason = null;

    // 時系列ポイント（{ year, balance }）。増えすぎたらピーク保持圧縮
    this.points = [{ year: 0, balance: 0 }];
    this.maxPoints = 900;

    // 高額当選（major）のイベントマーカー（グラフ上に表示）
    this.markers = [];

    // 当選履歴ログ（新しい順・最大300件保持）
    this.history = [];

    // 等級別集計: key = `${lotteryId}:${tierId}` -> { lotteryName, tierName, prize, count, isTop }
    this.tierCounts = new Map();
  }

  /**
   * 1年分の購入と抽選を進める
   */
  stepOneYear() {
    this.year += 1;
    const calendarYear = START_YEAR + this.year - 1;
    const prevBalance = this.balance;

    let yearCost = 0;
    let yearWin = 0;
    const yearMajorWins = [];

    for (const id of this.config.selectedIds) {
      const lot = LOTTERIES[id];
      if (!lot) continue;

      const draws = id === 'scratch' ? this.config.scratchDrawsPerYear : lot.drawsPerYear;
      const ticketsThisLot = this.config.ticketsPerDraw * draws;
      const costThisLot = ticketsThisLot * lot.price;

      yearCost += costThisLot;
      this.totalTickets += ticketsThisLot;

      // スクラッチで年12/52回買う場合も、独立試行なので合算枚数で1回にまとめて厳密抽選可能
      // （連番モードはジャンボ専用かつ年1回なのでそのまま）
      const { totalWin, counts } = simulateDraw(lot, ticketsThisLot, this.config.buyMode);
      yearWin += totalWin;

      const tiers = lot.tiers;
      for (let tIdx = 0; tIdx < tiers.length; tIdx++) {
        const count = counts[tIdx];
        if (count === 0) continue;
        const tier = tiers[tIdx];

        const key = `${id}:${tier.id}`;
        const existing = this.tierCounts.get(key);
        if (existing) {
          existing.count += count;
        } else {
          this.tierCounts.set(key, {
            lotteryId: id,
            lotteryName: lot.shortName,
            tierId: tier.id,
            tierName: tier.name,
            prize: tier.prize,
            count,
            isTop: Boolean(tier.isTop),
            major: Boolean(tier.major),
          });
        }

        if (tier.isTop) {
          this.topWinCount += count;
          if (this.firstTopWinYear === null) {
            this.firstTopWinYear = this.year;
          }
        }

        if (tier.major) {
          yearMajorWins.push({
            lotteryId: id,
            lotteryName: lot.name,
            shortName: lot.shortName,
            tierName: tier.name,
            prize: tier.prize,
            count,
            totalPrize: tier.prize * count,
            isTop: Boolean(tier.isTop),
            isAdjacent: Boolean(tier.isAdjacent),
          });
        }
      }
    }

    this.totalCost += yearCost;
    this.totalWin += yearWin;
    this.balance = this.totalWin - this.totalCost;

    if (this.balance > this.maxBalance) this.maxBalance = this.balance;
    if (this.balance < this.minBalance) this.minBalance = this.balance;

    const turnedPositive = prevBalance <= 0 && this.balance > 0;
    if (this.balance > 0 && !this.everPositiveAfterStart) {
      this.everPositiveAfterStart = true;
      this.firstPositiveYear = this.year;
    }

    // 重大当選の記録とマーカー追加
    if (yearMajorWins.length > 0) {
      // 高額順にソート
      yearMajorWins.sort((a, b) => b.totalPrize - a.totalPrize);
      const best = yearMajorWins[0];

      if (best.prize > this.maxSingleWin) {
        this.maxSingleWin = best.prize;
        this.bestWinRecord = {
          year: this.year,
          calendarYear,
          ...best,
          balanceAfter: this.balance,
        };
      }

      const yearTotalMajor = yearMajorWins.reduce((s, w) => s + w.totalPrize, 0);
      const hasTop = yearMajorWins.some((w) => w.isTop);

      // グラフ上のマーカー（1等または100万円以上、あるいはスクラッチ1等）
      const isNotableForChart = hasTop || yearTotalMajor >= 1_000_000;
      if (isNotableForChart) {
        this.markers.push({
          year: this.year,
          calendarYear,
          balance: this.balance,
          prize: yearTotalMajor,
          label: hasTop
            ? `${best.shortName} ${best.tierName}`
            : `${best.shortName} ${best.tierName}`,
          isTop: hasTop,
          turnedPositive,
        });
        // マーカーが増えすぎたら重要度高いものを優先して間引き（最大80個）
        if (this.markers.length > 80) {
          this.pruneMarkers();
        }
      }

      // 履歴ログへ追加
      for (const w of yearMajorWins) {
        this.history.unshift({
          id: `${this.year}-${w.lotteryId}-${w.tierName}-${Math.random().toString(36).slice(2, 6)}`,
          year: this.year,
          calendarYear,
          lotteryId: w.lotteryId,
          lotteryName: w.lotteryName,
          shortName: w.shortName,
          tierName: w.tierName,
          prize: w.prize,
          count: w.count,
          totalPrize: w.totalPrize,
          isTop: w.isTop,
          isAdjacent: w.isAdjacent,
          balanceAfter: this.balance,
          turnedPositive: turnedPositive && w === best,
        });
      }
      if (this.history.length > 250) {
        this.history.length = 250;
      }
    }

    // 時系列ポイント追加（重要な年 or 通常の年）
    this.points.push({
      year: this.year,
      balance: this.balance,
      important: yearMajorWins.some((w) => w.isTop || w.totalPrize >= 10_000_000),
    });

    if (this.points.length > this.maxPoints * 1.4) {
      this.compressPoints();
    }

    // ストップ条件チェック
    const stop = this.config.stopCondition;
    if (stop === 'first_top' && yearMajorWins.some((w) => w.isTop)) {
      this.stoppedReason = 'first_top';
    } else if (stop === 'positive' && this.balance > 0) {
      this.stoppedReason = 'positive';
    } else if (stop === 'year_100' && this.year >= 100) {
      this.stoppedReason = 'year_100';
    } else if (stop === 'year_1000' && this.year >= 1000) {
      this.stoppedReason = 'year_1000';
    }

    return {
      stopped: this.stoppedReason !== null,
      hitTop: yearMajorWins.some((w) => w.isTop),
      majorWins: yearMajorWins,
    };
  }

  /**
   * 複数年をまとめて進める（高倍率再生・早送り用）
   */
  stepYears(count, { stopOnTop = false } = {}) {
    let hitTopInBatch = false;
    let lastMajorWins = [];
    for (let i = 0; i < count; i++) {
      const res = this.stepOneYear();
      if (res.hitTop) hitTopInBatch = true;
      if (res.majorWins.length > 0) lastMajorWins = res.majorWins;
      if (res.stopped) break;
      if (stopOnTop && res.hitTop) {
        this.stoppedReason = 'warp_top';
        break;
      }
    }
    return {
      stopped: this.stoppedReason !== null,
      hitTop: hitTopInBatch,
      lastMajorWins,
    };
  }

  /**
   * ピーク・谷・重要イベントを保持したまま時系列ポイントを圧縮
   */
  compressPoints() {
    const src = this.points;
    const targetBuckets = Math.floor(this.maxPoints * 0.5);
    const bucketSize = Math.max(2, Math.floor((src.length - 2) / targetBuckets));
    const out = [src[0]];

    for (let i = 1; i < src.length - 1; i += bucketSize) {
      const end = Math.min(i + bucketSize, src.length - 1);
      let minPt = src[i];
      let maxPt = src[i];
      const specials = [];

      for (let j = i; j < end; j++) {
        const pt = src[j];
        if (pt.balance < minPt.balance) minPt = pt;
        if (pt.balance > maxPt.balance) maxPt = pt;
        if (pt.important) specials.push(pt);
      }

      // 時間順に重複なく追加
      const picked = new Map();
      picked.set(minPt.year, minPt);
      picked.set(maxPt.year, maxPt);
      for (const s of specials) picked.set(s.year, s);

      const sorted = [...picked.values()].sort((a, b) => a.year - b.year);
      for (const pt of sorted) {
        if (out[out.length - 1].year !== pt.year) {
          out.push(pt);
        }
      }
    }

    const last = src[src.length - 1];
    if (out[out.length - 1].year !== last.year) {
      out.push(last);
    }
    this.points = out;
  }

  pruneMarkers() {
    // 1等マーカーはすべて残し、それ以外は最新と最高額を優先
    const tops = this.markers.filter((m) => m.isTop);
    const others = this.markers
      .filter((m) => !m.isTop)
      .sort((a, b) => b.prize - a.prize || b.year - a.year)
      .slice(0, Math.max(15, 60 - tops.length));
    this.markers = [...tops, ...others].sort((a, b) => a.year - b.year);
  }

  /**
   * 現在の状況から「見極め診断コメント」を生成
   */
  getVerdict() {
    if (this.year === 0) {
      return {
        tone: 'neutral',
        title: 'シミュレーション待機中',
        body: '購入する宝くじと枚数を選び、時間を進めて損益の推移を確かめてみましょう。',
      };
    }

    const roi = this.totalCost > 0 ? (this.totalWin / this.totalCost) * 100 : 0;

    if (this.topWinCount > 0 && this.balance > 0) {
      return {
        tone: 'positive',
        title: `${this.firstTopWinYear.toLocaleString('ja-JP')}年目に1等当選、収支プラス達成！`,
        body: `回収率 ${roi.toFixed(1)}%。ただし、この瞬間を迎えるまでに ${this.year.toLocaleString('ja-JP')}年（累計投資 ${Math.round(this.totalCost / 10000).toLocaleString('ja-JP')}万円）の歳月が流れています。`,
      };
    }

    if (this.topWinCount > 0 && this.balance <= 0) {
      return {
        tone: 'warning',
        title: `1等は${this.topWinCount}回当たったのに、トータルは赤字のまま…`,
        body: `1等が当たるまでの長期投資が賞金を上回っています（回収率 ${roi.toFixed(1)}%）。大数の法則の前では、1等ですら赤字を埋めきれない現実が見えてきます。`,
      };
    }

    if (this.balance > 0) {
      return {
        tone: 'positive',
        title: `奇跡の黒字キープ中！（回収率 ${roi.toFixed(1)}%）`,
        body: `1等未当選ながら高額当選が早めに出てプラス収支です。今ここでやめれば勝ち逃げできますが、買い続けると期待値（約47〜50%）に収束していきます。`,
      };
    }

    if (this.year >= 1000) {
      return {
        tone: 'negative',
        title: `${this.year.toLocaleString('ja-JP')}年買い続けても、まだ1等なし`,
        body: `回収率は ${roi.toFixed(1)}% に落ち着き、緩やかに赤字が積み上がっています。「1等が当たるまで早送り」でその瞬間を確かめてみてください。`,
      };
    }

    if (this.year >= 100) {
      return {
        tone: 'negative',
        title: `人生100年分を完走（回収率 ${roi.toFixed(1)}%）`,
        body: `一生買い続けても1等には届かず。ここからは子や孫の代へバトンを繋ぐ領域に入ります。`,
      };
    }

    return {
      tone: 'neutral',
      title: `${this.year.toLocaleString('ja-JP')}年目 進行中（回収率 ${roi.toFixed(1)}%）`,
      body: `購入費がじわじわと積み上がる中、一発逆転の高額当選を待っています。`,
    };
  }
}
