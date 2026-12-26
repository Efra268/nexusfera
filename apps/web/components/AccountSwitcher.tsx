'use client';
import { Check, LogIn, Plus, UserCircle, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import { api, useApp } from '@/lib/client';
import { Seal } from './Seal';
import { Avatar, Dialog, Req } from './ui';

type Acc = { id: string; handle: string; name: string; avatar_id: string | null; verified: any; active: boolean };

/**
 * Multiple accounts on one device. Each account keeps its own server session; the device remembers
 * them all and chooses which is active, so switching never asks for the password again and the
 * other accounts stay signed in. Adding one asks for its credentials once; removing one signs it out.
 */
export function AccountSwitcher() {
  const { t, me, fail } = useApp();
  const [open, setOpen] = useState(false);
  const [adding, setAdding] = useState(false);
  const [accounts, setAccounts] = useState<Acc[] | null>(null);
  const [f, setF] = useState({ email: '', password: '' });
  const [busy, setBusy] = useState(false);

  const load = async () => { try { setAccounts((await api('GET', '/auth/accounts')).accounts); } catch { setAccounts([]); } };
  useEffect(() => { if (open) load(); }, [open]);

  const switchTo = async (id: string) => { try { await api('POST', '/auth/switch', { id }); location.href = '/home'; } catch (e) { fail(e); } };
  const remove = async (id: string) => { try { await api('POST', '/auth/accounts/remove', { id }); if (id === me.id) location.href = '/'; else load(); } catch (e) { fail(e); } };
  const add = async (e: React.FormEvent) => { e.preventDefault(); setBusy(true); try { await api('POST', '/auth/accounts/add', f); location.href = '/home'; } catch (x) { fail(x); setBusy(false); } };

  return <>
    <button className="btn slim" onClick={() => setOpen(true)}><UserCircle size={16} />{t('switch_account')}</button>
    {open && <Dialog title={t('your_accounts')} onClose={() => { setOpen(false); setAdding(false); }}>
      <ul className="stack" style={{ gap: '.3rem', listStyle: 'none', padding: 0 }}>
        {(accounts ?? []).map((a) => <li key={a.id} className="row" style={{ gap: '.5rem' }}>
          <button className="row grow" style={{ gap: '.6rem', background: 'none', border: 0, textAlign: 'left', cursor: a.active ? 'default' : 'pointer', padding: '.3rem' }} disabled={a.active} onClick={() => switchTo(a.id)}>
            <Avatar p={a} size={38} link={false} />
            <span className="grow clip"><strong style={{ fontWeight: 600 }}>{a.name}<Seal v={a.verified} /></strong><br /><span className="small mute">@{a.handle}</span></span>
            {a.active && <span className="good small" style={{ whiteSpace: 'nowrap' }}><Check size={15} /> {t('active')}</span>}
          </button>
          <button className="icon" aria-label={t('remove')} title={t('remove')} onClick={() => remove(a.id)}><X size={16} /></button>
        </li>)}
      </ul>
      {!adding
        ? <button className="btn" onClick={() => setAdding(true)}><Plus size={16} />{t('add_account')}</button>
        : <form className="stack" onSubmit={add}>
          <p className="small mute">{t('add_account_hint')}</p>
          <label className="field"><Req>{t('email')}</Req><input type="email" required value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} autoComplete="email" /></label>
          <label className="field"><Req>{t('password')}</Req><input type="password" required value={f.password} onChange={(e) => setF({ ...f, password: e.target.value })} autoComplete="current-password" /></label>
          <div className="row end"><button type="button" className="btn" onClick={() => setAdding(false)}>{t('cancel')}</button><button className="btn main" disabled={busy || !f.email || !f.password} aria-busy={busy}><LogIn size={16} />{t('sign_in')}</button></div>
        </form>}
    </Dialog>}
  </>;
}
