/**
 * アプリケーションコントローラー
 * 全13種の宝くじ選択・全等級の当選履歴フィルタ・プレイバックバー（+1年ステップ含む）・
 * モバイル折りたたみ設定バー・動的グラフを統合管理
 */

import {
  LOTTERIES,
  LOTTERY_LIST,
  START_YEAR,
  DEFAULT_SITE_URL,
  getPlanSummary,
  formatYen,
  formatYears,
  formatCalendarYear,
  getTimeScaleLabel,
  buildSharePayload,
} from './lottery-data.js';
import { LotterySimulator } from './simulator.js';
import { ProfitChart } from './chart.js';

function sliderToTickets(val) {
  const t = Number(val) / 100;
  const raw = Math.pow(10, t * 4);
  if (raw <= 10) return Math.round(raw);
  if (raw <= 100) return Math.round(raw / 5) * 5;
  if (raw <= 1000) return Math.round(raw / 10) * 10;
  return Math.round(raw / 100) * 100;
}

function ticketsToSlider(tickets) {
  const clamped = Math.max(1, Math.min(10_000, tickets));
  return Math.round((Math.log10(clamped) / 4) * 100);
}

const BUNDLES = {
  nenmatsu: ['nenmatsu'],
  jumbo5: ['nenmatsu', 'summer', 'dream', 'halloween', 'valentine'],
  lotos: ['loto7', 'loto6', 'miniloto'],
  all: LOTTERY_LIST.map((l) => l.id),
};

const state = {
  activeCategory: 'jumbo',
  selectedIds: ['nenmatsu'],
  ticketsPerDraw: 100,
  buyMode: 'bara',
  paceMode: 'standard',
  speedYearsPerSec: 100,
  stopCondition: 'first_top',
  running: false,
  warping: false,
  warpStepsPerFrame: 40,
  activeTab: 'history',
  historyFilter: 'all',
  mobileConfigOpen: false,
};

const simulator = new LotterySimulator(state);

const el = {
  controlsPanel: document.getElementById('controls-panel'),
  btnMobileConfig: document.getElementById('btn-mobile-config'),
  btnMobileConfigDone: document.getElementById('btn-mobile-config-done'),
  mobileSummaryText: document.getElementById('mobile-summary-text'),
  mobileSummaryMeta: document.getElementById('mobile-summary-meta'),

  categoryTabs: [...document.querySelectorAll('[data-cat]')],
  catBadgeJumbo: document.getElementById('cat-badge-jumbo'),
  catBadgeNumbers: document.getElementById('cat-badge-numbers'),
  catBadgeScratch: document.getElementById('cat-badge-scratch'),
  bundleButtons: [...document.querySelectorAll('[data-bundle]')],
  lotteryList: document.getElementById('lottery-list'),
  selectedChips: document.getElementById('selected-chips'),
  selectedCountLabel: document.getElementById('selected-count-label'),

  paceOptionWrap: document.getElementById('pace-option-wrap'),
  paceModeButtons: [...document.querySelectorAll('[data-pace]')],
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
  btnStepOne: document.getElementById('btn-step-one'),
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
  shareActions: document.getElementById('share-actions'),
  btnShareX: document.getElementById('btn-share-x'),
  btnCopyResult: document.getElementById('btn-copy-result'),

  tabButtons: [...document.querySelectorAll('[data-tab]')],
  paneHistory: document.getElementById('pane-history'),
  paneTiers: document.getElementById('pane-tiers'),
  historyFilterButtons: [...document.querySelectorAll('[data-filter]')],
  historyShowingLabel: document.getElementById('history-showing-label'),
  historyList: document.getElementById('history-list'),
  historyCountLabel: document.getElementById('history-count-label'),
  tierTableBody: document.getElementById('tier-table-body'),
  tierTableFoot: document.getElementById('tier-table-foot'),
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

function setMobileConfigOpen(open) {
  state.mobileConfigOpen = open;
  el.controlsPanel.classList.toggle('is-mobile-open', open);
  el.btnMobileConfig.setAttribute('aria-expanded', String(open));
  el.btnMobileConfig.textContent = open ? '設定を閉じる ▴' : '購入条件を変更 ▾';
}

function renderLotterySelector() {
  const counts = { jumbo: 0, numbers: 0, scratch: 0 };
  for (const id of state.selectedIds) {
    const lot = LOTTERIES[id];
    if (lot) counts[lot.category] += 1;
  }

  el.catBadgeJumbo.textContent = String(counts.jumbo);
  el.catBadgeJumbo.hidden = counts.jumbo === 0;
  el.catBadgeNumbers.textContent = String(counts.numbers);
  el.catBadgeNumbers.hidden = counts.numbers === 0;
  el.catBadgeScratch.textContent = String(counts.scratch);
  el.catBadgeScratch.hidden = counts.scratch === 0;
  el.selectedCountLabel.textContent = `${state.selectedIds.length}種類選択中`;

  const items = LOTTERY_LIST.filter((l) => l.category === state.activeCategory);
  el.lotteryList.innerHTML = items
    .map((lot) => {
      const selected = state.selectedIds.includes(lot.id);
      const lowestTier = lot.tiers[lot.tiers.length - 1];
      return `
        <button
          type="button"
          class="lottery-option${selected ? ' is-selected' : ''}"
          data-lottery="${lot.id}"
          aria-pressed="${selected}"
        >
          <span class="lottery-option__check" aria-hidden="true">${selected ? '✓' : ''}</span>
          <span class="lottery-option__body">
            <span class="lottery-option__top">
              <span class="lottery-option__name">${lot.name}</span>
              <span class="lottery-option__season">${lot.seasonLabel}</span>
            </span>
            <span class="lottery-option__meta">
              ${lot.price}円 ・ <strong>${lot.topPrizeLabel}</strong>（${lot.topOddsLabel}）・末等${formatYen(lowestTier.prize)}
            </span>
          </span>
        </button>
      `;
    })
    .join('');

  el.selectedChips.innerHTML = state.selectedIds
    .map((id) => {
      const lot = LOTTERIES[id];
      const canRemove = state.selectedIds.length > 1;
      return `
        <span class="selected-chip">
          ${lot.shortName}
          ${canRemove ? `<button type="button" data-remove-lottery="${id}" aria-label="${lot.name}を解除">×</button>` : ''}
        </span>
      `;
    })
    .join('');
}

function toggleLottery(id) {
  const idx = state.selectedIds.indexOf(id);
  if (idx >= 0) {
    if (state.selectedIds.length === 1) return;
    state.selectedIds.splice(idx, 1);
  } else {
    state.selectedIds.push(id);
  }
  onSelectionChanged();
}

function onSelectionChanged() {
  renderLotterySelector();
  updatePlanPreview();
  simulator.setConfig(state);
  if (simulator.year === 0) {
    chart.resetScale(getPlanSummary(state).annualCost);
    chart.draw(simulator, { snap: true });
  }
  renderStats();
  renderTierTable();
}

function updatePlanPreview() {
  const summary = getPlanSummary(state);

  let singleDrawSum = 0;
  let hasFlexible = false;
  let hasJumbo = false;
  for (const id of state.selectedIds) {
    const lot = LOTTERIES[id];
    singleDrawSum += lot.price * state.ticketsPerDraw;
    if (lot.flexiblePace) hasFlexible = true;
    if (lot.supportsRenban) hasJumbo = true;
  }

  el.drawCostHint.textContent = `1回 ${formatYen(singleDrawSum, { compact: singleDrawSum >= 100_000_000 })}`;
  el.previewAnnualCost.textContent = formatYen(summary.annualCost, { compact: summary.annualCost >= 100_000_000 });
  el.previewReturnRate.textContent = `${(summary.returnRate * 100).toFixed(1)}%`;
  el.previewExpectedYears.textContent = formatYears(summary.expectedYearsToTop);

  el.paceOptionWrap.hidden = !hasFlexible;
  el.buyModeRow.hidden = !hasJumbo;

  // モバイル用サマリーバー更新
  const names = state.selectedIds.map((id) => LOTTERIES[id].shortName);
  const nameSummary =
    names.length <= 2 ? names.join('＋') : `${names[0]}・${names[1]} 他${names.length - 2}種`;
  el.mobileSummaryText.textContent = `${nameSummary} ・ ${state.ticketsPerDraw.toLocaleString('ja-JP')}枚/回`;
  el.mobileSummaryMeta.textContent = `年間 ${formatYen(summary.annualCost, { compact: true })} ・ 1等平均 ${formatYears(summary.expectedYearsToTop)}`;
}

function triggerJackpotFlash() {
  el.chartPanel.classList.remove('is-jackpot-flash');
  void el.chartPanel.offsetWidth;
  el.chartPanel.classList.add('is-jackpot-flash');
}

function getTopBadgeLabel() {
  const hasNumbers =
    state.selectedIds.includes('numbers3') || state.selectedIds.includes('numbers4');
  return hasNumbers ? '最上位' : '1等';
}

function renderStats() {
  const yr = simulator.year;
  el.kpiYear.textContent = `${yr.toLocaleString('ja-JP')}年目`;
  el.kpiCalendar.textContent =
    yr === 0
      ? `西暦 ${START_YEAR}年〜`
      : formatCalendarYear(START_YEAR + yr - 1);
  el.eraBadge.textContent = getTimeScaleLabel(yr);

  const bal = simulator.balance;
  el.kpiBalance.textContent = formatYen(bal, {
    showSign: true,
    compact: Math.abs(bal) >= 100_000_000,
  });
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
  el.kpiWin.textContent = `当選 ${formatYen(simulator.totalWin, { compact: true })}（計${simulator.totalWinEvents.toLocaleString('ja-JP')}本）`;

  if (simulator.totalCost > 0) {
    const roi = (simulator.totalWin / simulator.totalCost) * 100;
    el.kpiRoi.textContent = `${roi.toFixed(1)}%`;
    el.kpiRoi.classList.toggle('is-positive', roi >= 100);
    el.kpiRoi.classList.toggle('is-negative', roi < 100);
  } else {
    el.kpiRoi.textContent = '—';
    el.kpiRoi.classList.remove('is-positive', 'is-negative');
  }

  el.topCountBadge.textContent = `${getTopBadgeLabel()} ${simulator.topWinCount.toLocaleString('ja-JP')}回`;
  if (simulator.bestWinRecord) {
    const b = simulator.bestWinRecord;
    el.kpiBestWin.textContent = `最高: ${b.year.toLocaleString('ja-JP')}年目 ${b.shortName} ${b.tierName} (${formatYen(b.prize, { compact: true })})`;
  } else {
    el.kpiBestWin.textContent = '最高当選: まだなし';
  }

  const verdict = simulator.getVerdict();
  el.verdictBox.className = `verdict verdict--${verdict.tone}`;
  el.verdictTitle.textContent = verdict.title;
  el.verdictBody.textContent = verdict.body;
  el.shareActions.hidden = simulator.year === 0;
}

function renderHistory(force = false) {
  const hist = simulator.getHistory(state.historyFilter);
  const key = `${state.historyFilter}:${hist.length}:${hist[0]?.id || ''}:${simulator.totalWinEvents}`;
  if (!force && key === lastRenderedHistoryKey) return;
  lastRenderedHistoryKey = key;

  el.historyCountLabel.textContent = `累計当選 ${simulator.totalWinEvents.toLocaleString('ja-JP')}本`;
  el.historyShowingLabel.textContent = `表示中 ${Math.min(hist.length, 120)}件`;

  if (hist.length === 0) {
    const emptyMsg =
      state.historyFilter === 'all'
        ? 'まだ当選履歴はありません。「+1年」や「シミュレーション開始」を押すと、末等（200円・300円・1,000円）から1等まですべての当選が記録されます。'
        : state.historyFilter === 'mid'
          ? 'まだ1万円以上の当選はありません。「すべて（末等含む）」に切り替えると少額当選も確認できます。'
          : 'まだ高額当選はありません。「すべて（末等含む）」に切り替えると小当たり・中当たりも確認できます。';
    el.historyList.innerHTML = `<li class="history-empty">${emptyMsg}</li>`;
    return;
  }

  const fragment = document.createDocumentFragment();
  const limit = Math.min(hist.length, 120);
  for (let i = 0; i < limit; i++) {
    const item = hist[i];
    const li = document.createElement('li');
    const itemClass = item.isTop
      ? 'history-item history-item--top'
      : item.major
        ? 'history-item history-item--major'
        : 'history-item';
    li.className = itemClass;

    const countText = item.count > 1 ? ` × ${item.count.toLocaleString('ja-JP')}本` : '';
    const posBadge = item.turnedPositive
      ? '<span class="status-badge status-badge--pos">黒字転換!</span>'
      : '';
    const unitNote = item.count > 1 ? `（1本 ${formatYen(item.prize, { compact: true })}）` : '';
    const balText = `${unitNote ? unitNote + '・' : ''}この時点で累計 ${formatYen(item.balanceAfter, { showSign: true, compact: true })}`;
    const tagClass = item.isTop
      ? 'tier-tag tier-tag--top'
      : item.major
        ? 'tier-tag tier-tag--major'
        : 'tier-tag';

    li.innerHTML = `
      <div class="history-item__year">
        ${item.year.toLocaleString('ja-JP')}年目
        <small>${formatCalendarYear(item.calendarYear)}</small>
      </div>
      <div class="history-item__desc">
        <div class="history-item__headline">
          <span class="${tagClass}">${item.tierName}</span>
          <span>${item.lotteryName}${countText} が当たりました</span>
          ${posBadge}
        </div>
        <div class="history-item__sub">${balText}</div>
      </div>
      <div class="history-item__prize">+${formatYen(item.totalPrize, { compact: item.totalPrize >= 100_000 })}</div>
    `;
    fragment.appendChild(li);
  }

  el.historyList.innerHTML = '';
  el.historyList.appendChild(fragment);
}

function renderTierTable() {
  if (state.activeTab !== 'tiers') return;
  const rows = [];
  let sumHits = 0;
  let sumPrize = 0;

  for (const id of state.selectedIds) {
    const lot = LOTTERIES[id];
    if (!lot) continue;
    for (const tier of lot.tiers) {
      const rec = simulator.tierCounts.get(`${id}:${tier.id}`);
      const count = rec ? rec.count : 0;
      const totalPrize = count * tier.prize;
      sumHits += count;
      sumPrize += totalPrize;

      const denom = Math.round(lot.unitSize / tier.count);
      const isHitTop = tier.isTop && count > 0;

      rows.push(`
        <tr class="${isHitTop ? 'is-hit-top' : count > 0 ? 'is-hit-any' : ''}">
          <td>${lot.shortName}</td>
          <td>${tier.name}</td>
          <td class="num">${formatYen(tier.prize, { compact: tier.prize >= 100_000 })}</td>
          <td class="num">1 / ${denom.toLocaleString('ja-JP')}</td>
          <td class="num">${count.toLocaleString('ja-JP')}回</td>
          <td class="num">${formatYen(totalPrize, { compact: totalPrize >= 100_000 })}</td>
        </tr>
      `);
    }
  }

  el.tierTableBody.innerHTML = rows.join('');
  el.tierTableFoot.innerHTML = `
    <tr class="tier-total-row">
      <td colspan="4">全等級 合計（購入累計 ${simulator.totalTickets.toLocaleString('ja-JP')}枚・口）</td>
      <td class="num">${sumHits.toLocaleString('ja-JP')}回</td>
      <td class="num">${formatYen(sumPrize, { compact: sumPrize >= 100_000 })}</td>
    </tr>
  `;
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
    el.btnWarpTop.textContent = '⏹ 早送り停止';
    el.btnWarpTop.classList.add('is-warping');
  } else {
    el.btnWarpTop.textContent = '⚡ 1等まで早送り';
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
  renderHistory(true);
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
    const summary = getPlanSummary(state);
    const maxChunk = Math.max(40, Math.min(5000, Math.ceil(summary.expectedYearsToTop / 90)));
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
  if (state.mobileConfigOpen) setMobileConfigOpen(false);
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
  if (state.mobileConfigOpen) setMobileConfigOpen(false);
  simulator.stoppedReason = null;
  state.running = true;
  state.warping = true;
  state.warpStepsPerFrame = 8;
  lastFrameTime = performance.now();
  updateRunButtons();
  if (rafId === null) {
    rafId = requestAnimationFrame(tick);
  }
}

function stepSingleYear() {
  if (state.running || state.warping) stopLoop();
  if (state.mobileConfigOpen) setMobileConfigOpen(false);
  simulator.stoppedReason = null;
  const res = simulator.stepOneYear({ recordSmallHistory: true });
  if (res.hitTop) triggerJackpotFlash();
  renderStats();
  renderHistory(true);
  renderTierTable();
  chart.draw(simulator, { snap: true });
  updateRunButtons();
}

function resetSimulation() {
  stopLoop();
  simulator.setConfig(state);
  simulator.reset();
  lastRenderedHistoryKey = '';

  const summary = getPlanSummary(state);
  chart.resetScale(summary.annualCost);
  renderStats();
  renderHistory(true);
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

el.btnMobileConfig.addEventListener('click', () => {
  setMobileConfigOpen(!state.mobileConfigOpen);
});

el.btnMobileConfigDone.addEventListener('click', () => {
  setMobileConfigOpen(false);
});

for (const btn of el.categoryTabs) {
  btn.addEventListener('click', () => {
    state.activeCategory = btn.dataset.cat;
    for (const b of el.categoryTabs) {
      const active = b.dataset.cat === state.activeCategory;
      b.classList.toggle('is-active', active);
      b.setAttribute('aria-selected', String(active));
    }
    renderLotterySelector();
  });
}

for (const btn of el.bundleButtons) {
  btn.addEventListener('click', () => {
    const ids = BUNDLES[btn.dataset.bundle];
    if (!ids) return;
    state.selectedIds = [...ids];
    onSelectionChanged();
  });
}

el.lotteryList.addEventListener('click', (e) => {
  const btn = e.target.closest('[data-lottery]');
  if (!btn) return;
  toggleLottery(btn.dataset.lottery);
});

el.selectedChips.addEventListener('click', (e) => {
  const btn = e.target.closest('[data-remove-lottery]');
  if (!btn) return;
  toggleLottery(btn.dataset.removeLottery);
});

for (const btn of el.paceModeButtons) {
  btn.addEventListener('click', () => {
    state.paceMode = btn.dataset.pace;
    for (const b of el.paceModeButtons) {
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

for (const btn of el.buyModeButtons) {
  btn.addEventListener('click', () => {
    state.buyMode = btn.dataset.mode;
    for (const b of el.buyModeButtons) {
      b.classList.toggle('is-active', b === btn);
    }
    simulator.setConfig(state);
  });
}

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

el.btnStepOne.addEventListener('click', stepSingleYear);
el.btnReset.addEventListener('click', resetSimulation);

for (const btn of el.speedButtons) {
  btn.addEventListener('click', () => {
    state.speedYearsPerSec = Number(btn.dataset.speed);
    for (const b of el.speedButtons) {
      b.classList.toggle('is-active', b === btn);
    }
    el.speedHint.textContent = `${state.speedYearsPerSec.toLocaleString('ja-JP')}年/秒`;
  });
}

el.stopCondition.addEventListener('change', () => {
  state.stopCondition = el.stopCondition.value;
  simulator.setConfig(state);
});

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

for (const btn of el.historyFilterButtons) {
  btn.addEventListener('click', () => {
    state.historyFilter = btn.dataset.filter;
    for (const b of el.historyFilterButtons) {
      b.classList.toggle('is-active', b === btn);
    }
    renderHistory(true);
  });
}

function getLiveSiteUrl() {
  const { protocol, hostname, origin, pathname } = window.location;
  if (
    (protocol === 'https:' || protocol === 'http:') &&
    hostname !== 'localhost' &&
    hostname !== '127.0.0.1'
  ) {
    return `${origin}${pathname}`;
  }
  return DEFAULT_SITE_URL;
}

let copyTimer = null;

el.btnShareX.addEventListener('click', () => {
  if (simulator.year === 0) return;
  const { intentUrl } = buildSharePayload(simulator, state, getLiveSiteUrl());
  window.open(intentUrl, '_blank', 'noopener,noreferrer');
});

el.btnCopyResult.addEventListener('click', async () => {
  if (simulator.year === 0) return;
  const { copyText } = buildSharePayload(simulator, state, getLiveSiteUrl());
  try {
    await navigator.clipboard.writeText(copyText);
  } catch {
    const ta = document.createElement('textarea');
    ta.value = copyText;
    ta.style.position = 'fixed';
    ta.style.opacity = '0';
    document.body.appendChild(ta);
    ta.select();
    document.execCommand('copy');
    ta.remove();
  }
  el.btnCopyResult.textContent = 'コピーしました ✓';
  el.btnCopyResult.classList.add('is-copied');
  if (copyTimer) clearTimeout(copyTimer);
  copyTimer = setTimeout(() => {
    el.btnCopyResult.textContent = '文面をコピー';
    el.btnCopyResult.classList.remove('is-copied');
  }, 2000);
});

// 初期描画
renderLotterySelector();
updatePlanPreview();
syncTicketUI(state.ticketsPerDraw);
resetSimulation();
