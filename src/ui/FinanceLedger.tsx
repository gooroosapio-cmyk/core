import { useState } from 'react';
import { useApp } from '../core/AppContext';
import { accountsOf, authorityMap, monthView, saveAccount, saveTransaction, setAuthority, transactionsCsv, txsOf } from '../core/finance';
import { download } from '../core/exporter';
import { financeMonths, type PrismeCtx } from '../core/prisme';
import { ACCOUNT_KIND_LABEL, BASE_CURRENCY, TX_KIND_LABEL, balanceAt, type AccountKind, type TxKind } from '../domain/finance';
import { fmtDay } from '../domain/dates';
import { fmtNum } from '../domain/metrics';

const parseAmount = (s: string) => (s.trim() === '' ? NaN : Number(s.replace(/\s/g, '').replace(',', '.')));

/**
 * Finance P1 (§11.4) : comptes manuels, transactions, transferts internes liés, catégories, source qui fait foi, export.
 * Aucun accès bancaire ni ordre de paiement.
 */
export function FinanceLedger({ ctx, today, month }: { ctx: PrismeCtx; today: string; month: string }) {
  const { repo } = useApp();
  const accounts = accountsOf(ctx.accounts);
  const txs = txsOf(ctx.transactions, accounts);
  const totals = financeMonths(ctx).find((j) => j.data.month === month && j.data.status !== 'forecast');
  const auth = authorityMap(ctx.financeSetting);
  const view = monthView(month, totals, accounts, txs, auth[month]);
  const monthTx = txs.filter((t) => t.date.slice(0, 7) === month).sort((a, b) => b.date.localeCompare(a.date));
  const name = (id?: string | null) => accounts.find((a) => a.id === id)?.label ?? '—';
  const [msg, setMsg] = useState<string | null>(null);
  const flows = view.flows;

  return (
    <>
      <section className="byk-card" aria-labelledby="fin-acc"><h2 id="fin-acc" className="byk-sub">Comptes</h2>
        {accounts.length === 0 ? <p className="byk-muted">Aucun compte. Ajoute tes comptes à la main (aucune connexion bancaire).</p> : (
          <div className="byk-gridwrap"><table className="byk-table"><thead><tr><th>Compte</th><th>Type</th><th>Devise</th><th>Solde au {fmtDay(today)}</th></tr></thead>
            <tbody>{accounts.map((a) => <tr key={a.id}><td>{a.label}{a.status === 'closed' ? ' (clôturé)' : ''}</td><td>{ACCOUNT_KIND_LABEL[a.kind]}</td><td>{a.currency}</td><td>{fmtNum(balanceAt(a, txs, today))}</td></tr>)}</tbody></table></div>
        )}
        {accounts.some((a) => a.currency !== BASE_CURRENCY) && <p className="byk-small byk-muted">Comptes hors FCFA : affichés à part, non consolidés (aucune conversion documentée).</p>}
        <AccountForm today={today} onSave={async (a) => { await saveAccount(repo, a); setMsg('Compte enregistré localement'); }} />
      </section>

      {accounts.length > 0 && (
        <section className="byk-card" aria-labelledby="fin-tx"><h2 id="fin-tx" className="byk-sub">Transactions de {month}</h2>
          <TxForm accounts={accounts} today={today} categories={[...new Set(txs.map((t) => t.category).filter(Boolean) as string[])].sort()}
            onSave={async (t) => { await saveTransaction(repo, accounts, t, today); setMsg('Transaction enregistrée localement'); }} />
          {monthTx.length === 0 ? <p className="byk-muted">Aucune transaction ce mois-ci.</p> : (
            <div className="byk-gridwrap"><table className="byk-table"><thead><tr><th>Date</th><th>Type</th><th>Montant</th><th>Compte</th><th>Catégorie</th><th><span className="byk-sr">Actions</span></th></tr></thead>
              <tbody>{monthTx.map((t) => (
                <tr key={t.id}><td>{fmtDay(t.date)}</td><td>{TX_KIND_LABEL[t.kind]}</td><td>{fmtNum(t.amount)}</td>
                  <td>{t.kind === 'transfer' ? `${name(t.accountId)} → ${name(t.toAccountId)}` : name(t.accountId)}</td><td>{t.kind === 'transfer' ? 'neutre' : t.category ?? 'Sans catégorie'}</td>
                  <td><button className="byk-btn byk-btn--ghost" onClick={() => void repo.trash(t.id).then(() => setMsg('Transaction mise à la corbeille'))}>Corbeille</button></td></tr>))}</tbody></table></div>
          )}
          {flows && flows.count > 0 && (
            <>
              <p>Revenus : <strong>{fmtNum(flows.income, 'FCFA')}</strong> · Dépenses nettes : <strong>{fmtNum(flows.expenses, 'FCFA')}</strong> · Épargne nette : <strong>{fmtNum(flows.savings, 'FCFA')}</strong> · Taux d'épargne : <strong>{flows.savingsRate == null ? 'non applicable' : `${flows.savingsRate} %`}</strong></p>
              <p className="byk-small byk-muted">{flows.transfers} transfert(s) interne(s) exclu(s) du flux consolidé (neutres). Remboursements déduits de la catégorie de dépense.{flows.otherCurrencies ? ` ${flows.otherCurrencies} transaction(s) hors FCFA non consolidée(s).` : ''}</p>
              {flows.categories.length > 0 && <div className="byk-gridwrap"><table className="byk-table" aria-label="Dépenses par catégorie (FIN04)"><thead><tr><th>Catégorie</th><th>Dépenses nettes (FCFA)</th></tr></thead>
                <tbody>{flows.categories.map((c) => <tr key={c.category}><td>{c.category}</td><td>{fmtNum(c.amount)}</td></tr>)}</tbody></table></div>}
            </>
          )}
          <div className="byk-toolbar"><button className="byk-btn" disabled={txs.length === 0} onClick={() => download(`byakugan-transactions-${today}.csv`, transactionsCsv(accounts, txs), 'text/csv')}>Exporter les transactions (CSV)</button></div>
        </section>
      )}

      {totals && flows && flows.count > 0 && (
        <section className="byk-card" aria-labelledby="fin-auth"><h2 id="fin-auth" className="byk-sub">Source qui fait foi pour {month}</h2>
          <p className="byk-small">Ce mois a des totaux saisis et des transactions. Ils ne sont jamais additionnés : choisis la source utilisée par les indicateurs et les bilans.</p>
          {view.conflict && <p className="byk-warning" role="status">Source non choisie : les totaux saisis sont retenus en attendant.</p>}
          <fieldset className="byk-fieldset"><legend>Source</legend>
            <label className="byk-radio"><input type="radio" name="auth" checked={view.source === 'totals' && !view.conflict} onChange={() => void setAuthority(repo, auth, month, 'totals')} /> Totaux saisis (revenus {fmtNum(typeof totals.data.income === 'number' ? totals.data.income : null)}, dépenses {fmtNum(typeof totals.data.expenses === 'number' ? totals.data.expenses : null)})</label>
            <label className="byk-radio"><input type="radio" name="auth" checked={view.source === 'transactions'} onChange={() => void setAuthority(repo, auth, month, 'transactions')} /> Transactions (revenus {fmtNum(flows.income)}, dépenses nettes {fmtNum(flows.expenses)})</label>
          </fieldset>
        </section>
      )}
      {msg && <p className="byk-small" role="status">{msg}</p>}
    </>
  );
}

function AccountForm({ today, onSave }: { today: string; onSave: (a: { label: string; kind: AccountKind; currency: string; openingBalance: number; openingDate: string; status: 'active' }) => Promise<void> }) {
  const [open, setOpen] = useState(false);
  const [f, setF] = useState({ label: '', kind: 'current' as AccountKind, currency: BASE_CURRENCY, balance: '', date: today });
  const [err, setErr] = useState<string | null>(null);
  if (!open) return <button className="byk-btn" onClick={() => setOpen(true)}>Ajouter un compte</button>;
  return (
    <form noValidate onSubmit={(e) => { e.preventDefault(); setErr(null);
      const b = parseAmount(f.balance);
      if (!Number.isFinite(b)) return setErr('Solde initial requis (négatif pour une dette).');
      void onSave({ label: f.label, kind: f.kind, currency: f.currency, openingBalance: b, openingDate: f.date, status: 'active' }).then(() => { setOpen(false); setF({ ...f, label: '', balance: '' }); }).catch((x) => setErr((x as Error).message)); }}>
      <div className="byk-row">
        <label className="byk-field byk-field--inline"><span>Nom du compte</span><input className="byk-input" value={f.label} onChange={(e) => setF({ ...f, label: e.target.value })} /></label>
        <label className="byk-field byk-field--inline"><span>Type</span><select className="byk-input" value={f.kind} onChange={(e) => setF({ ...f, kind: e.target.value as AccountKind })}>{Object.entries(ACCOUNT_KIND_LABEL).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></label>
        <label className="byk-field byk-field--inline"><span>Devise</span><input className="byk-input" value={f.currency} maxLength={3} onChange={(e) => setF({ ...f, currency: e.target.value.toUpperCase() })} /></label>
      </div>
      <div className="byk-row">
        <label className="byk-field byk-field--inline"><span>Solde initial{f.kind === 'debt' ? ' (négatif = montant dû)' : ''}</span><input className="byk-input" inputMode="decimal" value={f.balance} onChange={(e) => setF({ ...f, balance: e.target.value })} /></label>
        <label className="byk-field byk-field--inline"><span>Date du solde initial</span><input className="byk-input" type="date" max={today} value={f.date} onChange={(e) => setF({ ...f, date: e.target.value })} /></label>
      </div>
      <p className="byk-small byk-muted">Aucun identifiant ni secret bancaire n'est demandé ni stocké.</p>
      <p className="byk-error" role={err ? 'alert' : undefined}>{err}</p>
      <div className="byk-toolbar"><button className="byk-btn byk-btn--primary" type="submit">Enregistrer le compte</button><button type="button" className="byk-btn byk-btn--ghost" onClick={() => setOpen(false)}>Annuler</button></div>
    </form>
  );
}

function TxForm({ accounts, today, categories, onSave }: { accounts: { id: string; label: string }[]; today: string; categories: string[]; onSave: (t: { date: string; kind: TxKind; amount: number; accountId: string; toAccountId: string | null; category: string | null; note: string | null }) => Promise<void> }) {
  const [f, setF] = useState({ date: today, kind: 'expense' as TxKind, amount: '', accountId: accounts[0]?.id ?? '', toAccountId: '', category: '', note: '' });
  const [err, setErr] = useState<string | null>(null);
  return (
    <form noValidate onSubmit={(e) => { e.preventDefault(); setErr(null);
      void onSave({ date: f.date, kind: f.kind, amount: parseAmount(f.amount), accountId: f.accountId, toAccountId: f.kind === 'transfer' ? f.toAccountId : null, category: f.category || null, note: f.note || null })
        .then(() => setF({ ...f, amount: '', note: '' })).catch((x) => setErr((x as Error).message)); }}>
      <div className="byk-row">
        <label className="byk-field byk-field--inline"><span>Type</span><select className="byk-input" value={f.kind} onChange={(e) => setF({ ...f, kind: e.target.value as TxKind })}>{Object.entries(TX_KIND_LABEL).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></label>
        <label className="byk-field byk-field--inline"><span>Date</span><input className="byk-input" type="date" max={today} value={f.date} onChange={(e) => setF({ ...f, date: e.target.value })} /></label>
        <label className="byk-field byk-field--inline"><span>Montant</span><input className="byk-input" inputMode="decimal" value={f.amount} onChange={(e) => setF({ ...f, amount: e.target.value })} /></label>
      </div>
      <div className="byk-row">
        <label className="byk-field byk-field--inline"><span>{f.kind === 'transfer' ? 'Depuis' : 'Compte'}</span><select className="byk-input" value={f.accountId} onChange={(e) => setF({ ...f, accountId: e.target.value })}>{accounts.map((a) => <option key={a.id} value={a.id}>{a.label}</option>)}</select></label>
        {f.kind === 'transfer' ? (
          <label className="byk-field byk-field--inline"><span>Vers</span><select className="byk-input" value={f.toAccountId} onChange={(e) => setF({ ...f, toAccountId: e.target.value })}><option value="">Choisir…</option>{accounts.filter((a) => a.id !== f.accountId).map((a) => <option key={a.id} value={a.id}>{a.label}</option>)}</select></label>
        ) : (
          <label className="byk-field byk-field--inline"><span>Catégorie{f.kind === 'refund' ? ' (de la dépense remboursée)' : ''}</span><input className="byk-input" list="fin-cats" value={f.category} onChange={(e) => setF({ ...f, category: e.target.value })} />
            <datalist id="fin-cats">{categories.map((c) => <option key={c} value={c} />)}</datalist></label>
        )}
        <label className="byk-field byk-field--inline"><span>Note</span><input className="byk-input" value={f.note} onChange={(e) => setF({ ...f, note: e.target.value })} /></label>
      </div>
      {f.kind === 'transfer' && <p className="byk-small byk-muted">Un transfert interne crée deux mouvements liés (sortie et entrée) : soldes mis à jour, flux consolidé inchangé.</p>}
      <p className="byk-error" role={err ? 'alert' : undefined}>{err}</p>
      <button className="byk-btn byk-btn--primary" type="submit">Enregistrer la transaction</button>
    </form>
  );
}
