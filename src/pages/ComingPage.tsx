import { ORGANS, type OrganId } from '../core/labels';

const LOT: Record<OrganId, string> = { pilot: 'Lot 1', vision: 'Lot 2', atlas: 'Lot 2', ideas: 'Lot 3', rhythm: 'Lot 3', evolution: 'Lot 4' };

/** Organe pas encore livré : affiché honnêtement, sans bouton factice. */
export function ComingPage({ organ }: { organ: OrganId }) {
  const o = ORGANS[organ];
  return (
    <div className="byk-stack">
      <h1 className="byk-heading">{o.name}</h1>
      <p className="byk-muted">{o.tagline}</p>
      <section className="byk-card"><p>Cet organe n'est pas encore disponible. Il est prévu au <strong>{LOT[organ]}</strong>.</p>
        <p className="byk-muted">Tes captures dans ÉCLAIR pourront y être reliées sans ressaisie.</p></section>
    </div>
  );
}
