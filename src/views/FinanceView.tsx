import { useMemo, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { useSettings, useToday } from '../data/hooks';
import * as F from '../data/finance';
import type { Debtor, FinAccount, FinAccountKind, FinItem, FinItemKind, FinMove, FinMoveKind, RiskLevel } from '../data/types';
import { addDays } from '../domain/dates';
import {
  ASSET_ICONS, assetIcon,   ACCOUNT_KIND_ICON, ACCOUNT_KIND_LABEL, ASSET_CATEGORIES, balanceAt, convert, debtorSummary, expectedRecovery, INCOME_CATEGORIES, ITEM_KIND_LABEL,
  ITEM_KIND_PLURAL, lastMonths, monthlyTotals, MOVE_CATEGORIES, paidOf, pointDates, recoveryRate, remainingOf, RISK, spendBetween, wealthAt,
} from '../domain/finance';
import { CURRENCIES, fmtMoney, MAIN_CURRENCY, type Money } from '../domain/resources';
import { BarChart } from '../ui/Charts';
import { Measure } from '../ui/Measure';
import { Dialog, EmptyState, Icon, toast, type IconName } from '../ui/primitives';

type Tab = 'apercu' | 'comptes' | 'bilan' | 'debiteurs' | 'depenses';
const TABS: { key: Tab; label: string; icon: IconName }[] = [
  { key: 'apercu', label: 'Vue d’ensemble', icon: 'dashboard' }, { key: 'comptes', label: 'Comptes et points', icon: 'bank' },
  { key: 'bilan', label: 'Bilan', icon: 'layers' }, { key: 'debiteurs', label: 'Débiteurs', icon: 'handshake' }, { key: 'depenses', label: 'Dépenses', icon: 'receipt' },
];
const fd = (d: string) => new Date(d + 'T12:00:00Z').toLocaleDateString('fr-FR', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });
const fm = (ym: string) => new Date(ym + '-15T12:00:00Z').toLocaleDateString('fr-FR', { month: 'short', timeZone: 'UTC' }).replace('.', '');
const RISK_LETTER: Record<RiskLevel, string> = { 1: 'A', 2: 'B', 3: 'C', 4: 'D', 5: 'E' };
const pct = (r: number) => `${Math.round(r * 100)} %`;
const compact = (v: number) => new Intl.NumberFormat('fr-FR', { notation: 'compact', maximumFractionDigits: 1 }).format(v);

/** Liste de montants par devise, jamais additionnés entre devises. */
function Amounts({ list, empty = '—', sign }: { list: Money[]; empty?: string; sign?: '-' }) {
  if (!list.length) return <>{empty}</>;
  return <Measure text={list.map((m) => `${sign ?? ''}${fmtMoney(m.amount, m.currency)}`).join(' · ')} />;
}

function useFinance() {
  const accounts = F.useFinAccounts(), balances = F.useFinBalances(), items = F.useFinItems(), debtors = F.useDebtors(), moves = F.useFinMoves(), points = F.useFinPoints();
  return { accounts, balances, items, debtors, moves, points };
}

export function FinanceView() {
  const [params, setParams] = useSearchParams();
  const tab = (TABS.some((t) => t.key === params.get('v')) ? params.get('v') : 'apercu') as Tab;
  const choose = (t: Tab) => setParams(t === 'apercu' ? {} : { v: t }, { replace: true });
  const nav = useNavigate();
  const data = useFinance();
  const [dialog, setDialog] = useState<Dlg>(null);
  return (
    <div className="byk-view byk-fin">
      <header className="byk-viewhead">
        <div className="byk-viewhead__row">
          <div>
            <button type="button" className="byk-link byk-back" onClick={() => nav('/ressources')}><Icon name="arrow-left" size={16} />Ressources</button>
            <h1 className="byk-hand byk-viewhead__title"><span className="byk-highlight">Ressources financières</span></h1>
            <p className="byk-viewhead__date">Bilan, comptes, débiteurs et dépenses · sur cet appareil uniquement</p>
          </div>
          <div className="byk-viewhead__tools"><button type="button" className="byk-btn byk-btn--accent" onClick={() => setDialog({ point: true })}><Icon name="check" size={18} />Faire le point</button></div>
        </div>
      </header>
      <div className="byk-page">
        <div className="byk-tabs byk-fin__tabs" role="tablist" aria-label="Ressources financières">
          {TABS.map((t) => (
            <button key={t.key} type="button" role="tab" aria-selected={tab === t.key} className={`byk-tabbtn ${tab === t.key ? 'is-on' : ''}`} onClick={() => choose(t.key)}>
              <Icon name={t.icon} size={16} />{t.label}
            </button>
          ))}
        </div>
        {tab === 'apercu' && <Overview d={data} open={setDialog} goto={choose} />}
        {tab === 'comptes' && <Accounts d={data} open={setDialog} />}
        {tab === 'bilan' && <Balance d={data} open={setDialog} />}
        {tab === 'debiteurs' && <Debtors d={data} open={setDialog} />}
        {tab === 'depenses' && <Spending d={data} open={setDialog} />}
        <p className="byk-hint byk-fin__privacy"><Icon name="lock" size={14} /> Données personnelles : elles restent sur cet appareil et ne sont jamais synchronisées sans ton accord (Paramètres › Compte). N’y mets jamais de numéro complet, de code PIN ni de mot de passe.</p>
      </div>
      <Dialogs dialog={dialog} close={() => setDialog(null)} open={setDialog} d={data} />
    </div>
  );
}

type Data = ReturnType<typeof useFinance>;
type Dlg = null | { point: true } | { account: FinAccount | 'new' } | { item: FinItem | FinItemKind; debtorId?: string } | { debtor: Debtor | 'new' } | { move: FinMove | FinMoveKind };
type Open = (d: Dlg) => void;

// ——————————————————— Vue d'ensemble ———————————————————
function Overview({ d, open, goto }: { d: Data; open: Open; goto: (t: Tab) => void }) {
  const today = useToday();
  const { rates } = useSettings();
  const w = useMemo(() => wealthAt(today, d.accounts, d.balances, d.items, d.debtors), [today, d]);
  const conv = convert(w.net, rates);
  const main = w.net.find((m) => m.currency === MAIN_CURRENCY) ?? w.net[0];
  const others = w.net.filter((m) => m !== main);
  const months = lastMonths(today, 6);
  const series = monthlyTotals(months, d.accounts, d.balances, rates);
  const hasSeries = series.filter((s) => s.value !== null).length >= 2;
  const dates = pointDates(d.balances);
  const spend = dates.length >= 2 ? spendBetween(dates[1], dates[0], d.accounts, d.balances, d.moves) : [];
  const live = d.accounts.filter((a) => !a.archived);
  const nothing = !live.length && !d.items.length;

  return (
    <div className="byk-fin__overview">
      <section className="byk-fin-hero byk-art" aria-label="Patrimoine estimé">
        <p className="byk-fin-hero__label">Patrimoine estimé</p>
        <p className="byk-fin-hero__value">{main ? <MoneyBig m={main} /> : <span className="byk-muted">—</span>}</p>
        {others.length > 0 && <p className="byk-fin-hero__others"><Amounts list={others} /></p>}
        {conv && <p className="byk-fin-hero__conv">≈ <Measure text={fmtMoney(conv.total, MAIN_CURRENCY)} /> au total{conv.used.length ? `, aux taux saisis (${conv.used.map((r) => `${r.currency} le ${fd(r.date)}`).join(', ')}) — pas en temps réel` : ''}{conv.missing.length ? ` · sans ${conv.missing.join(', ')} (taux manquant)` : ''}</p>}
        <ul className="byk-fin-hero__stats">
          <li><span>Comptes</span><strong><Amounts list={w.accounts} /></strong></li>
          <li><span>Possessions</span><strong><Amounts list={w.assets} /></strong></li>
          <li><span>Créances attendues</span><strong><Amounts list={w.claimsExpected} /></strong></li>
          <li><span>Dettes</span><strong><Amounts list={w.debts} sign="-" /></strong></li>
        </ul>
        {w.accountsWithoutBalance > 0 && <p className="byk-fin-hero__warn">{w.accountsWithoutBalance} compte(s) sans solde : fais le point pour les inclure.</p>}
      </section>

      {nothing && <EmptyState title="Commence par tes comptes">Ajoute tes comptes (banque, mobile money, espèces…), puis fais le point chaque semaine : B.I.KUGAN déduit tes dépenses de l’évolution des soldes.</EmptyState>}

      <section className="byk-fin__sec" aria-labelledby="fin-acc">
        <div className="byk-fin__sechead"><h2 id="fin-acc" className="byk-fin__h">Mes comptes</h2><button type="button" className="byk-link" onClick={() => goto('comptes')}>Tout voir</button></div>
        <ul className="byk-plain byk-fin-cards">
          {live.map((a, i) => <li key={a.id}><AccountCard a={a} i={i} d={d} today={today} onOpen={() => open({ account: a })} /></li>)}
          <li><button type="button" className="byk-fin-card byk-fin-card--add" onClick={() => open({ account: 'new' })}><Icon name="plus" size={22} />Ajouter un compte</button></li>
        </ul>
      </section>

      <div className="byk-fin__grid">
        <section className="byk-dcard byk-fin__chart" aria-labelledby="fin-evo">
          <h2 id="fin-evo" className="byk-dcard__title">Évolution des comptes</h2>
          <p className="byk-dcard__hint">Total en fin de mois{d.accounts.some((a) => a.currency !== MAIN_CURRENCY) ? ' (converti avec les taux saisis)' : ''}</p>
          {hasSeries
            ? <BarChart highlightLast title="Total des comptes par mois" data={series.map((s) => ({ label: fm(s.month), value: Math.max(0, s.value ?? 0), hint: s.value === null ? 'pas de solde' : undefined }))} fmt={(v) => fmtMoney(v, MAIN_CURRENCY)} axisFmt={compact} />
            : <p className="byk-dcard__empty">Le graphique apparaît après deux mois de soldes.</p>}
        </section>
        <section className="byk-dcard" aria-labelledby="fin-week">
          <h2 id="fin-week" className="byk-dcard__title">Dépenses depuis le dernier point</h2>
          {spend.length ? <>
            <p className="byk-dcard__hint">Du {fd(dates[1])} au {fd(dates[0])}, déduites des soldes</p>
            {spend.map((r) => <SpendLine key={r.currency} r={r} />)}
          </> : <p className="byk-dcard__empty">Fais deux points (par exemple chaque dimanche) pour voir tes dépenses de la semaine.</p>}
          <button type="button" className="byk-btn byk-btn--sm" onClick={() => open({ point: true })}><Icon name="check" size={16} />Faire le point de la semaine</button>
        </section>
      </div>

      <section className="byk-fin__sec" aria-labelledby="fin-last">
        <div className="byk-fin__sechead"><h2 id="fin-last" className="byk-fin__h">Dernières opérations</h2><button type="button" className="byk-link" onClick={() => goto('depenses')}>Tout voir</button></div>
        {d.moves.length ? <ul className="byk-plain byk-fin-moves">{d.moves.slice(0, 5).map((m) => <MoveRow key={m.id} m={m} accounts={d.accounts} onOpen={() => open({ move: m })} />)}</ul>
          : <p className="byk-muted">Aucune dépense saisie. <button type="button" className="byk-link" onClick={() => open({ move: 'expense' })}>Saisir une dépense</button></p>}
      </section>
    </div>
  );
}

function MoneyBig({ m }: { m: Money }) {
  return <span className="byk-fin-big"><Measure text={fmtMoney(m.amount, m.currency)} /></span>;
}

function AccountCard({ a, i, d, today, onOpen }: { a: FinAccount; i: number; d: Data; today: string; onOpen: () => void }) {
  const b = balanceAt(a.id, d.balances, today);
  return (
    <button type="button" className={`byk-fin-card byk-fin-card--${i % 4}`} onClick={onOpen}>
      <span className="byk-fin-card__top"><Icon name={ACCOUNT_KIND_ICON[a.kind]} size={18} /><span>{ACCOUNT_KIND_LABEL[a.kind]}</span></span>
      <span className="byk-fin-card__name">{a.name}{a.institution && <small> · {a.institution}</small>}</span>
      <span className="byk-fin-card__bal">{b ? <Measure text={fmtMoney(b.amount, a.currency)} /> : 'Pas de solde'}</span>
      <span className="byk-fin-card__date">{b ? `au ${fd(b.date)}` : 'Fais le point'}</span>
    </button>
  );
}

function SpendLine({ r }: { r: ReturnType<typeof spendBetween>[number] }) {
  return (
    <dl className="byk-fin-spend">
      <div><dt>Dépenses déduites</dt><dd><Measure text={fmtMoney(r.deduced, r.currency)} /></dd></div>
      <div><dt>Détaillées</dt><dd><Measure text={fmtMoney(r.detailed, r.currency)} /></dd></div>
      <div><dt>Non détaillées</dt><dd><Measure text={fmtMoney(r.undetailed, r.currency)} /></dd></div>
      {r.income > 0 && <div><dt>Revenus saisis</dt><dd><Measure text={fmtMoney(r.income, r.currency)} /></dd></div>}
      {!r.accounts && <p className="byk-hint">Aucun compte en {r.currency} n’a de solde aux deux dates.</p>}
    </dl>
  );
}

function MoveRow({ m, accounts, onOpen }: { m: FinMove; accounts: FinAccount[]; onOpen: () => void }) {
  const acc = accounts.find((a) => a.id === m.accountId);
  return (
    <li>
      <button type="button" className="byk-fin-move" onClick={onOpen}>
        <span className={`byk-fin-move__ico is-${m.kind}`}><Icon name={m.kind === 'income' ? 'download' : 'receipt'} size={18} /></span>
        <span className="byk-fin-move__body"><strong>{m.label || m.category || (m.kind === 'income' ? 'Revenu' : 'Dépense')}</strong><small>{fd(m.date)}{m.category && m.label ? ` · ${m.category}` : ''}{acc ? ` · ${acc.name}` : ''}</small></span>
        <span className={`byk-fin-move__amt is-${m.kind}`}><Measure text={`${m.kind === 'income' ? '+' : '−'}${fmtMoney(m.amount, m.currency)}`} /></span>
      </button>
    </li>
  );
}

// ——————————————————— Comptes et points hebdomadaires ———————————————————
function Accounts({ d, open }: { d: Data; open: Open }) {
  const today = useToday();
  const [archived, setArchived] = useState(false);
  const dates = pointDates(d.balances);
  const shown = d.accounts.filter((a) => a.archived === archived);
  return (
    <>
      <section className="byk-fin__sec">
        <div className="byk-fin__sechead"><h2 className="byk-fin__h">Comptes</h2>
          <span className="byk-row">{d.accounts.some((a) => a.archived) && <button type="button" className="byk-link" onClick={() => setArchived((v) => !v)}>{archived ? 'Comptes actifs' : 'Comptes archivés'}</button>}
            <button type="button" className="byk-btn byk-btn--sm" onClick={() => open({ account: 'new' })}><Icon name="plus" size={16} />Compte</button></span>
        </div>
        {!shown.length && <p className="byk-muted">{archived ? 'Aucun compte archivé.' : 'Aucun compte pour l’instant : banque, mobile money (Wave, Orange Money…), espèces, épargne…'}</p>}
        <ul className="byk-plain byk-fin-cards byk-fin-cards--grid">{shown.map((a, i) => <li key={a.id}><AccountCard a={a} i={i} d={d} today={today} onOpen={() => open({ account: a })} /></li>)}</ul>
      </section>
      <section className="byk-fin__sec" aria-labelledby="fin-points">
        <div className="byk-fin__sechead"><h2 id="fin-points" className="byk-fin__h">Points hebdomadaires</h2><button type="button" className="byk-btn byk-btn--sm byk-btn--accent" onClick={() => open({ point: true })}><Icon name="check" size={16} />Faire le point</button></div>
        <p className="byk-hint">Chaque point relève le solde de tes comptes à une date. Entre deux points, les dépenses sont déduites : solde de départ + revenus saisis − solde d’arrivée.</p>
        {!dates.length && <p className="byk-muted">Aucun point pour l’instant.</p>}
        <ol className="byk-plain byk-fin-points">
          {dates.map((date, i) => {
            const total = wealthAt(date, d.accounts, d.balances.filter((b) => b.date <= date), [], []).accounts;
            const prev = dates[i + 1];
            const spend = prev ? spendBetween(prev, date, d.accounts, d.balances, d.moves) : [];
            const note = d.points.find((p) => p.date === date)?.note;
            const count = d.balances.filter((b) => b.date === date).length;
            return (
              <li key={date} className="byk-fin-point">
                <div className="byk-fin-point__head"><strong>{fd(date)}</strong><span className="byk-muted">{count} compte(s) relevé(s)</span>
                  <button type="button" className="byk-iconbtn" aria-label={`Supprimer le point du ${fd(date)}`} onClick={() => { if (confirm(`Supprimer le point du ${fd(date)} (soldes relevés ce jour-là et note) ?`)) void F.deletePoint(date).then(() => toast('Point supprimé.')); }}><Icon name="trash" size={18} /></button>
                </div>
                <p className="byk-fin-point__total">Comptes : <Amounts list={total} /></p>
                {spend.filter((r) => r.accounts).map((r) => <p key={r.currency} className="byk-fin-point__spend">Dépenses déduites depuis le {fd(prev!)} : <strong><Measure text={fmtMoney(r.deduced, r.currency)} /></strong>{r.detailed > 0 && <> · dont <Measure text={fmtMoney(r.detailed, r.currency)} /> détaillées</>}</p>)}
                {note && <p className="byk-fin-point__note">{note}</p>}
              </li>
            );
          })}
        </ol>
      </section>
    </>
  );
}

// ——————————————————— Bilan ———————————————————
function Balance({ d, open }: { d: Data; open: Open }) {
  const today = useToday();
  const w = wealthAt(today, d.accounts, d.balances, d.items, d.debtors);
  const dmap = new Map(d.debtors.map((x) => [x.id, x]));
  const block = (kind: FinItemKind, total: ReactNode) => {
    const list = d.items.filter((i) => i.kind === kind).sort((a, b) => Number(a.closed) - Number(b.closed) || b.amount - a.amount);
    return (
      <section className="byk-fin__sec byk-fin-block" aria-labelledby={`fin-${kind}`}>
        <div className="byk-fin__sechead"><h2 id={`fin-${kind}`} className="byk-fin__h">{ITEM_KIND_PLURAL[kind]} <span className="byk-fin-block__total">{total}</span></h2>
          <button type="button" className="byk-btn byk-btn--sm" onClick={() => open({ item: kind })}><Icon name="plus" size={16} />{ITEM_KIND_LABEL[kind]}</button></div>
        {!list.length && <p className="byk-muted">{kind === 'asset' ? 'Maison, terrain, véhicule, équipement, stock… avec une valeur estimée.' : kind === 'debt' ? 'Ce que tu dois : crédit, avance, achat à payer…' : 'Ce qu’on te doit : prêts, ventes à crédit, avances…'}</p>}
        <ul className="byk-plain byk-fin-items">{list.map((i) => {
          const debtor = i.debtorId ? dmap.get(i.debtorId) : undefined;
          const rem = remainingOf(i);
          return (
            <li key={i.id}><button type="button" className={`byk-fin-item ${i.closed ? 'is-closed' : ''}`} onClick={() => open({ item: i })}>
              {kind === 'asset' && <span className="byk-fin-thumb" aria-hidden>{i.photo ? <img src={i.photo} alt="" /> : <Icon name={assetIcon(i)} size={20} />}</span>}
              <span className="byk-fin-item__body"><strong>{i.name}</strong>
                <small>{[i.category, kind === 'debt' && i.counterpart, debtor?.name, i.due && `échéance ${fd(i.due)}`, i.closed && 'soldé'].filter(Boolean).join(' · ')}</small>
                {kind !== 'asset' && i.amount > 0 && <span className="byk-fin-item__bar" aria-hidden><i style={{ width: `${Math.min(100, (paidOf(i) / i.amount) * 100)}%` }} /></span>}
              </span>
              <span className="byk-fin-item__amt">
                <Measure text={fmtMoney(kind === 'asset' ? i.amount : rem, i.currency)} />
                {kind === 'claim' && rem > 0 && <small>{pct(recoveryRate(i, debtor, today))} attendu</small>}
                {kind !== 'asset' && paidOf(i) > 0 && <small>sur {fmtMoney(i.amount, i.currency)}</small>}
              </span>
            </button></li>
          );
        })}</ul>
      </section>
    );
  };
  return (
    <>
      <div className="byk-fin-sum byk-art">
        <div><span>Possessions</span><strong><Amounts list={w.assets} /></strong></div>
        <div><span>Comptes</span><strong><Amounts list={w.accounts} /></strong></div>
        <div><span>Créances (attendu)</span><strong><Amounts list={w.claimsExpected} /></strong></div>
        <div><span>Dettes</span><strong><Amounts list={w.debts} sign="-" /></strong></div>
        <div className="is-net"><span>Patrimoine estimé</span><strong><Amounts list={w.net} /></strong></div>
      </div>
      {block('asset', <Amounts list={w.assets} empty="" />)}
      {block('debt', <Amounts list={w.debts} empty="" />)}
      {block('claim', <Amounts list={w.claimsNominal} empty="" />)}
    </>
  );
}

// ——————————————————— Débiteurs ———————————————————
function Debtors({ d, open }: { d: Data; open: Open }) {
  const today = useToday();
  const rows = d.debtors.map((x) => ({ x, s: debtorSummary(x, d.items, today) })).sort((a, b) => b.s.open.length - a.s.open.length || a.x.name.localeCompare(b.x.name, 'fr'));
  return (
    <section className="byk-fin__sec">
      <div className="byk-fin__sechead"><h2 className="byk-fin__h">Mes débiteurs</h2><button type="button" className="byk-btn byk-btn--sm" onClick={() => open({ debtor: 'new' })}><Icon name="plus" size={16} />Débiteur</button></div>
      <p className="byk-hint">Le profil de risque donne un taux de remboursement de base, réduit en cas de retard (–10 % jusqu’à 30 jours, –25 % jusqu’à 90 jours, –50 % jusqu’à un an, –70 % au-delà). Estimation indicative.</p>
      <ul className="byk-plain byk-fin-risks" aria-label="Profils de risque">
        {([1, 2, 3, 4, 5] as RiskLevel[]).map((r) => <li key={r}><span className={`byk-risk is-${r}`}>{RISK_LETTER[r]}</span>{RISK[r].label} · {pct(RISK[r].rate)}</li>)}
      </ul>
      {!rows.length && <p className="byk-muted">Aucun débiteur. Ajoute les personnes à qui tu as prêté de l’argent, puis leurs créances.</p>}
      <ul className="byk-plain byk-fin-debtors">{rows.map(({ x, s }) => (
        <li key={x.id}><button type="button" className="byk-fin-debtor" onClick={() => open({ debtor: x })}>
          <span className={`byk-risk is-${x.risk}`} title={RISK[x.risk].label}>{RISK_LETTER[x.risk]}</span>
          <span className="byk-fin-debtor__body"><strong>{x.name}</strong><small>{RISK[x.risk].label} · {s.open.length} créance(s) en cours{s.lateCount ? ` · ${s.lateCount} en retard` : ''}</small></span>
          <span className="byk-fin-debtor__amt">{s.byCurrency.filter((c) => c.remaining > 0).map((c) => (
            <span key={c.currency}><Measure text={fmtMoney(c.remaining, c.currency)} /><small>≈ {fmtMoney(c.expected, c.currency)} attendus ({pct(c.remaining ? c.expected / c.remaining : 0)})</small></span>
          ))}{!s.byCurrency.some((c) => c.remaining > 0) && <small>Rien en cours</small>}</span>
        </button></li>
      ))}</ul>
    </section>
  );
}

// ——————————————————— Dépenses ———————————————————
function Spending({ d, open }: { d: Data; open: Open }) {
  const today = useToday();
  const dates = pointDates(d.balances);
  const [from, setFrom] = useState(() => dates[1] ?? addDays(today, -30));
  const [to, setTo] = useState(() => dates[0] ?? today);
  const report = spendBetween(from, to, d.accounts, d.balances, d.moves);
  const inRange = d.moves.filter((m) => m.date > from && m.date <= to);
  const byCat = new Map<string, Map<string, number>>();
  for (const m of inRange.filter((x) => x.kind === 'expense')) {
    const c = byCat.get(m.currency) ?? new Map<string, number>();
    c.set(m.category || 'Sans catégorie', (c.get(m.category || 'Sans catégorie') ?? 0) + m.amount);
    byCat.set(m.currency, c);
  }
  return (
    <>
      <section className="byk-fin__sec">
        <div className="byk-fin__sechead"><h2 className="byk-fin__h">Entre deux dates</h2>
          <span className="byk-row"><button type="button" className="byk-btn byk-btn--sm" onClick={() => open({ move: 'income' })}><Icon name="plus" size={16} />Revenu</button>
            <button type="button" className="byk-btn byk-btn--sm byk-btn--accent" onClick={() => open({ move: 'expense' })}><Icon name="plus" size={16} />Dépense</button></span></div>
        <div className="byk-row byk-fin-range">
          <label className="byk-field"><span>Du (soldes de ce jour)</span><input type="date" className="byk-input" value={from} max={to} onChange={(e) => e.target.value && setFrom(e.target.value)} /></label>
          <label className="byk-field"><span>Au</span><input type="date" className="byk-input" value={to} min={from} onChange={(e) => e.target.value && setTo(e.target.value)} /></label>
          {dates.length >= 2 && <button type="button" className="byk-link" onClick={() => { setFrom(dates[1]); setTo(dates[0]); }}>Deux derniers points</button>}
        </div>
        {!report.length && <p className="byk-muted">Rien sur cette période. Fais le point de tes comptes à ces deux dates pour déduire tes dépenses, ou saisis-les en détail.</p>}
        <div className="byk-fin__grid">{report.map((r) => (
          <div key={r.currency} className="byk-dcard"><h3 className="byk-dcard__title">{r.currency === MAIN_CURRENCY ? 'FCFA' : r.currency}</h3>
            <SpendLine r={r} />
            {r.accounts > 0 && <p className="byk-hint">Comptes : {fmtMoney(r.start, r.currency)} → {fmtMoney(r.end, r.currency)} ({r.accounts} compte(s) avec un solde aux deux dates).</p>}
            {byCat.get(r.currency) && <ul className="byk-hbars">{[...byCat.get(r.currency)!].sort((a, b) => b[1] - a[1]).map(([c, v]) => {
              const max = Math.max(...byCat.get(r.currency)!.values());
              return <li key={c}><div className="byk-hbar"><span className="byk-hbar__label">{c}</span><span className="byk-hbar__track"><i style={{ width: `${(v / max) * 100}%` }} /></span><span className="byk-hbar__val">{fmtMoney(v, r.currency)}</span></div></li>;
            })}</ul>}
          </div>
        ))}</div>
      </section>
      <section className="byk-fin__sec">
        <h2 className="byk-fin__h">Opérations saisies ({inRange.length})</h2>
        {inRange.length ? <ul className="byk-plain byk-fin-moves">{inRange.map((m) => <MoveRow key={m.id} m={m} accounts={d.accounts} onOpen={() => open({ move: m })} />)}</ul> : <p className="byk-muted">Aucune opération saisie sur cette période.</p>}
      </section>
    </>
  );
}

// ——————————————————— Dialogues ———————————————————
function Dialogs({ dialog, close, open, d }: { dialog: Dlg; close: () => void; open: Open; d: Data }) {
  if (!dialog) return null;
  if ('point' in dialog) return <PointDialog d={d} onClose={close} />;
  if ('account' in dialog) return <AccountDialog a={dialog.account === 'new' ? null : dialog.account} d={d} onClose={close} />;
  if ('item' in dialog) return <ItemDialog item={typeof dialog.item === 'string' ? null : dialog.item} kind={typeof dialog.item === 'string' ? dialog.item : dialog.item.kind} debtorId={dialog.debtorId} d={d} onClose={close} />;
  if ('debtor' in dialog) return <DebtorDialog x={dialog.debtor === 'new' ? null : dialog.debtor} d={d} onClose={close} onClaim={(id) => open({ item: 'claim', debtorId: id })} onItem={(i) => open({ item: i })} />;
  return <MoveDialog m={typeof dialog.move === 'string' ? null : dialog.move} kind={typeof dialog.move === 'string' ? dialog.move : dialog.move.kind} d={d} onClose={close} />;
}

const num = (s: string) => Number(s.replace(/\s/g, '').replace(',', '.'));
const useSubmit = <T,>(fn: () => Promise<T>, onDone: (r: T) => void) => {
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const submit = (e: FormEvent) => { e.preventDefault(); setBusy(true); setErr(''); fn().then(onDone, (x: Error) => setErr(x.message)).finally(() => setBusy(false)); };
  return { err, busy, submit };
};
function Footer({ onClose, busy, label, extra }: { onClose: () => void; busy: boolean; label: string; extra?: ReactNode }) {
  return <>{extra}<span className="byk-grow" /><button type="button" className="byk-btn" onClick={onClose}>Annuler</button><button type="submit" form="fin-form" className="byk-btn byk-btn--accent" disabled={busy}>{label}</button></>;
}
function CurrencySelect({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  return <select className="byk-input" value={value} onChange={(e) => onChange(e.target.value)}>{CURRENCIES.map((c) => <option key={c.code} value={c.code}>{c.label}</option>)}</select>;
}

function PointDialog({ d, onClose }: { d: Data; onClose: () => void }) {
  const today = useToday();
  const live = d.accounts.filter((a) => !a.archived);
  const [date, setDate] = useState(today);
  const [vals, setVals] = useState<Record<string, string>>(() => Object.fromEntries(live.map((a) => [a.id, String(balanceAt(a.id, d.balances, today)?.amount ?? '')])));
  const [note, setNote] = useState(() => d.points.find((p) => p.date === today)?.note ?? '');
  const { err, busy, submit } = useSubmit(async () => {
    const amounts: Record<string, number> = {};
    for (const a of live) { const v = vals[a.id]?.trim(); if (v) { const n = num(v); if (!Number.isFinite(n)) throw new Error(`Solde invalide pour ${a.name}.`); amounts[a.id] = n; } }
    if (!Object.keys(amounts).length) throw new Error('Renseigne au moins un solde.');
    await F.savePoint(date, amounts, note);
    toast('Point enregistré.');
  }, onClose);
  return (
    <Dialog title="Faire le point" onClose={onClose} footer={<Footer onClose={onClose} busy={busy} label="Enregistrer le point" />}>
      <form id="fin-form" onSubmit={submit}>
        {!live.length ? <p className="byk-muted">Ajoute d’abord un compte (onglet Comptes et points).</p> : <>
          <label className="byk-field"><span>Date du point</span><input type="date" className="byk-input" value={date} max={today} onChange={(e) => e.target.value && setDate(e.target.value)} /></label>
          <p className="byk-hint">Solde actuel de chaque compte (laisse vide ceux que tu ne relèves pas). Les valeurs du dernier point sont proposées.</p>
          {live.map((a) => (
            <label key={a.id} className="byk-field byk-fin-pointrow"><span><Icon name={ACCOUNT_KIND_ICON[a.kind]} size={16} /> {a.name} <small>({a.currency === 'XOF' ? 'FCFA' : a.currency})</small></span>
              <input className="byk-input" inputMode="decimal" value={vals[a.id] ?? ''} onChange={(e) => setVals({ ...vals, [a.id]: e.target.value })} aria-label={`Solde ${a.name}`} /></label>
          ))}
          <label className="byk-field"><span>Note de la semaine (facultatif)</span><textarea className="byk-input" rows={2} value={note} onChange={(e) => setNote(e.target.value)} /></label>
        </>}
        {err && <p className="byk-field__error" role="alert">{err}</p>}
      </form>
    </Dialog>
  );
}

function AccountDialog({ a, d, onClose }: { a: FinAccount | null; d: Data; onClose: () => void }) {
  const today = useToday();
  const [name, setName] = useState(a?.name ?? '');
  const [kind, setKind] = useState<FinAccountKind>(a?.kind ?? 'mobile');
  const [institution, setInst] = useState(a?.institution ?? '');
  const [currency, setCur] = useState(a?.currency ?? MAIN_CURRENCY);
  const [note, setNote] = useState(a?.note ?? '');
  const [opening, setOpening] = useState('');
  const history = a ? d.balances.filter((b) => b.accountId === a.id).sort((x, y) => y.date.localeCompare(x.date)) : [];
  const { err, busy, submit } = useSubmit(async () => {
    if (a) { await F.updateAccount(a.id, { name: name.trim() || a.name, kind, institution, currency, note }); return; }
    const n = opening.trim() ? num(opening) : null;
    if (n !== null && !Number.isFinite(n)) throw new Error('Solde invalide.');
    await F.createAccount({ name, kind, institution, currency, note }, n === null ? undefined : { date: today, amount: n });
    toast('Compte ajouté.');
  }, onClose);
  return (
    <Dialog title={a ? a.name : 'Nouveau compte'} onClose={onClose} footer={<Footer onClose={onClose} busy={busy} label="Enregistrer" extra={a && <>
      <button type="button" className="byk-btn byk-btn--ghost" onClick={() => void F.updateAccount(a.id, { archived: !a.archived }).then(onClose)}>{a.archived ? 'Désarchiver' : 'Archiver'}</button>
      <button type="button" className="byk-btn byk-btn--danger" onClick={() => { if (confirm(`Supprimer « ${a.name} » et ses ${history.length} solde(s) ? (Archiver le garde dans l’historique.)`)) void F.deleteAccount(a.id).then(() => { toast('Compte supprimé.'); onClose(); }); }}>Supprimer</button>
    </>} />}>
      <form id="fin-form" onSubmit={submit}>
        <label className="byk-field"><span>Nom</span><input className="byk-input" required value={name} onChange={(e) => setName(e.target.value)} placeholder="Wave perso, Banque…, Caisse" /></label>
        <fieldset className="byk-field"><legend className="byk-field__label">Type</legend><div className="byk-seg">
          {(Object.keys(ACCOUNT_KIND_LABEL) as FinAccountKind[]).map((k) => <label key={k} className={`byk-seg__opt ${kind === k ? 'is-on' : ''}`}><input type="radio" name="kind" checked={kind === k} onChange={() => setKind(k)} />{ACCOUNT_KIND_LABEL[k]}</label>)}
        </div></fieldset>
        <div className="byk-row byk-fin-2">
          <label className="byk-field byk-grow"><span>Établissement (facultatif)</span><input className="byk-input" value={institution} onChange={(e) => setInst(e.target.value)} placeholder="Banque, opérateur…" /></label>
          <label className="byk-field"><span>Devise</span><CurrencySelect value={currency} onChange={setCur} /></label>
        </div>
        {!a && <label className="byk-field"><span>Solde aujourd’hui (facultatif)</span><input className="byk-input" inputMode="decimal" value={opening} onChange={(e) => setOpening(e.target.value)} /></label>}
        <label className="byk-field"><span>Note</span><input className="byk-input" value={note} onChange={(e) => setNote(e.target.value)} placeholder="Ex. : se termine par 4521 (jamais le numéro complet)" /></label>
        {err && <p className="byk-field__error" role="alert">{err}</p>}
        {history.length > 0 && <section><h3 className="byk-set__sub">Soldes relevés</h3><ul className="byk-plain byk-fin-hist">{history.map((b) => (
          <li key={b.id}><span>{fd(b.date)}</span><Measure text={fmtMoney(b.amount, a!.currency)} /><button type="button" className="byk-iconbtn" aria-label={`Supprimer le solde du ${fd(b.date)}`} onClick={() => void F.deleteBalance(b.id)}><Icon name="close" size={16} /></button></li>
        ))}</ul></section>}
      </form>
    </Dialog>
  );
}

/** Miniature compressée (≈ 240 px, JPEG) gardée dans la fiche du bien : elle suit le consentement « finances ». */
async function photoThumb(file: File): Promise<string> {
  const bmp = await createImageBitmap(file);
  const k = Math.min(1, 240 / Math.max(bmp.width, bmp.height));
  const c = document.createElement('canvas');
  c.width = Math.round(bmp.width * k); c.height = Math.round(bmp.height * k);
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, c.width, c.height);
  ctx.drawImage(bmp, 0, 0, c.width, c.height); bmp.close();
  return c.toDataURL('image/jpeg', 0.78);
}

function ItemDialog({ item, kind, debtorId, d, onClose }: { item: FinItem | null; kind: FinItemKind; debtorId?: string; d: Data; onClose: () => void }) {
  const today = useToday();
  const live = item ? d.items.find((i) => i.id === item.id) ?? item : null;
  const [name, setName] = useState(item?.name ?? '');
  const [category, setCat] = useState(item?.category ?? '');
  const [amount, setAmount] = useState(item ? String(item.amount) : '');
  const [currency, setCur] = useState(item?.currency ?? MAIN_CURRENCY);
  const [date, setDate] = useState(item?.date ?? today);
  const [due, setDue] = useState(item?.due ?? '');
  const [counterpart, setCp] = useState(item?.counterpart ?? '');
  const [debtor, setDebtor] = useState(item?.debtorId ?? debtorId ?? '');
  const [note, setNote] = useState(item?.note ?? '');
  const [icon, setIcon] = useState(item?.icon ?? '');
  const [photo, setPhoto] = useState<string | null>(item?.photo ?? null);
  const photoIn = useRef<HTMLInputElement>(null);
  const [pay, setPay] = useState('');
  const [payDate, setPayDate] = useState(today);
  const [payErr, setPayErr] = useState('');
  const { err, busy, submit } = useSubmit(async () => {
    const n = num(amount);
    if (!Number.isFinite(n)) throw new Error('Montant invalide.');
    const patch = { name, category, amount: n, currency, date, due: due || null, counterpart, debtorId: kind === 'claim' ? debtor || null : null, note, ...(kind === 'asset' ? { icon: icon || undefined, photo } : {}) };
    if (item) await F.updateItem(item.id, patch); else { await F.createItem({ kind, ...patch }); toast(`${ITEM_KIND_LABEL[kind]} ajoutée.`); }
  }, onClose);
  const dx = debtor ? d.debtors.find((x) => x.id === debtor) : undefined;
  return (
    <Dialog title={item ? item.name : `Nouvelle ${ITEM_KIND_LABEL[kind].toLowerCase()}`} onClose={onClose} footer={<Footer onClose={onClose} busy={busy} label="Enregistrer" extra={item && <>
      {kind !== 'asset' && <button type="button" className="byk-btn byk-btn--ghost" onClick={() => void F.updateItem(item.id, { closed: !live!.closed }).then(onClose)}>{live!.closed ? 'Rouvrir' : 'Marquer soldée'}</button>}
      {kind === 'asset' && <button type="button" className="byk-btn byk-btn--ghost" onClick={() => void F.updateItem(item.id, { closed: !live!.closed }).then(onClose)}>{live!.closed ? 'Je la possède encore' : 'Vendue / perdue'}</button>}
      <button type="button" className="byk-btn byk-btn--danger" onClick={() => { if (confirm(`Supprimer « ${item.name} » ?`)) void F.deleteItem(item.id).then(() => { toast('Supprimé.'); onClose(); }); }}>Supprimer</button>
    </>} />}>
      <form id="fin-form" onSubmit={submit}>
        <label className="byk-field"><span>{kind === 'asset' ? 'Bien' : kind === 'debt' ? 'Objet de la dette' : 'Objet de la créance'}</span><input className="byk-input" required value={name} onChange={(e) => setName(e.target.value)} /></label>
        {kind === 'asset' && (
          <div className="byk-field">
            <span>Visuel</span>
            <div className="byk-fin-visual">
              <button type="button" className="byk-fin-thumb is-big" onClick={() => photoIn.current?.click()} aria-label={photo ? 'Changer la photo du bien' : 'Ajouter une photo du bien'}>
                {photo ? <img src={photo} alt="" /> : <Icon name={assetIcon({ icon, category })} size={28} />}
                <span className="byk-fin-thumb__cam" aria-hidden><Icon name="images" size={12} /></span>
              </button>
              <div className="byk-fin-icons" role="radiogroup" aria-label="Icône du bien">
                {ASSET_ICONS.map((a) => <button key={a.key} type="button" role="radio" aria-checked={icon === a.key} title={a.label} aria-label={a.label} className={`byk-iconbtn ${assetIcon({ icon, category }) === a.key ? 'is-on' : ''}`} onClick={() => setIcon(a.key)}><Icon name={a.key} size={18} /></button>)}
              </div>
              {photo && <button type="button" className="byk-link" onClick={() => setPhoto(null)}>Retirer la photo</button>}
            </div>
            <input ref={photoIn} type="file" accept="image/*" hidden aria-label="Photo du bien" onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) void photoThumb(f).then(setPhoto, () => toast('Image illisible.')); }} />
          </div>
        )}
        {kind === 'asset' && <label className="byk-field"><span>Catégorie</span><input className="byk-input" list="fin-asset-cats" value={category} onChange={(e) => setCat(e.target.value)} /><datalist id="fin-asset-cats">{ASSET_CATEGORIES.map((c) => <option key={c} value={c} />)}</datalist></label>}
        {kind === 'debt' && <label className="byk-field"><span>Créancier (à qui je dois)</span><input className="byk-input" value={counterpart} onChange={(e) => setCp(e.target.value)} /></label>}
        {kind === 'claim' && <label className="byk-field"><span>Débiteur</span><select className="byk-input" value={debtor} onChange={(e) => setDebtor(e.target.value)}><option value="">— Aucun —</option>{d.debtors.map((x) => <option key={x.id} value={x.id}>{x.name} ({RISK_LETTER[x.risk]})</option>)}</select></label>}
        <div className="byk-row byk-fin-2">
          <label className="byk-field byk-grow"><span>{kind === 'asset' ? 'Valeur estimée' : 'Montant initial'}</span><input className="byk-input" inputMode="decimal" required value={amount} onChange={(e) => setAmount(e.target.value)} /></label>
          <label className="byk-field"><span>Devise</span><CurrencySelect value={currency} onChange={setCur} /></label>
        </div>
        <div className="byk-row byk-fin-2">
          <label className="byk-field byk-grow"><span>{kind === 'asset' ? 'Date de l’estimation' : 'Date'}</span><input type="date" className="byk-input" value={date} onChange={(e) => e.target.value && setDate(e.target.value)} /></label>
          {kind !== 'asset' && <label className="byk-field byk-grow"><span>Échéance</span><input type="date" className="byk-input" value={due} onChange={(e) => setDue(e.target.value)} /></label>}
        </div>
        <label className="byk-field"><span>Détails</span><textarea className="byk-input" rows={2} value={note} onChange={(e) => setNote(e.target.value)} /></label>
        {err && <p className="byk-field__error" role="alert">{err}</p>}
      </form>
      {live && kind !== 'asset' && (
        <section className="byk-fin-pay">
          <h3 className="byk-set__sub">{kind === 'claim' ? 'Remboursements reçus' : 'Remboursements versés'}</h3>
          <p className="byk-fin-pay__sum">Reste <strong><Measure text={fmtMoney(remainingOf(live), live.currency)} /></strong> sur {fmtMoney(live.amount, live.currency)}
            {kind === 'claim' && remainingOf(live) > 0 && <> · attendu ≈ {fmtMoney(expectedRecovery(live, dx, today), live.currency)} ({pct(recoveryRate(live, dx, today))}{dx ? `, profil ${RISK[dx.risk].label.toLowerCase()}` : ', profil inconnu : irrégulier'})</>}</p>
          <ul className="byk-plain byk-fin-hist">{live.payments.map((p) => <li key={p.id}><span>{fd(p.date)}</span><Measure text={fmtMoney(p.amount, live.currency)} /><button type="button" className="byk-iconbtn" aria-label={`Supprimer le remboursement du ${fd(p.date)}`} onClick={() => void F.removePayment(live.id, p.id)}><Icon name="close" size={16} /></button></li>)}</ul>
          <div className="byk-row byk-fin-payadd">
            <input type="date" className="byk-input" value={payDate} onChange={(e) => e.target.value && setPayDate(e.target.value)} aria-label="Date du remboursement" />
            <input className="byk-input byk-grow" inputMode="decimal" value={pay} onChange={(e) => setPay(e.target.value)} placeholder="Montant" aria-label="Montant du remboursement" />
            <button type="button" className="byk-btn" onClick={() => { setPayErr(''); void F.addPayment(live.id, payDate, num(pay)).then(() => setPay(''), (x: Error) => setPayErr(x.message)); }}>Ajouter</button>
          </div>
          {payErr && <p className="byk-field__error" role="alert">{payErr}</p>}
        </section>
      )}
    </Dialog>
  );
}

function DebtorDialog({ x, d, onClose, onClaim, onItem }: { x: Debtor | null; d: Data; onClose: () => void; onClaim: (id: string) => void; onItem: (i: FinItem) => void }) {
  const today = useToday();
  const [name, setName] = useState(x?.name ?? '');
  const [contact, setContact] = useState(x?.contact ?? '');
  const [risk, setRisk] = useState<RiskLevel>(x?.risk ?? 2);
  const [note, setNote] = useState(x?.note ?? '');
  const { err, busy, submit } = useSubmit(async () => {
    if (x) { await F.updateDebtor(x.id, { name: name.trim() || x.name, contact, risk, note }); return null; }
    const n = await F.createDebtor({ name, contact, risk, note });
    toast('Débiteur ajouté.');
    return n.id;
  }, (id) => (id ? onClaim(id) : onClose()));
  const s = x ? debtorSummary({ ...x, risk }, d.items, today) : null;
  return (
    <Dialog title={x ? x.name : 'Nouveau débiteur'} onClose={onClose} footer={<Footer onClose={onClose} busy={busy} label={x ? 'Enregistrer' : 'Enregistrer et ajouter une créance'} extra={x && <>
      <button type="button" className="byk-btn" onClick={() => onClaim(x.id)}><Icon name="plus" size={16} />Créance</button>
      <button type="button" className="byk-btn byk-btn--danger" onClick={() => { if (confirm(`Supprimer « ${x.name} » ? Ses créances sont conservées, sans débiteur.`)) void F.deleteDebtor(x.id).then(() => { toast('Débiteur supprimé.'); onClose(); }); }}>Supprimer</button>
    </>} />}>
      <form id="fin-form" onSubmit={submit}>
        <label className="byk-field"><span>Nom</span><input className="byk-input" required value={name} onChange={(e) => setName(e.target.value)} /></label>
        <label className="byk-field"><span>Contact (facultatif)</span><input className="byk-input" value={contact} onChange={(e) => setContact(e.target.value)} placeholder="Téléphone, ville…" /></label>
        <fieldset className="byk-field"><legend className="byk-field__label">Profil de risque</legend>
          <div className="byk-fin-riskpick">{([1, 2, 3, 4, 5] as RiskLevel[]).map((r) => (
            <label key={r} className={`byk-fin-riskopt ${risk === r ? 'is-on' : ''}`}><input type="radio" name="risk" checked={risk === r} onChange={() => setRisk(r)} />
              <span className={`byk-risk is-${r}`}>{RISK_LETTER[r]}</span><span><strong>{RISK[r].label} · {pct(RISK[r].rate)}</strong><small>{RISK[r].hint}</small></span></label>
          ))}</div>
        </fieldset>
        <label className="byk-field"><span>Détails</span><textarea className="byk-input" rows={2} value={note} onChange={(e) => setNote(e.target.value)} /></label>
        {err && <p className="byk-field__error" role="alert">{err}</p>}
      </form>
      {s && <section><h3 className="byk-set__sub">Créances ({s.claims.length})</h3>
        {s.byCurrency.map((c) => <p key={c.currency} className="byk-fin-pay__sum">En cours <strong><Measure text={fmtMoney(c.remaining, c.currency)} /></strong> · attendu ≈ {fmtMoney(c.expected, c.currency)} · déjà remboursé {fmtMoney(c.repaid, c.currency)}</p>)}
        <ul className="byk-plain byk-fin-items">{s.claims.map((i) => (
          <li key={i.id}><button type="button" className={`byk-fin-item ${i.closed ? 'is-closed' : ''}`} onClick={() => onItem(i)}>
            <span className="byk-fin-item__body"><strong>{i.name}</strong><small>{fd(i.date)}{i.due ? ` · échéance ${fd(i.due)}${i.due < today && remainingOf(i) > 0 ? ' (en retard)' : ''}` : ''}</small></span>
            <span className="byk-fin-item__amt"><Measure text={fmtMoney(remainingOf(i), i.currency)} /><small>{pct(recoveryRate(i, { ...x!, risk }, today))}</small></span>
          </button></li>
        ))}</ul>
      </section>}
    </Dialog>
  );
}

function MoveDialog({ m, kind: k0, d, onClose }: { m: FinMove | null; kind: FinMoveKind; d: Data; onClose: () => void }) {
  const today = useToday();
  const [kind, setKind] = useState<FinMoveKind>(k0);
  const [date, setDate] = useState(m?.date ?? today);
  const [amount, setAmount] = useState(m ? String(m.amount) : '');
  const [currency, setCur] = useState(m?.currency ?? MAIN_CURRENCY);
  const [category, setCat] = useState(m?.category ?? '');
  const [label, setLabel] = useState(m?.label ?? '');
  const [accountId, setAcc] = useState(m?.accountId ?? '');
  const cats = kind === 'income' ? INCOME_CATEGORIES : MOVE_CATEGORIES;
  const { err, busy, submit } = useSubmit(async () => {
    const n = num(amount);
    if (!Number.isFinite(n) || n <= 0) throw new Error('Montant invalide.');
    const patch = { kind, date, amount: n, currency, category, label, accountId: accountId || null };
    if (m) await F.updateMove(m.id, patch); else { await F.createMove(patch); toast(kind === 'income' ? 'Revenu enregistré.' : 'Dépense enregistrée.'); }
  }, onClose);
  return (
    <Dialog title={m ? 'Opération' : kind === 'income' ? 'Nouveau revenu' : 'Nouvelle dépense'} onClose={onClose} footer={<Footer onClose={onClose} busy={busy} label="Enregistrer" extra={m && <button type="button" className="byk-btn byk-btn--danger" onClick={() => void F.deleteMove(m.id).then(() => { toast('Opération supprimée.'); onClose(); })}>Supprimer</button>} />}>
      <form id="fin-form" onSubmit={submit}>
        <div className="byk-seg byk-seg--sm" role="radiogroup" aria-label="Type d’opération">
          {([['expense', 'Dépense'], ['income', 'Revenu']] as const).map(([v, l]) => <label key={v} className={`byk-seg__opt ${kind === v ? 'is-on' : ''}`}><input type="radio" name="mk" checked={kind === v} onChange={() => setKind(v)} />{l}</label>)}
        </div>
        <div className="byk-row byk-fin-2">
          <label className="byk-field byk-grow"><span>Montant</span><input className="byk-input" inputMode="decimal" required value={amount} onChange={(e) => setAmount(e.target.value)} autoFocus /></label>
          <label className="byk-field"><span>Devise</span><CurrencySelect value={currency} onChange={setCur} /></label>
        </div>
        <label className="byk-field"><span>Date</span><input type="date" className="byk-input" value={date} onChange={(e) => e.target.value && setDate(e.target.value)} /></label>
        <label className="byk-field"><span>Catégorie</span><select className="byk-input" value={category} onChange={(e) => setCat(e.target.value)}><option value="">—</option>{cats.map((c) => <option key={c} value={c}>{c}</option>)}</select></label>
        <label className="byk-field"><span>Libellé</span><input className="byk-input" value={label} onChange={(e) => setLabel(e.target.value)} placeholder="Marché, carburant, loyer…" /></label>
        {d.accounts.length > 0 && <label className="byk-field"><span>Compte (facultatif)</span><select className="byk-input" value={accountId} onChange={(e) => setAcc(e.target.value)}><option value="">—</option>{d.accounts.filter((a) => !a.archived || a.id === accountId).map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}</select></label>}
        {err && <p className="byk-field__error" role="alert">{err}</p>}
      </form>
    </Dialog>
  );
}
