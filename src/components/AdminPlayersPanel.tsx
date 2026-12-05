import React, { useEffect, useMemo, useState } from 'react';

/**
 * 版主後台：學員管理（不需要登入學員帳號）
 * 列出全班學員與總資產，可「重置」回 5,000 萬或「永久刪除」。總資產異常（超過 3 倍或低於 0）會標紅。
 */
interface Row { studentName: string; teamName?: string; netAssetValue?: number; totalReturnPct?: number; positions?: any[] }

const money = (v: number) => `NT$ ${Math.round(v).toLocaleString()}`;

export function AdminPlayersPanel({ token, onUnauthorized }: { token: string; onUnauthorized: () => void }) {
  const [list, setList] = useState<Row[] | null>(null);
  const [q, setQ] = useState('');
  const [err, setErr] = useState<string | null>(null);
  const [msg, setMsg] = useState<string | null>(null);
  const [confirm, setConfirm] = useState<{ row: Row; kind: 'reset' | 'delete' } | null>(null);
  const [typed, setTyped] = useState('');
  const [busy, setBusy] = useState(false);

  const load = async () => {
    setErr(null);
    try {
      const j = await fetch('/api/players', { cache: 'no-store' }).then(r => r.json());
      setList(j.players || []);
    } catch (e: any) {
      setErr('讀取學員清單失敗：' + e.message);
    }
  };
  useEffect(() => { load(); }, []);

  const rows = useMemo(() => {
    const s = q.trim().toLowerCase();
    return (list || [])
      .filter(r => !s || r.studentName.toLowerCase().includes(s) || (r.teamName || '').toLowerCase().includes(s))
      .sort((a, b) => (b.netAssetValue || 0) - (a.netAssetValue || 0));
  }, [list, q]);
  const abnormal = (r: Row) => (r.netAssetValue || 0) > 150_000_000 || (r.netAssetValue || 0) < 0;

  const run = async () => {
    if (!confirm) return;
    setBusy(true);
    setErr(null);
    try {
      const url = confirm.kind === 'delete' ? '/api/admin/players/delete' : '/api/admin/players/reset';
      const r = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` }, body: JSON.stringify({ name: confirm.row.studentName }) });
      if (r.status === 401) { onUnauthorized(); return; }
      const j = await r.json().catch(() => ({}));
      if (!r.ok || j.ok === false) throw new Error(j.error || `HTTP ${r.status}`);
      setMsg(confirm.kind === 'delete' ? `已永久刪除「${confirm.row.studentName}」` : `已把「${confirm.row.studentName}」重置為 5,000 萬`);
      setConfirm(null);
      setTyped('');
      await load();
    } catch (e: any) {
      setErr((confirm.kind === 'delete' ? '刪除失敗：' : '重置失敗：') + e.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="p-4 space-y-3">
      <div className="flex gap-2">
        <input value={q} onChange={e => setQ(e.target.value)} placeholder="搜尋姓名或組別" className="flex-1 min-h-[44px] rounded-xl border border-slate-300 px-3 text-[15px]" />
        <button type="button" onClick={load} className="px-3 rounded-xl border bg-white font-bold text-sm">重新整理</button>
      </div>
      {msg && <div className="text-sm font-bold text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-xl p-2.5">✅ {msg}</div>}
      {err && <div className="text-sm font-bold text-rose-700 bg-rose-50 border border-rose-200 rounded-xl p-2.5">❌ {err}</div>}
      {list === null && !err && <div className="text-slate-500">讀取中…</div>}
      {list && <div className="text-[12px] text-slate-500">共 {list.length} 位學員，依總資產排序；總資產超過 1.5 億或低於 0 會標紅。</div>}
      <div className="space-y-1.5">
        {rows.map(r => (
          <div key={r.studentName} className={`rounded-xl border px-3 py-2.5 flex items-center gap-2 flex-wrap ${abnormal(r) ? 'border-rose-300 bg-rose-50' : 'border-slate-200 bg-white'}`}>
            <div className="min-w-0 flex-1">
              <div className="font-black text-[15px] text-slate-900">{r.studentName}{abnormal(r) && <span className="ml-2 text-[12px] text-rose-700">⚠ 數字異常</span>}</div>
              <div className="text-[12px] text-slate-500 font-mono whitespace-nowrap">{money(r.netAssetValue || 0)}（{(r.totalReturnPct || 0) >= 0 ? '+' : ''}{(r.totalReturnPct || 0).toFixed(2)}%）・{(r.positions || []).length} 筆持倉</div>
            </div>
            <button type="button" onClick={() => { setConfirm({ row: r, kind: 'reset' }); setTyped(''); setMsg(null); }} className="px-3 py-1.5 rounded-lg border border-blue-200 bg-blue-50 text-blue-800 font-bold text-[13px]">重置</button>
            <button type="button" onClick={() => { setConfirm({ row: r, kind: 'delete' }); setTyped(''); setMsg(null); }} className="px-3 py-1.5 rounded-lg border border-rose-200 bg-rose-50 text-rose-700 font-bold text-[13px]">刪除</button>
          </div>
        ))}
      </div>

      {confirm && (
        <div className="fixed inset-0 z-[200] bg-slate-950/60 flex items-center justify-center p-4" onClick={() => !busy && setConfirm(null)}>
          <div className="w-full max-w-sm rounded-2xl bg-white p-5 space-y-3" onClick={e => e.stopPropagation()}>
            <div className="text-[18px] font-black">{confirm.kind === 'delete' ? '永久刪除學員' : '重置學員帳戶'}</div>
            <div className="text-[14px] text-slate-700 leading-relaxed">
              {confirm.kind === 'delete'
                ? <>將永久刪除「<b>{confirm.row.studentName}</b>」的帳號、持倉與交易紀錄，<b className="text-rose-700">無法復原</b>。他之後要參加需重新註冊。</>
                : <>將「<b>{confirm.row.studentName}</b>」的持倉全部清空、資產還原為 5,000 萬。帳號與密碼保留。</>}
            </div>
            <div className="text-[13px] text-slate-600">請輸入學員姓名「{confirm.row.studentName}」確認：</div>
            <input value={typed} onChange={e => setTyped(e.target.value)} className="w-full min-h-[44px] rounded-xl border border-slate-300 px-3 text-[15px]" />
            <div className="grid grid-cols-2 gap-2">
              <button type="button" disabled={busy} onClick={() => setConfirm(null)} className="min-h-[46px] rounded-xl border font-bold">取消</button>
              <button type="button" disabled={busy || typed.trim() !== confirm.row.studentName} onClick={run}
                className={`min-h-[46px] rounded-xl font-black text-white disabled:opacity-40 ${confirm.kind === 'delete' ? 'bg-rose-600' : 'bg-blue-600'}`}>
                {busy ? '處理中…' : confirm.kind === 'delete' ? '確定刪除' : '確定重置'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
