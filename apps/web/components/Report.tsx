'use client';
import { useState } from 'react';
import { api, useApp } from '@/lib/client';
import type { Key } from '@/lib/i18n';
import { Dialog } from './ui';
const REASONS = ['child_safety', 'violence', 'harassment', 'sexual_content', 'self_harm', 'spam', 'impersonation', 'other'];
export function ReportDialog({ kind, id, onClose }: { kind: 'post' | 'comment' | 'message' | 'user'; id: string; onClose(): void }) {
  const { t, toast, fail } = useApp();
  const [reason, setReason] = useState(''), [details, setDetails] = useState(''), [busy, setBusy] = useState(false);
  return <Dialog title={t('report_title')} onClose={onClose}>
    <div className="stack" role="radiogroup" style={{ gap: '.6rem' }}>{REASONS.map((r) => <label key={r} className="check"><input type="radio" name="reason" checked={reason === r} onChange={() => setReason(r)} />{t(`r_${r}` as Key)}</label>)}</div>
    <label className="field">{t('report_details')}<textarea rows={3} maxLength={1000} value={details} onChange={(e) => setDetails(e.target.value)} /></label>
    <p className="small mute">{t('report_note')}</p>
    <div className="row end"><button className="btn" onClick={onClose}>{t('cancel')}</button><button className="btn main" disabled={!reason || busy} aria-busy={busy} onClick={async () => { setBusy(true); try { await api('POST', '/reports', { kind, id, reason, details }); toast(t('report_sent')); onClose(); } catch (e) { fail(e); setBusy(false); } }}>{t('report')}</button></div>
  </Dialog>;
}
