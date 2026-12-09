# 香港證監會第4/9類 EAM 智能資產配置與宏觀決策平台

> 永久線上網址：**https://aldenngan.github.io/eam-asset-allocation/**

專為香港高淨值私銀及證監會第 4 類（就證券提供意見）/ 第 9 類（提供資產管理）持牌外部資產管理人 (EAM) 打造之純靜態智能投研與資產配置決策平台。

## 核心模組

1. **客戶配置引擎與香港實盤產品映射**
   - 支援 HKD / USD 本金、目標年化回報、可承受最大歷史回撤與每月要求現金流實時多目標優化。
   - 覆蓋 9 大資產類別（美股核心、美股科技、港股/國際股、美元投資級債/直債階梯、美國長債/TIPS、高收益/多元收益基金、實物黃金、REITs/基建、美元/港元貨幣基金）。
   - 映射至香港主流基金公司實盤產品（PIMCO GIS Income、安聯收益及增長、摩根全方位入息、聯博美國收益、貝萊德動力高息、富達環球股息、富蘭克林入息、南方東英美元貨幣 ETF、CSPX/VOO、JEPI、2840.HK/GLD、2800.HK 等，附 ISIN 與參考年息）。
   - 內置 SFC 適當性診斷、「從資本中派息」實時佔比與風險披露，以及一鍵列印 A4 專業 PDF 建議書。
2. **美國宏觀監測與官方 FOMC 點陣圖 (SEP)**
   - 自動拉取 FRED 13 項核心宏觀數據與美國聯儲局最新官方 Summary of Economic Projections (SEP) 及個別委員點陣圖。
3. **未來 12 個月行情預判與 50 年歷史週期類比**
   - 以 7 維標準化宏觀特徵遍歷 1975 年至今逾 50 年真實數據，定位 Top 3 最相似歷史週期，對比次年各類資產真實回報及「當時最佳配置方案」與當前方案。
4. **50+ 年跨週期回測與 6 大金融危機壓力測試**
   - 支援近 30 年 / 40 年 / 50+ 年全週期（1975–最新）淨值曲線（對數/線性）與水下回撤圖，並即時測算 1979–1982 沃爾克加息、1987 黑色星期一、2000 科網泡沫、2008 金融海嘯、2020 新冠衝擊與 2022 股債雙殺之組合表現。

## 每日自動數據管線

- 腳本：`scripts/update_daily_data.py`（零第三方依賴，Python 3 標準庫 + `curl`）
- 排程：`.github/workflows/daily-update.yml` 每個交易日 **22:00 UTC（香港時間 06:00 HKT）** 自動拉取：
  - **FRED**（預設 curl User-Agent）：`CPIAUCSL`, `CPILFESL`, `PCEPILFE`, `UNRATE`, `PAYEMS`, `GDPC1`, `A191RL1Q225SBEA`, `FEDFUNDS`, `GS10`, `GS2`, `TB3MS`, `BAA`, `BAMLH0A0HYM2`
  - **Yahoo Finance**（瀏覽器 User-Agent）：`^GSPC`, `^SP500TR`, `^IXIC`, `^HSI`, `GC=F`, `^TNX`, `AGG`, `TLT`, `HYG`, `EFA`, `VNQ`, `SPY`, `JEPI`, `2800.HK`
  - **聯儲局官網**：自動偵測最新 FOMC SEP 與 Dot Plot 表格
  - 結合 1975 年起 LBMA 黃金、FTSE NAREIT、MSCI EAFE 與標普/納指歷史基準，輸出 `public/data/market_macro_data.json` 並自動部署至 GitHub Pages。

## 免責與合規聲明

本平台僅供專業投資者及合規投資研究參考，並不構成對任何個人或機構之要約或投資招攬。過往表現及歷史回測不代表未來回報；部分收息基金可酌情從資本中或實際上從資本中派息，可能導致每股資產淨值即時減少。
