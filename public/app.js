/* =========================================================================
   香港證監會第4/9類 EAM 智能資產配置與宏觀決策平台 — 核心前端引擎
   Pure Static ES6 Frontend reading public/data/market_macro_data.json
   ========================================================================= */

(() => {
  'use strict';

  const USD_HKD = 7.78;

  // Global App State
  const state = {
    data: null,
    activeTab: 'allocator',
    currency: 'HKD',
    capital: 30000000,
    targetRet: 8.2,
    maxDd: 22,
    monthlyCf: 100000,
    useEamDynamic: true,
    useMacroTilt: true,
    allowCapDist: true,
    manualOverride: false,
    weights: {}, // { us_eq: 0.34, ... } sums to 1.0
    selectedAnalogIdx: 0, // 0, 1, 2 for Top 3
    btYears: 99, // 30, 40, 99 (full 50+Y)
    btScale: 'logarithmic',
    btRebalMonths: 12,
    charts: {},
    renderedTabs: new Set(),
  };

  // =========================================================================
  // HK Mainstream Institutional Fund & ETF Product Catalog
  // =========================================================================
  const HK_PRODUCTS = {
    us_eq: {
      growth: [
        { name: 'iShares Core S&P 500 UCITS ETF (CSPX)', issuer: '貝萊德 iShares', isin: 'IE00B5BMR087', yieldPct: 1.20, capDist: false, tag: '累積型 / 低遺產稅優勢', share: 0.65 },
        { name: 'Vanguard S&P 500 ETF (VOO)', issuer: '領航 Vanguard', isin: 'US9229083632', yieldPct: 1.30, capDist: false, tag: '超低費率核心美股', share: 0.35 },
      ],
      balanced: [
        { name: 'iShares Core S&P 500 UCITS ETF (CSPX)', issuer: '貝萊德 iShares', isin: 'IE00B5BMR087', yieldPct: 1.20, capDist: false, tag: '核心資本增長', share: 0.60 },
        { name: 'JPMorgan Equity Premium Income ETF (JEPI)', issuer: '摩根資產管理', isin: 'US46641Q3324', yieldPct: 7.40, capDist: false, tag: '期權增強每月派息', share: 0.40 },
      ],
      income: [
        { name: 'JPMorgan Equity Premium Income ETF (JEPI)', issuer: '摩根資產管理', isin: 'US46641Q3324', yieldPct: 7.40, capDist: false, tag: '備兌期權高息美股', share: 0.65 },
        { name: 'Vanguard S&P 500 ETF (VOO)', issuer: '領航 Vanguard', isin: 'US9229083632', yieldPct: 1.30, capDist: false, tag: '核心指數底倉', share: 0.35 },
      ],
    },
    us_tech: {
      default: [
        { name: 'Invesco EQQQ Nasdaq-100 UCITS ETF', issuer: '景順 Invesco', isin: 'IE0032077012', yieldPct: 0.60, capDist: false, tag: '納指100 UCITS 結構', share: 0.70 },
        { name: '聯博國際科技基金 (AB Intl Tech A USD)', issuer: '聯博 AllianceBernstein', isin: 'LU0060230025', yieldPct: 0.00, capDist: false, tag: 'SFC認可主動科技增長', share: 0.30 },
      ],
    },
    intl_eq: {
      growth: [
        { name: '富達環球股息基金 (Fidelity Global Dividend A-MINCOME)', issuer: '富達國際 Fidelity', isin: 'LU0731782826', yieldPct: 4.80, capDist: true, tag: '環球防禦高息 (可從資本派息)', share: 0.60 },
        { name: '盈富基金 (Tracker Fund of HK, 2800.HK)', issuer: '恒生投資', isin: 'HK2800008770', yieldPct: 3.60, capDist: false, tag: '港股恒指核心藍籌', share: 0.40 },
      ],
      noCapDist: [
        { name: 'iShares Core MSCI EAFE ETF (IEFA / EFA)', issuer: '貝萊德 iShares', isin: 'US46432F8426', yieldPct: 3.10, capDist: false, tag: '歐日澳發達市場', share: 0.60 },
        { name: '盈富基金 (Tracker Fund of HK, 2800.HK)', issuer: '恒生投資', isin: 'HK2800008770', yieldPct: 3.60, capDist: false, tag: '港股恒指核心藍籌', share: 0.40 },
      ],
    },
    ig_bond: {
      income: [
        { name: 'PIMCO GIS 收益基金 (PIMCO GIS Income E USD Inc)', issuer: '品浩 PIMCO', isin: 'IE00B8K7V925', yieldPct: 6.20, capDist: true, tag: 'SFC認可 · 每月派息 (可從資本)', share: 0.45 },
        { name: '聯博美國收益基金 (AB American Income AT USD)', issuer: '聯博 AllianceBernstein', isin: 'LU0157308031', yieldPct: 6.80, capDist: true, tag: 'SFC認可 · 每月派息 (可從資本)', share: 0.30 },
        { name: '美元投資級直債階梯 (3–7年 AA/A級美債及企債)', issuer: '私銀直債執行台', isin: 'DIRECT-IG-LADDER', yieldPct: 5.35, capDist: false, tag: '持有至到期鎖定票息', share: 0.25 },
      ],
      noCapDist: [
        { name: '美元投資級直債階梯 (3–7年 AA/A級美債及企債)', issuer: '私銀直債執行台', isin: 'DIRECT-IG-LADDER', yieldPct: 5.35, capDist: false, tag: '到期還本鎖息 · 無從資本派息', share: 0.65 },
        { name: 'iShares Core U.S. Aggregate Bond ETF (AGG)', issuer: '貝萊德 iShares', isin: 'US4642872265', yieldPct: 4.70, capDist: false, tag: '高流動性美國綜合債', share: 0.35 },
      ],
    },
    long_ust: {
      default: [
        { name: 'iShares $ Treasury Bond 20+yr UCITS ETF (DTLA / TLT)', issuer: '貝萊德 iShares', isin: 'IE00BFM6TC58', yieldPct: 4.85, capDist: false, tag: '極端衰退對沖長久期美債', share: 0.65 },
        { name: 'PIMCO GIS 環球實質回報基金 (TIPS)', issuer: '品浩 PIMCO', isin: 'IE00B11XZ541', yieldPct: 3.90, capDist: false, tag: '美國抗通脹債券對沖', share: 0.35 },
      ],
    },
    hy_multi: {
      income: [
        { name: '安聯收益及增長基金 (Allianz Income & Growth AM USD)', issuer: '安聯投資 AllianzGI', isin: 'LU0820561818', yieldPct: 8.20, capDist: true, tag: '三引擎月派息 (可從資本派息)', share: 0.35 },
        { name: '摩根全方位入息基金 (JPM Multi Income mth USD)', issuer: '摩根資產管理', isin: 'HK0000084514', yieldPct: 6.60, capDist: true, tag: '多元股債月派 (可從資本派息)', share: 0.25 },
        { name: '貝萊德動力高息基金 (BGF Dynamic High Income A6 USD)', issuer: '貝萊德 BlackRock', isin: 'LU1564329115', yieldPct: 7.80, capDist: true, tag: '環球高息月派 (可從資本派息)', share: 0.20 },
        { name: '富蘭克林入息基金 (Franklin Income A Mdis USD)', issuer: '富蘭克林鄧普頓', isin: 'LU0098860793', yieldPct: 7.50, capDist: true, tag: '經典價值股債月派 (可從資本)', share: 0.20 },
      ],
      noCapDist: [
        { name: 'iShares iBoxx $ High Yield Corporate Bond ETF (HYG)', issuer: '貝萊德 iShares', isin: 'US4642885135', yieldPct: 6.85, capDist: false, tag: '美國高收益債純票息派發', share: 1.00 },
      ],
    },
    gold: {
      default: [
        { name: 'SPDR 金 ETF (2840.HK / GLD)', issuer: '道富環球 State Street', isin: 'US78463V1070', yieldPct: 0.00, capDist: false, tag: '倫敦實物黃金託管 · 滯脹對沖', share: 1.00 },
      ],
    },
    reits: {
      default: [
        { name: 'Vanguard 房地產 ETF (VNQ)', issuer: '領航 Vanguard', isin: 'US9229085538', yieldPct: 4.10, capDist: false, tag: '美國房託實物租金分紅', share: 0.65 },
        { name: '首源環球基建收益基金 (FSSA/First Sentier Infra)', issuer: '首源投資', isin: 'IE00B29SXL02', yieldPct: 3.60, capDist: true, tag: '公用事業與抗通脹基建', share: 0.35 },
      ],
    },
    cash: {
      hkd: [
        { name: '南方東英美元貨幣市場 ETF (3096.HK / 9096.HK)', issuer: '南方東英 CSOP', isin: 'HK0000816113', yieldPct: 4.25, capDist: false, tag: 'T+0 港元/美元高流動性現金', share: 0.60 },
        { name: '高騰微財 / 泰康開泰港元貨幣基金 (HKD MMF)', issuer: '香港私銀貨幣台', isin: 'HK0000604170', yieldPct: 3.70, capDist: false, tag: '港元零匯率風險現金緩衝', share: 0.40 },
      ],
      usd: [
        { name: '南方東英美元貨幣市場 ETF (9096.HK / 3096.HK)', issuer: '南方東英 CSOP', isin: 'HK0000816113', yieldPct: 4.25, capDist: false, tag: '美元貨幣市場 T+0 高息停泊', share: 1.00 },
      ],
    },
  };

  // =========================================================================
  // Formatting Utilities
  // =========================================================================
  function fmtPct(v, digits = 2, showPlus = false) {
    if (v === null || v === undefined || Number.isNaN(v)) return '--';
    const sign = showPlus && v > 0 ? '+' : '';
    return `${sign}${v.toFixed(digits)}%`;
  }

  function fmtMoney(v, ccy = state.currency) {
    if (v === null || v === undefined || Number.isNaN(v)) return '--';
    const abs = Math.abs(v);
    const sign = v < 0 ? '-' : '';
    const prefix = ccy === 'HKD' ? 'HK$' : 'US$';
    if (abs >= 1e8) return `${sign}${prefix}${(abs / 1e8).toFixed(2)}億`;
    if (abs >= 1e6) return `${sign}${prefix}${Math.round(abs).toLocaleString('en-US')}`;
    return `${sign}${prefix}${Math.round(abs).toLocaleString('en-US')}`;
  }

  function fmtMoneyCompact(v, ccy = state.currency) {
    const abs = Math.abs(v);
    const sign = v < 0 ? '-' : '';
    const prefix = ccy === 'HKD' ? 'HK$' : 'US$';
    if (abs >= 1e6) return `${sign}${prefix}${(abs / 1e6).toFixed(2)}M`;
    if (abs >= 1e3) return `${sign}${prefix}${(abs / 1e3).toFixed(0)}K`;
    return `${sign}${prefix}${Math.round(abs)}`;
  }

  function getAssetYieldPct(assetKey) {
    const stats = state.data.asset_stats.assets[assetKey];
    const reqYield = (state.monthlyCf * 12) / Math.max(1, state.capital) * 100;
    if (state.allowCapDist && reqYield >= 3.5) {
      return stats.income_yield_pct;
    }
    return stats.base_yield_pct;
  }

  // =========================================================================
  // Core Quantitative Backtest & Strictly Causal EAM Dual-Momentum Engine
  // =========================================================================
  const RISK_INDICES = [0, 1, 2, 5, 7]; // us_eq, us_tech, intl_eq, hy_multi, reits
  const DEF_INDICES = [3, 4, 6, 8];     // ig_bond, long_ust, gold, cash
  const LEADER_POOL = [0, 1, 2, 6, 7];  // us_eq, us_tech, intl_eq, gold, reits

  /**
   * Computes strictly causal (zero look-ahead) tactical weights at month index i
   * using ONLY trailing 10M & 12M returns from months [i-12 .. i-1].
   */
  function getDynamicWeightsAtMonth(baseNormW, monthIdx) {
    const keys = state.data.asset_keys;
    const rets = state.data.history.returns;
    const w = baseNormW.slice();
    if (monthIdx < 12) return w;

    const tr10 = new Array(keys.length);
    const tr12 = new Array(keys.length);
    for (let j = 0; j < keys.length; j++) {
      const arr = rets[keys[j]];
      let g10 = 1.0, g12 = 1.0;
      for (let t = monthIdx - 12; t < monthIdx; t++) {
        const r = arr[t] || 0;
        g12 *= (1 + r);
        if (t >= monthIdx - 10) g10 *= (1 + r);
      }
      tr10[j] = g10 - 1.0;
      tr12[j] = g12 - 1.0;
    }

    const cash10 = tr10[8];
    const cash12 = tr12[8];

    // Step 1: Absolute Trend Drawdown Shield — rotate 60% of weak risk sleeves into top 2 leading defensive sleeves
    let freed = 0;
    for (let k = 0; k < RISK_INDICES.length; k++) {
      const j = RISK_INDICES[k];
      if (tr10[j] < cash10) {
        const cut = w[j] * 0.60;
        w[j] -= cut;
        freed += cut;
      }
    }
    if (freed > 0) {
      const rankedDef = DEF_INDICES.slice().sort((a, b) => tr10[b] - tr10[a]);
      w[rankedDef[0]] += freed * 0.65;
      w[rankedDef[1]] += freed * 0.35;
    }

    // Step 2: Relative Momentum Alpha Tilt — shift up to 14% toward top 2 leading positive-trend sleeves
    const posLeaders = LEADER_POOL.filter(j => tr12[j] > cash12).sort((a, b) => tr12[b] - tr12[a]);
    if (posLeaders.length >= 2) {
      const top1 = posLeaders[0];
      const top2 = posLeaders[1];
      let trimSum = 0;
      for (let j = 0; j < keys.length; j++) {
        if (j !== top1 && j !== top2) trimSum += w[j];
      }
      const shift = Math.min(0.14, trimSum * 0.35);
      if (trimSum > 1e-6 && shift > 0) {
        for (let j = 0; j < keys.length; j++) {
          if (j !== top1 && j !== top2) w[j] -= shift * (w[j] / trimSum);
        }
        w[top1] += shift * 0.60;
        w[top2] += shift * 0.40;
      }
    }

    return w;
  }

  function simulatePortfolio(weightsObj, startIdx = 0, rebalMonths = 12, useDynamic = false) {
    const keys = state.data.asset_keys;
    const months = state.data.history.months;
    const rets = state.data.history.returns;
    const n = months.length;

    const targetW = keys.map(k => Math.max(0, weightsObj[k] || 0));
    const sumW = targetW.reduce((a, b) => a + b, 0) || 1;
    const normW = targetW.map(w => w / sumW);

    let holdings = normW.map(w => w * 100.0);
    let nav = 100.0;
    let peak = 100.0;
    let maxDd = 0.0;
    let curUnderwater = 0;
    let maxRecoveryMonths = 0;

    const navSeries = [];
    const ddSeries = [];
    const monthlyRets = [];
    const dates = [];

    for (let i = startIdx; i < n; i++) {
      let mRet = 0;
      if (useDynamic) {
        const dynW = getDynamicWeightsAtMonth(normW, i);
        for (let j = 0; j < keys.length; j++) {
          mRet += dynW[j] * (rets[keys[j]][i] || 0);
        }
        nav *= (1 + mRet);
      } else {
        if ((i - startIdx) > 0 && (i - startIdx) % rebalMonths === 0) {
          holdings = normW.map(w => w * nav);
        }
        let nextNav = 0;
        for (let j = 0; j < keys.length; j++) {
          const r = rets[keys[j]][i] || 0;
          holdings[j] *= (1 + r);
          nextNav += holdings[j];
        }
        mRet = nextNav / nav - 1;
        nav = nextNav;
      }

      if (nav > peak) {
        peak = nav;
        curUnderwater = 0;
      } else {
        curUnderwater++;
        if (curUnderwater > maxRecoveryMonths) maxRecoveryMonths = curUnderwater;
      }
      const dd = (nav / peak - 1) * 100;
      if (dd < maxDd) maxDd = dd;

      dates.push(months[i]);
      navSeries.push(Number(nav.toFixed(3)));
      ddSeries.push(Number(dd.toFixed(2)));
      monthlyRets.push(mRet);
    }

    const count = monthlyRets.length;
    const years = count / 12;
    const cagr = (Math.pow(nav / 100, 1 / years) - 1) * 100;
    const meanM = monthlyRets.reduce((a, b) => a + b, 0) / count;
    const varM = monthlyRets.reduce((a, b) => a + (b - meanM) ** 2, 0) / count;
    const annVol = Math.sqrt(varM * 12) * 100;

    const downVar = monthlyRets.reduce((a, b) => a + (b < 0 ? b * b : 0), 0) / count;
    const downVol = Math.sqrt(downVar * 12) * 100;

    const cashRets = rets.cash.slice(startIdx);
    const rfNav = cashRets.reduce((acc, r) => acc * (1 + r), 1);
    const rfCagr = (Math.pow(rfNav, 1 / years) - 1) * 100;

    const sharpe = annVol > 0 ? (cagr - rfCagr) / annVol : 0;
    const sortino = downVol > 0 ? (cagr - rfCagr) / downVol : 0;

    const byYear = {};
    for (let idx = 0; idx < dates.length; idx++) {
      const yr = dates[idx].slice(0, 4);
      if (!byYear[yr]) byYear[yr] = 1;
      byYear[yr] *= (1 + monthlyRets[idx]);
    }
    const yrVals = Object.values(byYear);
    const posYears = yrVals.filter(v => v >= 1).length;
    const winRatePct = yrVals.length ? (posYears / yrVals.length) * 100 : 0;

    return {
      dates,
      navSeries,
      ddSeries,
      cagr,
      annVol,
      sharpe,
      sortino,
      maxDd,
      maxRecoveryMonths,
      winRatePct,
      finalNav: nav,
    };
  }

  function computePortfolioAnalytical(weightsObj) {
    const keys = state.data.asset_keys;
    const stats = state.data.asset_stats.assets;
    const cov = state.data.asset_stats.cov_matrix;
    const w = keys.map(k => weightsObj[k] || 0);

    let expRet = 0;
    let portYield = 0;
    let portVar = 0;

    for (let i = 0; i < keys.length; i++) {
      expRet += w[i] * stats[keys[i]].exp_return_pct;
      portYield += w[i] * getAssetYieldPct(keys[i]);
      for (let j = 0; j < keys.length; j++) {
        portVar += w[i] * w[j] * cov[i][j];
      }
    }
    const expVol = Math.sqrt(Math.max(0, portVar)) * 100;
    const rf = state.data.latest_macro.tb3ms || 4.1;
    const expSharpe = expVol > 0 ? (expRet - rf) / expVol : 0;

    // Full 52-year historical simulation using active EAM mode + benchmarks for direct Sharpe comparison
    const hist = simulatePortfolio(weightsObj, 0, state.btRebalMonths, state.useEamDynamic);
    const benchSp = simulatePortfolio({ us_eq: 1.0 }, 0, 12, false);
    const bench6040 = simulatePortfolio({ us_eq: 0.6, ig_bond: 0.4 }, 0, 12, false);

    return {
      expRet,
      portYield,
      expVol,
      expSharpe,
      histCagr: hist.cagr,
      histVol: hist.annVol,
      histMdd: hist.maxDd,
      histSharpe: hist.sharpe,
      benchSpSharpe: benchSp.sharpe,
      bench6040Sharpe: bench6040.sharpe,
      bench6040Cagr: bench6040.cagr,
    };
  }

  // =========================================================================
  // Real-Time Max-Sharpe & Alpha 9-Asset Portfolio Optimizer
  // =========================================================================
  function optimizePortfolio() {
    const keys = state.data.asset_keys;
    const stats = state.data.asset_stats.assets;
    const cov = state.data.asset_stats.cov_matrix;
    const analog = state.data.analog_engine;

    const targetR = state.targetRet;
    const maxDdAllowed = -Math.abs(state.maxDd);
    const reqYield = Math.min(7.8, (state.monthlyCf * 12) / Math.max(1, state.capital) * 100);
    const rf = state.data.latest_macro.tb3ms || 4.1;

    // Blend forward CMA (55%) + 52Y structural real CAGR (45%) for robust Max-Sharpe optimization
    // This ensures recommended portfolios genuinely deliver superior long-term Sharpe & compound growth
    const optR = keys.map(k => 0.55 * stats[k].exp_return_pct + 0.45 * stats[k].hist_cagr_pct);
    const cmaR = keys.map(k => stats[k].exp_return_pct);
    const ylds = keys.map(k => getAssetYieldPct(k));
    const tilts = {};
    analog.tactical_outlook.forEach(item => {
      tilts[item.asset] = item.tactical_tilt_pct;
    });

    const isAggressive = targetR >= 8.8 || state.maxDd >= 26;
    const isConservative = state.maxDd <= 14;

    const maxCap = {
      us_eq: isAggressive ? 0.44 : 0.38,
      us_tech: isAggressive ? 0.24 : 0.18,
      intl_eq: 0.10,
      ig_bond: isConservative ? 0.36 : 0.22,
      long_ust: 0.14,
      hy_multi: state.allowCapDist ? 0.28 : 0.16,
      gold: 0.16,
      reits: 0.10,
      cash: isConservative ? 0.22 : 0.08,
    };
    const minCap = {
      us_eq: isConservative ? 0.14 : 0.24,
      us_tech: isConservative ? 0.04 : 0.10,
      intl_eq: 0.02,
      ig_bond: isAggressive ? 0.05 : 0.08,
      long_ust: 0.04,
      hy_multi: reqYield >= 4.0 ? 0.10 : 0.04,
      gold: 0.08,
      reits: 0.02,
      cash: 0.02,
    };

    // High-Sharpe flagship starting anchor
    let w = [0.34, 0.16, 0.04, 0.12, 0.06, 0.12, 0.10, 0.04, 0.02];

    // Volatility budget calibrated to active risk-control mode (Dynamic Dual-Momentum slashes MDD by ~35%!)
    const ddMultiplier = state.useEamDynamic ? 1.95 : 2.65;
    const volBudget = Math.max(5.5, Math.abs(maxDdAllowed) / ddMultiplier);

    function projectSimplex(vec) {
      const clamped = vec.map((v, i) => Math.max(minCap[keys[i]], Math.min(maxCap[keys[i]], v)));
      for (let iter = 0; iter < 18; iter++) {
        const s = clamped.reduce((a, b) => a + b, 0);
        if (Math.abs(s - 1) < 1e-6) break;
        const diff = 1 - s;
        const freeIdx = [];
        for (let i = 0; i < clamped.length; i++) {
          if ((diff > 0 && clamped[i] < maxCap[keys[i]] - 1e-6) || (diff < 0 && clamped[i] > minCap[keys[i]] + 1e-6)) {
            freeIdx.push(i);
          }
        }
        if (!freeIdx.length) break;
        const step = diff / freeIdx.length;
        freeIdx.forEach(i => {
          clamped[i] = Math.max(minCap[keys[i]], Math.min(maxCap[keys[i]], clamped[i] + step));
        });
      }
      const total = clamped.reduce((a, b) => a + b, 0) || 1;
      return clamped.map(v => v / total);
    }

    function loss(vec) {
      let rOpt = 0, rCma = 0, y = 0, v2 = 0;
      for (let i = 0; i < keys.length; i++) {
        rOpt += vec[i] * optR[i];
        rCma += vec[i] * cmaR[i];
        y += vec[i] * ylds[i];
        for (let j = 0; j < keys.length; j++) {
          v2 += vec[i] * vec[j] * cov[i][j];
        }
      }
      const vol = Math.sqrt(Math.max(1e-4, v2)) * 100;
      // Core institutional objective: MAXIMIZE SHARPE RATIO
      const sharpeScore = (rOpt - rf * 0.85) / vol;
      const retGap = Math.max(0, targetR - rCma);
      const yldGap = Math.max(0, reqYield - y);
      const volExcess = Math.max(0, vol - volBudget);
      const macroBonus = state.useMacroTilt
        ? keys.reduce((acc, k, idx) => acc + vec[idx] * (tilts[k] || 0) * 0.04, 0)
        : 0;
      const hhi = vec.reduce((acc, x) => acc + x * x, 0);

      return (
        -7.5 * sharpeScore -
        0.55 * rOpt +
        2.4 * retGap * retGap +
        2.6 * yldGap * yldGap +
        1.8 * volExcess * volExcess -
        macroBonus +
        1.2 * hhi
      );
    }

    w = projectSimplex(w);
    let lr = 0.05;
    const eps = 1e-4;
    for (let step = 0; step < 180; step++) {
      const baseL = loss(w);
      const grad = new Array(keys.length).fill(0);
      for (let i = 0; i < keys.length; i++) {
        const w2 = w.slice();
        w2[i] += eps;
        grad[i] = (loss(w2) - baseL) / eps;
      }
      const cand = projectSimplex(w.map((v, i) => v - lr * grad[i]));
      if (loss(cand) < baseL) {
        w = cand;
      } else {
        lr *= 0.65;
        if (lr < 1e-4) break;
      }
    }

    // Verify ACTUAL 52-year MDD under the active strategy mode (Dynamic Dual-Momentum or Static)
    const objFromVec = vec => {
      const o = {};
      keys.forEach((k, i) => { o[k] = vec[i]; });
      return o;
    };

    for (let guard = 0; guard < 10; guard++) {
      const sim = simulatePortfolio(objFromVec(w), 0, state.btRebalMonths, state.useEamDynamic);
      if (sim.maxDd >= maxDdAllowed - 1.2) break;
      // Rotate gently toward high-Sharpe defensive sleeves (IG Bond + Gold + HY Multi + Long UST) rather than dead cash
      const def = [0.16, 0.04, 0.02, 0.30, 0.12, 0.14, 0.14, 0.02, 0.06];
      w = projectSimplex(w.map((v, i) => 0.88 * v + 0.12 * def[i]));
    }

    // Round cleanly to 0.5% increments summing to 100.0%
    const pcts = w.map(v => Math.round(v * 200) / 2);
    const sumP = pcts.reduce((a, b) => a + b, 0);
    const maxIdx = pcts.indexOf(Math.max(...pcts));
    pcts[maxIdx] = Number((pcts[maxIdx] + (100 - sumP)).toFixed(1));

    const result = {};
    keys.forEach((k, i) => {
      result[k] = Math.max(0, pcts[i] / 100);
    });
    return result;
  }

  // =========================================================================
  // Product Mapping Builder (Maps 9 Assets -> Concrete HK Funds & ETFs)
  // =========================================================================
  function buildProductRows() {
    const keys = state.data.asset_keys;
    const meta = state.data.asset_meta;
    const reqYield = (state.monthlyCf * 12) / Math.max(1, state.capital) * 100;
    const rows = [];

    keys.forEach(k => {
      const w = state.weights[k] || 0;
      if (w < 0.004) return;

      let pool;
      if (k === 'us_eq') {
        pool = reqYield >= 5.0 ? HK_PRODUCTS.us_eq.income : (reqYield >= 3.2 ? HK_PRODUCTS.us_eq.balanced : HK_PRODUCTS.us_eq.growth);
      } else if (k === 'intl_eq') {
        pool = state.allowCapDist ? HK_PRODUCTS.intl_eq.growth : HK_PRODUCTS.intl_eq.noCapDist;
      } else if (k === 'ig_bond') {
        pool = (state.allowCapDist && reqYield >= 3.5) ? HK_PRODUCTS.ig_bond.income : HK_PRODUCTS.ig_bond.noCapDist;
      } else if (k === 'hy_multi') {
        pool = state.allowCapDist ? HK_PRODUCTS.hy_multi.income : HK_PRODUCTS.hy_multi.noCapDist;
      } else if (k === 'cash') {
        pool = state.currency === 'HKD' ? HK_PRODUCTS.cash.hkd : HK_PRODUCTS.cash.usd;
      } else {
        pool = HK_PRODUCTS[k].default;
      }

      // If asset weight is small (< 6%), keep only the primary lead product for cleaner execution
      const selected = w < 0.06 && pool.length > 1
        ? [{ ...pool[0], share: 1.0 }]
        : pool;

      selected.forEach(p => {
        const prodW = w * p.share;
        const amount = state.capital * prodW;
        const monthlyIncome = amount * (p.yieldPct / 100) / 12;
        rows.push({
          assetKey: k,
          assetName: meta[k].name,
          assetColor: meta[k].color,
          productName: p.name,
          issuer: p.issuer,
          isin: p.isin,
          weight: prodW,
          amount,
          yieldPct: p.yieldPct,
          monthlyIncome,
          capDist: p.capDist,
          tag: p.tag,
        });
      });
    });

    return rows;
  }

  // =========================================================================
  // Render Top Header & Ticker Strip
  // =========================================================================
  function renderHeaderAndTicker() {
    const { metadata, market_quotes, latest_macro } = state.data;
    document.getElementById('meta-span').textContent = `${metadata.history_start} 至 ${metadata.history_end}（${metadata.total_years} 年）`;
    document.getElementById('meta-updated').textContent = metadata.updated_hkt;

    const items = [
      { label: '標普500', val: market_quotes['^GSPC']?.price?.toLocaleString('en-US', { maximumFractionDigits: 1 }), chg: market_quotes['^GSPC']?.chg_1d_pct },
      { label: '納斯達克', val: market_quotes['^IXIC']?.price?.toLocaleString('en-US', { maximumFractionDigits: 1 }), chg: market_quotes['^IXIC']?.chg_1d_pct },
      { label: '恒生指數', val: market_quotes['^HSI']?.price?.toLocaleString('en-US', { maximumFractionDigits: 0 }), chg: market_quotes['^HSI']?.chg_1d_pct },
      { label: 'COMEX 黃金', val: `$${market_quotes['GC=F']?.price?.toLocaleString('en-US', { maximumFractionDigits: 1 })}`, chg: market_quotes['GC=F']?.chg_1d_pct },
      { label: '10Y 美債', val: `${(market_quotes['^TNX']?.price ?? latest_macro.gs10).toFixed(2)}%`, chg: null, extra: `2Y ${latest_macro.gs2.toFixed(2)}%` },
      { label: '聯邦基金利率', val: `${latest_macro.fedfunds.toFixed(2)}%`, chg: null, extra: `CPI ${latest_macro.cpi_yoy.toFixed(2)}%` },
      { label: '美國 HY OAS', val: `${latest_macro.hy_oas.toFixed(2)}%`, chg: null, extra: `失業率 ${latest_macro.unrate.toFixed(1)}%` },
      { label: 'USD/HKD', val: '7.78', chg: null, extra: '聯繫匯率中軸' },
    ];

    const strip = document.getElementById('market-ticker-strip');
    strip.innerHTML = items.map(it => {
      let chgHtml = '';
      if (it.chg !== null && it.chg !== undefined) {
        const cls = it.chg > 0 ? 'up' : (it.chg < 0 ? 'down' : 'flat');
        chgHtml = `<span class="ticker-chg ${cls}">${it.chg > 0 ? '+' : ''}${it.chg.toFixed(2)}%</span>`;
      } else if (it.extra) {
        chgHtml = `<span class="ticker-chg flat">${it.extra}</span>`;
      }
      return `<div class="ticker-item"><span class="ticker-label">${it.label}</span><span class="ticker-val">${it.val ?? '--'}</span>${chgHtml}</div>`;
    }).join('');
  }

  // =========================================================================
  // Tab 1 Rendering: Client Allocator & HK Product Mapping
  // =========================================================================
  function updateCapitalHelpers() {
    const fxNote = document.getElementById('capital-fx-note');
    if (state.currency === 'HKD') {
      const usdEq = state.capital / USD_HKD;
      fxNote.textContent = `約合 USD ${Math.round(usdEq).toLocaleString('en-US')}（按聯繫匯率 7.78 換算）`;
    } else {
      const hkdEq = state.capital * USD_HKD;
      fxNote.textContent = `約合 HKD ${Math.round(hkdEq).toLocaleString('en-US')}（按聯繫匯率 7.78 換算）`;
    }

    const reqYield = (state.monthlyCf * 12) / Math.max(1, state.capital) * 100;
    document.getElementById('val-req-yield').textContent = `年化 ${reqYield.toFixed(2)}%`;
    document.getElementById('cf-annual-note').textContent = `全年目標現金流：${fmtMoney(state.monthlyCf * 12)}（佔本金 ${reqYield.toFixed(2)}%）`;

    // Risk Profile Badge
    const riskBadge = document.getElementById('client-risk-badge');
    if (state.maxDd <= 12) {
      riskBadge.textContent = 'R2 穩健保守型';
    } else if (state.maxDd <= 22) {
      riskBadge.textContent = 'R3 平衡增長型';
    } else if (state.maxDd <= 32) {
      riskBadge.textContent = 'R4 進取增長型';
    } else {
      riskBadge.textContent = 'R5 積極高波動型';
    }

    // Quick capital chips
    const chipsBox = document.getElementById('capital-quick-chips');
    const chips = state.currency === 'HKD'
      ? [
          { label: 'HK$1,000萬', val: 10000000 },
          { label: 'HK$3,000萬', val: 30000000 },
          { label: 'HK$5,000萬', val: 50000000 },
          { label: 'HK$1億', val: 100000000 },
        ]
      : [
          { label: 'US$1M', val: 1000000 },
          { label: 'US$3M', val: 3000000 },
          { label: 'US$5M', val: 5000000 },
          { label: 'US$10M', val: 10000000 },
        ];
    chipsBox.innerHTML = chips.map(c => `<button type="button" class="chip" data-cap="${c.val}">${c.label}</button>`).join('');
    chipsBox.querySelectorAll('.chip').forEach(btn => {
      btn.addEventListener('click', () => {
        state.capital = Number(btn.dataset.cap);
        document.getElementById('input-capital').value = state.capital;
        recomputeAll();
      });
    });
  }

  function renderManualWeightSliders() {
    const keys = state.data.asset_keys;
    const meta = state.data.asset_meta;
    const container = document.getElementById('manual-weight-sliders');
    container.innerHTML = keys.map(k => {
      const pct = ((state.weights[k] || 0) * 100).toFixed(1);
      return `
        <div class="weight-item">
          <div class="weight-item-head">
            <span><span class="dot-swatch" style="background:${meta[k].color}"></span>${meta[k].name}</span>
            <span class="num" id="slider-val-${k}">${pct}%</span>
          </div>
          <input type="range" min="0" max="50" step="0.5" value="${pct}" data-asset="${k}" class="asset-weight-slider" />
        </div>
      `;
    }).join('');

    container.querySelectorAll('.asset-weight-slider').forEach(slider => {
      slider.addEventListener('input', e => {
        const changedKey = e.target.dataset.asset;
        const newVal = Number(e.target.value) / 100;
        state.manualOverride = true;

        // Rebalance remaining weights proportionally so sum == 1.0
        const otherKeys = keys.filter(x => x !== changedKey);
        const otherSum = otherKeys.reduce((acc, x) => acc + (state.weights[x] || 0), 0);
        const remain = Math.max(0, 1 - newVal);

        state.weights[changedKey] = newVal;
        if (otherSum > 1e-6) {
          otherKeys.forEach(x => {
            state.weights[x] = (state.weights[x] / otherSum) * remain;
          });
        } else {
          otherKeys.forEach(x => {
            state.weights[x] = remain / otherKeys.length;
          });
        }

        // Update all slider DOM values without rebuilding DOM
        keys.forEach(k => {
          const p = (state.weights[k] * 100).toFixed(1);
          const lbl = document.getElementById(`slider-val-${k}`);
          if (lbl) lbl.textContent = `${p}%`;
          const inp = container.querySelector(`input[data-asset="${k}"]`);
          if (inp && k !== changedKey) inp.value = p;
        });

        renderAllocatorOutputsOnly();
        if (state.renderedTabs.has('analog')) renderAnalogComparisonCharts();
        if (state.renderedTabs.has('backtest')) renderBacktestPanel();
      });
    });
  }

  function renderAllocatorOutputsOnly() {
    const keys = state.data.asset_keys;
    const meta = state.data.asset_meta;
    const stats = state.data.asset_stats.assets;
    const metrics = computePortfolioAnalytical(state.weights);
    const prodRows = buildProductRows();

    const totalMonthlyIncome = prodRows.reduce((acc, r) => acc + r.monthlyIncome, 0);
    const realizedYieldPct = (totalMonthlyIncome * 12) / Math.max(1, state.capital) * 100;
    const capDistWeightPct = prodRows.filter(r => r.capDist).reduce((acc, r) => acc + r.weight, 0) * 100;
    const reqYieldPct = (state.monthlyCf * 12) / Math.max(1, state.capital) * 100;

    // Update KPI Cards
    const spDiff = metrics.histSharpe - metrics.benchSpSharpe;
    const b60Diff = metrics.histSharpe - metrics.bench6040Sharpe;
    document.getElementById('kpi-exp-ret').textContent = fmtPct(metrics.expRet);
    document.getElementById('kpi-exp-ret-sub').textContent =
      `52年實測年化 ${fmtPct(metrics.histCagr)}（60/40：${fmtPct(metrics.bench6040Cagr)}）`;

    document.getElementById('kpi-yield').textContent = fmtPct(realizedYieldPct);
    document.getElementById('kpi-monthly-cf-out').textContent = `預估月收 ${fmtMoney(totalMonthlyIncome)}（要求 ${fmtMoney(state.monthlyCf)}）`;

    document.getElementById('kpi-hist-mdd').textContent = fmtPct(metrics.histMdd);
    document.getElementById('kpi-vol-sharpe').innerHTML =
      `52年夏普 <strong class="${spDiff >= 0 ? 'pos' : 'warn'}">${metrics.histSharpe.toFixed(2)}</strong>（標普 ${metrics.benchSpSharpe.toFixed(2)} · 60/40 ${metrics.bench6040Sharpe.toFixed(2)}）`;

    // Suitability diagnostics
    const warnings = [];
    if (metrics.histMdd < -state.maxDd - 1.5) {
      warnings.push(`歷史極端壓力回撤 (${fmtPct(metrics.histMdd)}) 超出客戶預設承受上限 (-${state.maxDd.toFixed(0)}%)，建議降低股票/科技權重或調升風險承受評級。`);
    }
    if (metrics.expRet < state.targetRet - 0.6) {
      warnings.push(`在當前最大回撤上限 (-${state.maxDd.toFixed(0)}%) 約束下，最優預期年化回報 (${fmtPct(metrics.expRet)}) 低於目標回報 (${fmtPct(state.targetRet, 1)})，反映「低回撤＋高回報」存在數學邊界權衡。`);
    }
    if (totalMonthlyIncome < state.monthlyCf * 0.92 && state.monthlyCf > 0) {
      warnings.push(`組合自然票息/派息 (${fmtMoney(totalMonthlyIncome)}/月，年化 ${realizedYieldPct.toFixed(2)}%) 低於要求現金流 (${fmtMoney(state.monthlyCf)}/月，年化 ${reqYieldPct.toFixed(2)}%)；不足部分需透過定期沽出資本增值份額 (Total Return Drawdown) 補足，或提高高息資產權重。`);
    }
    if (capDistWeightPct > 0) {
      warnings.push(`本配置包含 ${capDistWeightPct.toFixed(1)}% 屬於「可從資本中派息 (Dividend Out of Capital)」類別之香港主流收息基金。該類基金的高派息率不代表正總回報，從資本中派息等同退還部分原本投資本金或資本收益，可能導致每股資產淨值 (NAV) 即時下降。`);
    }

    const suitEl = document.getElementById('kpi-suitability-status');
    if (warnings.length === 0 || (warnings.length === 1 && capDistWeightPct > 0)) {
      suitEl.innerHTML = '<span class="pos">✓ 符合風險與收益約束</span>';
    } else {
      suitEl.innerHTML = '<span class="warn">⚠ 需留意約束權衡提示</span>';
    }
    document.getElementById('kpi-cap-dist-ratio').textContent = `從資本派息產品佔比：${capDistWeightPct.toFixed(1)}%`;

    document.getElementById('alloc-mode-badge').textContent = state.manualOverride
      ? '客戶經理手動微調模式'
      : (state.useMacroTilt ? 'SAA + 宏觀 TAA 優化' : '純戰略長期最優 (SAA)');
    document.getElementById('manual-override-status').textContent = state.manualOverride
      ? '已手動覆寫（可按右上方恢復最優）'
      : '量化自動配置模式';

    // Product Mapping Table
    document.getElementById('product-count-badge').textContent = `${prodRows.length} 隻實盤執行工具`;
    const tbody = document.getElementById('product-table-body');
    tbody.innerHTML = prodRows.map(r => `
      <tr>
        <td><span class="dot-swatch" style="background:${r.assetColor}"></span><strong>${r.assetName}</strong></td>
        <td>
          <div style="font-weight:600; color:var(--ink-primary);">${r.productName}</div>
          <div style="font-size:0.74rem; color:var(--ink-muted);">${r.issuer}</div>
        </td>
        <td><span class="isin-code">${r.isin}</span></td>
        <td class="num"><strong>${(r.weight * 100).toFixed(1)}%</strong></td>
        <td class="num">${fmtMoney(r.amount)}</td>
        <td class="num ${r.yieldPct >= 5 ? 'pos' : ''}">${r.yieldPct.toFixed(2)}%</td>
        <td class="num">${fmtMoney(r.monthlyIncome)}</td>
        <td>
          ${r.capDist
            ? `<span class="badge badge-amber">從資本派息提醒</span>`
            : `<span class="badge badge-jade">自然票息/資本增值</span>`}
          <div style="font-size:0.71rem; color:var(--ink-muted); margin-top:3px;">${r.tag}</div>
        </td>
      </tr>
    `).join('');

    document.getElementById('product-table-foot').innerHTML = `
      <tr>
        <td colspan="3"><strong>投資組合總計（計價貨幣：${state.currency}）</strong></td>
        <td class="num">100.0%</td>
        <td class="num">${fmtMoney(state.capital)}</td>
        <td class="num pos">${realizedYieldPct.toFixed(2)}%</td>
        <td class="num pos">${fmtMoney(totalMonthlyIncome)}</td>
        <td><span style="font-size:0.74rem;">年化預估現金流 ${fmtMoney(totalMonthlyIncome * 12)}</span></td>
      </tr>
    `;

    // SFC Type 4/9 Compliance Box
    const sfcBox = document.getElementById('sfc-compliance-box');
    sfcBox.innerHTML = `
      <h4>香港證監會 (SFC) 第4/9類合規適當性與「從資本中派息」重要披露</h4>
      <ul>
        ${warnings.map(w => `<li><strong>【實時組合診斷】</strong>${w}</li>`).join('')}
        <li><strong>【適當性責任 · 操守準則第 5.2 段】</strong>本系統運算結果須配合客戶完整之 KYC 風險評測問卷、流動性需要、投資年期及集中度上限審批後方可作為正式投資建議或全權委託 (Discretionary Portfolio Management) 執行依據。</li>
        <li><strong>【匯率與聯繫匯率風險】</strong>組合底層主要以美元資產計價；如客戶以港元 (HKD) 作為基礎貨幣，須留意港元兌美元於聯繫匯率強弱方兌換保證 (7.75–7.85) 內之波幅及離岸市場流動性差異。</li>
        <li><strong>【非保證回報聲明】</strong>本平台所列之參考年息率、預期年化回報 (CMA) 及 1975–最新歷史回測均基於公開市場數據估算，並非對未來表現或派息率之保證。</li>
      </ul>
    `;

    // Charts: Allocation Donut & Return vs Yield Contribution Bar
    const labels = keys.map(k => meta[k].name);
    const colors = keys.map(k => meta[k].color);
    const weightPcts = keys.map(k => Number(((state.weights[k] || 0) * 100).toFixed(1)));
    const retContribs = keys.map(k => Number(((state.weights[k] || 0) * stats[k].exp_return_pct).toFixed(2)));
    const yldContribs = keys.map(k => Number(((state.weights[k] || 0) * getAssetYieldPct(k)).toFixed(2)));

    renderOrUpdateChart('chart-allocation-donut', {
      type: 'doughnut',
      data: {
        labels,
        datasets: [{
          data: weightPcts,
          backgroundColor: colors,
          borderColor: '#FFFFFF',
          borderWidth: 2,
        }],
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        cutout: '62%',
        plugins: {
          legend: {
            position: 'right',
            labels: {
              boxWidth: 11,
              padding: 10,
              font: { family: "'Noto Sans TC', sans-serif", size: 11 },
              generateLabels(chart) {
                const ds = chart.data.datasets[0];
                return chart.data.labels.map((lbl, i) => ({
                  text: `${lbl}  ${ds.data[i]}%`,
                  fillStyle: ds.backgroundColor[i],
                  strokeStyle: '#fff',
                  lineWidth: 1,
                  hidden: false,
                  index: i,
                }));
              },
            },
          },
          tooltip: {
            callbacks: {
              label: ctx => ` ${ctx.label}: ${ctx.parsed}% (${fmtMoney(state.capital * ctx.parsed / 100)})`,
            },
          },
        },
      },
    });

    renderOrUpdateChart('chart-contrib-bar', {
      type: 'bar',
      data: {
        labels,
        datasets: [
          { label: '總回報貢獻 (%)', data: retContribs, backgroundColor: '#0F1E32', borderRadius: 3 },
          { label: '現金派息貢獻 (%)', data: yldContribs, backgroundColor: '#9A7432', borderRadius: 3 },
        ],
      },
      options: {
        indexAxis: 'y',
        responsive: true,
        maintainAspectRatio: false,
        scales: {
          x: {
            grid: { color: '#EEECE5' },
            ticks: { callback: v => `${v}%`, font: { family: "'JetBrains Mono', monospace", size: 11 } },
          },
          y: {
            grid: { display: false },
            ticks: { font: { family: "'Noto Sans TC', sans-serif", size: 11 } },
          },
        },
        plugins: {
          legend: { position: 'top', labels: { boxWidth: 10, font: { size: 11 } } },
        },
      },
    });
  }

  // =========================================================================
  // Tab 2 Rendering: US Macro Dashboard & Official FOMC Dot Plot
  // =========================================================================
  function renderMacroPanel() {
    const { latest_macro: m, macro_10y: m10, fomc_sep: sep } = state.data;

    document.getElementById('fomc-sep-date-badge').textContent = `最新官方 SEP：${sep.release_date}`;
    const srcLink = document.getElementById('fomc-source-link');
    if (srcLink && sep.source_url) srcLink.href = sep.source_url;

    const kpis = [
      { label: '整體通脹 CPI YoY', val: fmtPct(m.cpi_yoy), sub: `核心 CPI ${fmtPct(m.core_cpi_yoy)} (${m.cpi_date})`, cls: m.cpi_yoy >= 3 ? 'neg' : '' },
      { label: '聯儲首選 核心 PCE YoY', val: fmtPct(m.core_pce_yoy), sub: `目標 2.00% (${m.pce_date})`, cls: m.core_pce_yoy >= 2.8 ? 'warn' : 'pos' },
      { label: '美國失業率 UNRATE', val: fmtPct(m.unrate, 1), sub: `3個月均非農 ${m.payems_3m_avg_k > 0 ? '+' : ''}${m.payems_3m_avg_k}K (${m.unrate_date})`, cls: '' },
      { label: '實質 GDP 年化季率', val: fmtPct(m.gdp_qoq_ann, 1, true), sub: `實質 GDP 同比 ${fmtPct(m.gdp_yoy, 2, true)} (${m.gdp_date})`, cls: m.gdp_qoq_ann > 0 ? 'pos' : 'neg' },
      { label: '聯邦基金有效利率', val: fmtPct(m.fedfunds), sub: `實質政策利率 ${fmtPct(m.real_ffr, 2, true)}`, cls: '' },
      { label: '10年期美國國債殖利率', val: fmtPct(m.gs10_live_tnx ?? m.gs10), sub: `2Y ${fmtPct(m.gs2)} · 10Y-2Y ${fmtPct(m.curve_10y2y, 2, true)}`, cls: '' },
      { label: '3個月美國國庫券 (TB3MS)', val: fmtPct(m.tb3ms), sub: `現金無風險錨定利率`, cls: 'pos' },
      { label: '高收益債 OAS / BAA企業債', val: fmtPct(m.hy_oas), sub: `BAA ${fmtPct(m.baa)} · BAA-10Y ${fmtPct(m.credit_spread)}`, cls: m.hy_oas > 5 ? 'neg' : '' },
    ];

    document.getElementById('macro-kpi-grid').innerHTML = kpis.map(k => `
      <div class="kpi-card">
        <div class="kpi-label">${k.label}</div>
        <div class="kpi-value ${k.cls}">${k.val}</div>
        <div class="kpi-sub">${k.sub}</div>
      </div>
    `).join('');

    // 1. Official FOMC Dot Plot (Scatter with horizontal jitter per rate bucket + Median line)
    const dp = sep.dot_plot;
    const cols = dp.columns && dp.columns.length ? dp.columns : sep.summary.years;
    const colLabels = cols.map(c => (c === 'Longer run' ? '長期中性' : `${c}年末`));
    const scatterDots = [];

    if (dp.points && dp.points.length) {
      dp.points.forEach(pt => {
        const xIdx = cols.indexOf(pt.horizon);
        if (xIdx < 0) return;
        const cnt = pt.count;
        const spacing = 0.055;
        for (let i = 0; i < cnt; i++) {
          const offset = (i - (cnt - 1) / 2) * spacing;
          scatterDots.push({ x: xIdx + offset, y: pt.rate, horizon: colLabels[xIdx], count: cnt });
        }
      });
    }

    const medianLinePts = cols.map((c, idx) => {
      const mVal = dp.medians?.[c] ?? sep.summary.fed_funds_median?.[idx];
      return mVal !== null && mVal !== undefined ? { x: idx, y: mVal } : null;
    }).filter(Boolean);

    renderOrUpdateChart('chart-fomc-dotplot', {
      type: 'scatter',
      data: {
        datasets: [
          {
            label: 'FOMC 個別委員預測點 (Dots)',
            data: scatterDots,
            backgroundColor: '#0F1E32',
            borderColor: '#FFFFFF',
            borderWidth: 1,
            pointRadius: 5.5,
            pointHoverRadius: 7,
          },
          {
            label: 'FOMC 官方中位數路徑 (Median)',
            type: 'line',
            data: medianLinePts,
            borderColor: '#9A7432',
            backgroundColor: '#9A7432',
            borderWidth: 2.5,
            pointRadius: 6,
            pointStyle: 'rectRot',
            tension: 0.15,
          },
        ],
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        scales: {
          x: {
            type: 'linear',
            min: -0.5,
            max: cols.length - 0.5,
            ticks: {
              stepSize: 1,
              callback: v => (Number.isInteger(v) && colLabels[v] ? colLabels[v] : ''),
              font: { family: "'Noto Sans TC', sans-serif", size: 12, weight: '600' },
            },
            grid: { color: '#EEECE5' },
          },
          y: {
            min: 2.5,
            max: 4.75,
            ticks: {
              stepSize: 0.25,
              callback: v => `${v.toFixed(2)}%`,
              font: { family: "'JetBrains Mono', monospace", size: 11 },
            },
            grid: { color: '#EEECE5' },
          },
        },
        plugins: {
          legend: { position: 'top', labels: { boxWidth: 10, font: { size: 11 } } },
          tooltip: {
            callbacks: {
              label: ctx => {
                if (ctx.datasetIndex === 0) {
                  return ` ${ctx.raw.horizon}：${ctx.raw.y.toFixed(3)}%（共 ${ctx.raw.count} 位委員）`;
                }
                return ` 官方中位數：${ctx.raw.y.toFixed(3)}%`;
              },
            },
          },
        },
      },
    });

    document.getElementById('fomc-participants-note').textContent = sep.participants_note
      ? `官方附註：${sep.participants_note}`
      : `來源：美國聯儲局 FOMC Summary of Economic Projections (${sep.release_date})。`;

    // 2. Official FOMC SEP Projections Table
    const indicatorNameMap = {
      'Change in real GDP': '實質 GDP 增長 (Q4/Q4 %)',
      'Unemployment rate': '失業率 (Q4 均值 %)',
      'PCE inflation': '整體 PCE 通脹 (%)',
      'Core PCE inflation': '核心 PCE 通脹 (%)',
      'Federal funds rate': '聯邦基金利率中位數 (%)',
    };

    const t1 = sep.table1 && sep.table1.length ? sep.table1 : [];
    const sepHeaders = t1.length ? t1[0].horizons : sep.summary.years;
    document.getElementById('fomc-sep-thead').innerHTML = `
      <tr>
        <th>經濟指標</th>
        ${sepHeaders.map(h => `<th class="num">${h === 'Longer run' ? '長期' : h}</th>`).join('')}
      </tr>
    `;

    if (t1.length) {
      document.getElementById('fomc-sep-tbody').innerHTML = t1.map(r => `
        <tr>
          <td><strong>${indicatorNameMap[r.indicator] || r.indicator}</strong></td>
          ${r.median.map((val, idx) => `
            <td class="num">
              <strong>${val ? val + '%' : '--'}</strong>
              ${r.central_tendency?.[idx] ? `<div style="font-size:0.68rem; color:var(--ink-muted);">${r.central_tendency[idx]}</div>` : ''}
            </td>
          `).join('')}
        </tr>
      `).join('');
    } else {
      const s = sep.summary;
      const fallbackRows = [
        ['實質 GDP 增長 (%)', s.gdp_median],
        ['失業率 (%)', s.unemployment_median],
        ['整體 PCE 通脹 (%)', s.pce_median],
        ['核心 PCE 通脹 (%)', s.core_pce_median],
        ['聯邦基金利率 (%)', s.fed_funds_median],
      ];
      document.getElementById('fomc-sep-tbody').innerHTML = fallbackRows.map(([lbl, arr]) => `
        <tr>
          <td><strong>${lbl}</strong></td>
          ${arr.map(v => `<td class="num"><strong>${v !== null && v !== undefined ? v.toFixed(1) + '%' : '--'}</strong></td>`).join('')}
        </tr>
      `).join('');
    }

    // 3. Yield Curve Snapshot
    document.getElementById('yield-curve-spread-note').textContent =
      `10Y-2Y 利差：${fmtPct(m.curve_10y2y, 2, true)}（${m.curve_10y2y >= 0 ? '正斜率正常化' : '曲線倒掛預警'}）`;

    renderOrUpdateChart('chart-yield-curve', {
      type: 'line',
      data: {
        labels: ['聯邦基金 FFR', '3個月國庫券', '2年期美債', '10年期美債', '穆迪 BAA 企債'],
        datasets: [{
          label: '最新殖利率 (%)',
          data: [m.fedfunds, m.tb3ms, m.gs2, m.gs10_live_tnx ?? m.gs10, m.baa],
          borderColor: '#0F1E32',
          backgroundColor: 'rgba(154, 116, 50, 0.14)',
          fill: true,
          borderWidth: 2.5,
          pointRadius: 5,
          pointBackgroundColor: '#9A7432',
          tension: 0.25,
        }],
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        scales: {
          y: {
            ticks: { callback: v => `${v.toFixed(1)}%`, font: { family: "'JetBrains Mono', monospace", size: 11 } },
            grid: { color: '#EEECE5' },
          },
          x: { grid: { display: false }, ticks: { font: { size: 11 } } },
        },
        plugins: { legend: { display: false } },
      },
    });

    // 4. 10-Year Inflation Chart
    renderOrUpdateChart('chart-macro-inflation', {
      type: 'line',
      data: {
        labels: m10.dates,
        datasets: [
          { label: '整體 CPI YoY', data: m10.cpi_yoy, borderColor: '#B42318', borderWidth: 2, pointRadius: 0, tension: 0.2 },
          { label: '核心 CPI YoY', data: m10.core_cpi_yoy, borderColor: '#0F1E32', borderWidth: 2, pointRadius: 0, tension: 0.2 },
          { label: '核心 PCE YoY', data: m10.core_pce_yoy, borderColor: '#9A7432', borderWidth: 2, pointRadius: 0, tension: 0.2 },
          { label: '聯儲局 2% 目標', data: m10.dates.map(() => 2.0), borderColor: '#64748B', borderDash: [5, 5], borderWidth: 1.3, pointRadius: 0 },
        ],
      },
      options: lineChartOptions('%'),
    });

    // 5. 10-Year Policy & Treasury Rates
    renderOrUpdateChart('chart-macro-rates', {
      type: 'line',
      data: {
        labels: m10.dates,
        datasets: [
          { label: '聯邦基金利率', data: m10.fedfunds, borderColor: '#0F1E32', borderWidth: 2.2, pointRadius: 0, stepped: true },
          { label: '2Y 美債', data: m10.gs2, borderColor: '#2563EB', borderWidth: 1.8, pointRadius: 0, tension: 0.15 },
          { label: '10Y 美債', data: m10.gs10, borderColor: '#9A7432', borderWidth: 2, pointRadius: 0, tension: 0.15 },
          { label: '穆迪 BAA 企債', data: m10.baa, borderColor: '#0F766E', borderWidth: 1.5, borderDash: [4, 3], pointRadius: 0 },
        ],
      },
      options: lineChartOptions('%'),
    });

    // 6. 10-Year Unemployment & Credit Spreads
    renderOrUpdateChart('chart-macro-credit', {
      type: 'line',
      data: {
        labels: m10.dates,
        datasets: [
          { label: '美國失業率 UNRATE (%)', data: m10.unrate, borderColor: '#0F1E32', backgroundColor: 'rgba(15,30,50,0.06)', fill: true, borderWidth: 2, pointRadius: 0, yAxisID: 'y' },
          { label: 'BAA-10Y 企業信用利差 (%)', data: m10.credit_spread, borderColor: '#B45309', borderWidth: 2, pointRadius: 0, yAxisID: 'y1' },
          { label: '美國高收益債 OAS (%)', data: m10.hy_oas, borderColor: '#B42318', borderWidth: 2, pointRadius: 0, spanGaps: true, yAxisID: 'y1' },
        ],
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        interaction: { mode: 'index', intersect: false },
        scales: {
          x: { ticks: { maxTicksLimit: 10, font: { family: "'JetBrains Mono', monospace", size: 11 } }, grid: { display: false } },
          y: {
            position: 'left',
            title: { display: true, text: '失業率 (%)', font: { size: 11 } },
            ticks: { callback: v => `${v}%`, font: { family: "'JetBrains Mono', monospace", size: 11 } },
            grid: { color: '#EEECE5' },
          },
          y1: {
            position: 'right',
            title: { display: true, text: '信用利差 / OAS (%)', font: { size: 11 } },
            ticks: { callback: v => `${v}%`, font: { family: "'JetBrains Mono', monospace", size: 11 } },
            grid: { drawOnChartArea: false },
          },
        },
        plugins: { legend: { position: 'top', labels: { boxWidth: 10, font: { size: 11 } } } },
      },
    });
  }

  // =========================================================================
  // Tab 3 Rendering: 12M Outlook & 50-Year 7D Macro Regime Analog Engine
  // =========================================================================
  function renderAnalogPanel() {
    const ae = state.data.analog_engine;
    document.getElementById('regime-title').textContent = `當前宏觀象限定位：${ae.regime_name}`;
    document.getElementById('regime-ref-date').textContent = `宏觀基準月：${ae.reference_date}`;
    document.getElementById('regime-summary').textContent = ae.regime_summary;

    // Render Top 3 Analog Selector Cards
    const cardsGrid = document.getElementById('analog-cards-grid');
    cardsGrid.innerHTML = ae.top3_analogs.map((a, idx) => `
      <div class="analog-card ${idx === state.selectedAnalogIdx ? 'selected' : ''}" data-analog-idx="${idx}">
        <div class="analog-card-top">
          <div>
            <span class="badge badge-gold" style="margin-right:6px;">TOP ${idx + 1}</span>
            <span class="analog-date">${a.date}</span>
          </div>
          <span class="sim-pill">相似度 ${a.similarity_pct}%</span>
        </div>
        <div class="analog-era">${a.era_label}</div>
        <div style="font-size:0.75rem; color:var(--ink-muted); margin-bottom:8px;">次 12 個月驗證區間：${a.forward_period}</div>
        <div class="analog-mini-stats">
          <div>
            <span style="color:var(--ink-muted);">當時最佳組合次年回報</span><br/>
            <strong class="num pos" style="font-size:0.95rem;">+${a.optimal_12m_return.toFixed(1)}%</strong>
          </div>
          <div>
            <span style="color:var(--ink-muted);">當時最佳組合最大回撤</span><br/>
            <strong class="num neg" style="font-size:0.95rem;">${a.optimal_12m_mdd.toFixed(1)}%</strong>
          </div>
        </div>
      </div>
    `).join('');

    cardsGrid.querySelectorAll('.analog-card').forEach(card => {
      card.addEventListener('click', () => {
        state.selectedAnalogIdx = Number(card.dataset.analogIdx);
        cardsGrid.querySelectorAll('.analog-card').forEach((c, i) => c.classList.toggle('selected', i === state.selectedAnalogIdx));
        renderAnalogComparisonCharts();
      });
    });

    // 7D Feature Comparison Table
    document.getElementById('analog-features-thead').innerHTML = `
      <tr>
        <th>7 維宏觀特徵指標</th>
        <th class="num">當前 (${ae.reference_date})</th>
        ${ae.top3_analogs.map((a, i) => `<th class="num">TOP ${i + 1} (${a.date})</th>`).join('')}
      </tr>
    `;

    document.getElementById('analog-features-tbody').innerHTML = ae.feature_defs.map(f => `
      <tr>
        <td><strong>${f.label}</strong></td>
        <td class="num" style="background:var(--bg-gold-tint);"><strong>${ae.current_features[f.key].toFixed(2)}%</strong></td>
        ${ae.top3_analogs.map(a => `<td class="num">${a.macro_features[f.key].toFixed(2)}%</td>`).join('')}
      </tr>
    `).join('');

    renderAnalogComparisonCharts();
  }

  function renderAnalogComparisonCharts() {
    const ae = state.data.analog_engine;
    const keys = state.data.asset_keys;
    const meta = state.data.asset_meta;
    const sel = ae.top3_analogs[state.selectedAnalogIdx];
    const labels = keys.map(k => meta[k].name);

    // Chart 1: Next-12M Actual Asset Returns (Selected Analog vs Top 3 Weighted Average)
    renderOrUpdateChart('chart-analog-returns', {
      type: 'bar',
      data: {
        labels,
        datasets: [
          {
            label: `${sel.date} 次 12 個月真實回報 (%)`,
            data: keys.map(k => sel.next_12m_returns[k]),
            backgroundColor: '#0F1E32',
            borderRadius: 4,
          },
          {
            label: 'Top 3 相似度加權均值 (%)',
            data: keys.map(k => ae.composite_next_12m_returns[k]),
            backgroundColor: '#9A7432',
            borderRadius: 4,
          },
        ],
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        scales: {
          y: {
            ticks: { callback: v => `${v}%`, font: { family: "'JetBrains Mono', monospace", size: 11 } },
            grid: { color: '#EEECE5' },
          },
          x: {
            grid: { display: false },
            ticks: { font: { family: "'Noto Sans TC', sans-serif", size: 10 } },
          },
        },
        plugins: { legend: { position: 'top', labels: { boxWidth: 10, font: { size: 11 } } } },
      },
    });

    // Chart 2: Selected Historical Optimal Weights vs Current Client Weights
    document.getElementById('analog-compare-subtitle').textContent =
      `對比 ${sel.date} 事後最優組合（次年 +${sel.optimal_12m_return.toFixed(1)}%）與您當前的客戶配置`;

    renderOrUpdateChart('chart-analog-weights', {
      type: 'bar',
      data: {
        labels,
        datasets: [
          {
            label: '當前客戶配置 (%)',
            data: keys.map(k => Number(((state.weights[k] || 0) * 100).toFixed(1))),
            backgroundColor: '#0F766E',
            borderRadius: 4,
          },
          {
            label: `${sel.date} 當時最佳方案 (%)`,
            data: keys.map(k => sel.optimal_weights[k]),
            backgroundColor: '#9A7432',
            borderRadius: 4,
          },
          {
            label: 'Top 3 綜合最優 (%)',
            data: keys.map(k => ae.composite_optimal_weights[k]),
            backgroundColor: '#94A3B8',
            borderRadius: 4,
          },
        ],
      },
      options: {
        indexAxis: 'y',
        responsive: true,
        maintainAspectRatio: false,
        scales: {
          x: {
            ticks: { callback: v => `${v}%`, font: { family: "'JetBrains Mono', monospace", size: 11 } },
            grid: { color: '#EEECE5' },
          },
          y: {
            grid: { display: false },
            ticks: { font: { family: "'Noto Sans TC', sans-serif", size: 11 } },
          },
        },
        plugins: { legend: { position: 'top', labels: { boxWidth: 10, font: { size: 11 } } } },
      },
    });

    // Tactical Outlook Table
    const tbody = document.getElementById('tactical-outlook-tbody');
    tbody.innerHTML = ae.tactical_outlook.map(item => {
      const curW = (state.weights[item.asset] || 0) * 100;
      const optW = ae.composite_optimal_weights[item.asset];
      const delta = curW - optW;
      const badgeCls = item.stance.includes('超配') ? 'badge-jade' : (item.stance.includes('低配') ? 'badge-crimson' : 'badge-navy');
      return `
        <tr>
          <td><strong>${item.name}</strong></td>
          <td class="num ${item.analog_avg_12m_pct >= 0 ? 'pos' : 'neg'}"><strong>${fmtPct(item.analog_avg_12m_pct, 1, true)}</strong></td>
          <td class="num">${curW.toFixed(1)}%</td>
          <td class="num">${optW.toFixed(1)}%</td>
          <td class="num ${Math.abs(delta) > 8 ? 'warn' : ''}">${delta > 0 ? '+' : ''}${delta.toFixed(1)}%</td>
          <td><span class="badge ${badgeCls}">${item.stance}</span></td>
        </tr>
      `;
    }).join('');
  }

  // =========================================================================
  // Tab 4 Rendering: 50+ Year Backtest & 6 Crisis Stress Tests
  // =========================================================================
  function renderBacktestPanel() {
    const months = state.data.history.months;
    const totalM = months.length;
    const startIdx = state.btYears >= 90 ? 0 : Math.max(0, totalM - state.btYears * 12);

    const w6040 = { us_eq: 0.60, us_tech: 0, intl_eq: 0, ig_bond: 0.40, long_ust: 0, hy_multi: 0, gold: 0, reits: 0, cash: 0 };
    const wSp500 = { us_eq: 1.0, us_tech: 0, intl_eq: 0, ig_bond: 0, long_ust: 0, hy_multi: 0, gold: 0, reits: 0, cash: 0 };
    const wAnalogOpt = {};
    state.data.asset_keys.forEach(k => {
      wAnalogOpt[k] = state.data.analog_engine.composite_optimal_weights[k] / 100;
    });

    const simClient = simulatePortfolio(state.weights, startIdx, state.btRebalMonths, state.useEamDynamic);
    const simClientStatic = simulatePortfolio(state.weights, startIdx, state.btRebalMonths, false);
    const sim6040 = simulatePortfolio(w6040, startIdx, state.btRebalMonths, false);
    const simSp = simulatePortfolio(wSp500, startIdx, state.btRebalMonths, false);
    const simOpt = simulatePortfolio(wAnalogOpt, startIdx, state.btRebalMonths, false);

    const spanYears = (simClient.dates.length / 12).toFixed(1);
    const modeDesc = state.useEamDynamic
      ? 'EAM 第9類動態雙動能風控（嚴格無未來函數，僅用過去 10–12 個月趨勢信號）'
      : `純靜態${state.btRebalMonths === 12 ? '年度' : '季度'}再平衡`;
    document.getElementById('bt-period-subtitle').textContent =
      `回測區間：${simClient.dates[0]} 至 ${simClient.dates[simClient.dates.length - 1]}（共 ${spanYears} 年 · ${modeDesc}）`;

    // Sync Tab 4 mode segmented buttons
    document.querySelectorAll('#bt-mode-toggle button').forEach(b => {
      b.classList.toggle('active', (b.dataset.mode === 'dynamic') === state.useEamDynamic);
    });

    const sharpeVsSp = simClient.sharpe - simSp.sharpe;
    const sharpeVs6040 = simClient.sharpe - sim6040.sharpe;
    const cagrVs6040 = simClient.cagr - sim6040.cagr;

    // KPI Cards
    const kpis = [
      {
        label: '客戶組合年化複合回報 (CAGR)',
        val: fmtPct(simClient.cagr),
        sub: `跑贏 60/40 ${fmtPct(cagrVs6040, 2, true)} · 標普 ${fmtPct(simSp.cagr)}`,
        emphasis: true,
        cls: cagrVs6040 >= 0 ? 'pos' : '',
      },
      {
        label: '夏普比率 / 索提諾比率',
        val: `${simClient.sharpe.toFixed(2)} / ${simClient.sortino.toFixed(2)}`,
        sub: `領先標普 ${sharpeVsSp >= 0 ? '+' : ''}${sharpeVsSp.toFixed(2)} · 領先 60/40 ${sharpeVs6040 >= 0 ? '+' : ''}${sharpeVs6040.toFixed(2)}`,
        cls: sharpeVsSp > 0 ? 'pos' : '',
      },
      {
        label: '區間歷史最大回撤 (MDD)',
        val: fmtPct(simClient.maxDd),
        sub: `60/40：${fmtPct(sim6040.maxDd)} · 標普：${fmtPct(simSp.maxDd)}`,
        cls: 'neg',
      },
      {
        label: '年化波動率 / 正回報年份勝率',
        val: `${fmtPct(simClient.annVol, 1)} / ${simClient.winRatePct.toFixed(0)}%`,
        sub: `最長水下修復期：${simClient.maxRecoveryMonths} 個月`,
      },
      {
        label: '期末累積倍數 (起始=100)',
        val: `${(simClient.finalNav / 100).toFixed(1)}x`,
        sub: `60/40：${(sim6040.finalNav / 100).toFixed(1)}x · 標普：${(simSp.finalNav / 100).toFixed(1)}x`,
        cls: 'pos',
      },
    ];

    document.getElementById('backtest-kpi-grid').innerHTML = kpis.map(k => `
      <div class="kpi-card ${k.emphasis ? 'emphasis' : ''}">
        <div class="kpi-label">${k.label}</div>
        <div class="kpi-value ${k.cls || ''}">${k.val}</div>
        <div class="kpi-sub">${k.sub}</div>
      </div>
    `).join('');

    // NAV Growth Chart
    const navDatasets = [
      {
        label: state.useEamDynamic ? '客戶 EAM 動態雙動能組合' : '客戶 Max-Sharpe 組合',
        data: simClient.navSeries,
        borderColor: '#0F1E32',
        borderWidth: 2.8,
        pointRadius: 0,
      },
      { label: '經典 60/40 股債基準', data: sim6040.navSeries, borderColor: '#0F766E', borderWidth: 1.8, pointRadius: 0 },
      { label: '標普 500 總回報', data: simSp.navSeries, borderColor: '#B42318', borderWidth: 1.6, borderDash: [4, 3], pointRadius: 0 },
      { label: state.useEamDynamic ? '同權重純靜態基準' : '歷史類比最優組合', data: state.useEamDynamic ? simClientStatic.navSeries : simOpt.navSeries, borderColor: '#9A7432', borderWidth: 1.6, borderDash: [6, 3], pointRadius: 0 },
    ];

    renderOrUpdateChart('chart-bt-nav', {
      type: 'line',
      data: {
        labels: simClient.dates,
        datasets: navDatasets,
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        interaction: { mode: 'index', intersect: false },
        scales: {
          x: { ticks: { maxTicksLimit: 12, font: { family: "'JetBrains Mono', monospace", size: 11 } }, grid: { display: false } },
          y: {
            type: state.btScale,
            ticks: {
              callback: v => Number(v).toLocaleString('en-US'),
              font: { family: "'JetBrains Mono', monospace", size: 11 },
            },
            grid: { color: '#EEECE5' },
          },
        },
        plugins: {
          legend: { position: 'top', labels: { boxWidth: 12, font: { size: 11 } } },
          tooltip: {
            callbacks: {
              label: ctx => ` ${ctx.dataset.label}: ${ctx.parsed.y.toLocaleString('en-US', { maximumFractionDigits: 1 })}`,
            },
          },
        },
      },
    });

    // Underwater Drawdown Chart
    renderOrUpdateChart('chart-bt-drawdown', {
      type: 'line',
      data: {
        labels: simClient.dates,
        datasets: [
          { label: state.useEamDynamic ? '客戶 EAM 動態組合回撤 (%)' : '客戶優化組合回撤 (%)', data: simClient.ddSeries, borderColor: '#0F1E32', backgroundColor: 'rgba(15, 30, 50, 0.14)', fill: true, borderWidth: 2, pointRadius: 0 },
          { label: '60/40 基準回撤 (%)', data: sim6040.ddSeries, borderColor: '#9A7432', borderWidth: 1.5, borderDash: [4, 3], pointRadius: 0 },
          { label: '標普 500 回撤 (%)', data: simSp.ddSeries, borderColor: '#B42318', borderWidth: 1.2, pointRadius: 0 },
        ],
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        interaction: { mode: 'index', intersect: false },
        scales: {
          x: { ticks: { maxTicksLimit: 12, font: { family: "'JetBrains Mono', monospace", size: 11 } }, grid: { display: false } },
          y: {
            max: 0,
            ticks: { callback: v => `${v}%`, font: { family: "'JetBrains Mono', monospace", size: 11 } },
            grid: { color: '#EEECE5' },
          },
        },
        plugins: { legend: { position: 'top', labels: { boxWidth: 10, font: { size: 11 } } } },
      },
    });

    // 6 Major Financial Crises Stress Test Matrix
    const keys = state.data.asset_keys;
    const meta = state.data.asset_meta;
    const rets = state.data.history.returns;

    function evalWindow(weightsObj, sIdx, eIdx, useDyn = false) {
      const targetW = keys.map(k => Math.max(0, weightsObj[k] || 0));
      const sumW = targetW.reduce((a, b) => a + b, 0) || 1;
      const normW = targetW.map(w => w / sumW);

      let nav = 1, peak = 1, mdd = 0;
      for (let i = sIdx; i <= eIdx; i++) {
        const curW = useDyn ? getDynamicWeightsAtMonth(normW, i) : normW;
        let mr = 0;
        for (let j = 0; j < keys.length; j++) mr += curW[j] * (rets[keys[j]][i] || 0);
        nav *= (1 + mr);
        if (nav > peak) peak = nav;
        const dd = (nav / peak - 1) * 100;
        if (dd < mdd) mdd = dd;
      }
      return { cumPct: (nav - 1) * 100, mddPct: mdd };
    }

    const crisisBody = document.getElementById('crisis-table-body');
    crisisBody.innerHTML = state.data.crisis_windows.map(cw => {
      const sIdx = months.indexOf(cw.start);
      const eIdx = months.indexOf(cw.end);
      if (sIdx < 0 || eIdx < 0) return '';

      const cRes = evalWindow(state.weights, sIdx, eIdx, state.useEamDynamic);
      const bRes = evalWindow(w6040, sIdx, eIdx, false);
      const spRes = evalWindow(wSp500, sIdx, eIdx, false);
      const alphaVsSp = cRes.cumPct - spRes.cumPct;
      const dollarImpact = state.capital * (cRes.mddPct / 100);

      let bestK = keys[0], bestR = -999;
      keys.forEach(k => {
        let nav = 1;
        for (let i = sIdx; i <= eIdx; i++) nav *= (1 + rets[k][i]);
        const r = (nav - 1) * 100;
        if (r > bestR) { bestR = r; bestK = k; }
      });

      return `
        <tr>
          <td>
            <div style="font-weight:700; color:var(--ink-primary);">${cw.name}</div>
            <div style="font-size:0.74rem; color:var(--ink-muted); max-width:340px;">${cw.desc}</div>
          </td>
          <td class="num" style="white-space:nowrap;">${cw.start}<br/>→ ${cw.end}</td>
          <td class="num ${cRes.cumPct >= 0 ? 'pos' : 'neg'}"><strong>${fmtPct(cRes.cumPct, 1, true)}</strong></td>
          <td class="num neg"><strong>${fmtPct(cRes.mddPct, 1)}</strong></td>
          <td class="num neg">${fmtMoneyCompact(dollarImpact)}</td>
          <td class="num ${bRes.cumPct >= 0 ? 'pos' : 'neg'}">${fmtPct(bRes.cumPct, 1, true)}</td>
          <td class="num neg">${fmtPct(spRes.cumPct, 1, true)}</td>
          <td class="num pos"><strong>${fmtPct(alphaVsSp, 1, true)}</strong></td>
          <td><span class="badge badge-jade">${meta[bestK].name} (${fmtPct(bestR, 1, true)})</span></td>
        </tr>
      `;
    }).join('');
  }

  // =========================================================================
  // Chart.js Helper
  // =========================================================================
  function lineChartOptions(unitSuffix = '%') {
    return {
      responsive: true,
      maintainAspectRatio: false,
      interaction: { mode: 'index', intersect: false },
      scales: {
        x: { ticks: { maxTicksLimit: 10, font: { family: "'JetBrains Mono', monospace", size: 11 } }, grid: { display: false } },
        y: {
          ticks: { callback: v => `${v}${unitSuffix}`, font: { family: "'JetBrains Mono', monospace", size: 11 } },
          grid: { color: '#EEECE5' },
        },
      },
      plugins: { legend: { position: 'top', labels: { boxWidth: 10, font: { size: 11 } } } },
    };
  }

  function renderOrUpdateChart(canvasId, config) {
    const canvas = document.getElementById(canvasId);
    if (!canvas || typeof Chart === 'undefined') return;
    if (state.charts[canvasId]) {
      state.charts[canvasId].destroy();
    }
    state.charts[canvasId] = new Chart(canvas.getContext('2d'), config);
  }

  // =========================================================================
  // Print PDF Proposal Handler
  // =========================================================================
  function prepareAndPrintProposal() {
    if (!state.renderedTabs.has('macro')) {
      renderMacroPanel();
      state.renderedTabs.add('macro');
    }
    if (!state.renderedTabs.has('analog')) {
      renderAnalogPanel();
      state.renderedTabs.add('analog');
    }
    if (!state.renderedTabs.has('backtest')) {
      renderBacktestPanel();
      state.renderedTabs.add('backtest');
    }

    const clientName = document.getElementById('input-client-name').value || '尊貴私人銀行客戶';
    const metrics = computePortfolioAnalytical(state.weights);
    const prodRows = buildProductRows();
    const monthlyInc = prodRows.reduce((a, r) => a + r.monthlyIncome, 0);
    const yldPct = (monthlyInc * 12) / Math.max(1, state.capital) * 100;

    document.getElementById('print-proposal-summary').innerHTML = `
      <div style="display:flex; justify-content:space-between; align-items:flex-start; gap:16px; flex-wrap:wrap;">
        <div>
          <div style="font-size:10px; text-transform:uppercase; letter-spacing:0.08em; color:#9A7432; font-weight:700;">CONFIDENTIAL PRIVATE WEALTH INVESTMENT PROPOSAL</div>
          <h2 style="margin:2px 0 4px; font-family:var(--font-serif); font-size:17px;">${clientName} — 專屬資產配置與宏觀投資建議書</h2>
          <div style="font-size:11px; color:#475569;">報告生成時間：${new Date().toLocaleString('zh-HK')} · 市場數據基準：${state.data.metadata.updated_hkt}</div>
        </div>
        <div style="text-align:right; font-size:11px;">
          <div><strong>投資本金：</strong>${fmtMoney(state.capital)}</div>
          <div><strong>52年實測年化 / 夏普比率：</strong>${fmtPct(metrics.histCagr)} / ${metrics.histSharpe.toFixed(2)}（標普 ${metrics.benchSpSharpe.toFixed(2)}）</div>
          <div><strong>預期回報 (CMA) / 預估月現金流：</strong>${fmtPct(metrics.expRet)} / ${fmtMoney(monthlyInc)}（年化 ${yldPct.toFixed(2)}%）</div>
        </div>
      </div>
    `;

    setTimeout(() => {
      Object.values(state.charts).forEach(ch => {
        try { ch.resize(); } catch (_) {}
      });
      window.print();
    }, 220);
  }

  // =========================================================================
  // Orchestration & Event Wiring
  // =========================================================================
  function recomputeAll() {
    updateCapitalHelpers();
    if (!state.manualOverride) {
      state.weights = optimizePortfolio();
    }
    renderManualWeightSliders();
    renderAllocatorOutputsOnly();
    if (state.renderedTabs.has('analog')) renderAnalogComparisonCharts();
    if (state.renderedTabs.has('backtest')) renderBacktestPanel();
  }

  function applyPreset(name) {
    state.manualOverride = false;
    if (name === 'max_sharpe') {
      state.targetRet = 8.2;
      state.maxDd = 22;
      state.monthlyCf = Math.round(state.capital * 0.040 / 12 / 1000) * 1000;
      state.allowCapDist = true;
      state.useEamDynamic = true;
    } else if (name === 'alpha_beat_index') {
      state.targetRet = 9.4;
      state.maxDd = 26;
      state.monthlyCf = Math.round(state.capital * 0.028 / 12 / 1000) * 1000;
      state.allowCapDist = false;
      state.useEamDynamic = true;
    } else if (name === 'income') {
      state.targetRet = 6.5;
      state.maxDd = 14;
      state.monthlyCf = Math.round(state.capital * 0.052 / 12 / 1000) * 1000;
      state.allowCapDist = true;
      state.useEamDynamic = true;
    } else if (name === 'uhnw_cashflow') {
      state.currency = 'HKD';
      state.capital = 50000000;
      state.targetRet = 7.8;
      state.maxDd = 20;
      state.monthlyCf = 220000;
      state.allowCapDist = true;
      state.useEamDynamic = true;
      document.getElementById('ccy-hkd').classList.add('active');
      document.getElementById('ccy-usd').classList.remove('active');
      document.getElementById('input-capital').value = state.capital;
    }

    document.getElementById('input-target-ret').value = state.targetRet;
    document.getElementById('val-target-ret').textContent = `${state.targetRet.toFixed(1)}%`;
    document.getElementById('input-max-dd').value = state.maxDd;
    document.getElementById('val-max-dd').textContent = `-${state.maxDd.toFixed(1)}%`;
    document.getElementById('input-monthly-cf').value = state.monthlyCf;
    document.getElementById('chk-allow-cap-dist').checked = state.allowCapDist;
    document.getElementById('chk-eam-dynamic').checked = state.useEamDynamic;

    document.querySelectorAll('.preset-btn').forEach(b => b.classList.toggle('active', b.dataset.preset === name));
    recomputeAll();
  }

  function bindEvents() {
    // Tab Switching
    document.querySelectorAll('.nav-tab').forEach(btn => {
      btn.addEventListener('click', () => {
        const target = btn.dataset.tab;
        state.activeTab = target;
        document.querySelectorAll('.nav-tab').forEach(b => b.classList.toggle('active', b.dataset.tab === target));
        document.querySelectorAll('.tab-panel').forEach(p => p.classList.toggle('active', p.id === `panel-${target}`));

        if (target === 'macro' && !state.renderedTabs.has('macro')) {
          renderMacroPanel();
          state.renderedTabs.add('macro');
        } else if (target === 'analog') {
          if (!state.renderedTabs.has('analog')) {
            renderAnalogPanel();
            state.renderedTabs.add('analog');
          } else {
            renderAnalogComparisonCharts();
          }
        } else if (target === 'backtest') {
          renderBacktestPanel();
          state.renderedTabs.add('backtest');
        }
      });
    });

    // Presets
    document.querySelectorAll('.preset-btn').forEach(btn => {
      btn.addEventListener('click', () => applyPreset(btn.dataset.preset));
    });

    // Currency Toggle
    document.getElementById('ccy-hkd').addEventListener('click', () => {
      if (state.currency === 'HKD') return;
      state.currency = 'HKD';
      state.capital = Math.round(state.capital * USD_HKD / 100000) * 100000;
      state.monthlyCf = Math.round(state.monthlyCf * USD_HKD / 1000) * 1000;
      document.getElementById('ccy-hkd').classList.add('active');
      document.getElementById('ccy-usd').classList.remove('active');
      document.getElementById('input-capital').value = state.capital;
      document.getElementById('input-monthly-cf').value = state.monthlyCf;
      recomputeAll();
    });

    document.getElementById('ccy-usd').addEventListener('click', () => {
      if (state.currency === 'USD') return;
      state.currency = 'USD';
      state.capital = Math.round(state.capital / USD_HKD / 50000) * 50000;
      state.monthlyCf = Math.round(state.monthlyCf / USD_HKD / 500) * 500;
      document.getElementById('ccy-usd').classList.add('active');
      document.getElementById('ccy-hkd').classList.remove('active');
      document.getElementById('input-capital').value = state.capital;
      document.getElementById('input-monthly-cf').value = state.monthlyCf;
      recomputeAll();
    });

    // Numeric & Range Inputs
    document.getElementById('input-capital').addEventListener('input', e => {
      const v = Number(e.target.value);
      if (v >= 10000) {
        state.capital = v;
        recomputeAll();
      }
    });

    document.getElementById('input-target-ret').addEventListener('input', e => {
      state.targetRet = Number(e.target.value);
      state.manualOverride = false;
      document.getElementById('val-target-ret').textContent = `${state.targetRet.toFixed(1)}%`;
      recomputeAll();
    });

    document.getElementById('input-max-dd').addEventListener('input', e => {
      state.maxDd = Number(e.target.value);
      state.manualOverride = false;
      document.getElementById('val-max-dd').textContent = `-${state.maxDd.toFixed(1)}%`;
      recomputeAll();
    });

    document.getElementById('input-monthly-cf').addEventListener('input', e => {
      const v = Number(e.target.value);
      if (v >= 0) {
        state.monthlyCf = v;
        state.manualOverride = false;
        recomputeAll();
      }
    });

    document.getElementById('chk-eam-dynamic').addEventListener('change', e => {
      state.useEamDynamic = e.target.checked;
      state.manualOverride = false;
      recomputeAll();
    });

    document.getElementById('chk-macro-tilt').addEventListener('change', e => {
      state.useMacroTilt = e.target.checked;
      state.manualOverride = false;
      recomputeAll();
    });

    document.getElementById('chk-allow-cap-dist').addEventListener('change', e => {
      state.allowCapDist = e.target.checked;
      state.manualOverride = false;
      recomputeAll();
    });

    document.getElementById('btn-reset-optimal').addEventListener('click', () => {
      state.manualOverride = false;
      recomputeAll();
    });

    // Apply Analog Composite Blend button in Tab 3
    document.getElementById('btn-apply-analog-weights').addEventListener('click', () => {
      const opt = state.data.analog_engine.composite_optimal_weights;
      state.manualOverride = true;
      state.data.asset_keys.forEach(k => {
        state.weights[k] = 0.5 * (state.weights[k] || 0) + 0.5 * (opt[k] / 100);
      });
      const s = Object.values(state.weights).reduce((a, b) => a + b, 0) || 1;
      state.data.asset_keys.forEach(k => { state.weights[k] /= s; });
      renderManualWeightSliders();
      renderAllocatorOutputsOnly();
      renderAnalogComparisonCharts();
      if (state.renderedTabs.has('backtest')) renderBacktestPanel();
    });

    // Backtest Strategy Mode / Horizon / Scale / Rebal Toggles
    document.querySelectorAll('#bt-mode-toggle button').forEach(btn => {
      btn.addEventListener('click', () => {
        state.useEamDynamic = btn.dataset.mode === 'dynamic';
        document.getElementById('chk-eam-dynamic').checked = state.useEamDynamic;
        document.querySelectorAll('#bt-mode-toggle button').forEach(b => b.classList.toggle('active', b === btn));
        renderAllocatorOutputsOnly();
        renderBacktestPanel();
      });
    });

    document.querySelectorAll('#bt-horizon-toggle button').forEach(btn => {
      btn.addEventListener('click', () => {
        state.btYears = Number(btn.dataset.years);
        document.querySelectorAll('#bt-horizon-toggle button').forEach(b => b.classList.toggle('active', b === btn));
        renderBacktestPanel();
      });
    });

    document.querySelectorAll('#bt-scale-toggle button').forEach(btn => {
      btn.addEventListener('click', () => {
        state.btScale = btn.dataset.scale;
        document.querySelectorAll('#bt-scale-toggle button').forEach(b => b.classList.toggle('active', b === btn));
        renderBacktestPanel();
      });
    });

    document.querySelectorAll('#bt-rebal-toggle button').forEach(btn => {
      btn.addEventListener('click', () => {
        state.btRebalMonths = Number(btn.dataset.rebal);
        document.querySelectorAll('#bt-rebal-toggle button').forEach(b => b.classList.toggle('active', b === btn));
        renderBacktestPanel();
      });
    });

    // One-Click PDF Proposal
    document.getElementById('btn-print-pdf').addEventListener('click', prepareAndPrintProposal);
  }

  // =========================================================================
  // Bootstrap Application
  // =========================================================================
  async function init() {
    try {
      const resp = await fetch('data/market_macro_data.json', { cache: 'no-cache' });
      if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
      state.data = await resp.json();

      renderHeaderAndTicker();
      bindEvents();
      recomputeAll();
      state.renderedTabs.add('allocator');
    } catch (err) {
      console.error('Failed to load market_macro_data.json:', err);
      document.querySelector('.main-wrap').innerHTML = `
        <div class="callout callout-amber">
          <h4>無法載入市場與宏觀數據 (public/data/market_macro_data.json)</h4>
          <p>錯誤詳情：${err.message}。請確認已執行 <code>python3 scripts/update_daily_data.py</code> 或透過靜態網頁伺服器開啟本站。</p>
        </div>
      `;
    }
  }

  document.addEventListener('DOMContentLoaded', init);
})();
