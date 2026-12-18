/**
 * 動的スケール対応 累計損益グラフ（HTML5 Canvas・高DPI対応）
 * - 損益分岐点（¥0）を境にプラス（エメラルド）とマイナス（クリムゾン）で色分け
 * - 高額当選や赤字拡大に合わせて Y軸の上限・下限が滑らかに自動追従
 * - 1等・高額当選ポイントにピン＆吹き出しラベルを表示
 * - ホバー／タッチで任意時点の年数・累計損益を精査可能
 */

import { START_YEAR, formatYen, formatCalendarYear } from './lottery-data.js';

/**
 * 値に対して見やすいキリの良い上限値（1, 2, 2.5, 5 × 10^n）を返す
 */
function niceCeiling(value) {
  if (value <= 0) return 0;
  const exp = Math.floor(Math.log10(value));
  const base = Math.pow(10, exp);
  const frac = value / base;
  let niceFrac;
  if (frac <= 1.0) niceFrac = 1.0;
  else if (frac <= 1.5) niceFrac = 1.5;
  else if (frac <= 2.0) niceFrac = 2.0;
  else if (frac <= 2.5) niceFrac = 2.5;
  else if (frac <= 3.0) niceFrac = 3.0;
  else if (frac <= 4.0) niceFrac = 4.0;
  else if (frac <= 5.0) niceFrac = 5.0;
  else if (frac <= 7.5) niceFrac = 7.5;
  else niceFrac = 10.0;
  return niceFrac * base;
}

export class ProfitChart {
  constructor(canvas, options = {}) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.onScaleChange = options.onScaleChange || null;

    // 現在の描画レンジ（滑らかなアニメーション補間用）
    this.displayMaxY = 500_000;
    this.displayMinY = -500_000;
    this.targetMaxY = 500_000;
    this.targetMinY = -500_000;

    this.lastSim = null;
    this.hoverX = null;
    this.hoverY = null;
    this.width = 640;
    this.height = 360;
    this.dpr = Math.min(window.devicePixelRatio || 1, 2);

    this.pad = { top: 34, right: 28, bottom: 38, left: 78 };

    this._bindEvents();
    this.resize();
  }

  _bindEvents() {
    this._onResize = () => {
      this.resize();
      if (this.lastSim) this.draw(this.lastSim, { snap: true });
    };

    if (typeof ResizeObserver !== 'undefined') {
      this._ro = new ResizeObserver(this._onResize);
      this._ro.observe(this.canvas.parentElement || this.canvas);
    }
    window.addEventListener('resize', this._onResize);

    const handleMove = (clientX, clientY) => {
      const rect = this.canvas.getBoundingClientRect();
      this.hoverX = clientX - rect.left;
      this.hoverY = clientY - rect.top;
      if (this.lastSim) this.draw(this.lastSim, { snap: true });
    };

    this.canvas.addEventListener('mousemove', (e) => handleMove(e.clientX, e.clientY));
    this.canvas.addEventListener('mouseleave', () => {
      this.hoverX = null;
      this.hoverY = null;
      if (this.lastSim) this.draw(this.lastSim, { snap: true });
    });
    this.canvas.addEventListener(
      'touchmove',
      (e) => {
        if (e.touches.length > 0) {
          handleMove(e.touches[0].clientX, e.touches[0].clientY);
        }
      },
      { passive: true },
    );
    this.canvas.addEventListener('touchend', () => {
      this.hoverX = null;
      this.hoverY = null;
      if (this.lastSim) this.draw(this.lastSim, { snap: true });
    });
  }

  resize() {
    const parent = this.canvas.parentElement;
    if (!parent) return;
    const rect = parent.getBoundingClientRect();
    const w = Math.max(280, Math.floor(rect.width));
    const h = w < 520 ? 250 : 330;

    this.width = w;
    this.height = h;
    this.dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.pad.left = w < 520 ? 64 : 82;

    this.canvas.width = Math.floor(w * this.dpr);
    this.canvas.height = Math.floor(h * this.dpr);
    this.canvas.style.width = `${w}px`;
    this.canvas.style.height = `${h}px`;
  }

  resetScale(initialAnnualCost = 30_000) {
    const base = Math.max(100_000, niceCeiling(initialAnnualCost * 12));
    this.targetMaxY = base;
    this.targetMinY = -base;
    this.displayMaxY = base;
    this.displayMinY = -base;
    if (this.onScaleChange) {
      this.onScaleChange({ maxY: this.targetMaxY, minY: this.targetMinY });
    }
  }

  _computeTargetBounds(sim) {
    const rawMax = Math.max(0, sim.maxBalance);
    const rawMin = Math.min(0, sim.minBalance);
    const span = Math.max(rawMax - rawMin, 100_000);

    // プラスが出た時は上限にゆとりを持たせ、マイナスのみの時も「プラス領域」を少し見せて損益分岐点を明示
    const targetMax =
      rawMax > 0
        ? niceCeiling(rawMax * 1.16)
        : niceCeiling(Math.max(100_000, Math.abs(rawMin) * 0.28));

    const targetMin =
      rawMin < 0
        ? -niceCeiling(Math.abs(rawMin) * 1.15)
        : -niceCeiling(Math.max(100_000, span * 0.15));

    const changed = targetMax !== this.targetMaxY || targetMin !== this.targetMinY;
    this.targetMaxY = targetMax;
    this.targetMinY = targetMin;

    if (changed && this.onScaleChange) {
      this.onScaleChange({ maxY: this.targetMaxY, minY: this.targetMinY });
    }
  }

  draw(sim, { snap = false } = {}) {
    this.lastSim = sim;
    this._computeTargetBounds(sim);

    // スムーズ補間でグラフの上限・下限がスッと広がる演出
    if (snap) {
      this.displayMaxY = this.targetMaxY;
      this.displayMinY = this.targetMinY;
    } else {
      const alpha = 0.18;
      this.displayMaxY += (this.targetMaxY - this.displayMaxY) * alpha;
      this.displayMinY += (this.targetMinY - this.displayMinY) * alpha;
      if (Math.abs(this.targetMaxY - this.displayMaxY) < 1) this.displayMaxY = this.targetMaxY;
      if (Math.abs(this.targetMinY - this.displayMinY) < 1) this.displayMinY = this.targetMinY;
    }

    const ctx = this.ctx;
    const { width: W, height: H, pad, dpr } = this;
    const plotW = W - pad.left - pad.right;
    const plotH = H - pad.top - pad.bottom;

    ctx.save();
    ctx.scale(dpr, dpr);
    ctx.clearRect(0, 0, W, H);

    // 背景
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, W, H);

    const minY = this.displayMinY;
    const maxY = this.displayMaxY;
    const rangeY = Math.max(1, maxY - minY);

    const maxYear = Math.max(10, sim.year);
    const xOf = (yr) => pad.left + (yr / maxYear) * plotW;
    const yOf = (val) => pad.top + ((maxY - val) / rangeY) * plotH;
    const zeroY = yOf(0);

    // 1. 水平グリッド線とY軸ラベル
    this._drawYAxis(ctx, minY, maxY, yOf, plotW);

    // 2. X軸ラベル（経過年数）
    this._drawXAxis(ctx, maxYear, xOf, plotH);

    // 3. 損益分岐点（¥0）ライン
    ctx.save();
    ctx.beginPath();
    ctx.setLineDash([5, 4]);
    ctx.strokeStyle = 'rgba(30, 41, 59, 0.38)';
    ctx.lineWidth = 1.2;
    ctx.moveTo(pad.left, zeroY);
    ctx.lineTo(pad.left + plotW, zeroY);
    ctx.stroke();
    ctx.restore();

    // 損益分岐点タグ
    ctx.save();
    ctx.font = '600 11px "Noto Sans JP", sans-serif';
    ctx.fillStyle = 'rgba(30, 41, 59, 0.6)';
    ctx.textAlign = 'right';
    ctx.textBaseline = 'bottom';
    ctx.fillText('損益分岐点 ¥0', pad.left + plotW - 4, zeroY - 4);
    ctx.restore();

    // 4. 損益カーブの描画（プラス領域＝緑、マイナス領域＝赤でクリップ塗り分け）
    const pts = sim.points;
    if (pts.length >= 2) {
      const buildLinePath = () => {
        ctx.beginPath();
        for (let i = 0; i < pts.length; i++) {
          const px = xOf(pts[i].year);
          const py = yOf(pts[i].balance);
          if (i === 0) ctx.moveTo(px, py);
          else ctx.lineTo(px, py);
        }
      };

      const buildAreaPath = () => {
        buildLinePath();
        const lastX = xOf(pts[pts.length - 1].year);
        const firstX = xOf(pts[0].year);
        ctx.lineTo(lastX, zeroY);
        ctx.lineTo(firstX, zeroY);
        ctx.closePath();
      };

      // プラス側（zeroYより上）
      ctx.save();
      ctx.beginPath();
      ctx.rect(pad.left, pad.top - 4, plotW, Math.max(0, zeroY - (pad.top - 4)));
      ctx.clip();

      const posGrad = ctx.createLinearGradient(0, pad.top, 0, zeroY);
      posGrad.addColorStop(0, 'rgba(15, 143, 98, 0.28)');
      posGrad.addColorStop(1, 'rgba(15, 143, 98, 0.03)');
      buildAreaPath();
      ctx.fillStyle = posGrad;
      ctx.fill();

      buildLinePath();
      ctx.strokeStyle = '#0d8a5e';
      ctx.lineWidth = 2.2;
      ctx.lineJoin = 'round';
      ctx.stroke();
      ctx.restore();

      // マイナス側（zeroYより下）
      ctx.save();
      ctx.beginPath();
      ctx.rect(pad.left, zeroY, plotW, Math.max(0, pad.top + plotH + 4 - zeroY));
      ctx.clip();

      const negGrad = ctx.createLinearGradient(0, zeroY, 0, pad.top + plotH);
      negGrad.addColorStop(0, 'rgba(209, 52, 43, 0.04)');
      negGrad.addColorStop(1, 'rgba(209, 52, 43, 0.24)');
      buildAreaPath();
      ctx.fillStyle = negGrad;
      ctx.fill();

      buildLinePath();
      ctx.strokeStyle = '#cf352b';
      ctx.lineWidth = 2.1;
      ctx.lineJoin = 'round';
      ctx.stroke();
      ctx.restore();

      // 現在地点のドット
      const last = pts[pts.length - 1];
      const lx = xOf(last.year);
      const ly = yOf(last.balance);
      ctx.save();
      ctx.beginPath();
      ctx.arc(lx, ly, 4.2, 0, Math.PI * 2);
      ctx.fillStyle = last.balance >= 0 ? '#0d8a5e' : '#cf352b';
      ctx.fill();
      ctx.lineWidth = 2;
      ctx.strokeStyle = '#ffffff';
      ctx.stroke();
      ctx.restore();
    } else {
      // 待機時のヒントテキスト
      ctx.save();
      ctx.font = '500 13px "Noto Sans JP", sans-serif';
      ctx.fillStyle = 'rgba(100, 116, 139, 0.72)';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('「シミュレーション開始」を押すと時間が進みます', pad.left + plotW / 2, pad.top + plotH / 2 - 14);
      ctx.restore();
    }

    // 5. 高額当選マーカーと吹き出しラベル
    this._drawMarkers(ctx, sim.markers, xOf, yOf, plotW);

    // 6. ホバー時のクロスヘア＆ツールチップ
    if (this.hoverX !== null && pts.length >= 2) {
      this._drawHover(ctx, sim, xOf, yOf, plotW, plotH);
    }

    ctx.restore();
  }

  _drawYAxis(ctx, minY, maxY, yOf, plotW) {
    const { pad } = this;
    const tickCount = 5;
    const step = (maxY - minY) / tickCount;

    ctx.save();
    ctx.font = '500 11px "JetBrains Mono", "Noto Sans JP", monospace';
    ctx.textAlign = 'right';
    ctx.textBaseline = 'middle';

    for (let i = 0; i <= tickCount; i++) {
      const val = minY + step * i;
      const y = yOf(val);

      // グリッド線
      ctx.beginPath();
      ctx.strokeStyle = 'rgba(148, 163, 184, 0.22)';
      ctx.lineWidth = 1;
      ctx.moveTo(pad.left, y);
      ctx.lineTo(pad.left + plotW, y);
      ctx.stroke();

      // ラベル（0付近は0円と明示）
      const nearZero = Math.abs(val) < (maxY - minY) * 0.02;
      const displayVal = nearZero ? 0 : val;
      ctx.fillStyle =
        displayVal > 0 ? '#0d7a53' : displayVal < 0 ? '#b83227' : '#334155';
      const label = displayVal === 0 ? '¥0' : formatYen(displayVal, { showSign: true, compact: true });
      ctx.fillText(label, pad.left - 8, y);
    }

    // グラフ上限の明示バッジ（左上）
    const topLabel = `グラフ上限 ${formatYen(this.targetMaxY, { showSign: true, compact: true })}`;
    ctx.font = '600 11px "Noto Sans JP", sans-serif';
    const tw = ctx.measureText(topLabel).width;
    const bx = pad.left + 8;
    const by = 8;
    ctx.fillStyle = 'rgba(248, 245, 238, 0.94)';
    ctx.strokeStyle = 'rgba(180, 168, 148, 0.55)';
    ctx.lineWidth = 1;
    this._roundRect(ctx, bx, by, tw + 16, 20, 4);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#334155';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText(topLabel, bx + 8, by + 10.5);

    ctx.restore();
  }

  _drawXAxis(ctx, maxYear, xOf, plotH) {
    const { pad } = this;
    const ticks = 4;
    ctx.save();
    ctx.font = '500 11px "JetBrains Mono", "Noto Sans JP", monospace';
    ctx.fillStyle = '#64748b';
    ctx.textBaseline = 'top';

    for (let i = 0; i <= ticks; i++) {
      const yr = Math.round((maxYear * i) / ticks);
      const x = xOf(yr);
      ctx.textAlign = i === 0 ? 'left' : i === ticks ? 'right' : 'center';
      const label = yr === 0 ? '0年' : `${yr.toLocaleString('ja-JP')}年`;
      ctx.fillText(label, x, pad.top + plotH + 10);

      // 目盛りティック
      ctx.beginPath();
      ctx.strokeStyle = 'rgba(148, 163, 184, 0.35)';
      ctx.moveTo(x, pad.top + plotH);
      ctx.lineTo(x, pad.top + plotH + 5);
      ctx.stroke();
    }
    ctx.restore();
  }

  _drawMarkers(ctx, markers, xOf, yOf, plotW) {
    if (!markers || markers.length === 0) return;
    const { pad } = this;

    // まず点（ドット）を全マーカーに描画
    for (const m of markers) {
      const mx = xOf(m.year);
      const my = yOf(m.balance);

      ctx.save();
      if (m.isTop) {
        // 1等はゴールドの二重リング
        ctx.beginPath();
        ctx.arc(mx, my, 8, 0, Math.PI * 2);
        ctx.fillStyle = 'rgba(217, 147, 17, 0.22)';
        ctx.fill();

        ctx.beginPath();
        ctx.arc(mx, my, 4.5, 0, Math.PI * 2);
        ctx.fillStyle = '#d99311';
        ctx.fill();
        ctx.lineWidth = 1.8;
        ctx.strokeStyle = '#ffffff';
        ctx.stroke();
      } else {
        ctx.beginPath();
        ctx.arc(mx, my, 3.2, 0, Math.PI * 2);
        ctx.fillStyle = '#e09f24';
        ctx.fill();
        ctx.lineWidth = 1.2;
        ctx.strokeStyle = '#ffffff';
        ctx.stroke();
      }
      ctx.restore();
    }

    // ラベルを表示する代表マーカーを最大3件選定（1等最優先 → 最高賞金額）
    const featured = [];
    const topMarkers = markers.filter((m) => m.isTop);
    if (topMarkers.length > 0) {
      featured.push(topMarkers[0]);
      if (topMarkers.length > 1) featured.push(topMarkers[topMarkers.length - 1]);
    }
    if (featured.length < 2) {
      const byPrize = [...markers].sort((a, b) => b.prize - a.prize);
      for (const m of byPrize) {
        if (!featured.includes(m)) {
          featured.push(m);
          if (featured.length >= 2) break;
        }
      }
    }

    // 重なりを避けつつコールアウト描画
    const placedBoxes = [];
    ctx.save();
    ctx.font = '700 11px "Noto Sans JP", sans-serif';
    for (const m of featured) {
      const mx = xOf(m.year);
      const my = yOf(m.balance);
      const text = `${m.year.toLocaleString('ja-JP')}年目 ${m.label} ${formatYen(m.prize, { compact: true })}`;
      const tw = ctx.measureText(text).width + 14;
      const th = 22;

      let bx = mx - tw / 2;
      bx = Math.max(pad.left + 4, Math.min(pad.left + plotW - tw - 4, bx));
      let by = my - th - 12;
      if (by < pad.top + 2) by = my + 12;

      // 既配置と重なる場合はスキップ
      const overlaps = placedBoxes.some(
        (b) => bx < b.x + b.w + 4 && bx + tw + 4 > b.x && by < b.y + b.h + 4 && by + th + 4 > b.y,
      );
      if (overlaps) continue;
      placedBoxes.push({ x: bx, y: by, w: tw, h: th });

      // 接続線
      ctx.beginPath();
      ctx.strokeStyle = m.isTop ? 'rgba(180, 115, 10, 0.7)' : 'rgba(100, 116, 139, 0.45)';
      ctx.lineWidth = 1;
      ctx.moveTo(mx, my);
      ctx.lineTo(mx, by < my ? by + th : by);
      ctx.stroke();

      // 吹き出し本体
      ctx.fillStyle = m.isTop ? '#fffbeb' : '#ffffff';
      ctx.strokeStyle = m.isTop ? '#d99311' : '#cbd5e1';
      ctx.lineWidth = m.isTop ? 1.4 : 1;
      this._roundRect(ctx, bx, by, tw, th, 4);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = m.isTop ? '#92400e' : '#334155';
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.fillText(text, bx + 7, by + th / 2 + 0.5);
    }
    ctx.restore();
  }

  _drawHover(ctx, sim, xOf, yOf, plotW, plotH) {
    const { pad } = this;
    if (this.hoverX < pad.left || this.hoverX > pad.left + plotW) return;

    const pts = sim.points;
    const maxYear = Math.max(10, sim.year);
    const targetYear = ((this.hoverX - pad.left) / plotW) * maxYear;

    // 最も近いポイントを探す（二分探索）
    let lo = 0;
    let hi = pts.length - 1;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      if (pts[mid].year < targetYear) lo = mid + 1;
      else hi = mid;
    }
    let idx = lo;
    if (
      idx > 0 &&
      Math.abs(pts[idx - 1].year - targetYear) < Math.abs(pts[idx].year - targetYear)
    ) {
      idx -= 1;
    }

    const pt = pts[idx];
    const px = xOf(pt.year);
    const py = yOf(pt.balance);

    // 縦クロスヘア線
    ctx.save();
    ctx.beginPath();
    ctx.setLineDash([3, 3]);
    ctx.strokeStyle = 'rgba(30, 41, 59, 0.35)';
    ctx.lineWidth = 1;
    ctx.moveTo(px, pad.top);
    ctx.lineTo(px, pad.top + plotH);
    ctx.stroke();
    ctx.restore();

    // スナップ点
    ctx.save();
    ctx.beginPath();
    ctx.arc(px, py, 5, 0, Math.PI * 2);
    ctx.fillStyle = pt.balance >= 0 ? '#0d8a5e' : '#cf352b';
    ctx.fill();
    ctx.lineWidth = 2;
    ctx.strokeStyle = '#ffffff';
    ctx.stroke();
    ctx.restore();

    // ツールチップ内容
    const calYear = START_YEAR + Math.max(0, pt.year - 1);
    const line1 =
      pt.year === 0
        ? '開始時点 (0年目)'
        : `${pt.year.toLocaleString('ja-JP')}年目（${formatCalendarYear(calYear)}）`;
    const line2 = `累計損益: ${formatYen(pt.balance, { showSign: true })}`;

    ctx.save();
    ctx.font = '600 11.5px "Noto Sans JP", sans-serif';
    const w1 = ctx.measureText(line1).width;
    ctx.font = '700 12.5px "JetBrains Mono", "Noto Sans JP", monospace';
    const w2 = ctx.measureText(line2).width;

    const boxW = Math.max(w1, w2) + 22;
    const boxH = 48;
    let tx = px + 12;
    if (tx + boxW > pad.left + plotW) tx = px - boxW - 12;
    let ty = Math.max(pad.top + 6, Math.min(pad.top + plotH - boxH - 6, py - boxH / 2));

    ctx.fillStyle = 'rgba(20, 26, 36, 0.93)';
    this._roundRect(ctx, tx, ty, boxW, boxH, 6);
    ctx.fill();

    ctx.fillStyle = '#cbd5e1';
    ctx.font = '500 11px "Noto Sans JP", sans-serif';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.fillText(line1, tx + 11, ty + 8);

    ctx.fillStyle = pt.balance >= 0 ? '#34d399' : '#fca5a5';
    ctx.font = '700 12.5px "JetBrains Mono", "Noto Sans JP", monospace';
    ctx.fillText(line2, tx + 11, ty + 25);
    ctx.restore();
  }

  _roundRect(ctx, x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.lineTo(x + w - r, y);
    ctx.quadraticCurveTo(x + w, y, x + w, y + r);
    ctx.lineTo(x + w, y + h - r);
    ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
    ctx.lineTo(x + r, y + h);
    ctx.quadraticCurveTo(x, y + h, x, y + h - r);
    ctx.lineTo(x, y + r);
    ctx.quadraticCurveTo(x, y, x + r, y);
    ctx.closePath();
  }

  destroy() {
    if (this._ro) this._ro.disconnect();
    window.removeEventListener('resize', this._onResize);
  }
}
