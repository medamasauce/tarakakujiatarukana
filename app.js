/**
 * アプリケーションコントローラー
 * UI操作・アニメーションループ・ワープ処理・DOM更新を統合管理
 */

import {
  LOTTERIES,
  START_YEAR,
  getPlanSummary,
  formatYen,
  formatYears,
  getTimeScaleLabel,
} from './lottery-data.js';
import { LotterySimulator } from './simulator.js';
import { ProfitChart } from './chart.js';

// 対数スライダー（0..100 -> 1..10,000枚）の相互変換
function sliderToTickets(val) {
  const t = Number(val) / 100;
  const raw = Math.pow(10, t * 4); // 10^0 = 1 .. 10^4 = 10000
  if (raw <= 10) return Math.round(raw);
  if (raw <= 100) return Math.round(raw / 5) * 5;
  if (raw <= 1000) return Math.round(raw / 10) * 10;
  return Math.round(raw / 100) * 100;
}

function ticketsToSlider(tickets) {
  const clamped = Math.max(1, Math.min(10_000, tickets));
  return Math.round((Math.log10(clamped) / 4) * 100);
}

// 初期設定
const state = {
  selectedIds: ['nenmatsu'],
  ticketsPerDraw: 100,
  buyMode: 'bara',
  scratchDrawsPerYear: 12,
  speedYearsPerSec: 100,
  stopCondition: 'first_top',
  running: false,
  warping: false,
  warpStepsPerFrame: 40,
  activeTab: 'history',
};

const simulator = new LotterySimulator(state);

// DOM参照
const el = {
  lotteryButtons: [...document.querySelectorAll('[data-lottery]')],
  scratchFreqWrap: document.getElementById('scratch-freq-wrap'),
  scratchFreqButtons: [...document.querySelectorAll('[data-freq]')],
  ticketInput: document.getElementById('ticket-count-input'),
  ticketSlider: document.getElementById('ticket-slider'),
  ticketPresetButtons: [...document.querySelectorAll('[data-tickets]')],
  drawCostHint: document.getElementById('draw-cost-hint'),
  buyModeRow: document.getElementById('buy-mode-row'),
  buyModeButtons: [...document.querySelectorAll('[data-mode]')],

  previewAnnualCost: document.getElementById('preview-annual-cost'),
  previewReturnRate: document.getElementById('preview-return-rate'),
  previewExpectedYears: document.getElementById('preview-expected-years'),

  btnToggleRun: document.getElementById('btn-toggle-run'),
  btnWarpTop: document.getElementById('btn-warp-top'),
  btnReset: document.getElementById('btn-reset'),
  speedButtons: [...document.querySelectorAll('[data-speed]')],
  speedHint: document.getElementById('speed-hint'),
  stopCondition: document.getElementById('stop-condition'),

  kpiYear: document.getElementById('kpi-year'),
  kpiCalendar: document.getElementById('kpi-calendar'),
  eraBadge: document.getElementById('era-badge'),
  kpiBalance: document.getElementById('kpi-balance'),
  balanceBadge: document.getElementById('balance-badge'),
  kpiPeak: document.getElementById('kpi-peak'),
  kpiCost: document.getElementById('kpi-cost'),
  kpiWin: document.getElementById('kpi-win'),
  kpiRoi: document.getElementById('kpi-roi'),
  topCountBadge: document.getElementById('top-count-badge'),
  kpiBestWin: document.getElementById('kpi-best-win'),

  chartPanel: document.getElementById('chart-panel'),
  chartCanvas: document.getElementById('profit-chart'),
  scaleMax: document.getElementById('scale-max'),
  scaleMin: document.getElementById('scale-min'),

  verdictBox: document.getElementById('verdict-box'),
  verdictTitle: document.getElementById('verdict-title'),
  verdictBody: document.getElementById('verdict-body'),

  tabButtons: [...document.querySelectorAll('[data-tab]')],
  paneHistory: document.getElementById('pane-history'),
  paneTiers: document.getElementById('pane-tiers'),
  historyList: document.getElementById('history-list'),
  historyCountLabel: document.getElementById('history-count-label'),
  tierTableBody: document.getElementById('tier-table-body'),
};

const chart = new ProfitChart(el.chartCanvas, {
  onScaleChange: ({ maxY, minY }) => {
    el.scaleMax.textContent = formatYen(maxY, { showSign: true, compact: true });
    el.scaleMin.textContent = formatYen(minY, { showSign: true, compact: true });
  },
});

let rafId = null;
let lastFrameTime = 0;
let yearAccumulator = 0;
let lastRenderedHistoryKey = '';

function updatePlanPreview() {
  const summary = getPlanSummary(state);

  // 1回あたり費用表示（選択中くじの平均ではなく1年ベースと各回表記）
  let singleDrawSum = 0;
  for (const id of state.selectedIds) {
    singleDrawSum += LOTTERIES[id].price * state.ticketsPerDraw;
  }
  el.drawCostHint.textContent = `1回 ${formatYen(singleDrawSum)}`;
  el.previewAnnualCost.textContent = formatYen(summary.annualCost);
  el.previewReturnRate.textContent = `${(summary.returnRate * 100).toFixed(1)}%`;
  el.previewExpectedYears.textContent = formatYears(summary.expectedYearsToTop);

  const hasScratch = state.selectedIds.includes('scratch');
  el.scratchFreqWrap.hidden = !hasScratch;

  const hasJumbo =
    state.selectedIds.includes('nenmatsu') || state.selectedIds.includes('summer');
  el.buyModeRow.hidden = !hasJumbo;
}

function triggerJackpotFlash() {
  el.chartPanel.classList.remove('is-jackpot-flash');
  // reflow
  void el.chartPanel.offsetWidth;
  el.chartPanel.classList.add('is-jackpot-flash');
}

function renderStats() {
  const yr = simulator.year;
  el.kpiYear.textContent = `${yr.toLocaleString('ja-JP')}年目`;
  el.kpiCalendar.textContent =
    yr === 0
      ? `西暦 ${START_YEAR}年〜`
      : `西暦 ${(START_YEAR + yr - 1).toLocaleString('ja-JP')}年`;
  el.eraBadge.textContent = getTimeScaleLabel(yr);

  const bal = simulator.balance;
  el.kpiBalance.textContent = formatYen(bal, { showSign: true, compact: Math.abs(bal) >= 100_000_000 });
  el.kpiBalance.classList.toggle('is-positive', bal > 0);
  el.kpiBalance.classList.toggle('is-negative', bal < 0);

  if (bal > 0) {
    el.balanceBadge.textContent = '黒字';
    el.balanceBadge.className = 'status-badge status-badge--pos';
  } else if (bal < 0) {
    el.balanceBadge.textContent = '赤字';
    el.balanceBadge.className = 'status-badge status-badge--neg';
  } else {
    el.balanceBadge.textContent = '¥0';
    el.balanceBadge.className = 'status-badge';
  }

  el.kpiPeak.textContent = `最高到達: ${formatYen(simulator.maxBalance, { showSign: true, compact: true })}`;

  el.kpiCost.textContent = formatYen(simulator.totalCost, { compact: true });
  el.kpiWin.textContent = `当選 ${formatYen(simulator.totalWin, { compact: true })}（計${simulator.totalTickets.toLocaleString('ja-JP')}枚）`;

  if (simulator.totalCost > 0) {
    const roi = (simulator.totalWin / simulator.totalCost) * 100;
    el.kpiRoi.textContent = `${roi.toFixed(1)}%`;
    el.kpiRoi.classList.toggle('is-positive', roi >= 100);
    el.kpiRoi.classList.toggle('is-negative', roi < 100);
  } else {
    el.kpiRoi.textContent = '—';
    el.kpiRoi.classList.remove('is-positive', 'is-negative');
  }

  el.topCountBadge.textContent = `1等 ${simulator.topWinCount.toLocaleString('ja-JP')}回`;
  if (simulator.bestWinRecord) {
    const b = simulator.bestWinRecord;
    el.kpiBestWin.textContent = `最高: ${b.year.toLocaleString('ja-JP')}年目 ${b.shortName}${b.tierName} (${formatYen(b.prize, { compact: true })})`;
  } else {
    el.kpiBestWin.textContent = '最高当選: まだなし';
  }

  // 見極め診断
  const verdict = simulator.getVerdict();
  el.verdictBox.className = `verdict verdict--${verdict.tone}`;
  el.verdictTitle.textContent = verdict.title;
  el.verdictBody.textContent = verdict.body;
}

function renderHistory() {
  const hist = simulator.history;
  const key = `${hist.length}:${hist[0]?.id || ''}`;
  if (key === lastRenderedHistoryKey) return;
  lastRenderedHistoryKey = key;

  el.historyCountLabel.textContent = `記録 ${hist.length.toLocaleString('ja-JP')}件`;

  if (hist.length === 0) {
    el.historyList.innerHTML =
      '<li class="history-empty">まだ高額当選の履歴はありません。時間を進めると「◯◯年目に当たりました」の記録がここに追加されます。</li>';
    return;
  }

  const fragment = document.createDocumentFragment();
  const limit = Math.min(hist.length, 100);
  for (let i = 0; i < limit; i++) {
    const item = hist[i];
    const li = document.createElement('li');
    li.className = `history-item${item.isTop ? ' history-item--top' : ''}`;

    const countText = item.count > 1 ? ` × ${item.count}本` : '';
    const posBadge = item.turnedPositive
      ? '<span class="status-badge status-badge--pos">黒字転換!</span>'
      : '';
    const balText = `この時点で累計 ${formatYen(item.balanceAfter, { showSign: true, compact: true })}`;

    li.innerHTML = `
      <div class="history-item__year">
        ${item.year.toLocaleString('ja-JP')}年目
        <small>西暦 ${item.calendarYear.toLocaleString('ja-JP')}年</small>
      </div>
      <div class="history-item__desc">
        <div class="history-item__headline">
          <span class="tier-tag${item.isTop ? ' tier-tag--top' : ''}">${item.tierName}</span>
          <span>${item.lotteryName}${countText} が当たりました</span>
          ${posBadge}
        </div>
        <div class="history-item__sub">${balText}</div>
      </div>
      <div class="history-item__prize">+${formatYen(item.totalPrize, { compact: true })}</div>
    `;
    fragment.appendChild(li);
  }

  el.historyList.innerHTML = '';
  el.historyList.appendChild(fragment);
}

function renderTierTable() {
  if (state.activeTab !== 'tiers') return;
  const rows = [];

  for (const id of state.selectedIds) {
    const lot = LOTTERIES[id];
    if (!lot) continue;
    for (const tier of lot.tiers) {
      const rec = simulator.tierCounts.get(`${id}:${tier.id}`);
      const count = rec ? rec.count : 0;
      const totalPrize = count * tier.prize;
      const denom = Math.round(lot.unitSize / tier.count);
      const isHitTop = tier.isTop && count > 0;

      rows.push(`
        <tr class="${isHitTop ? 'is-hit-top' : ''}">
          <td>${lot.shortName}</td>
          <td>${tier.name}</td>
          <td class="num">${formatYen(tier.prize, { compact: true })}</td>
          <td class="num">1 / ${denom.toLocaleString('ja-JP')}</td>
          <td class="num">${count.toLocaleString('ja-JP')}回</td>
          <td class="num">${formatYen(totalPrize, { compact: true })}</td>
        </tr>
      `);
    }
  }

  el.tierTableBody.innerHTML = rows.join('');
}

function updateRunButtons() {
  if (state.running && !state.warping) {
    el.btnToggleRun.textContent = '⏸ 一時停止';
    el.btnToggleRun.classList.add('is-running');
  } else {
    el.btnToggleRun.textContent = simulator.year > 0 ? '▶ 再開する' : '▶ シミュレーション開始';
    el.btnToggleRun.classList.remove('is-running');
  }

  if (state.warping) {
    el.btnWarpTop.textContent = '⏹ 早送りを止める';
    el.btnWarpTop.classList.add('is-warping');
  } else {
    el.btnWarpTop.textContent = '⚡ 1等が当たるまで早送り';
    el.btnWarpTop.classList.remove('is-warping');
  }
}

function stopLoop() {
  state.running = false;
  state.warping = false;
  if (rafId !== null) {
    cancelAnimationFrame(rafId);
    rafId = null;
  }
  updateRunButtons();
  renderStats();
  renderHistory();
  renderTierTable();
  chart.draw(simulator, { snap: true });
}

function tick(now) {
  if (!state.running && !state.warping) return;

  const dt = Math.min(0.1, (now - lastFrameTime) / 1000);
  lastFrameTime = now;

  let hitTop = false;
  let stopped = false;

  if (state.warping) {
    // ワープ時は徐々に加速させ、20万年級でも2〜3秒程度でドラマチックに1等へ到達させる
    const summary = getPlanSummary(state);
    const maxChunk = Math.max(80, Math.min(5000, Math.ceil(summary.expectedYearsToTop / 90)));
    state.warpStepsPerFrame = Math.min(maxChunk, Math.ceil(state.warpStepsPerFrame * 1.12));

    const res = simulator.stepYears(state.warpStepsPerFrame, { stopOnTop: true });
    hitTop = res.hitTop;
    stopped = res.stopped || hitTop;
  } else {
    yearAccumulator += state.speedYearsPerSec * dt;
    const steps = Math.floor(yearAccumulator);
    if (steps > 0) {
      yearAccumulator -= steps;
      const res = simulator.stepYears(steps);
      hitTop = res.hitTop;
      stopped = res.stopped;
    }
  }

  if (hitTop) {
    triggerJackpotFlash();
  }

  renderStats();
  renderHistory();
  renderTierTable();
  chart.draw(simulator);

  if (stopped) {
    stopLoop();
    return;
  }

  rafId = requestAnimationFrame(tick);
}

function startNormalRun() {
  // 自動ストップ済みだった場合は理由を解除して続行可能にする
  simulator.stoppedReason = null;
  state.warping = false;
  state.running = true;
  yearAccumulator = 0;
  lastFrameTime = performance.now();
  updateRunButtons();
  if (rafId === null) {
    rafId = requestAnimationFrame(tick);
  }
}

function startWarpToTop() {
  simulator.stoppedReason = null;
  state.running = true;
  state.warping = true;
  state.warpStepsPerFrame = 12;
  lastFrameTime = performance.now();
  updateRunButtons();
  if (rafId === null) {
    rafId = requestAnimationFrame(tick);
  }
}

function resetSimulation() {
  stopLoop();
  simulator.setConfig(state);
  simulator.reset();
  lastRenderedHistoryKey = '';

  const summary = getPlanSummary(state);
  chart.resetScale(summary.annualCost);
  renderStats();
  renderHistory();
  renderTierTable();
  chart.draw(simulator, { snap: true });
  updateRunButtons();
}

function syncTicketUI(tickets) {
  const clamped = Math.max(1, Math.min(10_000, Math.floor(tickets) || 1));
  state.ticketsPerDraw = clamped;
  el.ticketInput.value = String(clamped);
  el.ticketSlider.value = String(ticketsToSlider(clamped));

  for (const btn of el.ticketPresetButtons) {
    btn.classList.toggle('is-active', Number(btn.dataset.tickets) === clamped);
  }

  updatePlanPreview();
  simulator.setConfig(state);
  if (simulator.year === 0) {
    chart.resetScale(getPlanSummary(state).annualCost);
    chart.draw(simulator, { snap: true });
  }
  renderTierTable();
}

// --- イベント登録 ---

// 1. くじ種類トグル（最低1つは選択状態を維持）
for (const btn of el.lotteryButtons) {
  btn.addEventListener('click', () => {
    const id = btn.dataset.lottery;
    const idx = state.selectedIds.indexOf(id);
    if (idx >= 0) {
      if (state.selectedIds.length === 1) return; // 最低1種必要
      state.selectedIds.splice(idx, 1);
    } else {
      state.selectedIds.push(id);
    }

    for (const b of el.lotteryButtons) {
      const selected = state.selectedIds.includes(b.dataset.lottery);
      b.classList.toggle('is-selected', selected);
      b.setAttribute('aria-pressed', String(selected));
      b.querySelector('.lottery-option__check').textContent = selected ? '✓' : '';
    }

    updatePlanPreview();
    simulator.setConfig(state);
    if (simulator.year === 0) {
      chart.resetScale(getPlanSummary(state).annualCost);
      chart.draw(simulator, { snap: true });
    }
    renderTierTable();
  });
}

// 2. スクラッチ購入頻度
for (const btn of el.scratchFreqButtons) {
  btn.addEventListener('click', () => {
    state.scratchDrawsPerYear = Number(btn.dataset.freq);
    for (const b of el.scratchFreqButtons) {
      b.classList.toggle('is-active', b === btn);
    }
    updatePlanPreview();
    simulator.setConfig(state);
    if (simulator.year === 0) {
      chart.resetScale(getPlanSummary(state).annualCost);
      chart.draw(simulator, { snap: true });
    }
  });
}

// 3. 枚数入力・プリセット・スライダー
el.ticketInput.addEventListener('input', () => {
  const val = parseInt(el.ticketInput.value, 10);
  if (!Number.isNaN(val) && val >= 1) {
    state.ticketsPerDraw = Math.min(10_000, val);
    el.ticketSlider.value = String(ticketsToSlider(state.ticketsPerDraw));
    for (const btn of el.ticketPresetButtons) {
      btn.classList.toggle('is-active', Number(btn.dataset.tickets) === state.ticketsPerDraw);
    }
    updatePlanPreview();
    simulator.setConfig(state);
  }
});

el.ticketInput.addEventListener('blur', () => {
  syncTicketUI(parseInt(el.ticketInput.value, 10) || 1);
});

el.ticketSlider.addEventListener('input', () => {
  syncTicketUI(sliderToTickets(el.ticketSlider.value));
});

for (const btn of el.ticketPresetButtons) {
  btn.addEventListener('click', () => {
    syncTicketUI(Number(btn.dataset.tickets));
  });
}

// 4. バラ / 連番
for (const btn of el.buyModeButtons) {
  btn.addEventListener('click', () => {
    state.buyMode = btn.dataset.mode;
    for (const b of el.buyModeButtons) {
      b.classList.toggle('is-active', b === btn);
    }
    simulator.setConfig(state);
  });
}

// 5. 再生 / 一時停止 / ワープ / リセット
el.btnToggleRun.addEventListener('click', () => {
  if (state.running && !state.warping) {
    stopLoop();
  } else {
    startNormalRun();
  }
});

el.btnWarpTop.addEventListener('click', () => {
  if (state.warping) {
    stopLoop();
  } else {
    startWarpToTop();
  }
});

el.btnReset.addEventListener('click', resetSimulation);

// 6. 進行速度
for (const btn of el.speedButtons) {
  btn.addEventListener('click', () => {
    state.speedYearsPerSec = Number(btn.dataset.speed);
    for (const b of el.speedButtons) {
      b.classList.toggle('is-active', b === btn);
    }
    el.speedHint.textContent = `${state.speedYearsPerSec.toLocaleString('ja-JP')}年 / 秒`;
  });
}

// 7. 自動ストップ条件
el.stopCondition.addEventListener('change', () => {
  state.stopCondition = el.stopCondition.value;
  simulator.setConfig(state);
});

// 8. 下部タブ切替
for (const btn of el.tabButtons) {
  btn.addEventListener('click', () => {
    const tab = btn.dataset.tab;
    state.activeTab = tab;
    for (const b of el.tabButtons) {
      const active = b.dataset.tab === tab;
      b.classList.toggle('is-active', active);
      b.setAttribute('aria-selected', String(active));
    }
    el.paneHistory.hidden = tab !== 'history';
    el.paneTiers.hidden = tab !== 'tiers';
    renderTierTable();
  });
}

// 初期描画
updatePlanPreview();
syncTicketUI(state.ticketsPerDraw);
resetSimulation();
