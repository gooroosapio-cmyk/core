import { useEffect, useState } from 'react';
import { useApp } from '../core/AppContext';
import { useNatural } from '../core/hooks';
import { currentSubscription, disablePush, enablePush, permission, pushSupport, sendTest } from '../core/push';
import { DEFAULT_PREFS, parseTime, type NotifyPrefs } from '../domain/notify';
import type { Data } from '../core/types';

const CATS: { k: keyof NotifyPrefs; label: string; hint: string }[] = [
  { k: 'routines', label: 'Routines', hint: 'Uniquement les routines pour lesquelles tu as fixé une heure de rappel (PULSE).' },
  { k: 'reviews', label: 'Révisions dues', hint: 'Un message le matin s’il y a des révisions CORTEX à faire.' },
  { k: 'decisions', label: 'Décisions à réexaminer', hint: 'Le matin, quand une décision atteint sa date de réexamen.' },
  { k: 'endOfDay', label: 'Fin de journée', hint: 'Si des engagements du jour restent à renseigner.' },
  { k: 'recovery', label: 'Reprise en douceur', hint: 'Après au moins 2 jours sans engagement essentiel renseigné.' },
];

/** Rappels (S37) : état réel de l'appareil, préférences synchronisées, aucune promesse d'exactitude. */
export function RemindersSection() {
  const { repo, localOnly } = useApp();
  const stored = useNatural('notification_pref', 'main');
  const [f, setF] = useState<NotifyPrefs | null>(null);
  const [subscribed, setSubscribed] = useState<boolean | null>(null);
  const [perm, setPerm] = useState(permission());
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const support = localOnly ? 'local-only' as const : pushSupport();

  useEffect(() => { if (stored !== undefined && f === null) setF({ ...DEFAULT_PREFS, ...((stored?.data ?? {}) as Partial<NotifyPrefs>) }); }, [stored, f]);
  useEffect(() => { void currentSubscription().then((s) => setSubscribed(!!s)); }, []);

  async function run(fn: () => Promise<string | void>) {
    setBusy(true); setMsg(null);
    try { const r = await fn(); if (r) setMsg(r); } catch (e) { setMsg((e as Error).message); }
    setBusy(false); setPerm(permission()); setSubscribed(!!(await currentSubscription()));
  }

  async function save() {
    if (!f) return;
    for (const t of [f.morningTime, f.endOfDayTime, f.quietFrom, f.quietTo]) if (parseTime(t) == null) { setMsg(`Heure invalide : « ${t} ».`); return; }
    if (!(f.dailyCap >= 0 && f.dailyCap <= 10)) { setMsg('Le plafond doit être entre 0 et 10.'); return; }
    await repo.upsertNatural('notification_pref', 'main', f as unknown as Data);
    setMsg('Préférences enregistrées. Elles s’appliquent au prochain passage du serveur (toutes les 15 min environ).');
  }

  const supportText = {
    ok: null,
    unsupported: 'Ce navigateur ne prend pas en charge les notifications push.',
    'ios-not-installed': 'Sur iPhone/iPad, installe d’abord BYAKUGAN sur l’écran d’accueil (Partager → Sur l’écran d’accueil), puis ouvre-le depuis l’icône.',
    'not-configured': 'Synchronisation non configurée sur cette version : les notifications serveur sont indisponibles.',
    'local-only': 'Mode découverte : les notifications push demandent un compte. Elles arriveront avec le volet sécurité.',
  }[support];

  return (
    <section className="byk-card" aria-labelledby="rly">
      <h2 id="rly" className="byk-heading byk-heading--sm">Rappels</h2>
      <p className="byk-muted byk-small">Envoyés par le serveur, vérifiés toutes les 15 minutes environ : l’heure n’est pas exacte et la réception dépend du téléphone (économie d’énergie, mode silencieux). Les messages ne contiennent aucun contenu personnel. Un rappel ne crée aucune obligation.</p>
      <dl className="byk-dl">
        <dt>Cet appareil</dt>
        <dd>{supportText ?? (subscribed === null ? 'Vérification…' : subscribed ? 'Abonné' : 'Non abonné')}</dd>
        {support === 'ok' && <><dt>Permission</dt><dd>{{ granted: 'Accordée', denied: 'Refusée (à changer dans les réglages du navigateur)', default: 'Pas encore demandée', unsupported: 'Non prise en charge' }[perm]}</dd></>}
      </dl>
      {support === 'ok' && (
        <div className="byk-row">
          {!subscribed
            ? <button className="byk-btn byk-btn--primary" disabled={busy || perm === 'denied'} onClick={() => void run(async () => { await enablePush(); return 'Notifications activées sur cet appareil.'; })}>Activer sur cet appareil</button>
            : <>
                <button className="byk-btn" disabled={busy} onClick={() => void run(async () => { const r = await sendTest(); return r.sent > 0 ? `Notification d’essai envoyée (${r.sent}/${r.devices} appareil(s)). Si rien n’arrive, vérifie les réglages du téléphone.` : 'Aucun appareil n’a accepté l’envoi.'; })}>Envoyer un essai</button>
                <button className="byk-btn" disabled={busy} onClick={() => void run(async () => { await disablePush(); return 'Notifications désactivées sur cet appareil.'; })}>Désactiver sur cet appareil</button>
              </>}
        </div>
      )}
      {f && (
        <form className="byk-stack" onSubmit={(e) => { e.preventDefault(); void save(); }}>
          <fieldset className="byk-fieldset"><legend>Catégories</legend>
            {CATS.map((c) => (
              <label key={c.k} className="byk-radio" style={{ alignItems: 'flex-start', width: '100%' }}><input type="checkbox" checked={f[c.k] === true} onChange={(e) => setF({ ...f, [c.k]: e.target.checked })} /> <span><strong>{c.label}</strong><br /><span className="byk-muted byk-small">{c.hint}</span></span></label>
            ))}
          </fieldset>
          <div className="byk-row">
            <label className="byk-field"><span>Heure du matin</span><input className="byk-input" type="time" value={f.morningTime} onChange={(e) => setF({ ...f, morningTime: e.target.value })} /></label>
            <label className="byk-field"><span>Heure de fin de journée</span><input className="byk-input" type="time" value={f.endOfDayTime} onChange={(e) => setF({ ...f, endOfDayTime: e.target.value })} /></label>
          </div>
          <div className="byk-row">
            <label className="byk-field"><span>Silence à partir de</span><input className="byk-input" type="time" value={f.quietFrom} onChange={(e) => setF({ ...f, quietFrom: e.target.value })} /></label>
            <label className="byk-field"><span>jusqu’à</span><input className="byk-input" type="time" value={f.quietTo} onChange={(e) => setF({ ...f, quietTo: e.target.value })} /></label>
            <label className="byk-field"><span>Rappels ordinaires max. par jour</span><input className="byk-input" type="number" min={0} max={10} value={f.dailyCap} onChange={(e) => setF({ ...f, dailyCap: Number(e.target.value) })} /></label>
          </div>
          <p className="byk-muted byk-small">Les rappels de routine à heure fixe ne comptent pas dans le plafond. Rien n’est envoyé pendant le silence.</p>
          <button className="byk-btn byk-btn--primary" type="submit">Enregistrer les préférences</button>
        </form>
      )}
      {msg && <p role="status" className="byk-small">{msg}</p>}
    </section>
  );
}
