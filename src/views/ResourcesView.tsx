import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useSettings, useToday } from '../data/hooks';
import { useResources } from '../data/useResources';
import type { Resource, ResourceKind } from '../data/types';
import { relDay } from '../domain/dates';
import { fmtPrice, KIND_LABEL, KIND_PLURAL, latestEvaluation, searchResources, STATUS_LABEL, SUB_STATUS_LABEL, upcomingRenewals, upcomingText } from '../domain/resources';
import { EmptyState, Icon } from '../ui/primitives';
import { ResourceDialog } from '../ui/ResourceDialog';
import { CategoriesDialog, CostPanel, RatesDialog, ResourceLogo, Stars } from '../ui/ResourceParts';

type Tab = 'all' | ResourceKind | 'archived';
const TABS: { key: Tab; label: string }[] = [
  { key: 'all', label: 'Toutes' }, { key: 'tool', label: KIND_PLURAL.tool }, { key: 'account', label: KIND_PLURAL.account },
  { key: 'subscription', label: KIND_PLURAL.subscription }, { key: 'archived', label: 'Archivées' },
];

export function ResourcesView() {
  const resources = useResources();
  const settings = useSettings();
  const today = useToday();
  const nav = useNavigate();
  const [tab, setTab] = useState<Tab>(() => { const t = sessionStorage.getItem('byk-res-tab') as Tab | null; return t && TABS.some((x) => x.key === t) ? t : 'all'; });
  const [cat, setCat] = useState('');
  const [q, setQ] = useState('');
  const [dialog, setDialog] = useState<null | 'new' | 'rates' | 'cats'>(null);
  const choose = (t: Tab) => { setTab(t); sessionStorage.setItem('byk-res-tab', t); };
  const live = resources.filter((r) => !r.archived);
  const count = (t: Tab) => (t === 'archived' ? resources.filter((r) => r.archived).length : t === 'all' ? live.length : live.filter((r) => r.kind === t).length);
  const categories = [...new Set([...settings.resourceCategories, ...resources.map((r) => r.category).filter(Boolean)])].sort((a, b) => a.localeCompare(b, 'fr'));
  const soon = new Map(upcomingRenewals(resources, today, 30).map((u) => [u.resource.id, u]));

  const shown = useMemo(() => {
    const base = resources.filter((r) => (tab === 'archived' ? r.archived : !r.archived && (tab === 'all' || r.kind === tab)) && (!cat || r.category === cat));
    return searchResources(base, q).sort((a, b) => a.name.localeCompare(b.name, 'fr'));
  }, [resources, tab, cat, q]);
  const subCurrencies = [...new Set(resources.filter((r) => r.sub).map((r) => r.sub!.currency))];
  const showCost = (tab === 'subscription' || tab === 'all') && live.some((r) => r.kind === 'subscription');

  return (
    <div className="byk-view">
      <header className="byk-viewhead">
        <div className="byk-viewhead__row">
          <div>
            <h1 className="byk-hand byk-viewhead__title"><span className="byk-highlight">Mes ressources</span></h1>
            <p className="byk-viewhead__date">Outils, comptes et abonnements · {live.length} ressource{live.length > 1 ? 's' : ''}</p>
          </div>
          <div className="byk-viewhead__tools"><button type="button" className="byk-btn byk-btn--ghost" onClick={() => setDialog('cats')}><Icon name="layers" size={18} />Catégories</button></div>
        </div>
      </header>
      <div className="byk-page">
        <button type="button" className="byk-fin-entry byk-art" onClick={() => nav('/ressources/finances')}>
          <span className="byk-fin-entry__ico"><Icon name="wallet" size={24} /></span>
          <span className="byk-fin-entry__body"><strong>Ressources financières</strong><small>Bilan et patrimoine estimé, comptes (banque, mobile money, espèces), débiteurs, dépenses et points hebdomadaires</small></span>
          <Icon name="chevron-right" size={20} />
        </button>
        <div className="byk-tabs" role="tablist" aria-label="Type de ressource">
          {TABS.map((t) => (
            <button key={t.key} type="button" role="tab" aria-selected={tab === t.key} className={`byk-tabbtn ${tab === t.key ? 'is-on' : ''}`} onClick={() => choose(t.key)}>
              {t.label} <span className="byk-count">{count(t.key)}</span>
            </button>
          ))}
        </div>
        {showCost && tab === 'subscription' && <CostPanel resources={resources} onRates={() => setDialog('rates')} />}
        <div className="byk-row byk-filters">
          {resources.length > 3 && <input type="search" className="byk-input byk-grow" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Rechercher une ressource" aria-label="Rechercher une ressource" />}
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
        {showCost && tab === 'all' && <CostPanel resources={resources} onRates={() => setDialog('rates')} />}
      </div>
      <div className="byk-dock"><button type="button" className="byk-btn byk-btn--accent byk-wide" onClick={() => setDialog('new')}><Icon name="plus" size={20} />Nouvelle ressource</button></div>
      {dialog === 'new' && <ResourceDialog initialKind={tab === 'account' || tab === 'subscription' || tab === 'tool' ? tab : 'tool'} onClose={() => setDialog(null)} onSaved={(r) => nav(`/ressources/${r.id}`)} />}
      {dialog === 'rates' && <RatesDialog currencies={subCurrencies} onClose={() => setDialog(null)} />}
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
