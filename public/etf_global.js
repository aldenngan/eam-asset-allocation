/* =========================================================================
   港美 ETF 庫 / ETF 配置方案 / 全球主要經濟體 — 擴充模組
   依賴：Chart.js（全域 Chart）、app.js 廣播的 eam:recomputed / eam:tab 事件
   數據：data/etf_global_data.json（scripts/update_etf_global.py 每日生成）
   ========================================================================= */
(() => {
  'use strict';

  const S = {
    d: null,
    eng: null,               // 最新配置引擎輸出 {weights, capital, currency, monthlyCf, risk, peg}
    mktPref: 'mixed',
    incomeMode: 'balanced',
    ustMode: 'engine',
    overrides: {},           // `${sleeve}|${i}` -> ticker
    sort: { key: 'r1y', dir: -1 },
    mkt: 'all', cat: 'all', sub: 'all', q: '', liquid: true,
    charts: {},
    rendered: new Set(),
    byT: {},
  };

  const SLEEVES = ['us_eq', 'us_tech', 'intl_eq', 'ig_bond', 'long_ust', 'hy_multi', 'gold', 'reits', 'cash'];
  const SLEEVE_ZH_FALLBACK = {
    us_eq: '美股核心', us_tech: '美股科技', intl_eq: '港股/國際股', ig_bond: '美元投資級債/中短國債',
    long_ust: '美國長債/TIPS', hy_multi: '高收益/多元收益', gold: '黃金/商品', reits: 'REITs/基建', cash: '現金/T-Bill',
  };
  const CAT_COLORS = {
    broad: '#0F1E32', region: '#0D9488', theme: '#2563EB', covered_call: '#9A7432',
    dividend_income: '#B45309', commodity: '#A67C37', ust_cash: '#64748B',
  };
  const SIGNAL_CLASS = { '正面': 'badge-jade', '中性偏正': 'badge-navy', '中性': 'badge-gold', '中性偏負': 'badge-amber', '負面': 'badge-crimson' };

  // ---------------- 預設 ETF 揀選規則 ----------------
  const PICKS = {
    us_eq: {
      growth: { US: ['VOO'], HK: ['3195.HK'] },
      balanced: { US: ['VOO', 'SCHD'], HK: ['3195.HK', '3415.HK'] },
      income: { US: ['JEPI', 'SCHD'], HK: ['3415.HK', '3476.HK'] },
    },
    us_tech: {
      growth: { US: ['QQQM', 'SMH'], HK: ['2834.HK', '3454.HK'] },
      balanced: { US: ['QQQM'], HK: ['2834.HK'] },
      income: { US: ['JEPQ'], HK: ['3451.HK'] },
    },
    intl_eq: {
      growth: { US: ['VEA', 'INDA'], HK: ['2800.HK', '3033.HK'] },
      balanced: { US: ['VXUS'], HK: ['2800.HK', '3466.HK'] },
      income: { US: ['VYMI', 'IDV'], HK: ['3466.HK', '3419.HK'] },
    },
    ig_bond: { all: { US: ['IEI', 'VCIT'], HK: ['3436.HK', '3450.HK'] } },
    long_ust: {
      growth: { US: ['TLT', 'TIP'], HK: ['3433.HK', '3435.HK'] },
      balanced: { US: ['TLT', 'TIP'], HK: ['3433.HK', '3435.HK'] },
      income: { US: ['TLT', 'TLTW'], HK: ['3435.HK'] },
    },
    hy_multi: {
      growth: { US: ['HYG', 'BKLN'], HK: null },
      balanced: { US: ['HYG', 'BKLN'], HK: null },
      income: { US: ['HYG', 'PFF'], HK: null },
    },
    gold: { all: { US: ['GLDM'], HK: ['2840.HK'] } },
    reits: { all: { US: ['VNQ'], HK: ['3447.HK', '3187.HK'] } },
    cash: { all: { US: ['SGOV'], HK: ['3440.HK'] } },
  };
  // 港美混合：以下類別用港股，其餘用美股
  const MIXED_HK = new Set(['intl_eq', 'gold']);
  const LADDER = { US: ['IBTH', 'IBTI', 'IBTJ', 'IBTK', 'IBTL', 'IBTM'], HK: ['3440.HK', '3436.HK', '3450.HK', '3435.HK'] };
  const BARBELL = { ig_bond: { US: ['SGOV'], HK: ['3440.HK'] }, long_ust: { US: ['TLT', 'EDV'], HK: ['3433.HK'] } };

  // ---------------- 工具 ----------------
  const $ = id => document.getElementById(id);
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const isNum = v => typeof v === 'number' && Number.isFinite(v);
  const pct = (v, d = 1, plus = false) => (isNum(v) ? `${plus && v > 0 ? '+' : ''}${v.toFixed(d)}%` : '--');
  const cls = v => (isNum(v) ? (v > 0 ? 'pos' : v < 0 ? 'neg' : '') : '');
  const median = arr => {
    const a = arr.filter(isNum).sort((x, y) => x - y);
    if (!a.length) return null;
    const m = Math.floor(a.length / 2);
    return a.length % 2 ? a[m] : (a[m - 1] + a[m]) / 2;
  };
  const peg = () => (S.eng && S.eng.peg) || 7.78;
  const advUsd = e => (isNum(e.adv) ? (e.ccy === 'HKD' ? e.adv / peg() : e.adv) : null);
  const fmtAdv = e => {
    const v = advUsd(e);
    if (!isNum(v)) return '--';
    if (v >= 1e9) return `$${(v / 1e9).toFixed(2)}B`;
    if (v >= 1e6) return `$${(v / 1e6).toFixed(1)}M`;
    return `$${(v / 1e3).toFixed(0)}K`;
  };
  const tkr = t => t.replace('.HK', '');
  const sleeveZh = k => {
    const m = window.EAM_STATE && window.EAM_STATE.data && window.EAM_STATE.data.asset_meta;
    return (m && m[k] && m[k].name) || SLEEVE_ZH_FALLBACK[k] || k;
  };
  const money = (v) => {
    if (!isNum(v)) return '--';
    const ccy = (S.eng && S.eng.currency) || 'HKD';
    return `${ccy === 'HKD' ? 'HK$' : 'US$'}${Math.round(v).toLocaleString('en-US')}`;
  };
  const etfFlags = e => {
    const f = [];
    if (e.cat === 'covered_call') f.push('<span class="etf-flag flag-amber" title="備兌認購期權策略，上行潛力受限，派息可能包含資本">備兌</span>');
    if (e.fut) f.push('<span class="etf-flag flag-crimson" title="期貨基礎，存在展期成本，屬複雜產品">期貨</span>');
    if (e.va) f.push('<span class="etf-flag flag-crimson" title="虛擬資產 ETF，只限專業投資者/需符合SFC虛擬資產要求">虛擬資產</span>');
    if (e.sub === '貨幣市場' && !(e.yld > 0)) f.push('<span class="etf-flag" title="累積型：不派息，回報反映於價格">累積型</span>');
    if (e.yld_note) f.push(`<span class="etf-flag ${e.yld == null ? 'flag-crimson' : ''}" title="${esc(e.yld_note)}">${e.yld == null ? '派息待核' : '派息估算'}</span>`);
    if (e.stale) f.push('<span class="etf-flag" title="本次未能更新，顯示上次數據">舊數據</span>');
    return f.join('');
  };

  function destroyChart(id) {
    if (S.charts[id]) { S.charts[id].destroy(); delete S.charts[id]; }
  }
  function makeChart(id, cfg) {
    destroyChart(id);
    const el = $(id);
    if (!el || typeof Chart === 'undefined') return null;
    S.charts[id] = new Chart(el.getContext('2d'), cfg);
    return S.charts[id];
  }
  const baseFont = { family: "'Inter','Noto Sans TC',sans-serif", size: 11 };

  // =========================================================================
  // ETF 配置方案
  // =========================================================================
  function marketFor(sleeve) {
    if (S.mktPref === 'HK') return 'HK';
    if (S.mktPref === 'US') return 'US';
    return MIXED_HK.has(sleeve) ? 'HK' : 'US';
  }

  function defaultPicks(sleeve) {
    let mkt = marketFor(sleeve);
    let note = '';
    let list = null;
    if (S.ustMode === 'ladder' && sleeve === 'ig_bond') {
      list = LADDER[mkt === 'HK' ? 'HK' : 'US'];
    } else if (S.ustMode === 'barbell' && (sleeve === 'ig_bond' || sleeve === 'long_ust')) {
      list = BARBELL[sleeve][mkt];
    } else {
      const p = PICKS[sleeve];
      const byMode = p[S.incomeMode] || p.all;
      list = byMode[mkt];
      if (!list) { list = byMode.US; note = '港股暫無流動性足夠的同類 ETF，改用美股上市產品'; mkt = 'US'; }
    }
    list = list.filter(t => S.byT[t] && S.byT[t].ok !== false);
    return { list, note };
  }

  function buildPlan() {
    const w = (S.eng && S.eng.weights) || {};
    const rows = [];
    SLEEVES.forEach(sl => {
      const sw = w[sl] || 0;
      if (sw <= 0.0005) return;
      const { list, note } = defaultPicks(sl);
      if (!list.length) return;
      const per = sw / list.length;
      list.forEach((t0, i) => {
        const t = S.overrides[`${sl}|${i}`] || t0;
        const e = S.byT[t];
        if (!e) return;
        rows.push({ sleeve: sl, idx: i, t, w: per, e, note: i === 0 ? note : '' });
      });
    });
    return rows;
  }

  const BOND_SLEEVES = new Set(['ig_bond', 'long_ust', 'cash']);
  function candidatesFor(sleeve, current) {
    const ok = e => e.ok !== false && (e.sleeve === sleeve || (BOND_SLEEVES.has(sleeve) && BOND_SLEEVES.has(e.sleeve)) || e.t === current);
    return S.d.etf.etfs.filter(ok)
      .sort((a, b) => (a.m === b.m ? (advUsd(b) || 0) - (advUsd(a) || 0) : a.m === 'HK' ? -1 : 1));
  }

  function backtest(rows) {
    const months = S.d.etf.months;
    const n = months.length;
    const port = [], bench = [];
    const spy = S.byT.SPY, agg = S.byT.AGG;
    let startIdx = -1;
    for (let i = 0; i < n; i++) {
      let wsum = 0, r = 0;
      rows.forEach(row => {
        const v = row.e.mr && row.e.mr[i];
        if (isNum(v)) { wsum += row.w; r += row.w * v; }
      });
      const cover = wsum;
      if (startIdx < 0 && cover >= 0.8) startIdx = i;
      port.push(cover > 0 ? r / cover : null);
      const b = (spy && agg && isNum(spy.mr[i]) && isNum(agg.mr[i])) ? 0.6 * spy.mr[i] + 0.4 * agg.mr[i] : null;
      bench.push(b);
    }
    if (startIdx < 0) return null;
    const lab = [], pc = [], bc = [];
    let pv = 100, bv = 100;
    const pr = [], br = [];
    lab.push(months[startIdx - 1] || '起點'); pc.push(100); bc.push(100);
    for (let i = startIdx; i < n; i++) {
      if (isNum(port[i])) { pv *= 1 + port[i] / 100; pr.push(port[i]); }
      if (isNum(bench[i])) { bv *= 1 + bench[i] / 100; br.push(bench[i]); }
      lab.push(months[i]); pc.push(+pv.toFixed(2)); bc.push(+bv.toFixed(2));
    }
    const stats = (series, rets) => {
      const yrs = rets.length / 12;
      const cagr = yrs > 0 ? (Math.pow(series[series.length - 1] / 100, 1 / yrs) - 1) * 100 : null;
      const mu = rets.reduce((a, b) => a + b, 0) / Math.max(1, rets.length);
      const sd = Math.sqrt(rets.reduce((a, b) => a + (b - mu) ** 2, 0) / Math.max(1, rets.length - 1)) * Math.sqrt(12);
      let peak = series[0], mdd = 0;
      series.forEach(v => { peak = Math.max(peak, v); mdd = Math.min(mdd, v / peak - 1); });
      return { cagr, vol: sd, mdd: mdd * 100, years: yrs };
    };
    return { lab, pc, bc, p: stats(pc, pr), b: stats(bc, br) };
  }

  function renderPlan() {
    if (!S.d || !S.eng) return;
    const rows = buildPlan();
    const cap = S.eng.capital || 0;
    const wsum = rows.reduce((a, r) => a + r.w, 0) || 1;
    const wy = rows.reduce((a, r) => a + r.w * (r.e.yld || 0), 0) / wsum;
    const w1y = rows.reduce((a, r) => a + r.w * (isNum(r.e.r1y) ? r.e.r1y : 0), 0) / wsum;
    const wmdd = rows.reduce((a, r) => a + r.w * (isNum(r.e.mdd1y) ? r.e.mdd1y : 0), 0) / wsum;
    const annualInc = cap * wy / 100;
    const targetMonthly = S.eng.monthlyCf || 0;
    const usW = rows.filter(r => r.e.m === 'US').reduce((a, r) => a + r.w, 0) / wsum;
    const ccW = rows.filter(r => r.e.cat === 'covered_call').reduce((a, r) => a + r.w, 0) / wsum;
    const bt = backtest(rows);

    $('etf-plan-count').textContent = `${rows.length} 隻 ETF`;
    const cfOk = annualInc / 12 >= targetMonthly;
    $('etf-plan-kpis').innerHTML = [
      kpi('加權 TTM 派息率', pct(wy, 2), `按過去 12 個月實際派息計`),
      kpi('預估月派息', money(annualInc / 12), `目標 ${money(targetMonthly)} ${cfOk ? '<span class="pos">✓ 達標</span>' : '<span class="neg">✗ 未達標</span>'}`),
      kpi('加權 1 年總回報', pct(w1y, 1, true), `加權 1 年最大回撤 ${pct(wmdd, 1)}`),
      kpi('近 5 年回測 CAGR', bt ? pct(bt.p.cagr, 1, true) : '--', bt ? `60/40 基準 ${pct(bt.b.cagr, 1, true)} · ${bt.p.years.toFixed(1)} 年` : '歷史不足'),
      kpi('回測最大回撤 / 波幅', bt ? `${pct(bt.p.mdd, 1)} / ${pct(bt.p.vol, 1)}` : '--', bt ? `60/40：${pct(bt.b.mdd, 1)} / ${pct(bt.b.vol, 1)}` : ''),
      kpi('美股上市佔比', pct(usW * 100, 0), `備兌策略佔比 ${pct(ccW * 100, 0)}`),
    ].join('');

    const body = rows.map(r => {
      const opts = candidatesFor(r.sleeve, r.t).map(c =>
        `<option value="${esc(c.t)}" ${c.t === r.t ? 'selected' : ''}>${esc(tkr(c.t))} ${esc(c.zh)}${c.m === 'HK' ? '（港）' : ''}</option>`).join('');
      const inc = cap * r.w * (r.e.yld || 0) / 100;
      return `<tr>
        <td><span class="dot-swatch" style="background:${CAT_COLORS[r.e.cat] || '#999'}"></span>${esc(sleeveZh(r.sleeve))}${r.note ? `<div class="etf-note">${esc(r.note)}</div>` : ''}</td>
        <td><select class="etf-swap" data-key="${r.sleeve}|${r.idx}">${opts}</select><div class="etf-sub">${esc(r.e.name || '')} ${etfFlags(r.e)}</div></td>
        <td>${r.e.m === 'HK' ? '港股' : '美股'}</td>
        <td class="num">${(r.w * 100).toFixed(1)}%</td>
        <td class="num">${money(cap * r.w)}</td>
        <td class="num">${pct(r.e.yld, 2)}</td>
        <td class="num">${money(inc)}</td>
        <td class="num ${cls(r.e.r1y)}">${pct(r.e.r1y, 1, true)}</td>
        <td class="num ${cls(r.e.r3y)}">${pct(r.e.r3y, 1, true)}</td>
        <td class="num neg">${pct(r.e.mdd1y, 1)}</td>
        <td>${esc(r.e.freq || '--')}</td>
      </tr>`;
    }).join('');
    $('etf-plan-body').innerHTML = body || '<tr><td colspan="11">配置引擎尚未產生權重。</td></tr>';
    $('etf-plan-foot').innerHTML = `<tr><td colspan="3"><strong>合計</strong></td><td class="num"><strong>${(wsum * 100).toFixed(1)}%</strong></td>
      <td class="num"><strong>${money(cap * wsum)}</strong></td><td class="num"><strong>${pct(wy, 2)}</strong></td>
      <td class="num"><strong>${money(annualInc)}</strong></td><td class="num">${pct(w1y, 1, true)}</td><td colspan="3"></td></tr>`;
    document.querySelectorAll('#etf-plan-body .etf-swap').forEach(sel => {
      sel.addEventListener('change', () => { S.overrides[sel.dataset.key] = sel.value; renderPlan(); });
    });

    // Notes / compliance
    const notes = [];
    notes.push('<strong>執行備註：</strong>');
    if (usW > 0) notes.push(`美股上市 ETF 佔 ${pct(usW * 100, 0)}：非美國人士持有美國資產超過 US$60,000 或須繳美國遺產稅，股息預扣稅一般為 30%；如屬顧慮，可改選「港股優先」或以愛爾蘭註冊 UCITS ETF 替代。`);
    if (ccW > 0) notes.push(`備兌策略 ETF 佔 ${pct(ccW * 100, 0)}：高派息來自期權金，上升市況中上行受限，部分派息或從資本中支付，會令資產淨值下降。`);
    if (rows.some(r => r.e.fut || r.e.va)) notes.push('組合包含期貨或虛擬資產 ETF，屬 SFC 定義的複雜產品，需進行額外適當性評估。');
    if (S.ustMode === 'ladder') notes.push(rows.some(r => /^IBT/.test(r.t))
      ? '目標到期國債階梯：每隻 iBonds 於到期年12月清盤並派回現金，可按年滾動再投資至最長年期，鎖定當前收益率並降低利率風險。'
      : '港股暫無目標到期國債 ETF，階梯以 0-3個月 / 1-3年 / 3-5年 / 7-10年 國債 ETF 分散年期代替。');
    const missing = rows.filter(r => r.e.yld == null);
    if (missing.length) notes.push(`${missing.map(r => tkr(r.t)).join('、')} 的派息數據源異常（已標示「派息待核」），未計入預估派息，請以發行商公佈為準。`);
    if (S.ustMode === 'barbell') notes.push('槓鈴策略：以 T-Bill 收取高短端利率，同時以長債保留減息/避險時的資本增值潛力。');
    notes.push('TTM 派息率為過去 12 個月實際派息，並非未來收益保證；回測採用月度總回報，未計交易成本及稅項。');
    $('etf-plan-notes').innerHTML = notes.map((n, i) => (i === 0 ? n : `<div>• ${n}</div>`)).join('');

    // Charts
    if (bt) {
      makeChart('etf-plan-bt-chart', {
        type: 'line',
        data: { labels: bt.lab, datasets: [
          { label: 'ETF 配置方案', data: bt.pc, borderColor: '#9A7432', backgroundColor: 'rgba(154,116,50,0.08)', fill: true, pointRadius: 0, borderWidth: 2, tension: 0.15 },
          { label: '60/40（SPY/AGG）', data: bt.bc, borderColor: '#64748B', pointRadius: 0, borderWidth: 1.5, borderDash: [5, 4], tension: 0.15 },
        ] },
        options: { responsive: true, maintainAspectRatio: false, interaction: { mode: 'index', intersect: false },
          plugins: { legend: { labels: { font: baseFont, boxWidth: 12 } } },
          scales: { x: { ticks: { font: baseFont, maxTicksLimit: 8 } }, y: { ticks: { font: baseFont } } } },
      });
    }
    const catAgg = {};
    rows.forEach(r => { catAgg[r.e.cat] = (catAgg[r.e.cat] || 0) + r.w; });
    const cats = Object.keys(catAgg);
    makeChart('etf-plan-mix-chart', {
      type: 'doughnut',
      data: { labels: cats.map(c => S.d.etf.categories[c] || c), datasets: [{ data: cats.map(c => +(catAgg[c] * 100).toFixed(1)), backgroundColor: cats.map(c => CAT_COLORS[c]), borderWidth: 1, borderColor: '#fff' }] },
      options: { responsive: true, maintainAspectRatio: false, cutout: '58%', plugins: { legend: { position: 'right', labels: { font: baseFont, boxWidth: 12 } },
        tooltip: { callbacks: { label: ctx => `${ctx.label}: ${ctx.parsed}%` } } } },
    });
  }

  function kpi(label, value, sub) {
    return `<div class="kpi-card"><div class="kpi-label">${label}</div><div class="kpi-value">${value}</div><div class="kpi-sub">${sub || ''}</div></div>`;
  }

  // =========================================================================
  // 美國國債年期地圖
  // =========================================================================
  function renderUst() {
    const yr = new Date().getFullYear();
    const list = S.d.etf.etfs.filter(e => e.cat === 'ust_cash' && e.ok !== false).map(e => {
      const d = isNum(e.dur) ? e.dur : (isNum(e.mat) ? Math.max(0.1, e.mat - yr + 0.95) : null);
      return { ...e, _d: d };
    }).sort((a, b) => (a._d ?? 99) - (b._d ?? 99));
    $('ust-body').innerHTML = list.map(e => `<tr>
      <td class="isin-code">${esc(tkr(e.t))}</td><td>${esc(e.zh)}${etfFlags(e)}</td><td>${e.m === 'HK' ? '港股' : '美股'}</td><td>${esc(e.sub)}</td>
      <td class="num">${isNum(e.mat) ? `${e.mat}年12月到期` : isNum(e.dur) ? `${e.dur.toFixed(1)} 年` : '--'}</td>
      <td class="num"><strong>${pct(e.yld, 2)}</strong></td><td class="num ${cls(e.ytd)}">${pct(e.ytd, 1, true)}</td>
      <td class="num ${cls(e.r1y)}">${pct(e.r1y, 1, true)}</td><td class="num neg">${pct(e.mdd1y, 1)}</td><td class="num">${fmtAdv(e)}</td></tr>`).join('');
    const pts = mkt => list.filter(e => e.m === mkt && isNum(e._d) && isNum(e.yld) && e.yld > 0 && !/TIPS/.test(e.sub) && e.t !== 'TLTW')
      .map(e => ({ x: +e._d.toFixed(2), y: e.yld, t: tkr(e.t) }));
    makeChart('ust-curve-chart', {
      type: 'scatter',
      data: { datasets: [
        { label: '美股上市', data: pts('US'), backgroundColor: '#0F1E32', pointRadius: 5 },
        { label: '港股上市', data: pts('HK'), backgroundColor: '#9A7432', pointRadius: 5, pointStyle: 'rectRot' },
      ] },
      options: { responsive: true, maintainAspectRatio: false,
        plugins: { legend: { labels: { font: baseFont } }, tooltip: { callbacks: { label: c => `${c.raw.t}：存續期 ${c.raw.x} 年 · TTM 派息率 ${c.raw.y.toFixed(2)}%` } } },
        scales: { x: { type: 'logarithmic', title: { display: true, text: '約存續期／距到期（年，對數）', font: baseFont }, ticks: { font: baseFont } },
          y: { title: { display: true, text: 'TTM 派息率 %', font: baseFont }, ticks: { font: baseFont } } } },
      plugins: [labelPlugin()],
    });
  }

  function labelPlugin() {
    return {
      id: 'ptLabels',
      afterDatasetsDraw(chart) {
        const { ctx } = chart;
        ctx.save();
        ctx.font = "10px 'Inter','Noto Sans TC',sans-serif";
        ctx.fillStyle = '#334155';
        const placed = [];
        chart.data.datasets.forEach((ds, di) => {
          const meta = chart.getDatasetMeta(di);
          if (meta.hidden) return;
          meta.data.forEach((pt, i) => {
            const raw = ds.data[i];
            const lbl = raw && (raw.t || raw.label);
            if (!lbl) return;
            const w = ctx.measureText(lbl).width;
            const box = { x: pt.x + 6, y: pt.y - 14, w, h: 12 };
            if (placed.some(b => box.x < b.x + b.w && box.x + box.w > b.x && box.y < b.y + b.h && box.y + box.h > b.y)) return;
            placed.push(box);
            ctx.fillText(lbl, pt.x + 6, pt.y - 5);
          });
        });
        ctx.restore();
      },
    };
  }

  // =========================================================================
  // ETF 篩選器
  // =========================================================================
  const COLS = [
    { k: 't', l: '代號' }, { k: 'zh', l: '名稱' }, { k: 'm', l: '市場' }, { k: 'cat', l: '類別' }, { k: 'sub', l: '子類' },
    { k: 'price', l: '現價', n: 1 }, { k: 'chg_1d', l: '1日', n: 1 }, { k: 'ytd', l: 'YTD', n: 1 }, { k: 'r1y', l: '1年總回報', n: 1 },
    { k: 'r3y', l: '3年年化', n: 1 }, { k: 'vol1y', l: '1年波幅', n: 1 }, { k: 'mdd1y', l: '1年最大回撤', n: 1 },
    { k: 'yld', l: 'TTM派息率', n: 1 }, { k: 'freq', l: '派息' }, { k: 'adv', l: '日均成交額(US$)', n: 1 }, { k: 'from_hi', l: '距52週高', n: 1 },
  ];

  function renderScreenerSkeleton() {
    const cats = S.d.etf.categories;
    $('etf-cat-filter').innerHTML = `<option value="all">全部類別</option>` + Object.entries(cats).map(([k, v]) => `<option value="${k}">${esc(v)}</option>`).join('');
    $('etf-head-row').innerHTML = COLS.map(c => `<th class="${c.n ? 'num' : ''} sortable" data-k="${c.k}">${c.l}<span class="sort-ind"></span></th>`).join('');
    $('etf-head-row').querySelectorAll('th').forEach(th => th.addEventListener('click', () => {
      const k = th.dataset.k;
      S.sort = { key: k, dir: S.sort.key === k ? -S.sort.dir : (['t', 'zh', 'm', 'cat', 'sub', 'freq'].includes(k) ? 1 : -1) };
      renderScreener();
    }));
    // Category summary
    const all = S.d.etf.etfs.filter(e => e.ok !== false);
    $('etf-cat-summary').innerHTML = Object.entries(cats).map(([k, v]) => {
      const g = all.filter(e => e.cat === k);
      const best = g.filter(e => isNum(e.r1y)).sort((a, b) => b.r1y - a.r1y)[0];
      return `<button type="button" class="etf-cat-card" data-cat="${k}" style="border-top-color:${CAT_COLORS[k]}">
        <div class="etf-cat-name">${esc(v)}</div>
        <div class="etf-cat-stats"><span>${g.length} 隻</span><span>派息率中位數 ${pct(median(g.map(e => e.yld)), 1)}</span><span>1年中位數 <b class="${cls(median(g.map(e => e.r1y)))}">${pct(median(g.map(e => e.r1y)), 1, true)}</b></span></div>
        <div class="etf-cat-best">${best ? `最強：${esc(tkr(best.t))} ${pct(best.r1y, 1, true)}` : ''}</div>
      </button>`;
    }).join('');
    $('etf-cat-summary').querySelectorAll('.etf-cat-card').forEach(b => b.addEventListener('click', () => {
      S.cat = S.cat === b.dataset.cat ? 'all' : b.dataset.cat; S.sub = 'all';
      $('etf-cat-filter').value = S.cat; renderSubOptions(); renderScreener();
    }));
    renderSubOptions();
  }

  function renderSubOptions() {
    const subs = [...new Set(S.d.etf.etfs.filter(e => S.cat === 'all' || e.cat === S.cat).map(e => e.sub))];
    $('etf-sub-filter').innerHTML = `<option value="all">全部子類</option>` + subs.map(s => `<option value="${esc(s)}">${esc(s)}</option>`).join('');
    $('etf-sub-filter').value = S.sub;
  }

  function renderScreener() {
    const q = S.q.trim().toLowerCase();
    let list = S.d.etf.etfs.filter(e => e.ok !== false)
      .filter(e => S.mkt === 'all' || e.m === S.mkt)
      .filter(e => S.cat === 'all' || e.cat === S.cat)
      .filter(e => S.sub === 'all' || e.sub === S.sub)
      .filter(e => !S.liquid || (advUsd(e) || 0) >= 1e6)
      .filter(e => !q || e.t.toLowerCase().includes(q) || (e.zh || '').toLowerCase().includes(q) || (e.name || '').toLowerCase().includes(q));
    const { key, dir } = S.sort;
    list.sort((a, b) => {
      let x = key === 'adv' ? advUsd(a) : a[key], y = key === 'adv' ? advUsd(b) : b[key];
      if (x == null && y == null) return 0;
      if (x == null) return 1;
      if (y == null) return -1;
      return (typeof x === 'string' ? x.localeCompare(y, 'zh-Hant') : x - y) * dir;
    });
    $('etf-count-badge').textContent = `${list.length} / ${S.d.etf.etfs.length} 隻`;
    $('etf-head-row').querySelectorAll('th').forEach(th => {
      th.querySelector('.sort-ind').textContent = th.dataset.k === key ? (dir > 0 ? ' ▲' : ' ▼') : '';
    });
    const cats = S.d.etf.categories;
    $('etf-body').innerHTML = list.map(e => `<tr data-t="${esc(e.t)}">
      <td class="isin-code">${esc(tkr(e.t))}</td>
      <td><div>${esc(e.zh)} ${etfFlags(e)}</div><div class="etf-sub">${esc(e.name || '')}</div></td>
      <td>${e.m === 'HK' ? '港股' : '美股'}</td>
      <td><span class="dot-swatch" style="background:${CAT_COLORS[e.cat]}"></span>${esc(cats[e.cat] || e.cat)}</td>
      <td>${esc(e.sub)}</td>
      <td class="num">${isNum(e.price) ? e.price.toLocaleString('en-US', { maximumFractionDigits: e.price < 10 ? 3 : 2 }) : '--'} <span class="etf-ccy">${esc(e.ccy || '')}</span></td>
      <td class="num ${cls(e.chg_1d)}">${pct(e.chg_1d, 2, true)}</td>
      <td class="num ${cls(e.ytd)}">${pct(e.ytd, 1, true)}</td>
      <td class="num ${cls(e.r1y)}"><strong>${pct(e.r1y, 1, true)}</strong></td>
      <td class="num ${cls(e.r3y)}">${pct(e.r3y, 1, true)}</td>
      <td class="num">${pct(e.vol1y, 1)}</td>
      <td class="num neg">${pct(e.mdd1y, 1)}</td>
      <td class="num"><strong>${pct(e.yld, 2)}</strong></td>
      <td>${esc(e.freq || '--')}</td>
      <td class="num">${fmtAdv(e)}</td>
      <td class="num ${cls(e.from_hi)}">${pct(e.from_hi, 1)}</td>
    </tr>`).join('') || '<tr><td colspan="16">沒有符合條件的 ETF。</td></tr>';
    $('etf-body').querySelectorAll('tr[data-t]').forEach(tr => tr.addEventListener('click', () => showDetail(tr.dataset.t)));
  }

  function showDetail(t) {
    const e = S.byT[t];
    if (!e) return;
    const box = $('etf-detail');
    box.hidden = false;
    $('etf-detail-title').textContent = `${tkr(e.t)} · ${e.zh} · ${e.name || ''}`;
    const months = S.d.etf.months;
    const lab = [], val = [];
    let v = 100, started = false;
    (e.mr || []).forEach((r, i) => {
      if (!isNum(r) && !started) return;
      if (!started) { started = true; lab.push(months[i - 1] || '起點'); val.push(100); }
      if (isNum(r)) v *= 1 + r / 100;
      lab.push(months[i]); val.push(+v.toFixed(2));
    });
    makeChart('etf-detail-chart', {
      type: 'line',
      data: { labels: lab, datasets: [{ label: `${tkr(e.t)} 累計總回報（起點=100）`, data: val, borderColor: CAT_COLORS[e.cat], backgroundColor: 'rgba(15,30,50,0.05)', fill: true, pointRadius: 0, borderWidth: 2 }] },
      options: { responsive: true, maintainAspectRatio: false, plugins: { legend: { labels: { font: baseFont } } }, scales: { x: { ticks: { font: baseFont, maxTicksLimit: 8 } }, y: { ticks: { font: baseFont } } } },
    });
    $('etf-detail-kpis').innerHTML = [
      kpi('現價', `${isNum(e.price) ? e.price : '--'} ${e.ccy || ''}`, `數據日期 ${e.date || '--'}`),
      kpi('5 年年化總回報', pct(e.r5y, 1, true), `3 年 ${pct(e.r3y, 1, true)} · 1 年 ${pct(e.r1y, 1, true)}`),
      kpi('TTM 派息率', pct(e.yld, 2), `${e.freq || ''}${e.last_div ? ` · 最近 ${e.last_div.date} 派 ${e.last_div.amt}` : ''}`),
      kpi('風險', `波幅 ${pct(e.vol1y, 1)}`, `1年回撤 ${pct(e.mdd1y, 1)} · 3年回撤 ${pct(e.mdd3y, 1)}`),
      kpi('52 週區間', `${e.lo52 ?? '--'} – ${e.hi52 ?? '--'}`, `距高位 ${pct(e.from_hi, 1)} · 上市 ${e.inception || '--'}`),
    ].join('');
    box.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  }

  function bindEtfControls() {
    const seg = (id, fn) => $(id).querySelectorAll('button').forEach(b => b.addEventListener('click', () => {
      $(id).querySelectorAll('button').forEach(x => x.classList.toggle('active', x === b));
      fn(b.dataset.v);
    }));
    seg('etf-mkt-pref', v => { S.mktPref = v; S.overrides = {}; renderPlan(); });
    seg('etf-income-mode', v => { S.incomeMode = v; S.overrides = {}; renderPlan(); });
    seg('etf-ust-mode', v => { S.ustMode = v; S.overrides = {}; renderPlan(); });
    seg('etf-mkt-filter', v => { S.mkt = v; renderScreener(); });
    $('etf-cat-filter').addEventListener('change', e => { S.cat = e.target.value; S.sub = 'all'; renderSubOptions(); renderScreener(); });
    $('etf-sub-filter').addEventListener('change', e => { S.sub = e.target.value; renderScreener(); });
    $('etf-search').addEventListener('input', e => { S.q = e.target.value; renderScreener(); });
    $('etf-liquid-only').addEventListener('change', e => { S.liquid = e.target.checked; renderScreener(); });
    $('etf-detail-close').addEventListener('click', () => { $('etf-detail').hidden = true; });
  }

  function renderEtfTab() {
    if (!S.d) return;
    const md = S.d.metadata || {};
    $('etf-updated-badge').textContent = `數據更新：${md.updated_hkt || '--'} · ${md.etf_ok || '--'}/${md.etf_count || '--'} 隻`;
    if (!S.rendered.has('etf')) {
      renderScreenerSkeleton();
      bindEtfControls();
      S.rendered.add('etf');
    }
    renderPlan();
    renderUst();
    renderScreener();
  }

  // =========================================================================
  // 全球主要經濟體
  // =========================================================================
  function imfVal(code, key, yIdx) {
    const imf = S.d.global.imf || {};
    const y = (imf.years || [])[yIdx];
    const v = imf.data && imf.data[code] && imf.data[code][key] && imf.data[code][key][y];
    return isNum(v) ? v : null;
  }

  function renderGlobalTab() {
    if (!S.d) return;
    const G = S.d.global;
    const imf = G.imf || {};
    const years = imf.years || ['--', '--', '--'];
    const meta = G.outlook_meta || {};
    $('global-asof-badge').textContent = `研究更新：${meta.as_of || '--'} · IMF：${imf.fetched || '待更新'}`;
    $('global-table-sub').textContent = `IMF WEO 預測年份：${years.join(' / ')}（${years[0]} 為實際/估算，其後為預測）`;

    const mk = G.markets || {};
    const q = s => mk[s] || {};
    $('global-kpis').innerHTML = [
      kpi(`全球 GDP 增長 ${years[1]} → ${years[2]}`, `${pct(imfVal('WEOWORLD', 'gdp', 1), 1)} → ${pct(imfVal('WEOWORLD', 'gdp', 2), 1)}`, `已發展 ${pct(imfVal('ADVEC', 'gdp', 2), 1)} · 新興 ${pct(imfVal('OEMDC', 'gdp', 2), 1)}（${years[2]}）`),
      kpi(`全球通脹 ${years[1]} → ${years[2]}`, `${pct(imfVal('WEOWORLD', 'cpi', 1), 1)} → ${pct(imfVal('WEOWORLD', 'cpi', 2), 1)}`, 'IMF WEO'),
      kpi('美元指數 DXY', isNum(q('DX-Y.NYB').last) ? q('DX-Y.NYB').last.toFixed(2) : '--', `YTD ${pct(q('DX-Y.NYB').ytd, 1, true)}`),
      kpi('布蘭特原油', isNum(q('BZ=F').last) ? `US$${q('BZ=F').last.toFixed(2)}` : '--', `YTD ${pct(q('BZ=F').ytd, 1, true)} · 1年 ${pct(q('BZ=F').r1y, 1, true)}`),
      kpi('黃金期貨', isNum(q('GC=F').last) ? `US$${Math.round(q('GC=F').last).toLocaleString('en-US')}` : '--', `YTD ${pct(q('GC=F').ytd, 1, true)}`),
      kpi('美國 10 年期國債', isNum(q('^TNX').last) ? `${q('^TNX').last.toFixed(2)}%` : '--', `數據日期 ${q('^TNX').date || '--'}`),
    ].join('');

    $('global-themes').innerHTML = (G.themes || []).map(t => `<div class="theme-card"><h4>${esc(t.title)}</h4><p>${esc(t.text)}</p></div>`).join('');

    // Table
    $('global-head').innerHTML = `<tr><th>經濟體</th><th>宏觀信號</th>
      <th class="num">GDP ${years[0]}</th><th class="num">GDP ${years[1]}</th><th class="num">GDP ${years[2]}F</th>
      <th class="num">CPI ${years[1]}</th><th class="num">CPI ${years[2]}F</th><th class="num">失業率 ${years[1]}</th>
      <th class="num">政府債務/GDP</th><th>政策利率</th><th class="num">股指 YTD</th><th class="num">本幣兌美元 YTD</th></tr>`;
    const O = G.outlook || {};
    $('global-body').innerHTML = (G.economies || []).map(e => {
      const o = O[e.code] || {};
      const pol = o.policy || {};
      return `<tr data-code="${e.code}" class="clickable">
        <td><strong>${e.flag || ''} ${esc(e.zh)}</strong></td>
        <td>${o.signal ? `<span class="badge ${SIGNAL_CLASS[o.signal] || 'badge-gold'}">${esc(o.signal)}</span>` : '--'}</td>
        <td class="num">${pct(imfVal(e.code, 'gdp', 0), 1)}</td>
        <td class="num"><strong>${pct(imfVal(e.code, 'gdp', 1), 1)}</strong></td>
        <td class="num ${cls((imfVal(e.code, 'gdp', 2) ?? 0) - (imfVal(e.code, 'gdp', 1) ?? 0))}">${pct(imfVal(e.code, 'gdp', 2), 1)}</td>
        <td class="num">${pct(imfVal(e.code, 'cpi', 1), 1)}</td>
        <td class="num">${pct(imfVal(e.code, 'cpi', 2), 1)}</td>
        <td class="num">${pct(imfVal(e.code, 'unemp', 1), 1)}</td>
        <td class="num">${pct(imfVal(e.code, 'debt', 1), 0)}</td>
        <td>${esc(pol.rate || '--')}<div class="etf-sub">${esc(pol.asof || '')}</div></td>
        <td class="num ${cls(e.idx_q && e.idx_q.ytd)}">${pct(e.idx_q && e.idx_q.ytd, 1, true)}<div class="etf-sub">${esc(e.index_name || '')}</div></td>
        <td class="num ${cls(e.ccy_ytd_vs_usd)}">${e.fx ? pct(e.ccy_ytd_vs_usd, 1, true) : '掛鈎/本幣'}</td>
      </tr>`;
    }).join('');
    $('global-body').querySelectorAll('tr[data-code]').forEach(tr => tr.addEventListener('click', () => {
      const c = $(`econ-${tr.dataset.code}`);
      if (c) { c.scrollIntoView({ behavior: 'smooth', block: 'start' }); c.classList.add('flash'); setTimeout(() => c.classList.remove('flash'), 1400); }
    }));

    // Charts
    const ec = (G.economies || []);
    makeChart('global-gdp-chart', {
      type: 'bar',
      data: { labels: ec.map(e => e.zh), datasets: [
        { label: years[1], data: ec.map(e => imfVal(e.code, 'gdp', 1)), backgroundColor: '#0F1E32' },
        { label: `${years[2]}F`, data: ec.map(e => imfVal(e.code, 'gdp', 2)), backgroundColor: '#C9A55C' },
      ] },
      options: { responsive: true, maintainAspectRatio: false, plugins: { legend: { labels: { font: baseFont } } },
        scales: { x: { ticks: { font: baseFont } }, y: { ticks: { font: baseFont, callback: v => `${v}%` } } } },
    });
    const sc = ec.map(e => ({ x: imfVal(e.code, 'cpi', 2), y: imfVal(e.code, 'gdp', 2), t: e.zh })).filter(p => isNum(p.x) && isNum(p.y));
    makeChart('global-scatter-chart', {
      type: 'scatter',
      data: { datasets: [{ label: `${years[2]}F`, data: sc, backgroundColor: '#9A7432', pointRadius: 6 }] },
      options: { responsive: true, maintainAspectRatio: false, plugins: { legend: { display: false },
        tooltip: { callbacks: { label: c => `${c.raw.t}：增長 ${c.raw.y}% · 通脹 ${c.raw.x}%` } } },
        scales: { x: { grace: '8%', title: { display: true, text: `CPI 通脹 ${years[2]}F (%)`, font: baseFont }, ticks: { font: baseFont } },
          y: { grace: '12%', title: { display: true, text: `實質 GDP 增長 ${years[2]}F (%)`, font: baseFont }, ticks: { font: baseFont } } } },
      plugins: [labelPlugin()],
    });

    // Country cards
    const list = arr => (arr && arr.length ? `<ul>${arr.map(x => `<li>${esc(x)}</li>`).join('')}</ul>` : '<p class="etf-sub">待更新</p>');
    $('econ-cards').innerHTML = ec.map(e => {
      const o = O[e.code] || {};
      const pol = o.policy || {};
      const src = (o.sources || []).map((u, i) => `<a href="${esc(u)}" target="_blank" rel="noopener">[${i + 1}]</a>`).join(' ');
      return `<article class="card econ-card" id="econ-${e.code}">
        <div class="econ-head">
          <div><h3>${e.flag || ''} ${esc(e.zh)}</h3>
            <div class="etf-sub">GDP ${years[1]} ${pct(imfVal(e.code, 'gdp', 1), 1)} → ${years[2]}F ${pct(imfVal(e.code, 'gdp', 2), 1)} · CPI ${years[2]}F ${pct(imfVal(e.code, 'cpi', 2), 1)}</div></div>
          ${o.signal ? `<span class="badge ${SIGNAL_CLASS[o.signal] || 'badge-gold'}">${esc(o.signal)}</span>` : ''}
        </div>
        <div class="econ-policy"><strong>${esc(pol.name || '政策利率')}：${esc(pol.rate || '--')}</strong>（${esc(pol.asof || '--')}）<div>${esc(pol.note || '')}</div></div>
        <div class="econ-cols">
          <div><h4 class="h-issue">目前面臨的問題</h4>${list(o.current)}</div>
          <div><h4 class="h-risk">未來 12 個月風險</h4>${list(o.risks)}</div>
          <div><h4 class="h-engine">未來增長引擎</h4>${list(o.engines)}</div>
        </div>
        ${o.alloc ? `<div class="econ-alloc"><strong>配置含義：</strong>${esc(o.alloc)}</div>` : ''}
        ${src ? `<div class="econ-src">資料來源：${src}</div>` : ''}
      </article>`;
    }).join('');
  }

  // =========================================================================
  // 啟動
  // =========================================================================
  window.addEventListener('eam:recomputed', ev => {
    S.eng = ev.detail;
    if (S.rendered.has('etf') && S.d) renderPlan();
  });
  window.addEventListener('eam:tab', ev => {
    const t = ev.detail.tab;
    if (t === 'etf') renderEtfTab();
    if (t === 'global') { renderGlobalTab(); S.rendered.add('global'); }
  });

  async function load() {
    try {
      const r = await fetch('data/etf_global_data.json', { cache: 'no-cache' });
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      S.d = await r.json();
      S.d.etf.etfs.forEach(e => { S.byT[e.t] = e; });
      if (!S.eng && window.EAM_STATE) {
        const st = window.EAM_STATE;
        S.eng = { weights: { ...st.weights }, capital: st.capital, currency: st.currency, monthlyCf: st.monthlyCf, risk: st.clientRiskRating, peg: 7.78 };
      }
      const active = document.querySelector('.nav-tab.active');
      if (active && active.dataset.tab === 'etf') renderEtfTab();
      if (active && active.dataset.tab === 'global') renderGlobalTab();
    } catch (err) {
      console.error('Failed to load etf_global_data.json', err);
      ['panel-etf', 'panel-global'].forEach(id => {
        const p = $(id);
        if (p) p.insertAdjacentHTML('afterbegin', `<div class="callout callout-amber"><h4>無法載入 ETF / 全球經濟數據</h4><p>${esc(err.message)}。請確認 GitHub Action 已執行 <code>scripts/update_etf_global.py</code>。</p></div>`);
      });
    }
  }
  document.addEventListener('DOMContentLoaded', load);
})();
