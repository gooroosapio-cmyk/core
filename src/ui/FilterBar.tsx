import { useCallback, useRef, useState } from 'react';
import { Icon, MenuPanel, type IconName, type MenuItem } from './primitives';

export interface FilterOption { value: string; label: string; count?: number }
export interface FilterFamily {
  key: string;
  label: string;
  icon?: IconName;
  /** Valeur choisie ; '' = aucun filtre. */
  value: string;
  options: FilterOption[];
  onChange: (v: string) => void;
  /** Famille d'affichage (tri…) : jamais comptée comme filtre actif ni effacée. */
  display?: boolean;
}

/**
 * Barre de filtres sur UNE ligne défilante : chaque famille est une puce qui ouvre ses choix ;
 * les filtres actifs passent en tête avec ×, suivis de « Tout effacer ».
 * Dans une famille, un seul choix ; entre familles, toutes les conditions s'appliquent (ET).
 */
export function FilterBar({ families, label = 'Filtres', count, onClearAll }: { families: FilterFamily[]; label?: string; count?: number; onClearAll?: () => void }) {
  const [open, setOpen] = useState<{ key: string; at: { x: number; y: number; bottom: number; right: number } } | null>(null);
  const btns = useRef(new Map<string, HTMLButtonElement>());
  const active = families.filter((f) => !f.display && f.value !== '');
  const ordered = [...active, ...families.filter((f) => f.display || f.value === '')];
  const close = useCallback(() => setOpen(null), []);
  const fam = open ? families.find((f) => f.key === open.key) : undefined;
  const items: MenuItem[] = fam ? [
    ...(!fam.display ? [{ label: `${fam.value === '' ? '✓ ' : ''}Tous`, onSelect: () => fam.onChange('') }] : []),
    ...fam.options.map((o) => ({ label: `${fam.value === o.value ? '✓ ' : ''}${o.label}${o.count !== undefined ? ` (${o.count})` : ''}`, onSelect: () => fam.onChange(o.value) })),
  ] : [];
  return (
    <div className="byk-fbar" role="group" aria-label={label}>
      <div className="byk-fbar__row">
        {ordered.map((f) => {
          const on = !f.display && f.value !== '';
          const cur = f.options.find((o) => o.value === f.value);
          return (
            <span key={f.key} className={`byk-fchip ${on ? 'is-on' : ''} ${f.display ? 'is-display' : ''}`}>
              <button ref={(el) => { if (el) btns.current.set(f.key, el); }} type="button" className="byk-fchip__btn" aria-haspopup="menu" aria-expanded={open?.key === f.key}
                onClick={(e) => { const r = e.currentTarget.getBoundingClientRect(); setOpen((o) => (o?.key === f.key ? null : { key: f.key, at: { x: r.left, y: r.top, bottom: r.bottom, right: r.left + 248 } })); }}>
                {f.icon && <Icon name={f.icon} size={15} />}
                <span>{on || f.display ? <>{f.label} : <strong>{cur?.label ?? f.value}</strong></> : f.label}</span>
                <Icon name="chevron-down" size={14} />
              </button>
              {on && <button type="button" className="byk-fchip__x" aria-label={`Retirer le filtre ${f.label}`} onClick={() => f.onChange('')}><Icon name="close" size={14} /></button>}
            </span>
          );
        })}
        {active.length > 0 && onClearAll && <button type="button" className="byk-fchip byk-fchip--clear" onClick={(e) => { onClearAll(); e.currentTarget.parentElement?.scrollTo({ left: 0, behavior: 'smooth' }); }}>Tout effacer</button>}
      </div>
      {count !== undefined && active.length > 0 && <p className="byk-fbar__count" role="status">{count} résultat{count > 1 ? 's' : ''}</p>}
      {open && fam && <MenuPanel label={fam.label} items={items} at={open.at} onClose={close} anchor={btns.current.get(fam.key)} />}
    </div>
  );
}
