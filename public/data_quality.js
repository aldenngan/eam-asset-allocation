/* 數據異常報告：讀取 data/data_quality.json，於頁頂顯示狀態，點擊查看全部項目 */
(function () {
  'use strict';
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const LV = { error: ['dq-err', '錯誤'], warn: ['dq-warn', '警告'], info: ['dq-info', '資料'] };

  function render(q) {
    const host = document.getElementById('dq-status');
    if (!host) return;
    const s = q.summary || {};
    const cls = s.error ? 'dq-err' : s.warn ? 'dq-warn' : 'dq-ok';
    const label = s.error ? `${s.error} 項錯誤` : s.warn ? `${s.warn} 項警告` : '正常';
    host.innerHTML = `數據狀態：<button type="button" class="dq-badge ${cls}" id="dq-open">${label}</button>`;
    document.getElementById('dq-open').addEventListener('click', () => open(q));
  }

  function open(q) {
    let m = document.getElementById('dq-modal');
    if (!m) {
      m = document.createElement('div');
      m.id = 'dq-modal';
      m.className = 'dq-modal';
      document.body.appendChild(m);
      m.addEventListener('click', ev => { if (ev.target === m || ev.target.closest('.dq-close')) m.hidden = true; });
      document.addEventListener('keydown', ev => { if (ev.key === 'Escape') m.hidden = true; });
    }
    const s = q.summary || {};
    const rows = (q.items || []).map(i => `<tr><td><span class="dq-badge ${LV[i.level][0]}">${LV[i.level][1]}</span></td><td>${esc(i.area)}</td><td><strong>${esc(i.item)}</strong></td><td>${esc(i.msg)}</td></tr>`).join('');
    m.innerHTML = `<div class="dq-dialog" role="dialog" aria-label="數據異常報告">
      <div class="dq-head"><div><h3>數據異常報告</h3><div class="etf-sub">檢查時間：${esc(q.generated_hkt)} · 每日數據更新後自動檢查及時性、完整性、合理性及一致性</div></div><button type="button" class="dq-close" aria-label="關閉">✕</button></div>
      <div class="dq-sum"><span class="dq-badge dq-err">錯誤 ${s.error || 0}</span><span class="dq-badge dq-warn">警告 ${s.warn || 0}</span><span class="dq-badge dq-info">資料 ${s.info || 0}</span></div>
      <p class="etf-sub">錯誤：數據可能有誤，相關數字已標示或不顯示；警告：數據未有更新或需要留意；資料：沒有官方數據來源的項目，網頁顯示「沒有數據」。網頁不會自行估算或填補缺失數據。</p>
      ${rows ? `<div class="table-scroll" style="max-height:60vh"><table class="data-table dq-table"><thead><tr><th>級別</th><th>範疇</th><th>項目</th><th>說明</th></tr></thead><tbody>${rows}</tbody></table></div>` : '<p>今日所有檢查均通過。</p>'}
    </div>`;
    m.hidden = false;
  }

  fetch('data/data_quality.json', { cache: 'no-cache' })
    .then(r => (r.ok ? r.json() : null))
    .then(q => {
      if (q) render(q);
      else { const h = document.getElementById('dq-status'); if (h) h.innerHTML = '數據狀態：<span class="dq-badge dq-warn">沒有檢查報告</span>'; }
    })
    .catch(() => {});
})();
