/* =========================================================================
   分頁 05 延伸分析：客戶 ETF 組合（映射至 9 大資產類別）50 年多角度壓力檢驗
   依賴：app.js（window.EAM_STATE：data.history、weights、etfMeta）、Chart.js
   ========================================================================= */
(() => {
  'use strict';
  const $ = id => document.getElementById(id);
  const isNum = v => typeof v === 'number' && Number.isFinite(v);
  const pct = (v, d = 1, plus = false) => (isNum(v) ? `${plus && v > 0 ? '+' : ''}${v.toFixed(d)}%` : '沒有數據');
  const cls = v => (isNum(v) ? (v > 0 ? 'pos' : v < 0 ? 'neg' : '') : '');
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const font = { family: "'Inter','Noto Sans TC',sans-serif", size: 11 };
  const charts = {};
  function chart(id, cfg) {
    if (charts[id]) charts[id].destroy();
    const el = $(id);
    if (!el || typeof Chart === 'undefined') return;
    charts[id] = new Chart(el.getContext('2d'), cfg);
  }

  const ASSET_ZH = { us_eq: '美股核心', us_tech: '美股科技', intl_eq: '港股/國際股', ig_bond: '投資級債', long_ust: '美國長債', hy_multi: '高收益/多元收益', gold: '黃金', reits: 'REITs', cash: '現金' };
  const BENCH = { '60/40': { us_eq: 0.6, ig_bond: 0.4 }, '標普500': { us_eq: 1 } };

  const PERIODS = [
    { g: '加息周期', items: [['1977-01', '1980-03', '1977–80 通脹失控期加息'], ['1980-08', '1981-06', '1980–81 沃爾克第二輪加息'], ['1983-03', '1984-08', '1983–84 加息'], ['1988-03', '1989-05', '1988–89 加息'], ['1994-02', '1995-02', '1994 債市大屠殺'], ['1999-06', '2000-05', '1999–2000 科網末段加息'], ['2004-06', '2006-06', '2004–06 漸進加息'], ['2015-12', '2018-12', '2015–18 正常化加息'], ['2022-03', '2023-07', '2022–23 急速加息'], ['2026-09', null, '2026 至今（當前周期）']] },
    { g: '減息周期', items: [['1984-09', '1986-08', '1984–86 減息'], ['1989-06', '1992-09', '1989–92 減息（含衰退）'], ['1995-07', '1996-01', '1995 預防式減息'], ['2001-01', '2003-06', '2001–03 科網爆破後減息'], ['2007-09', '2008-12', '2007–08 金融海嘯減息'], ['2019-07', '2020-03', '2019–20 預防式減息＋疫情'], ['2024-09', '2025-12', '2024–25 減息']] },
    { g: '通脹體制', items: [['1975-01', '1982-12', '1975–82 高通脹／滯脹'], ['1983-01', '1999-12', '1983–99 通脹回落（大緩和）'], ['2000-01', '2020-12', '2000–20 低通脹'], ['2021-01', '2023-06', '2021–23 通脹急升'], ['2023-07', null, '2023 至今 通脹黏性']] },
  ];

  function series(weights, h) {
    return h.months.map((_, i) => Object.entries(weights).reduce((a, [k, w]) => a + w * ((h.returns[k] || [])[i] || 0), 0));
  }
  function stats(r) {
    const n = r.length;
    if (!n) return null;
    let v = 1, pk = 1, mdd = 0;
    r.forEach(x => { v *= 1 + x; pk = Math.max(pk, v); mdd = Math.min(mdd, v / pk - 1); });
    return { cum: (v - 1) * 100, ann: n >= 12 ? (Math.pow(v, 12 / n) - 1) * 100 : (v - 1) * 100, mdd: mdd * 100, n };
  }
  function quantile(arr, q) {
    const a = arr.filter(isNum).slice().sort((x, y) => x - y);
    if (!a.length) return null;
    const p = (a.length - 1) * q, lo = Math.floor(p), hi = Math.ceil(p);
    return a[lo] + (a[hi] - a[lo]) * (p - lo);
  }

  function rolling(r, months) {
    const out = [];
    for (let i = months; i <= r.length; i++) {
      let v = 1;
      for (let k = i - months; k < i; k++) v *= 1 + r[k];
      out.push((Math.pow(v, 12 / months) - 1) * 100);
    }
    return out;
  }

  function drawdowns(r, months) {
    const eps = [];
    let v = 1, pk = 1, pkI = -1, cur = null;
    r.forEach((x, i) => {
      v *= 1 + x;
      if (v >= pk) {
        if (cur) { cur.recI = i; eps.push(cur); cur = null; }
        pk = v; pkI = i;
      } else {
        const d = v / pk - 1;
        if (!cur) cur = { pkI, trI: i, depth: d, recI: null };
        if (d < cur.depth) { cur.depth = d; cur.trI = i; }
      }
    });
    if (cur) eps.push(cur);
    return eps.sort((a, b) => a.depth - b.depth).slice(0, 6).map(e => ({
      peak: months[Math.max(0, e.pkI)] || months[0], trough: months[e.trI], rec: e.recI != null ? months[e.recI] : null,
      depth: e.depth * 100, toTrough: e.trI - e.pkI, toRec: e.recI != null ? e.recI - e.trI : null, total: e.recI != null ? e.recI - e.pkI : null,
    }));
  }

  function withdrawalSim(r, rate, horizon) {
    // rate：每年提取本金比例（%），按月平均；每條路徑由不同起始月份開始
    const paths = [];
    for (let s = 0; s + horizon <= r.length; s++) {
      let w = 1;
      const p = [1];
      let dead = null;
      for (let k = 0; k < horizon; k++) {
        w = w * (1 + r[s + k]) - rate / 100 / 12;
        if (w <= 0 && dead == null) { dead = k; w = 0; }
        if (k % 12 === 11) p.push(Math.max(0, w));
      }
      paths.push({ s, end: Math.max(0, w), dead, p });
    }
    return paths;
  }

  function monteCarlo(r, years, nSim, block = 12) {
    const n = r.length;
    const out = [];
    let seed = 20261211;
    const rnd = () => { seed = (seed * 1664525 + 1013904223) % 4294967296; return seed / 4294967296; };
    for (let s = 0; s < nSim; s++) {
      let v = 1, pk = 1, mdd = 0;
      const yearly = [1];
      let m = 0;
      while (m < years * 12) {
        const st = Math.floor(rnd() * (n - block));
        for (let k = 0; k < block && m < years * 12; k++, m++) {
          v *= 1 + r[st + k];
          pk = Math.max(pk, v); mdd = Math.min(mdd, v / pk - 1);
          if (m % 12 === 11) yearly.push(v);
        }
      }
      out.push({ end: v, cagr: (Math.pow(v, 1 / years) - 1) * 100, mdd: mdd * 100, yearly });
    }
    return out;
  }

  function riskContrib(weights, h, lastMonths) {
    const keys = Object.keys(weights).filter(k => weights[k] > 0.0005);
    const n = h.months.length;
    const st = lastMonths ? n - lastMonths : 0;
    const R = keys.map(k => h.returns[k].slice(st));
    const mu = R.map(x => x.reduce((a, c) => a + c, 0) / x.length);
    const C = keys.map((_, a) => keys.map((__, b) => R[a].reduce((acc, x, i) => acc + (x - mu[a]) * (R[b][i] - mu[b]), 0) / (R[a].length - 1) * 12));
    const w = keys.map(k => weights[k]);
    const Cw = keys.map((_, a) => w.reduce((acc, wb, b) => acc + wb * C[a][b], 0));
    const varP = w.reduce((a, wa, i) => a + wa * Cw[i], 0);
    return keys.map((k, i) => ({ k, w: w[i], rc: varP > 0 ? (w[i] * Cw[i]) / varP * 100 : 0 })).sort((a, b) => b.rc - a.rc);
  }

  function render() {
    const host = $('bt-plus');
    const st = window.EAM_STATE;
    if (!host || !st || !st.data || !st.data.history) return;
    const h = st.data.history;
    const w = st.weights || {};
    const meta = st.etfMeta || {};
    const months = h.months;
    const rP = series(w, h);
    const r64 = series(BENCH['60/40'], h);
    const rSp = series(BENCH['標普500'], h);
    const rCash = h.months.map((_, i) => h.returns.cash[i] || 0);
    const target = isNum(meta.target) ? meta.target : 6;
    const maxDd = isNum(meta.maxDd) ? meta.maxDd : 20;
    const cap = meta.capital || st.capital || 0;
    const cf = isNum(meta.monthlyCf) ? meta.monthlyCf : (st.monthlyCf || 0);
    const rate = cap > 0 ? (cf * 12 / cap) * 100 : 0;
    const ccy = meta.currency || st.currency || 'HKD';
    const money = v => `${ccy === 'USD' ? 'US$' : 'HK$'}${Math.round(v).toLocaleString('en-US')}`;

    // A. 映射
    const blocks = {};
    (meta.rows || []).forEach(r => { blocks[r.block] = (blocks[r.block] || 0) + r.w; });
    const awList = Object.entries(w).filter(([, v]) => v > 0.0005).sort((a, b) => b[1] - a[1]);

    // B. 滾動
    const winDefs = [[12, '1 年'], [36, '3 年'], [60, '5 年'], [120, '10 年']];
    const rollRows = winDefs.map(([m, lbl]) => {
      const a = rolling(rP, m), b = rolling(r64, m);
      return `<tr><th>${lbl}</th><td class="num neg">${pct(quantile(a, 0), 1)}</td><td class="num">${pct(quantile(a, 0.1), 1)}</td><td class="num"><strong>${pct(quantile(a, 0.5), 1)}</strong></td>
        <td class="num">${pct(quantile(a, 0.9), 1)}</td><td class="num pos">${pct(quantile(a, 1), 1)}</td><td class="num">${pct(a.filter(x => x > 0).length / a.length * 100, 0)}</td>
        <td class="num">${pct(a.filter(x => x >= target).length / a.length * 100, 0)}</td><td class="num">${pct(quantile(b, 0.5), 1)} / ${pct(quantile(b, 0), 1)}</td></tr>`;
    }).join('');

    // C. 回撤
    const dds = drawdowns(rP, months);
    let uw = 0, vv = 1, pk = 1;
    rP.forEach(x => { vv *= 1 + x; pk = Math.max(pk, vv); if (vv < pk * 0.98) uw++; });

    // D. 周期
    const idxOf = m => months.indexOf(m);
    const periodRows = PERIODS.map(g => `<tr class="grp-row"><th colspan="7">${g.g}</th></tr>` + g.items.map(([a, b, lbl]) => {
      const i0 = idxOf(a);
      const i1 = b ? idxOf(b) : months.length - 1;
      if (i0 < 0 || i1 < 0 || i1 < i0) return '';
      const sp = stats(rP.slice(i0, i1 + 1)), s6 = stats(r64.slice(i0, i1 + 1)), ss = stats(rSp.slice(i0, i1 + 1)), sc = stats(rCash.slice(i0, i1 + 1));
      return `<tr><td>${esc(lbl)}<div class="etf-sub">${a} → ${b || months[months.length - 1]}（${sp.n} 個月）</div></td>
        <td class="num ${cls(sp.ann)}"><strong>${pct(sp.ann, 1, true)}</strong></td><td class="num neg">${pct(sp.mdd, 1)}</td>
        <td class="num ${cls(s6.ann)}">${pct(s6.ann, 1, true)}</td><td class="num ${cls(ss.ann)}">${pct(ss.ann, 1, true)}</td><td class="num">${pct(sc.ann, 1)}</td>
        <td class="num ${cls(sp.ann - s6.ann)}">${pct(sp.ann - s6.ann, 1, true)}</td></tr>`;
    }).join('')).join('');

    // E. 提取
    const wd10 = withdrawalSim(rP, rate, 120), wd20 = withdrawalSim(rP, rate, 240);
    const surv = paths => paths.filter(p => p.dead == null).length / Math.max(1, paths.length) * 100;
    const endQ = (paths, q) => quantile(paths.map(p => p.end), q);
    const worst20 = wd20.slice().sort((a, b) => a.end - b.end)[0];
    // F. 蒙地卡羅
    const mc = monteCarlo(rP, 10, 3000);
    const pHit = mc.filter(x => x.cagr >= target).length / mc.length * 100;
    const pLoss = mc.filter(x => x.end < 1).length / mc.length * 100;
    const pDd = mc.filter(x => x.mdd <= -maxDd).length / mc.length * 100;
    // G. 風險貢獻
    const rc = riskContrib(w, h, 0);
    const rc10 = riskContrib(w, h, 120);

    const full = stats(rP), full64 = stats(r64), fullSp = stats(rSp);

    const cov = ((st.data.metadata || {}).data_coverage) || [];
    const covHtml = cov.length ? `
      <div class="card" style="margin-top:18px;">
        <div class="card-title-row"><div><h3 class="card-title">數據來源與覆蓋（如實披露）</h3>
          <div class="card-subtitle">50 年回測並非所有時期都有真實月度數據。下表列出每類資產在各時期所用數據的性質：「年度數據平均攤分」的時期沒有真實月度波動，該段時間的月度波幅及最大回撤會被低估；「收益率計算」為按官方收益率及存續期推算的債券回報。</div></div></div>
        <div class="table-scroll"><table class="data-table"><thead><tr><th>資產類別</th><th>真實月度數據</th><th>年度數據平均攤分</th><th>收益率計算</th></tr></thead>
        <tbody>${cov.map(c => `<tr><td><strong>${esc(c.asset)}</strong></td><td>${esc(c.real || '—')}</td><td>${esc(c.annual || '—')}</td><td>${esc(c.model || '—')}</td></tr>`).join('')}</tbody></table></div>
      </div>` : '';
    host.innerHTML = covHtml + `
      <div class="card" style="margin-top:18px;">
        <div class="card-title-row"><div><h3 class="card-title">深度分析 ①：組合映射與 50 年總覽</h3>
          <div class="card-subtitle">分頁 01 的 ETF 組合按配置部分映射至 9 大資產類別（如高息／備兌股 = 65% 美股 + 35% 多元收益；短中期國債 = 40% 現金 + 60% 投資級債），以 ${months[0]} 至 ${months[months.length - 1]} 月度總回報回測（每月再平衡）。</div></div></div>
        <div class="grid-2">
          <div>
            <table class="mini-table"><thead><tr><th>資產類別</th><th class="num">映射權重</th><th class="num">風險貢獻（50 年）</th><th class="num">風險貢獻（近 10 年）</th></tr></thead><tbody>
            ${awList.map(([k, v]) => { const a = rc.find(x => x.k === k), b = rc10.find(x => x.k === k); return `<tr><td>${ASSET_ZH[k] || k}</td><td class="num">${pct(v * 100, 1)}</td><td class="num">${pct(a && a.rc, 1)}</td><td class="num">${pct(b && b.rc, 1)}</td></tr>`; }).join('')}
            </tbody></table>
            <div class="etf-sub" style="margin-top:6px">風險貢獻 = 該資產對組合波幅的貢獻比例；股票類權重不高但往往貢獻大部分風險。</div>
          </div>
          <div>
            <table class="mini-table"><thead><tr><th>${months[0].slice(0, 4)} 年至今</th><th class="num">年化回報</th><th class="num">最大回撤</th><th class="num">累計</th></tr></thead><tbody>
              <tr><td><strong>客戶 ETF 組合</strong></td><td class="num"><strong>${pct(full.ann, 2)}</strong></td><td class="num neg">${pct(full.mdd, 1)}</td><td class="num">${(full.cum / 100 + 1).toFixed(1)} 倍</td></tr>
              <tr><td>60/40 股債</td><td class="num">${pct(full64.ann, 2)}</td><td class="num neg">${pct(full64.mdd, 1)}</td><td class="num">${(full64.cum / 100 + 1).toFixed(1)} 倍</td></tr>
              <tr><td>標普 500</td><td class="num">${pct(fullSp.ann, 2)}</td><td class="num neg">${pct(fullSp.mdd, 1)}</td><td class="num">${(fullSp.cum / 100 + 1).toFixed(1)} 倍</td></tr>
            </tbody></table>
            <div class="etf-sub" style="margin-top:6px">水下時間：過去約 50 年有 ${pct(uw / rP.length * 100, 0)} 的月份處於距前高 2% 以上的浮虧狀態。</div>
          </div>
        </div>
      </div>

      <div class="card" style="margin-top:18px;">
        <div class="card-title-row"><div><h3 class="card-title">深度分析 ②：滾動持有期回報（任何時點入市的結果分佈）</h3>
          <div class="card-subtitle">由 ${months[0]} 起每個月份入市、持有不同年期的年化回報。目標回報 ${target}%。</div></div></div>
        <div class="table-scroll"><table class="mini-table"><thead><tr><th>持有期</th><th class="num">最差</th><th class="num">第 10 百分位</th><th class="num">中位數</th><th class="num">第 90 百分位</th><th class="num">最佳</th><th class="num">正回報機率</th><th class="num">達標機率</th><th class="num">60/40 中位／最差</th></tr></thead><tbody>${rollRows}</tbody></table></div>
        <div class="chart-box" style="height:260px;margin-top:12px"><canvas id="bp-roll-chart"></canvas></div>
      </div>

      <div class="card" style="margin-top:18px;">
        <div class="card-title-row"><div><h3 class="card-title">深度分析 ③：最大回撤事件與修復時間</h3>
          <div class="card-subtitle">按跌幅排列的最深 6 次回撤：由高位跌至谷底需時、及重回高位需時（月）。</div></div></div>
        <div class="table-scroll"><table class="mini-table"><thead><tr><th>#</th><th>高位</th><th>谷底</th><th>修復</th><th class="num">跌幅</th><th class="num">下跌期（月）</th><th class="num">修復期（月）</th><th class="num">總水下時間（月）</th><th>對比客戶上限</th></tr></thead><tbody>
        ${dds.map((d, i) => `<tr><td>${i + 1}</td><td>${d.peak}</td><td>${d.trough}</td><td>${d.rec || '<span class="neg">尚未修復</span>'}</td><td class="num neg"><strong>${pct(d.depth, 1)}</strong></td><td class="num">${d.toTrough}</td><td class="num">${d.toRec ?? '--'}</td><td class="num">${d.total ?? '--'}</td><td>${Math.abs(d.depth) <= maxDd ? '<span class="chk-ok">✓</span>' : `<span class="chk-bad">超出 -${maxDd}%</span>`}</td></tr>`).join('')}
        </tbody></table></div>
        <div class="chart-box" style="height:200px;margin-top:12px"><canvas id="bp-uw-chart"></canvas></div>
      </div>

      <div class="card" style="margin-top:18px;">
        <div class="card-title-row"><div><h3 class="card-title">深度分析 ④：加息／減息周期及通脹體制下的表現</h3>
          <div class="card-subtitle">按聯儲局政策周期（約略月份）及通脹環境分段，比較組合、60/40、標普 500 及現金的年化回報。當前處於 2026 年 9 月開始的加息周期。</div></div></div>
        <div class="table-scroll"><table class="mini-table"><thead><tr><th>期間</th><th class="num">組合年化</th><th class="num">組合最大回撤</th><th class="num">60/40</th><th class="num">標普 500</th><th class="num">現金</th><th class="num">組合 vs 60/40</th></tr></thead><tbody>${periodRows}</tbody></table></div>
      </div>

      <div class="card" style="margin-top:18px;">
        <div class="card-title-row"><div><h3 class="card-title">深度分析 ⑤：每月提取的可持續性（回報次序風險）</h3>
          <div class="card-subtitle">每月提取 ${money(cf)}（年化約本金 ${pct(rate, 2)}），以每個歷史月份作為起點，檢驗本金能否支持 10 年及 20 年。</div></div></div>
        <div class="kpi-grid">
          <div class="kpi-card"><div class="kpi-label">10 年後本金未耗盡機率</div><div class="kpi-value">${pct(surv(wd10), 0)}</div><div class="kpi-sub">期末本金中位數 ${(endQ(wd10, 0.5) || 0).toFixed(2)} 倍 · 最差 ${(endQ(wd10, 0) || 0).toFixed(2)} 倍</div></div>
          <div class="kpi-card"><div class="kpi-label">20 年後本金未耗盡機率</div><div class="kpi-value">${pct(surv(wd20), 0)}</div><div class="kpi-sub">期末本金中位數 ${(endQ(wd20, 0.5) || 0).toFixed(2)} 倍 · 第 10 百分位 ${(endQ(wd20, 0.1) || 0).toFixed(2)} 倍</div></div>
          <div class="kpi-card"><div class="kpi-label">最差起始時點（20 年）</div><div class="kpi-value">${worst20 ? months[worst20.s] : '--'}</div><div class="kpi-sub">${worst20 ? `期末本金 ${worst20.end.toFixed(2)} 倍${worst20.dead != null ? `，第 ${Math.ceil(worst20.dead / 12)} 年耗盡` : ''}` : ''}</div></div>
          <div class="kpi-card"><div class="kpi-label">可持續提取率參考</div><div class="kpi-value">${pct(safeRate(rP), 1)}</div><div class="kpi-sub">歷史上任何起點 20 年都不會耗盡本金的最高年提取率</div></div>
        </div>
        <div class="chart-box" style="height:250px;margin-top:12px"><canvas id="bp-wd-chart"></canvas></div>
      </div>

      <div class="card" style="margin-top:18px;">
        <div class="card-title-row"><div><h3 class="card-title">深度分析 ⑥：蒙地卡羅模擬（未來 10 年，3,000 條路徑）</h3>
          <div class="card-subtitle">以歷史 12 個月區塊重抽樣（保留危機期間的連續性），不計提取。</div></div></div>
        <div class="kpi-grid">
          <div class="kpi-card"><div class="kpi-label">10 年年化回報中位數</div><div class="kpi-value">${pct(quantile(mc.map(x => x.cagr), 0.5), 1)}</div><div class="kpi-sub">第 10–90 百分位：${pct(quantile(mc.map(x => x.cagr), 0.1), 1)} 至 ${pct(quantile(mc.map(x => x.cagr), 0.9), 1)}</div></div>
          <div class="kpi-card"><div class="kpi-label">達到目標回報 ${target}% 的機率</div><div class="kpi-value">${pct(pHit, 0)}</div><div class="kpi-sub">10 年年化計</div></div>
          <div class="kpi-card"><div class="kpi-label">期間回撤超過 -${maxDd}% 的機率</div><div class="kpi-value ${pDd > 30 ? 'neg' : ''}">${pct(pDd, 0)}</div><div class="kpi-sub">10 年內任何時點</div></div>
          <div class="kpi-card"><div class="kpi-label">10 年後仍虧損的機率</div><div class="kpi-value">${pct(pLoss, 1)}</div><div class="kpi-sub">${money(cap)} 投資 10 年後中位數 ${money(cap * quantile(mc.map(x => x.end), 0.5))}</div></div>
        </div>
        <div class="chart-box" style="height:250px;margin-top:12px"><canvas id="bp-mc-chart"></canvas></div>
        <div class="etf-sub" style="margin-top:8px">模擬基於 ${months[0].slice(0, 4)} 年以來資產類別歷史數據，並非預測；未來回報分佈可能與歷史不同。</div>
      </div>`;

    // 圖表
    const r5 = rolling(rP, 60), r5b = rolling(r64, 60), r5s = rolling(rSp, 60);
    const lab5 = months.slice(59);
    chart('bp-roll-chart', { type: 'line', data: { labels: lab5, datasets: [
      { label: '客戶組合 5 年滾動年化', data: r5, borderColor: '#9A7432', pointRadius: 0, borderWidth: 2 },
      { label: '60/40', data: r5b, borderColor: '#64748B', pointRadius: 0, borderWidth: 1.2, borderDash: [4, 3] },
      { label: '標普 500', data: r5s, borderColor: '#0F1E32', pointRadius: 0, borderWidth: 1, borderDash: [2, 2] },
      { label: `目標 ${target}%`, data: lab5.map(() => target), borderColor: '#0F766E', pointRadius: 0, borderWidth: 1 },
    ] }, options: { responsive: true, maintainAspectRatio: false, interaction: { mode: 'index', intersect: false }, plugins: { legend: { labels: { font, boxWidth: 10 } } }, scales: { x: { ticks: { font, maxTicksLimit: 10 } }, y: { ticks: { font, callback: v => `${v}%` } } } } });

    const uwS = []; let v2 = 1, p2 = 1;
    rP.forEach(x => { v2 *= 1 + x; p2 = Math.max(p2, v2); uwS.push(+((v2 / p2 - 1) * 100).toFixed(2)); });
    chart('bp-uw-chart', { type: 'line', data: { labels: months, datasets: [
      { label: '組合水下曲線（距前高 %）', data: uwS, borderColor: '#B42318', backgroundColor: 'rgba(180,35,24,0.12)', fill: true, pointRadius: 0, borderWidth: 1 },
      { label: `客戶上限 -${maxDd}%`, data: months.map(() => -maxDd), borderColor: '#0F1E32', pointRadius: 0, borderWidth: 1, borderDash: [4, 3] },
    ] }, options: { responsive: true, maintainAspectRatio: false, plugins: { legend: { labels: { font, boxWidth: 10 } } }, scales: { x: { ticks: { font, maxTicksLimit: 10 } }, y: { ticks: { font, callback: v => `${v}%` } } } } });

    const yrs = Array.from({ length: 21 }, (_, i) => `第 ${i} 年`);
    const q = qq => yrs.map((_, y) => quantile(wd20.map(p => p.p[y]), qq));
    chart('bp-wd-chart', { type: 'line', data: { labels: yrs, datasets: [
      { label: '第 90 百分位', data: q(0.9), borderColor: '#0F766E', pointRadius: 0, borderWidth: 1 },
      { label: '中位數', data: q(0.5), borderColor: '#9A7432', pointRadius: 0, borderWidth: 2 },
      { label: '第 10 百分位', data: q(0.1), borderColor: '#B42318', pointRadius: 0, borderWidth: 1 },
      { label: '最差', data: q(0), borderColor: '#64748B', pointRadius: 0, borderWidth: 1, borderDash: [4, 3] },
    ] }, options: { responsive: true, maintainAspectRatio: false, plugins: { legend: { labels: { font, boxWidth: 10 } }, tooltip: { callbacks: { label: c => `${c.dataset.label}：本金 ${c.parsed.y.toFixed(2)} 倍` } } }, scales: { x: { ticks: { font } }, y: { ticks: { font, callback: v => `${v}x` } } } } });

    const yl = Array.from({ length: 11 }, (_, i) => `第 ${i} 年`);
    const mq = qq => yl.map((_, y) => quantile(mc.map(x => x.yearly[y]), qq));
    chart('bp-mc-chart', { type: 'line', data: { labels: yl, datasets: [
      { label: '第 95 百分位', data: mq(0.95), borderColor: '#0F766E', pointRadius: 0, borderWidth: 1 },
      { label: '第 75 百分位', data: mq(0.75), borderColor: '#5EA89D', pointRadius: 0, borderWidth: 1 },
      { label: '中位數', data: mq(0.5), borderColor: '#9A7432', pointRadius: 0, borderWidth: 2 },
      { label: '第 25 百分位', data: mq(0.25), borderColor: '#E58B7F', pointRadius: 0, borderWidth: 1 },
      { label: '第 5 百分位', data: mq(0.05), borderColor: '#B42318', pointRadius: 0, borderWidth: 1 },
    ] }, options: { responsive: true, maintainAspectRatio: false, plugins: { legend: { labels: { font, boxWidth: 10 } }, tooltip: { callbacks: { label: c => `${c.dataset.label}：${c.parsed.y.toFixed(2)} 倍` } } }, scales: { x: { ticks: { font } }, y: { ticks: { font, callback: v => `${v}x` } } } } });
  }

  function safeRate(r) {
    let lo = 0, hi = 20;
    for (let it = 0; it < 30; it++) {
      const mid = (lo + hi) / 2;
      const ok = withdrawalSim(r, mid, 240).every(p => p.dead == null);
      if (ok) lo = mid; else hi = mid;
    }
    return lo;
  }

  const isActive = () => { const p = $('panel-backtest'); return p && p.classList.contains('active'); };
  let t = null;
  const schedule = () => { clearTimeout(t); t = setTimeout(() => { try { render(); } catch (e) { console.error('bt-plus', e); } }, 120); };
  window.addEventListener('eam:tab', ev => { if (ev.detail.tab === 'backtest') schedule(); });
  window.addEventListener('eam:recomputed', () => { if (isActive()) schedule(); });
})();
