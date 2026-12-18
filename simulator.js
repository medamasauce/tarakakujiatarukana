/**
 * 高速・厳密な宝くじシミュレーションエンジン
 * - 幾何スキップ法 + 正規近似による O(等級数) の二項/多項サンプリング
 * - ジャンボ宝くじの「バラ / 連番（前後賞連動・末等10枚に1枚確定）」に対応
 * - 1等から末等（200円/300円/1,000円等）まですべての当選履歴を記録（高額枠と分離保持）
 * - 長期（数万〜数十万年）でもピークを欠損させない時系列圧縮
 */

import { LOTTERIES, START_YEAR, getDrawsPerYear } from './lottery-data.js';

function randNormal() {
  let u = 0;
  let v = 0;
  while (u === 0) u = Math.random();
  while (v === 0) v = Math.random();
  return Math.sqrt(-2.0 * Math.log(u)) * Math.cos(2.0 * Math.PI * v);
}

/**
 * Binomial(n, p) からの高速サンプリング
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
    let firstIdx = -1;
    let adjIdx = -1;
    let lastIdx = -1;
    for (let i = 0; i < tiers.length; i++) {
      if (tiers[i].isTop) firstIdx = i;
      else if (tiers[i].isAdjacent) adjIdx = i;
      else if (tiers[i].isLastDigit) lastIdx = i;
    }

    // 1等本数が1本/ユニットの通常ジャンボでも、10本/ユニットのミニでも一般化対応
    const topCountPerUnit = firstIdx >= 0 ? tiers[firstIdx].count : 0;
    const pBlock1st = (10 * topCountPerUnit) / unit;
    const pBlockBoundaryAdj = (2 * topCountPerUnit) / unit;

    const firstHits = sampleBinomial(renbanBlocks, pBlock1st);
    const boundaryAdjHits = sampleBinomial(
      renbanBlocks - firstHits,
      pBlockBoundaryAdj / Math.max(1e-12, 1 - pBlock1st),
    );

    let adjHits = boundaryAdjHits;
    if (firstHits > 0 && adjIdx >= 0) {
      const bothAdj = sampleBinomial(firstHits, 0.8);
      adjHits += bothAdj * 2 + (firstHits - bothAdj);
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

  // 2) バラ（または端数枚数・数字選択式・スクラッチ）の厳密な多項抽選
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
      paceMode: config.paceMode || 'standard',
      stopCondition: config.stopCondition || 'none',
    };
  }

  reset() {
    this.year = 0;
    this.totalCost = 0;
    this.totalWin = 0;
    this.totalTickets = 0;
    this.totalWinEvents = 0; // 全等級の累計当選本数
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

    this.points = [{ year: 0, balance: 0 }];
    this.maxPoints = 900;

    // グラフ上の注目マーカー（1等・高額当選）
    this.markers = [];

    // 履歴ログを3階層で分離保持（少額当選が大量に出ても高額・中額の記録が消えない）
    this.allHistory = []; // 全等級（末等含む・最新250件）
    this.midHistory = []; // 1万円以上（最新250件）
    this.majorHistory = []; // 高額当選のみ（最新250件）
    this.historySeq = 0;

    // 等級別集計: key = `${lotteryId}:${tierId}`
    this.tierCounts = new Map();
  }

  getHistory(filter = 'all') {
    if (filter === 'major') return this.majorHistory;
    if (filter === 'mid') return this.midHistory;
    return this.allHistory;
  }

  /**
   * 1年分の購入と抽選を進める
   */
  stepOneYear({ recordSmallHistory = true } = {}) {
    this.year += 1;
    const calendarYear = START_YEAR + this.year - 1;
    const prevBalance = this.balance;

    let yearCost = 0;
    let yearWin = 0;
    const yearAllWins = [];
    const yearMajorWins = [];
    let hitTopThisYear = false;

    for (const id of this.config.selectedIds) {
      const lot = LOTTERIES[id];
      if (!lot) continue;

      const draws = getDrawsPerYear(lot, this.config.paceMode);
      const ticketsThisLot = this.config.ticketsPerDraw * draws;
      const costThisLot = ticketsThisLot * lot.price;

      yearCost += costThisLot;
      this.totalTickets += ticketsThisLot;

      const { totalWin, counts } = simulateDraw(lot, ticketsThisLot, this.config.buyMode);
      yearWin += totalWin;

      const tiers = lot.tiers;
      for (let tIdx = 0; tIdx < tiers.length; tIdx++) {
        const count = counts[tIdx];
        if (count === 0) continue;
        const tier = tiers[tIdx];
        this.totalWinEvents += count;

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
          hitTopThisYear = true;
          if (this.firstTopWinYear === null) {
            this.firstTopWinYear = this.year;
          }
        }

        // 最高単発当選記録は少額（末等300円等）も含めて常に更新
        if (tier.prize > this.maxSingleWin) {
          this.maxSingleWin = tier.prize;
          this.bestWinRecord = {
            year: this.year,
            calendarYear,
            lotteryId: id,
            lotteryName: lot.name,
            shortName: lot.shortName,
            tierName: tier.name,
            prize: tier.prize,
            count,
            totalPrize: tier.prize * count,
            isTop: Boolean(tier.isTop),
          };
        }

        const isMid = tier.prize >= 10_000 || tier.major || tier.isTop;
        if (tier.major || isMid || recordSmallHistory) {
          const entry = {
            lotteryId: id,
            lotteryName: lot.name,
            shortName: lot.shortName,
            tierName: tier.name,
            prize: tier.prize,
            count,
            totalPrize: tier.prize * count,
            isTop: Boolean(tier.isTop),
            isAdjacent: Boolean(tier.isAdjacent),
            major: Boolean(tier.major),
            isMid,
          };
          yearAllWins.push(entry);
          if (tier.major) {
            yearMajorWins.push(entry);
          }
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

    // 高額・中額・少額すべての履歴登録
    if (yearAllWins.length > 0) {
      // 同一年内では高額な等級が上に来るよう降順ソート（unshiftするので昇順で追加）
      yearAllWins.sort((a, b) => a.prize - b.prize || a.totalPrize - b.totalPrize);
      const topEntryOfYear = yearAllWins[yearAllWins.length - 1];

      for (const w of yearAllWins) {
        this.historySeq += 1;
        const record = {
          id: `${this.year}-${this.historySeq}`,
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
          major: w.major,
          balanceAfter: this.balance,
          turnedPositive: turnedPositive && w === topEntryOfYear,
        };

        this.allHistory.unshift(record);
        if (w.isMid) this.midHistory.unshift(record);
        if (w.major) this.majorHistory.unshift(record);
      }

      if (this.allHistory.length > 250) this.allHistory.length = 250;
      if (this.midHistory.length > 250) this.midHistory.length = 250;
      if (this.majorHistory.length > 250) this.majorHistory.length = 250;
    }

    // グラフマーカー登録（高額当選、または1等）
    if (yearMajorWins.length > 0) {
      yearMajorWins.sort((a, b) => b.totalPrize - a.totalPrize);
      const best = yearMajorWins[0];
      const yearTotalMajor = yearMajorWins.reduce((s, w) => s + w.totalPrize, 0);
      const isNotableForChart =
        hitTopThisYear || yearTotalMajor >= 1_000_000 || best.prize >= 100_000;

      if (isNotableForChart) {
        this.markers.push({
          year: this.year,
          calendarYear,
          balance: this.balance,
          prize: yearTotalMajor,
          label: `${best.shortName} ${best.tierName}`,
          isTop: hitTopThisYear,
          turnedPositive,
        });
        if (this.markers.length > 80) {
          this.pruneMarkers();
        }
      }
    }

    this.points.push({
      year: this.year,
      balance: this.balance,
      important: hitTopThisYear || yearMajorWins.some((w) => w.totalPrize >= 1_000_000),
    });

    if (this.points.length > this.maxPoints * 1.4) {
      this.compressPoints();
    }

    // ストップ条件チェック
    const stop = this.config.stopCondition;
    if (stop === 'first_top' && hitTopThisYear) {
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
      hitTop: hitTopThisYear,
      majorWins: yearMajorWins,
    };
  }

  /**
   * 複数年をまとめて進める
   * 大量バッチ時は末尾25年のみ少額履歴をログに残すことで高速化しつつ最新履歴を完全保持
   */
  stepYears(count, { stopOnTop = false } = {}) {
    let hitTopInBatch = false;
    let lastMajorWins = [];
    const smallStart = Math.max(0, count - 25);

    for (let i = 0; i < count; i++) {
      const res = this.stepOneYear({ recordSmallHistory: i >= smallStart });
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
    const tops = this.markers.filter((m) => m.isTop);
    const others = this.markers
      .filter((m) => !m.isTop)
      .sort((a, b) => b.prize - a.prize || b.year - a.year)
      .slice(0, Math.max(15, 60 - tops.length));
    this.markers = [...tops, ...others].sort((a, b) => a.year - b.year);
  }

  getVerdict() {
    if (this.year === 0) {
      return {
        tone: 'neutral',
        title: 'シミュレーション待機中',
        body: 'ジャンボ・ロト・ナンバーズ・スクラッチから選んで時間を進め、損益の推移を確かめてみましょう。',
      };
    }

    const roi = this.totalCost > 0 ? (this.totalWin / this.totalCost) * 100 : 0;

    if (this.topWinCount > 0 && this.balance > 0) {
      return {
        tone: 'positive',
        title: `${this.firstTopWinYear.toLocaleString('ja-JP')}年目に1等当選、収支プラス達成！`,
        body: `回収率 ${roi.toFixed(1)}%。ただし、この瞬間を迎えるまでに ${this.year.toLocaleString('ja-JP')}年（累計投資 ${Math.round(this.totalCost / 10000).toLocaleString('ja-JP')}万円・全等級計${this.totalWinEvents.toLocaleString('ja-JP')}回当選）かかりました。`,
      };
    }

    if (this.topWinCount > 0 && this.balance <= 0) {
      return {
        tone: 'warning',
        title: `1等は${this.topWinCount.toLocaleString('ja-JP')}回当たったのに、トータルは赤字のまま…`,
        body: `1等当選までの投資額が賞金を上回っています（回収率 ${roi.toFixed(1)}%）。小当たり・中当たりをすべて積み上げても、長期では理論還元率（約45〜50%）に収束します。`,
      };
    }

    if (this.balance > 0) {
      return {
        tone: 'positive',
        title: `奇跡の黒字キープ中！（回収率 ${roi.toFixed(1)}%）`,
        body: `1等未当選ながら早めの当選でプラス収支です。今やめれば勝ち逃げですが、買い続けると期待値（約45〜50%）に収束していきます。`,
      };
    }

    if (this.year >= 1000) {
      return {
        tone: 'negative',
        title: `${this.year.toLocaleString('ja-JP')}年買い続けても、まだ1等なし`,
        body: `末等や小当たりは累計${this.totalWinEvents.toLocaleString('ja-JP')}回出ていますが、回収率は ${roi.toFixed(1)}% に落ち着き赤字が積み上がっています。`,
      };
    }

    if (this.year >= 100) {
      return {
        tone: 'negative',
        title: `人生100年分を完走（回収率 ${roi.toFixed(1)}%）`,
        body: `小当たりを含め計${this.totalWinEvents.toLocaleString('ja-JP')}回当選しましたが、1等には届かず。ここからは次世代へバトンを繋ぐ領域です。`,
      };
    }

    return {
      tone: 'neutral',
      title: `${this.year.toLocaleString('ja-JP')}年目 進行中（回収率 ${roi.toFixed(1)}%）`,
      body: `これまでに全等級で計${this.totalWinEvents.toLocaleString('ja-JP')}回当選しています。一発逆転の1等を待っています。`,
    };
  }
}
