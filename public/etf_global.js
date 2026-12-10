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
        <td><select class="etf-swap" data-key="${r.sleeve}|${r.idx}">${opts}</select><div class="etf-sub">${esc(r.e.name || '')} ${etfFlags(r.e)} <a href="#" class="detail-link" data-detail="${esc(r.t)}">詳細資料 ›</a></div></td>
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
    $('ust-body').innerHTML = list.map(e => `<tr data-t="${esc(e.t)}" class="clickable">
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

  // =========================================================================
  // ETF 詳細資料（客戶說明頁）
  // =========================================================================
  let PROFILES = null;
  let profilesLoading = null;
  function loadProfiles() {
    if (PROFILES) return Promise.resolve(PROFILES);
    if (!profilesLoading) {
      profilesLoading = fetch('data/etf_profiles.json', { cache: 'no-cache' })
        .then(r => (r.ok ? r.json() : Promise.reject(new Error(`HTTP ${r.status}`))))
        .then(j => { PROFILES = j; return j; })
        .catch(err => { console.warn('etf_profiles.json', err); PROFILES = { profiles: {}, metadata: {} }; return PROFILES; });
    }
    return profilesLoading;
  }

  const SECTOR_ZH = {
    technology: '資訊科技', financial_services: '金融', healthcare: '醫療保健', consumer_cyclical: '非必需消費',
    consumer_defensive: '必需消費', communication_services: '通訊服務', industrials: '工業', energy: '能源',
    utilities: '公用事業', realestate: '房地產', basic_materials: '原材料',
  };
  const RATING_ZH = { us_government: '美國政府', aaa: 'AAA', aa: 'AA', a: 'A', bbb: 'BBB', bb: 'BB', b: 'B', below_b: 'B 以下', other: '其他/未評級' };
  const ALLOC_ZH = { stock: '股票', bond: '債券', cash: '現金', preferred: '優先股', convertible: '可換股/掛鈎票據', other: '其他' };
  const CC_UNDERLYING = { '標普500類': '標普500 成份股', '納指100類': '納指100 成份股', '港股類': '港股指數成份股', '美股類': '美國大型股', '其他': '相關指數/債券' };

  function strategyZh(e) {
    const sub = e.sub || '';
    switch (e.cat) {
      case 'broad':
        return '指數型被動投資：按指數規則（多為市值加權）持有成份股，目標貼近指數回報。費用低、持股分散，適合作為組合核心長線持倉。';
      case 'region':
        return `單一國家／地區股票（${sub}）：回報主要受當地經濟周期、企業盈利、政策及匯率變動影響。適合用作區域戰術配置，宜控制單一市場比重。`;
      case 'theme':
        if (sub === '虛擬資產') return '虛擬資產現貨 ETF：直接持有加密貨幣並由託管人保管，價格波動極大，24 小時交易市場與港股交易時段存在差異。屬複雜產品，只適合能承受極高風險的投資者。';
        if (sub === '板塊') return '單一行業板塊 ETF：持有指定行業的大型公司，用作行業輪動或增減特定板塊曝險。表現與行業景氣周期高度相關。';
        return `主題／行業 ETF（${sub}）：集中投資於相關產業鏈公司，增長潛力較高，但估值、集中度及波動風險亦較大。宜作衛星配置，比重一般不超過組合 5%–10%。`;
      case 'covered_call':
        return `指數備兌（Covered Call）策略：持有${CC_UNDERLYING[sub] || '相關資產'}，同時沽出認購期權收取期權金，以提供較高且穩定的派息。代價是升市時回報被封頂；跌市時期權金只能抵銷部分跌幅。派息率高不代表總回報高，部分派息可能來自資本。`;
      case 'dividend_income':
        if (sub === 'REITs') return '房地產投資信託：主要收入為租金，大部分可分派收入用作派息。對利率變化敏感，加息周期估值受壓。';
        if (sub === '優先股/信貸') return '高收益信貸／優先股／浮息貸款：票息較高，但信貸及違約風險較高，經濟放緩時價格可能明顯下跌。浮息貸款的票息隨短期利率上調。';
        if (sub === '投資級債' || sub === '債券') return '投資級債券：以票息收入為主，信貸質素較高。價格與利率反向變動，存續期越長，利率敏感度越高。';
        if (sub === '股息增長') return '股息增長策略：持有連續多年提高派息的公司，重視盈利質素及派息可持續性，而非單純追求高息率。';
        return '高股息策略：篩選股息率較高或派息穩定的公司，偏重金融、能源、公用、電訊等價值及防守板塊，提供較穩定的現金流，但科技成長股比重較低。';
      case 'commodity':
        if (e.fut) return '期貨型商品 ETF：透過期貨合約追蹤商品價格，需定期展期換月。期貨升水（contango）時會產生展期損耗，長期回報可明顯偏離現貨價格。屬複雜產品。';
        if (sub === '黃金' || sub === '貴金屬') return '實物貴金屬 ETF：基金持有實物金屬並存放於金庫，價格貼近現貨。用作對沖通脹、美元及地緣政治風險，本身不產生利息或股息。';
        return '商品相關 ETF：回報與商品價格掛鈎，波動較大。';
      case 'ust_cash':
        if (sub === '現金/T-Bill') return '短期美國國庫券／浮息票據：存續期極短、利率風險極低，收益基本跟隨聯儲局政策利率。適合作現金管理及流動性儲備。';
        if (sub === '貨幣市場') return '貨幣市場 ETF：投資短期存款及貨幣市場工具，波動極低，收益隨短期利率浮動。多為累積型（不派息，回報反映於價格）。';
        if (sub === '短債 1-3年') return '短年期美國國債（1–3 年）：利率風險低，收益高於現金但低於長債，適合保守收息。';
        if (sub === '中債 3-10年') return '中年期美國國債：平衡收益與利率風險，常用作股票組合的防守部分。';
        if (sub === '長債 10年+') return `長年期美國國債：存續期約 ${isNum(e.dur) ? e.dur.toFixed(0) : '15+'} 年，即利率每變動 1%，價格大約反向變動 ${isNum(e.dur) ? e.dur.toFixed(0) : '15+'}%。減息或經濟衰退時升值潛力大，但加息周期跌幅亦大。`;
        if (sub === '通脹掛鈎 TIPS') return '通脹掛鈎國債（TIPS）：本金隨美國 CPI 調整，可對沖通脹上升風險；實質利率上升時價格仍會下跌。';
        if (sub === '目標到期 iBonds') return `目標到期國債 ETF：只持有 ${e.mat || ''} 年到期的美國國債，基金於 ${e.mat || ''} 年 12 月清盤並派回現金。持有至到期的回報接近買入時的到期收益率，性質類似直接持有一隻國債，但更分散、入場門檻更低。`;
        return '美國國債 ETF。';
      default:
        return '';
    }
  }

  function risksZh(e) {
    const r = [];
    const add = s => r.push(s);
    if (['broad', 'region', 'theme', 'covered_call'].includes(e.cat) || ['股息股', '股息增長', '港股高息', '亞太高息', '港美高息', 'REITs'].includes(e.sub)) add('市場風險：股票價格可大幅波動，可能損失本金。');
    if (e.cat === 'region') add('國家／集中風險：單一市場的政治、政策及監管變化影響較大。');
    if (e.cat === 'theme') add('主題集中風險：持股集中於少數行業，估值偏高時回調幅度可能遠大於大盤。');
    if (e.cat === 'covered_call') { add('上行受限：升市時期權被行使，回報明顯落後於相關指數。'); add('派息可能來自資本：高派息或令資產淨值逐步下降。'); }
    if (e.cat === 'ust_cash' || ['投資級債', '債券', '優先股/信貸'].includes(e.sub)) add('利率風險：利率上升時債券價格下跌，存續期越長跌幅越大。');
    if (e.sub === '優先股/信貸') add('信貸／違約風險：經濟下行時違約率上升，價格及派息可能下調。');
    if (e.fut) add('期貨展期風險：展期成本可令回報偏離現貨價格，屬 SFC 複雜產品。');
    if (e.va) add('虛擬資產風險：價格波動極大，監管、託管及網絡安全風險高，屬複雜產品。');
    if (e.cat === 'commodity' && !e.fut) add('商品價格風險：不產生收益，價格受美元、實質利率及供求影響。');
    const ccy = e.ccy || (e.m === 'HK' ? 'HKD' : 'USD');
    if (e.m === 'US' || ['region', 'theme'].includes(e.cat) || /美股|納指|標普|美國/.test(e.zh)) add(`匯率風險：相關資產以非港元計價；以 ${ccy} 交易，客戶以其他貨幣計算回報時需考慮匯率變動。`);
    const adv = advUsd(e);
    if (isNum(adv) && adv < 1e6) add('流動性風險：日均成交額偏低，買賣差價可能較闊，大額交易宜用限價盤或透過莊家報價。');
    add('追蹤誤差：基金表現可能因費用、現金拖累及抽樣複製而偏離指數。');
    return r;
  }

  function suggestedPrr(e) {
    if (e.va || (e.cat === 'commodity' && e.fut)) return 'R5';
    if (e.cat === 'theme' || e.cat === 'region') return (e.vol1y || 0) > 30 ? 'R5' : 'R4';
    if (e.cat === 'covered_call' || e.cat === 'broad') return 'R4';
    if (e.cat === 'commodity') return 'R4';
    if (e.sub === '優先股/信貸' || e.sub === 'REITs' || /股息|高息/.test(e.sub)) return e.sub === '優先股/信貸' ? 'R3' : 'R4';
    if (e.cat === 'ust_cash') {
      if (['現金/T-Bill', '貨幣市場'].includes(e.sub)) return 'R1';
      if (['短債 1-3年', '目標到期 iBonds'].includes(e.sub)) return 'R2';
      return 'R3';
    }
    return 'R2';
  }

  function taxCompliance(e) {
    const out = [];
    if (e.m === 'US') {
      out.push('美國上市及註冊基金：非美國人士身故時，所持美國資產超過 US$60,000 部分或須繳交美國遺產稅（最高 40%）。');
      out.push('股息預扣稅：一般為 30%（香港居民無稅務協定優惠）；國債利息部分可按「利息相關股息」豁免，視乎基金申報。');
      out.push('需填寫 W-8BEN 表格；非證監會認可基金，一般只適合專業投資者或經適當性評估後透過私人銀行／券商購買。');
    } else {
      out.push('香港上市，一般為證監會認可基金，可向零售投資者銷售（仍須進行適當性評估）。');
      out.push('香港買賣 ETF 豁免印花稅；香港本地不徵收股息及資本增值稅，但基金層面或已被投資市場預扣稅項（如美股股息 30%）。');
      out.push('留意交易櫃台（港元／美元／人民幣）及莊家提供的流通量。');
    }
    if (e.cat === 'covered_call' || e.sub === 'REITs') out.push('派息政策：基金可酌情從資本中派息，須向客戶披露此舉可能令每單位資產淨值即時減少。');
    if (e.fut || e.va) out.push('屬證監會定義的「複雜產品」，銷售時須額外解釋產品特性及風險，並確保客戶具備相關知識。');
    return out;
  }

  function fmtAum(v, ccy) {
    if (!isNum(v)) return '--';
    const sym = ccy === 'HKD' ? 'HK$' : ccy === 'USD' ? 'US$' : `${ccy || ''} `;
    const usd = ccy === 'HKD' ? v / peg() : v;
    const s = v >= 1e9 ? `${sym}${(v / 1e9).toFixed(2)}B` : `${sym}${(v / 1e6).toFixed(1)}M`;
    return ccy === 'HKD' ? `${s}（≈US$${usd >= 1e9 ? (usd / 1e9).toFixed(2) + 'B' : (usd / 1e6).toFixed(0) + 'M'}）` : s;
  }

  function bars(list, labelMap, color) {
    if (!list || !list.length) return '<p class="etf-sub">數據源未提供</p>';
    const max = Math.max(...list.map(x => x.w || 0), 1);
    return `<div class="hbar-list">${list.map(x => `<div class="hbar-row"><span class="hbar-label">${esc((labelMap && labelMap[x.k]) || x.k)}</span>
      <span class="hbar-track"><span class="hbar-fill" style="width:${(x.w / max) * 100}%;background:${color}"></span></span><span class="hbar-val">${x.w.toFixed(1)}%</span></div>`).join('')}</div>`;
  }

  function infoRow(k, v) { return `<tr><th>${k}</th><td>${v}</td></tr>`; }

  async function showDetail(t) {
    const e = S.byT[t];
    if (!e) return;
    const modal = $('etf-modal');
    modal.hidden = false;
    document.body.classList.add('modal-open');
    $('etf-modal-title').textContent = `${tkr(e.t)} · ${e.zh}`;
    $('etf-modal-sub').innerHTML = `${esc(e.name || '')} · ${e.m === 'HK' ? '香港交易所' : '美國交易所'} · ${esc(S.d.etf.categories[e.cat] || '')}／${esc(e.sub)} ${etfFlags(e)}`;
    $('etf-modal-body').innerHTML = '<p class="etf-sub">載入基金資料中…</p>';
    const P = await loadProfiles();
    const p = (P.profiles || {})[t] || {};
    const ccy = p.ccy || e.ccy;
    const now = new Date();
    const incep = p.inception || p.first_trade || e.inception;
    const incepD = incep ? new Date(incep) : null;
    const yrs = incepD ? (now - incepD) / (365.25 * 864e5) : p.years_listed;
    const under10 = !(yrs >= 9.95);
    const histNote = p.hist_start && incep && p.hist_start > incep.slice(0, 7) ? `（價格數據由 ${p.hist_start} 起）` : '';
    const longLabel = under10 ? `成立至今年化${histNote}` : '10 年年化總回報';
    const longVal = under10 ? p.ann_si : p.ann_10y;
    const prem = isNum(p.nav) && isNum(e.price) && p.nav > 0 ? (e.price / p.nav - 1) * 100 : null;
    const er = isNum(p.net_er) ? p.net_er : p.er;

    const kpis = [
      kpi('資產規模 (AUM)', fmtAum(p.aum, ccy), isNum(p.aum) ? esc(p.family || '') : '數據源未提供，請參閱發行商月報'),
      kpi('總開支比率', isNum(er) ? `${er.toFixed(2)}%` : '--', !isNum(er) ? '數據源未提供，請參閱產品資料概要 (KFS)' : isNum(p.turnover) ? `組合周轉率 ${p.turnover.toFixed(0)}%` : '每年，已反映於資產淨值'),
      kpi('成立日期', incep || '--', isNum(yrs) ? `已成立 ${yrs.toFixed(1)} 年` : ''),
      kpi(longLabel, `<span class="${cls(longVal)}">${pct(longVal, 2, true)}</span>`, under10 ? `成立未滿 10 年 · 成立於 ${incep || '--'}` : `成立至今年化 ${pct(p.ann_si, 2, true)}`),
      kpi('TTM 派息率', pct(e.yld, 2), `${esc(e.freq || '')}${isNum(p.yld_official) ? ` · 數據源年息 ${p.yld_official.toFixed(2)}%` : ''}`),
      kpi('建議產品風險評級', suggestedPrr(e), '參考用，以分銷商／私銀評級為準'),
    ].join('');

    // 回報表
    const off = p.trailing_official || {};
    const retRows = [
      ['年初至今', e.ytd_tr ?? e.ytd, off.ytd],
      ['1 年', e.r1y, off.oneYear],
      ['3 年年化', p.ann_3y ?? e.r3y, off.threeYear],
      ['5 年年化', p.ann_5y ?? e.r5y, off.fiveYear],
      ['10 年年化', p.ann_10y, off.tenYear],
      [`成立至今年化${histNote}`, p.ann_si, null],
      ['成立至今累計', p.cum_si, null],
    ].map(([k, a, b]) => `<tr><th>${k}</th><td class="num ${cls(a)}">${pct(a, 2, true)}</td><td class="num ${cls(b)}">${pct(b, 2, true)}</td></tr>`).join('');

    // 風險
    const ro = (p.risk_official || []).filter(x => x.sd || x.sharpe || x.alpha || x.beta).map(x => `<tr><th>${esc(x.p)}</th><td class="num">${isNum(x.sd) ? x.sd.toFixed(2) + '%' : '--'}</td><td class="num">${x.sharpe ?? '--'}</td><td class="num">${x.alpha ?? '--'}</td><td class="num">${x.beta ?? '--'}</td></tr>`).join('');
    const winLbl = isNum(p.win_years) ? (p.win_years >= 9.9 ? '近 10 年' : `成立至今（${p.win_years} 年）`) : '';

    const holds = p.holdings && p.holdings.length
      ? `<table class="mini-table"><thead><tr><th>#</th><th>持倉</th><th class="num">比重</th></tr></thead><tbody>${p.holdings.map((h, i) => `<tr><td>${i + 1}</td><td>${esc(h.n || h.s)} <span class="etf-sub">${esc(h.s || '')}</span></td><td class="num">${isNum(h.w) ? h.w.toFixed(2) + '%' : '--'}</td></tr>`).join('')}</tbody></table>
         <div class="etf-sub">十大持倉合計 ${p.holdings.reduce((a, h) => a + (h.w || 0), 0).toFixed(1)}%</div>`
      : '<p class="etf-sub">數據源未提供持倉明細，請參閱發行商最新月報。</p>';
    const allocList = p.alloc ? Object.entries(p.alloc).map(([k, w]) => ({ k, w })).sort((a, b) => b.w - a.w) : null;
    const es = p.equity_stats || {};

    const links = [];
    links.push(`<a href="https://finance.yahoo.com/quote/${encodeURIComponent(e.t)}/profile" target="_blank" rel="noopener">Yahoo Finance 基金資料</a>`);
    if (e.m === 'HK') links.push(`<a href="https://www.hkex.com.hk/Market-Data/Securities-Prices/Exchange-Traded-Products/Exchange-Traded-Products-Quote?sym=${encodeURIComponent(tkr(e.t))}&sc_lang=zh-HK" target="_blank" rel="noopener">港交所產品頁</a>`);
    else links.push(`<a href="https://www.etf.com/${encodeURIComponent(e.t)}" target="_blank" rel="noopener">ETF.com</a>`);
    links.push(`<a href="https://www.google.com/search?q=${encodeURIComponent((e.name || e.t) + ' factsheet KFS')}" target="_blank" rel="noopener">搜尋發行商產品資料概要 / Factsheet</a>`);

    $('etf-modal-body').innerHTML = `
      <div class="kpi-grid">${kpis}</div>
      <div class="detail-grid">
        <section class="detail-sec">
          <h4>基本資料</h4>
          <table class="info-table">
            ${infoRow('基金公司／發行商', esc(p.family || '--'))}
            ${infoRow('上市地／交易所', `${e.m === 'HK' ? '香港' : '美國'}${p.exchange ? `（${esc(p.exchange)}）` : ''}`)}
            ${infoRow('交易貨幣', esc(ccy || '--'))}
            ${infoRow('基金類別（數據源）', esc(p.category || '--'))}
            ${infoRow('本平台分類', `${esc(S.d.etf.categories[e.cat] || '')}／${esc(e.sub)} → ${esc(sleeveZh(e.sleeve))}`)}
            ${infoRow('現價／資產淨值', `${isNum(e.price) ? e.price : '--'} / ${isNum(p.nav) ? p.nav : '--'}${isNum(prem) ? ` <span class="etf-sub">（${prem >= 0 ? '溢價' : '折讓'} ${Math.abs(prem).toFixed(2)}%，NAV 與收市價日期或不同，僅供參考）</span>` : ''}`)}
            ${infoRow('20 日平均成交額', fmtAdv(e))}
            ${infoRow('52 週區間', `${e.lo52 ?? '--'} – ${e.hi52 ?? '--'}（距高位 ${pct(e.from_hi, 1)}）`)}
            ${infoRow('3 年 Beta', p.beta3y ?? '--')}
            ${isNum(e.dur) ? infoRow('約存續期', `${e.dur} 年`) : ''}${e.mat ? infoRow('到期年份', `${e.mat} 年 12 月`) : ''}
          </table>
        </section>
        <section class="detail-sec">
          <h4>投資策略</h4>
          <p>${esc(strategyZh(e))}</p>
          ${p.summary ? `<details><summary>基金官方投資目標（英文）</summary><p class="etf-sub" style="font-size:.76rem">${esc(p.summary)}</p></details>` : ''}
          <h4 style="margin-top:14px">主要風險</h4>
          <ul class="detail-list">${risksZh({ ...e, ccy }).map(x => `<li>${esc(x)}</li>`).join('')}</ul>
        </section>
        <section class="detail-sec">
          <h4>回報表現</h4>
          <table class="mini-table"><thead><tr><th>期間</th><th class="num">本平台計算</th><th class="num">數據源公佈</th></tr></thead><tbody>${retRows}</tbody></table>
          <div class="etf-sub">總回報已計入派息再投資；${under10 ? `<strong>成立未滿 10 年，以成立至今（${incep || '--'}）年化代替 10 年年化。</strong>` : ''}</div>
          <h4 style="margin-top:14px">曆年回報</h4>
          <div class="chart-box" style="height:200px"><canvas id="etf-cal-chart"></canvas></div>
        </section>
        <section class="detail-sec">
          <h4>風險指標</h4>
          <table class="info-table">
            ${infoRow(`年化波幅（${winLbl}，月度）`, pct(p.vol_win, 2))}
            ${infoRow(`最大回撤（${winLbl}）`, `<span class="neg">${pct(p.mdd_win, 2)}</span>${p.mdd_date ? `（谷底 ${p.mdd_date}）` : ''}`)}
            ${infoRow('夏普比率（無風險利率假設 0%）', p.sharpe_win ?? '--')}
            ${infoRow('最佳／最差單月', `<span class="pos">${pct(p.best_month, 2, true)}</span> / <span class="neg">${pct(p.worst_month, 2)}</span>`)}
            ${infoRow('正回報月份比例', isNum(p.pos_months) ? `${p.pos_months}%` : '--')}
            ${infoRow('1 年波幅／1 年最大回撤（日線）', `${pct(e.vol1y, 1)} / ${pct(e.mdd1y, 1)}`)}
          </table>
          ${ro ? `<table class="mini-table" style="margin-top:8px"><thead><tr><th>數據源風險統計</th><th class="num">標準差</th><th class="num">夏普</th><th class="num">Alpha</th><th class="num">Beta</th></tr></thead><tbody>${ro}</tbody></table>` : ''}
        </section>
        <section class="detail-sec">
          <h4>派息紀錄</h4>
          <table class="info-table">
            ${infoRow('過去 12 個月派息率', `${pct(e.yld, 2)}${e.yld_note ? ` <span class="etf-sub">（${esc(e.yld_note)}）</span>` : ''}`)}
            ${infoRow('派息頻率', esc(e.freq || '--'))}
            ${infoRow('最近一次派息', e.last_div ? `${e.last_div.date}：${e.last_div.amt} ${esc(ccy || '')}` : '--')}
          </table>
          <div class="chart-box" style="height:170px;margin-top:8px"><canvas id="etf-div-chart"></canvas></div>
        </section>
        <section class="detail-sec">
          <h4>持倉與分佈</h4>
          ${holds}
          <div class="detail-two">
            <div><h5>行業分佈</h5>${bars(p.sectors, SECTOR_ZH, '#0F1E32')}</div>
            <div><h5>資產分佈</h5>${bars(allocList, ALLOC_ZH, '#9A7432')}
              ${p.bond_ratings ? `<h5 style="margin-top:10px">債券信貸評級</h5>${bars(p.bond_ratings, RATING_ZH, '#64748B')}` : ''}
              ${es.pe ? `<h5 style="margin-top:10px">估值（持股加權）</h5><div class="etf-sub">市盈率 ${es.pe} 倍 · 市賬率 ${es.pb ?? '--'} 倍 · 市銷率 ${es.ps ?? '--'} 倍</div>` : ''}
            </div>
          </div>
        </section>
        <section class="detail-sec detail-wide">
          <h4>稅務、合規與銷售須知</h4>
          <ul class="detail-list">${taxCompliance(e).map(x => `<li>${esc(x)}</li>`).join('')}</ul>
          <div class="etf-sub" style="margin-top:8px">資料來源：${links.join(' · ')}。基金數據更新：${esc((P.metadata || {}).updated_hkt || '--')}。
          本頁資料僅供參考，不構成要約或投資建議；買賣前請參閱基金銷售文件及產品資料概要（KFS）。</div>
        </section>
      </div>`;

    // 曆年回報圖
    const cal = (p.calendar || []).slice(-10);
    if (cal.length) {
      makeChart('etf-cal-chart', {
        type: 'bar',
        data: { labels: cal.map(c => (c.ytd ? `${c.y} YTD` : String(c.y))), datasets: [{ data: cal.map(c => c.r), backgroundColor: cal.map(c => (c.r >= 0 ? '#0F766E' : '#B42318')) }] },
        options: { responsive: true, maintainAspectRatio: false, plugins: { legend: { display: false }, tooltip: { callbacks: { label: c => `${c.parsed.y.toFixed(2)}%` } } },
          scales: { x: { ticks: { font: baseFont } }, y: { ticks: { font: baseFont, callback: v => `${v}%` } } } },
      });
    } else { $('etf-cal-chart').parentElement.innerHTML = '<p class="etf-sub">上市未滿一個完整年度。</p>'; }
    const dv = p.div_years || [];
    if (dv.length) {
      makeChart('etf-div-chart', {
        type: 'bar',
        data: { labels: dv.map(d => String(d.y)), datasets: [{ label: `每單位派息（${ccy || ''}）`, data: dv.map(d => d.amt), backgroundColor: '#C9A55C' }] },
        options: { responsive: true, maintainAspectRatio: false, plugins: { legend: { labels: { font: baseFont, boxWidth: 10 } },
          tooltip: { callbacks: { afterLabel: c => `派息 ${dv[c.dataIndex].n} 次` } } }, scales: { x: { ticks: { font: baseFont } }, y: { ticks: { font: baseFont } } } },
      });
    } else { $('etf-div-chart').parentElement.innerHTML = '<p class="etf-sub">此 ETF 不派息（累積型或不分派）。</p>'; }
  }

  function closeDetail() {
    $('etf-modal').hidden = true;
    document.body.classList.remove('modal-open');
    destroyChart('etf-cal-chart'); destroyChart('etf-div-chart');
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
    $('etf-modal').querySelectorAll('[data-close]').forEach(el => el.addEventListener('click', closeDetail));
    document.addEventListener('keydown', ev => { if (ev.key === 'Escape' && !$('etf-modal').hidden) closeDetail(); });
    $('etf-modal-print').addEventListener('click', () => { document.body.classList.add('print-etf'); window.print(); setTimeout(() => document.body.classList.remove('print-etf'), 500); });
    $('etf-plan-body').addEventListener('click', ev => { const a = ev.target.closest('[data-detail]'); if (a) { ev.preventDefault(); showDetail(a.dataset.detail); } });
    $('ust-body').addEventListener('click', ev => { const tr = ev.target.closest('tr[data-t]'); if (tr) showDetail(tr.dataset.t); });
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
