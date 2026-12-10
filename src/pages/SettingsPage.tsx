import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useApp, useSyncStatus } from '../core/AppContext';
import { buildFullExport, download } from '../core/exporter';
import { supabase } from '../auth/supabase';
import { applyPrefs, loadPrefs, savePrefs, type Prefs } from '../ui/prefs';
import { fmtDateTime } from '../ui/format';
import { setMeta, getMeta } from '../db/db';
import { RemindersSection } from '../ui/RemindersSection';

export function SettingsPage() {
  const { db, userId, email, localOnly } = useApp();
  const s = useSyncStatus();
  const [prefs, setPrefs] = useState<Prefs>(loadPrefs());
  const [persisted, setPersisted] = useState<boolean | null>(null);
  const [quota, setQuota] = useState<string>('');
  const [lastExport, setLastExport] = useState<string | null>(null);

  useEffect(() => { savePrefs(prefs); }, [prefs]);
  useEffect(() => {
    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    const on = () => applyPrefs(prefs); mq.addEventListener('change', on); return () => mq.removeEventListener('change', on);
  }, [prefs]);
  useEffect(() => {
    void navigator.storage?.persisted?.().then(setPersisted);
    void navigator.storage?.estimate?.().then((e) => setQuota(`${((e.usage ?? 0) / 1e6).toFixed(1)} Mo utilisés sur ${((e.quota ?? 0) / 1e9).toFixed(1)} Go disponibles`));
    void getMeta<string | null>(db, 'lastExportAt', null).then(setLastExport);
  }, [db]);

  async function exportAll() {
    const data = await buildFullExport(db, userId);
    const stamp = new Date().toISOString().slice(0, 16).replace(/[:T]/g, '-');
    download(`byakugan-export-${stamp}.json`, JSON.stringify(data, null, 2));
    const now = new Date().toISOString();
    await setMeta(db, 'lastExportAt', now); setLastExport(now);
  }

  async function signOut() {
    const msg = s.pending > 0
      ? `${s.pending} modification(s) ne sont pas encore synchronisées. Elles restent sur cet appareil et repartiront à ta prochaine connexion. Te déconnecter ?`
      : 'Te déconnecter de BYAKUGAN sur cet appareil ?';
    if (!window.confirm(msg)) return;
    await supabase.auth.signOut();
    location.assign('/');
  }

  return (
    <div className="byk-stack">
      <h1 className="byk-heading">Réglages</h1>

      <section className="byk-card" aria-labelledby="look">
        <h2 id="look" className="byk-heading byk-heading--sm">Apparence</h2>
        <fieldset className="byk-fieldset"><legend>Mode</legend>
          {(['light', 'dark', 'system'] as const).map((m) => (
            <label key={m} className="byk-radio"><input type="radio" name="mode" checked={prefs.mode === m} onChange={() => setPrefs({ ...prefs, mode: m })} /> {{ light: 'Clair', dark: 'Sombre', system: 'Système' }[m]}</label>
          ))}
        </fieldset>
        <fieldset className="byk-fieldset"><legend>Accent</legend>
          {(['violet', 'sage', 'blue'] as const).map((a) => (
            <label key={a} className="byk-radio"><input type="radio" name="accent" checked={prefs.accent === a} onChange={() => setPrefs({ ...prefs, accent: a })} /> <span className={`byk-swatch byk-swatch--${a}`} aria-hidden /> {{ violet: 'Violet', sage: 'Sauge', blue: 'Bleu' }[a]}</label>
          ))}
        </fieldset>
        <label className="byk-radio"><input type="checkbox" checked={prefs.texture} onChange={(e) => setPrefs({ ...prefs, texture: e.target.checked })} /> Texture papier</label>
        <label className="byk-radio"><input type="checkbox" checked={prefs.largeText} onChange={(e) => setPrefs({ ...prefs, largeText: e.target.checked })} /> Texte agrandi</label>
      </section>

      <RemindersSection />

      <section className="byk-card" aria-labelledby="data">
        <h2 id="data" className="byk-heading byk-heading--sm">Données et sauvegarde</h2>
        <p>Le stockage de cet appareil peut être effacé par le navigateur ou le système : <strong>ce n'est pas une sauvegarde</strong>. Supabase en conserve une copie après synchronisation, et l'export JSON te donne une copie indépendante.</p>
        <dl className="byk-dl">
          <dt>Stockage protégé contre l'effacement automatique</dt>
          <dd>{persisted === null ? 'Inconnu' : persisted ? 'Oui' : 'Non'} {persisted === false && (
            <button className="byk-btn" onClick={() => void navigator.storage.persist().then(setPersisted)}>Demander la protection</button>)}</dd>
          <dt>Espace</dt><dd>{quota || 'Inconnu'}</dd>
          <dt>Dernier export</dt><dd>{lastExport ? fmtDateTime(lastExport) : 'Jamais effectué'}</dd>
        </dl>
        <button className="byk-btn byk-btn--primary" onClick={() => void exportAll()}>Exporter toutes mes données (JSON)</button>
        <Link className="byk-btn" to="/sauvegarde">Restaurer, exports CSV et Markdown</Link>
      </section>

      <section className="byk-card" aria-labelledby="acc">
        <h2 id="acc" className="byk-heading byk-heading--sm">Compte</h2>
        {localOnly
          ? <p>Mode découverte : aucun compte. Les données sont enregistrées dans ce navigateur uniquement, sans synchronisation ni notifications push. Les comptes arriveront avec le volet sécurité.</p>
          : <p>Connecté en tant que <strong>{email}</strong>.</p>}
        <p className="byk-muted byk-small">Les données locales sont rangées dans une base propre à ce compte. Sur un appareil déverrouillé, elles sont lisibles par quiconque y a accès : aucun chiffrement de bout en bout n'est appliqué.</p>
        {!localOnly && <button className="byk-btn" onClick={() => void signOut()}>Se déconnecter</button>}
        <p className="byk-muted byk-small">Version {__APP_VERSION__}</p>
      </section>
    </div>
  );
}
