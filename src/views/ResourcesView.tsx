import { SearchToggle } from '../ui/SearchToggle';
import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useSettings, useToday } from '../data/hooks';
import { useResources } from '../data/useResources';
import type { Resource, ResourceKind } from '../data/types';
import { daysBetween, relDay } from '../domain/dates';
import { costSummary, fmtMoney, fmtPrice, KIND_LABEL, MAIN_CURRENCY, KIND_PLURAL, latestEvaluation, searchResources, STATUS_LABEL, SUB_STATUS_LABEL, upcomingRenewals, upcomingText } from '../domain/resources';
import { EmptyState, Icon, type IconName, MainAction } from '../ui/primitives';
import { useDebtors, useFinAccounts, useFinBalances, useFinItems } from '../data/finance';
import { pointDates, wealthAt } from '../domain/finance';
import { ResourceDialog } from '../ui/ResourceDialog';
import { CategoriesDialog, RatesDialog, ResourceLogo, Stars } from '../ui/ResourceParts';

type Tab = 'all' | ResourceKind | 'archived';
const TABS: { key: Tab; label: string }[] = [
  { key: 'all', label: 'Toutes' }, { key: 'tool', label: KIND_PLURAL.tool }, { key: 'account', label: KIND_PLURAL.account },
  { key: 'subscription', label: KIND_PLURAL.subscription }, { key: 'archived', label: 'Archivées' },
];

/** Ressources matérielles : outils, comptes et abonnements (la synthèse des coûts est sur le tableau de bord). */
export function MaterialResourcesView() {
  const resources = useResources();
  const settings = useSettings();
  const today = useToday();
  const nav = useNavigate();
  const [tab, setTab] = useState<Tab>(() => { const t = sessionStorage.getItem('byk-res-tab') as Tab | null; return t && TABS.some((x) => x.key === t) ? t : 'all'; });
  const [cat, setCat] = useState('');
  const [q, setQ] = useState('');
  const [dialog, setDialog] = useState<null | 'new' | 'cats' | 'rates'>(null);
  const choose = (t: Tab) => { setTab(t); sessionStorage.setItem('byk-res-tab', t); };
  const live = resources.filter((r) => !r.archived);
  const count = (t: Tab) => (t === 'archived' ? resources.filter((r) => r.archived).length : t === 'all' ? live.length : live.filter((r) => r.kind === t).length);
  const categories = [...new Set([...settings.resourceCategories, ...resources.map((r) => r.category).filter(Boolean)])].sort((a, b) => a.localeCompare(b, 'fr'));
  const soon = new Map(upcomingRenewals(resources, today, 30).map((u) => [u.resource.id, u]));

  const shown = useMemo(() => {
    const base = resources.filter((r) => (tab === 'archived' ? r.archived : !r.archived && (tab === 'all' || r.kind === tab)) && (!cat || r.category === cat));
    return searchResources(base, q).sort((a, b) => a.name.localeCompare(b.name, 'fr'));
  }, [resources, tab, cat, q]);

  return (
    <div className="byk-view">
      <header className="byk-viewhead">
        <div className="byk-viewhead__row">
          <div>
            <button type="button" className="byk-link byk-back" onClick={() => nav('/ressources')}><Icon name="arrow-left" size={16} />Ressources</button>
            <h1 className="byk-hand byk-viewhead__title"><span className="byk-highlight">Ressources matérielles</span></h1>
            <p className="byk-viewhead__date">Outils, comptes et abonnements · {live.length} ressource{live.length > 1 ? 's' : ''}</p>
          </div>
          <div className="byk-viewhead__tools">
            {resources.some((r) => r.sub) && <button type="button" className="byk-btn byk-btn--ghost" onClick={() => setDialog('rates')}><Icon name="sync" size={18} />Taux de conversion</button>}
            <button type="button" className="byk-btn byk-btn--ghost" onClick={() => setDialog('cats')}><Icon name="layers" size={18} />Catégories</button>
          </div>
        </div>
      </header>
      <div className="byk-page">
        <div className="byk-tabs" role="tablist" aria-label="Type de ressource">
          {TABS.map((t) => (
            <button key={t.key} type="button" role="tab" aria-selected={tab === t.key} className={`byk-tabbtn ${tab === t.key ? 'is-on' : ''}`} onClick={() => choose(t.key)}>
              {t.label} <span className="byk-count">{count(t.key)}</span>
            </button>
          ))}
        </div>
        <div className="byk-row byk-filters">
          {resources.length > 3 && <SearchToggle className="byk-grow" value={q} onChange={setQ} label="Rechercher une ressource" />}
          {categories.length > 0 && (
            <select className="byk-input" value={cat} onChange={(e) => setCat(e.target.value)} aria-label="Filtrer par catégorie">
              <option value="">Toutes catégories</option>
              {categories.map((c) => <option key={c} value={c}>{c}</option>)}
            </select>
          )}
        </div>
        {!shown.length && (
          <EmptyState title={resources.length ? 'Rien ici' : 'Aucune ressource'}>
            {resources.length ? 'Aucune ressource ne correspond à ces filtres.' : 'Note ici les outils, comptes et abonnements qui t’aident à agir, puis relie-les à tes tâches. Jamais de mot de passe ni de clé.'}
          </EmptyState>
        )}
        <ul className="byk-plain byk-rlist">
          {shown.map((r) => <ResourceCard key={r.id} r={r} today={today} soonText={soon.get(r.id) ? upcomingText(soon.get(r.id)!) : null} onOpen={() => nav(`/ressources/${r.id}`)} />)}
        </ul>
      </div>
      <MainAction label="Nouvelle ressource" onClick={() => setDialog('new')} />
      {dialog === 'new' && <ResourceDialog initialKind={tab === 'account' || tab === 'subscription' || tab === 'tool' ? tab : 'tool'} onClose={() => setDialog(null)} onSaved={(r) => nav(`/ressources/${r.id}`)} />}
      {dialog === 'rates' && <RatesDialog currencies={[...new Set(resources.filter((r) => r.sub).map((r) => r.sub!.currency))]} onClose={() => setDialog(null)} />}
      {dialog === 'cats' && <CategoriesDialog resources={resources} onClose={() => setDialog(null)} />}
    </div>
  );
}

function ResourceCard({ r, today, soonText, onOpen }: { r: Resource; today: string; soonText: string | null; onOpen: () => void }) {
  const s = r.sub;
  const ev = latestEvaluation(s);
  const ended = s && (s.status === 'cancelled' || s.status === 'expired');
  return (
    <li className={`byk-rcard ${ended ? 'is-ended' : ''}`}>
      <button type="button" className="byk-rcard__main" onClick={onOpen}>
        <ResourceLogo r={r} />
        <span className="byk-rcard__body">
          <span className="byk-rcard__title">{r.name}</span>
          <span className="byk-krow__meta">
            <span>{KIND_LABEL[r.kind]}</span>
            {r.category && <span>{r.category}</span>}
            <span className={s?.status === 'trial' ? 'byk-tag' : ''}>{s ? SUB_STATUS_LABEL[s.status] : STATUS_LABEL[r.status]}</span>
            {s && <span>{fmtPrice(s)}</span>}
            {r.taskIds.length > 0 && <span>{r.taskIds.length} tâche{r.taskIds.length > 1 ? 's' : ''}</span>}
            {ev && <Stars score={ev.score} label={`Utilité ${ev.score} sur 5`} />}
          </span>
          {r.utility && <span className="byk-rcard__utility">{r.utility}</span>}
          {soonText && <span className={`byk-rcard__soon ${s?.nextRenewal && s.nextRenewal < today ? 'byk-late' : ''}`}><Icon name="calendar" size={16} />{soonText} ({relDay(s!.nextRenewal!, today).toLowerCase()})</span>}
        </span>
      </button>
    </li>
  );
}

type Dot = 'ok' | 'warn' | 'bad' | 'none';
const DOT_LABEL: Record<Dot, string> = { ok: 'à jour', warn: 'à surveiller', bad: 'à traiter', none: 'aucune donnée' };

/** Ressources : deux grandes entrées (financières, matérielles) et un petit rapport. */
export function ResourcesView() {
  const nav = useNavigate();
  const today = useToday();
  const { rates } = useSettings();
  const resources = useResources();
  const accounts = useFinAccounts(), balances = useFinBalances(), items = useFinItems(), debtors = useDebtors();
  const r = useMemo(() => {
    const live = resources.filter((x) => !x.archived);
    const w = wealthAt(today, accounts, balances, items, debtors, today);
    const cost = costSummary(resources, rates);
    const soon = upcomingRenewals(resources, today, 30);
    return {
      tools: live.filter((x) => x.kind === 'tool').length, accts: live.filter((x) => x.kind === 'account').length, subs: cost.activeCount,
      net: [...w.net].sort((a, b) => Math.abs(b.amount) - Math.abs(a.amount)), claims: w.claimsExpected, debts: w.debts,
      finAccounts: accounts.filter((a) => !a.archived).length, without: w.accountsWithoutBalance, lastPoint: pointDates(balances)[0] ?? null,
      monthly: cost.converted && !cost.converted.missing.length ? [{ amount: cost.converted.monthly, currency: MAIN_CURRENCY }] : cost.monthlyByCurrency,
      soon, debtorsCount: debtors.length,
    };
  }, [resources, accounts, balances, items, debtors, rates, today]);
  const money = (xs: { amount: number; currency: string }[]) => (xs.length ? xs.map((x) => fmtMoney(x.amount, x.currency)).join(' · ') : '—');
  const fin = () => nav('/ressources/finances');
  const mat = (tab?: string) => () => { if (tab) sessionStorage.setItem('byk-res-tab', tab); nav('/ressources/materielles'); };
  const age = r.lastPoint ? daysBetween(r.lastPoint, today) : null;
  const late = r.soon.some((x) => x.date < today);
  const rows: { label: string; group: string; icon: IconName; tone: string; value: string; status: Dot; go: () => void }[] = [
    { label: 'Patrimoine estimé', group: 'Financières', icon: 'wallet', tone: 'green', value: money(r.net), status: r.net.some((x) => x.amount < 0) ? 'bad' : r.net.length ? 'ok' : 'none', go: fin },
    { label: 'Comptes suivis', group: 'Financières', icon: 'bank', tone: 'blue', value: `${r.finAccounts}${r.without ? ` (${r.without} sans solde)` : ''}`, status: r.without ? 'warn' : r.finAccounts ? 'ok' : 'none', go: fin },
    { label: 'Créances attendues', group: 'Financières', icon: 'handshake', tone: 'teal', value: `${money(r.claims)}${r.debtorsCount ? ` · ${r.debtorsCount} débiteur${r.debtorsCount > 1 ? 's' : ''}` : ''}`, status: r.claims.length ? 'warn' : 'none', go: fin },
    { label: 'Dettes', group: 'Financières', icon: 'debt', tone: 'red', value: money(r.debts), status: r.debts.length ? 'bad' : 'ok', go: fin },
    { label: 'Dernier point', group: 'Financières', icon: 'calendar', tone: 'violet', value: r.lastPoint ? relDay(r.lastPoint, today) : 'aucun', status: age === null ? 'none' : age <= 7 ? 'ok' : age <= 14 ? 'warn' : 'bad', go: fin },
    { label: 'Outils · comptes', group: 'Matérielles', icon: 'box', tone: 'amber', value: `${r.tools} · ${r.accts}`, status: r.tools + r.accts ? 'ok' : 'none', go: mat() },
    { label: 'Abonnements actifs', group: 'Matérielles', icon: 'repeat', tone: 'blue', value: String(r.subs), status: r.subs ? 'ok' : 'none', go: mat('subscription') },
    { label: 'Coût mensuel estimé', group: 'Matérielles', icon: 'coins', tone: 'amber', value: money(r.monthly), status: r.monthly.length ? 'ok' : 'none', go: mat('subscription') },
    { label: 'Échéances sous 30 j', group: 'Matérielles', icon: 'bell', tone: 'violet', value: r.soon.length ? `${r.soon.length} · ${r.soon[0].resource.name} ${relDay(r.soon[0].date, today).toLowerCase()}` : 'aucune', status: late ? 'bad' : r.soon.length ? 'warn' : 'ok', go: mat('subscription') },
  ];
  return (
    <div className="byk-view">
      <header className="byk-viewhead">
        <h1 className="byk-hand byk-viewhead__title"><span className="byk-highlight">Mes ressources</span></h1>
        <p className="byk-viewhead__date">Ce que tu possèdes et ce qui t’aide à agir</p>
      </header>
      <div className="byk-page">
        <div className="byk-reshub">
          <button type="button" className="byk-reshub__big is-fin" onClick={() => nav('/ressources/finances')}>
            <span className="byk-reshub__ico" aria-hidden><Icon name="wallet" size={28} /></span>
            <strong>Ressources financières</strong>
            <small>Bilan et patrimoine, comptes (banque, mobile money, espèces), débiteurs, dépenses, points hebdomadaires</small>
            <span className="byk-reshub__go" aria-hidden><Icon name="arrow-right" size={18} /></span>
          </button>
          <button type="button" className="byk-reshub__big is-mat" onClick={() => nav('/ressources/materielles')}>
            <span className="byk-reshub__ico" aria-hidden><Icon name="box" size={28} /></span>
            <strong>Ressources matérielles</strong>
            <small>Outils, comptes en ligne et abonnements, reliés à tes tâches</small>
            <span className="byk-reshub__go" aria-hidden><Icon name="arrow-right" size={18} /></span>
          </button>
        </div>
        <button type="button" className="byk-pjvault" onClick={() => nav('/coffre')}><Icon name="vault" size={22} /><span><strong>Coffre</strong><small>Pièces d’identité, papiers, contrats et factures</small></span><Icon name="chevron-right" size={18} /></button>

        <section className="byk-sheet byk-resrep" aria-labelledby="resrep-h">
          <h2 id="resrep-h" className="byk-hand byk-sheet__title">Récapitulatif</h2>
          <ul className="byk-plain byk-resrep__list">
            {rows.map((x) => (
              <li key={x.label}>
                <button type="button" className={`byk-resrep__row is-${x.tone}`} onClick={x.go}>
                  <span className="byk-resrep__ico" aria-hidden><Icon name={x.icon} size={18} /></span>
                  <span className="byk-resrep__lbl">{x.label}<small>{x.group}</small></span>
                  <span className="byk-resrep__val">{x.value}</span>
                  <span className={`byk-resrep__dot is-${x.status}`} title={DOT_LABEL[x.status]}><span className="byk-sr">{DOT_LABEL[x.status]}</span></span>
                  <Icon name="chevron-right" size={16} className="byk-resrep__go" />
                </button>
              </li>
            ))}
          </ul>
          <p className="byk-hint">Montants en devises différentes jamais additionnés ; conversions uniquement avec tes taux saisis (non actualisés).</p>
        </section>
      </div>
    </div>
  );
}
