import { showOnDevice } from '../ui/useDeviceNotifications';
import { useEffect, useRef, useState } from 'react';
import * as A from '../data/actions';
import { exportCsv, exportJson, parseBackup, resetDevice, restoreBackup, type Backup } from '../data/backup';
import { openTour } from '../ui/Tour';
import * as S from '../sync/controller';
import { disablePush, enablePush, testPush, usePushState, type PushState } from '../sync/push';
import { useLocation, useNavigate } from 'react-router-dom';
import { useFullscreen } from '../ui/fullscreen';
import { useSettings } from '../data/hooks';
import type { AccentKey, ColorMode, ThemeKey, ToneMode } from '../data/types';
import { DARK_THEMES, LIGHT_THEMES, effectiveTheme, themeChoice } from '../domain/theme';
import { Dialog, Icon, toast } from '../ui/primitives';
import { PrivacyPanel, SecurityPanel, SyncPanel } from '../ui/SyncPanel';
import { greetName } from '../domain/greeting';

export const THEMES: { key: ThemeKey; label: string; swatch: [string, string, string] }[] = [
  { key: 'auto', label: 'Automatique (Ivoire / Graphite)', swatch: ['#F4EFE5', '#222328', '#806797'] },
  { key: 'clair', label: 'Lavande claire', swatch: ['#F6F5FC', '#1C1B2E', '#5B4BDB'] },
  { key: 'nuit', label: 'Nuit lavande', swatch: ['#14131C', '#ECEAF7', '#A79BFF'] },
  { key: 'screen', label: 'Écran clair (blanc)', swatch: ['#FFFFFF', '#18181B', '#7C3AED'] },
  { key: 'beige', label: 'Papier beige', swatch: ['#F7F1E6', '#2F2A26', '#9C7B4E'] },
  { key: 'white', label: 'Papier blanc', swatch: ['#FFFFFF', '#26232B', '#7E66A8'] },
  { key: 'ivory', label: 'Ivoire', swatch: ['#F4EFE5', '#302C34', '#806797'] },
  { key: 'sage', label: 'Sauge', swatch: ['#E5EBE0', '#28372E', '#607C68'] },
  { key: 'lavender', label: 'Lavande', swatch: ['#EDE7F4', '#392F49', '#806797'] },
  { key: 'graphite', label: 'Graphite', swatch: ['#222328', '#EEEAE5', '#B8A2D4'] },
  { key: 'midnight', label: 'Minuit', swatch: ['#1D2939', '#EDF1F5', '#9AB7D9'] },
  { key: 'forest', label: 'Forêt', swatch: ['#202D26', '#E7EDE5', '#9CB89B'] },
];

export const ACCENTS: { key: AccentKey; label: string }[] = [
  { key: 'theme', label: 'Du thème' }, { key: 'violet', label: 'Violet' }, { key: 'bleu', label: 'Bleu' }, { key: 'turquoise', label: 'Turquoise' },
  { key: 'vert', label: 'Vert' }, { key: 'orange', label: 'Orange' }, { key: 'rose', label: 'Rose' }, { key: 'ardoise', label: 'Ardoise' },
];
const MODES: { key: ColorMode; label: string; hint: string; icon: 'sun' | 'moon' | 'system' }[] = [
  { key: 'light', label: 'Clair', hint: 'Papier lumineux', icon: 'sun' },
  { key: 'dark', label: 'Sombre', hint: 'Repos des yeux', icon: 'moon' },
  { key: 'system', label: 'Système', hint: 'Suit l’appareil', icon: 'system' },
];
const PUSH_TEXT: Record<PushState, string> = {
  on: 'Cet appareil reçoit les notifications même quand l’application est fermée.',
  pending: 'Inscription de cet appareil…',
  off: 'Les notifications s’affichent quand l’application est ouverte.',
  error: 'L’inscription auprès du serveur n’a pas abouti : les notifications s’affichent seulement quand l’application est ouverte.',
  unsupported: 'Ce navigateur ne permet pas les notifications application fermée : elles s’affichent quand elle est ouverte.',
};
const SECTIONS: [string, string][] = [['compte', 'Compte'], ['securite', 'Sécurité'], ['confidentialite', 'Confidentialité'], ['apparence', 'Apparence'], ['affichage', 'Affichage'], ['preferences', 'Date et révisions'], ['notifications', 'Notifications'], ['donnees', 'Données'], ['a-propos', 'À propos']];

function StylePick({ title, keys, value, onPick }: { title: string; keys: ThemeKey[]; value: ThemeKey; onPick: (k: ThemeKey) => void }) {
  return (
    <>
      <h3 className="byk-set__sub">{title}</h3>
      <div className="byk-themes" role="radiogroup" aria-label={title}>
        {THEMES.filter((t) => keys.includes(t.key)).map((t) => (
          <button key={t.key} type="button" role="radio" aria-checked={value === t.key} className={`byk-theme ${value === t.key ? 'is-on' : ''}`} onClick={() => onPick(t.key)}>
            <span className="byk-theme__sw" style={{ background: t.swatch[0], color: t.swatch[1], borderColor: t.swatch[2] }} aria-hidden>Aa<i style={{ background: t.swatch[2] }} /></span>
            <span>{t.label}</span>
          </button>
        ))}
      </div>
    </>
  );
}

const TONE_MODES: { key: ToneMode; label: string }[] = [{ key: 'auto', label: 'Selon le thème' }, { key: 'soft', label: 'Douces' }, { key: 'vivid', label: 'Vives' }];
const TONE_DOTS = ['lavande', 'sauge', 'lin', 'ciel', 'rose', 'graphite'];

type NotifKey = 'reminders' | 'due' | 'arbitration' | 'reviews' | 'goals' | 'renewals' | 'projects';
const NOTIFS: [NotifKey, 'bell' | 'calendar' | 'decision' | 'brain' | 'target' | 'repeat' | 'project', string, string][] = [
  ['reminders', 'bell', 'Rappels', 'Ex. : Rappel à 18 h'],
  ['due', 'calendar', 'Échéances', 'Ex. : En retard de 2 jours · prévue le 13 déc.'],
  ['arbitration', 'decision', 'Arbitrage', 'Ex. : 4 tâches à décider ce soir'],
  ['reviews', 'brain', 'Révisions', 'Ex. : 3 fiches, dont 1 en retard'],
  ['goals', 'target', 'Objectifs', 'Ex. : Échéance dans 5 jours'],
  ['projects', 'project', 'Projets', 'Ex. : 1 personne à relancer · aucune prochaine action'],
  ['renewals', 'repeat', 'Abonnements', 'Ex. : Renouvellement automatique demain · 9,99 €'],
];
const ZONES: string[] = (() => { try { return (Intl as unknown as { supportedValuesOf(k: string): string[] }).supportedValuesOf('timeZone'); } catch { return ['Africa/Abidjan', 'Europe/Paris', 'UTC']; } })();

export function SettingsView() {
  const s = useSettings();
  const set = (p: Partial<typeof s>) => void A.updateSettings(p);
  const fileRef = useRef<HTMLInputElement>(null);
  const [pending, setPending] = useState<Backup | null>(null);
  const nav = useNavigate();
  const { hash } = useLocation();
  useEffect(() => {
    if (!hash) return;
    const el = document.getElementById(hash.slice(1));
    if (el) { el.scrollIntoView({ block: 'start' }); el.focus({ preventScroll: true }); }
  }, [hash]);
  const fs = useFullscreen();
  const [storage, setStorage] = useState<{ persisted: boolean | null; usage?: number; quota?: number }>({ persisted: null });
  const perm = typeof Notification === 'undefined' ? 'unsupported' : Notification.permission;
  const [, force] = useState(0);
  const sync = S.useSync();
  const [wipe, setWipe] = useState<{ vault: boolean; word: string } | null>(null);
  const [out, setOut] = useState(false);
  const tc = themeChoice(s);
  const shown = effectiveTheme(s, typeof matchMedia !== 'undefined' && matchMedia('(prefers-color-scheme: dark)').matches);
  const setMode = (m: ColorMode) => set({ colorMode: m, lightTheme: tc.light, darkTheme: tc.dark, theme: m === 'system' ? 'auto' : m === 'dark' ? tc.dark : tc.light });

  useEffect(() => {
    void (async () => {
      const persisted = (await navigator.storage?.persisted?.()) ?? null;
      const est = await navigator.storage?.estimate?.();
      setStorage({ persisted, usage: est?.usage, quota: est?.quota });
    })();
  }, []);

  const onFile = async (f: File) => {
    try { setPending(parseBackup(await f.text())); } catch (e) { toast(`Fichier refusé : ${(e as Error).message}`); }
  };
  const doRestore = async () => {
    await restoreBackup(pending!);
    setPending(null);
    toast('Sauvegarde restaurée.');
  };
  const doWipe = async () => {
    try {
      await exportJson({ vault: wipe!.vault }); // filet de sécurité : tout ce qui va être effacé est d'abord téléchargé
      await resetDevice({ vault: wipe!.vault, syncEnabled: sync.enabled });
      setWipe(null);
      toast('Appareil remis à zéro. Une sauvegarde a été téléchargée.');
      nav('/');
    } catch (e) { toast((e as Error).message); }
  };
  const push = usePushState();
  const tryNotification = async () => {
    if (Notification.permission !== 'granted') { await askPermission(); if ((Notification.permission as string) !== 'granted') { toast('Autorise d’abord les notifications pour cet appareil.'); return; } }
    if (push === 'on') { toast(await testPush() ? 'Envoyée par le serveur : elle arrive dans quelques secondes.' : 'Le serveur n’a pas pu joindre cet appareil. Désactive puis réactive les notifications.'); return; }
    toast(await showOnDevice({ tag: 'essai', title: 'Notification d’essai', body: 'Tes rappels s’afficheront comme ceci.', url: '/notifications', actions: [], ids: [] })
      ? 'Notification envoyée.' : 'L’appareil n’a pas pu afficher la notification.');
  };
  const askPermission = async () => {
    if (perm === 'unsupported') return;
    const r = await Notification.requestPermission();
    if (r === 'granted') { set({ deviceNotifications: true }); void enablePush(); }
    force((x) => x + 1);
  };

  const n = s.notify;
  return (
    <div className="byk-view">
      <header className="byk-viewhead"><h1 className="byk-hand byk-viewhead__title">Paramètres</h1></header>
      <div className="byk-page byk-settings">
        <nav className="byk-setnav" aria-label="Sections des paramètres">
          {SECTIONS.map(([id, label]) => <a key={id} href={`#${id}`} onClick={(e) => { e.preventDefault(); nav(`/parametres#${id}`, { replace: true }); }}>{label}</a>)}
        </nav>
        <section className="byk-set" id="compte" tabIndex={-1}>
          <h2 className="byk-set__title">Compte</h2>
          {!sync.configured && <label className="byk-field byk-firstname"><span>Prénom (pour la salutation de Ma journée)</span>
            <input key={s.firstName ?? ''} className="byk-input" defaultValue={s.firstName ?? ''} maxLength={40} autoComplete="given-name" placeholder="Ton prénom" onBlur={(e) => { const v = e.target.value.trim(); if (v !== (s.firstName ?? '')) void set({ firstName: v }); }} />
          </label>}
          <SyncPanel />
        </section>

        {sync.configured && sync.user && <>
          <section className="byk-set" id="securite" tabIndex={-1}>
            <h2 className="byk-set__title">Sécurité du compte</h2>
            <SecurityPanel />
          </section>
          <section className="byk-set" id="confidentialite" tabIndex={-1}>
            <h2 className="byk-set__title">Données personnelles et confidentialité</h2>
            <PrivacyPanel />
          </section>
        </>}

        <section className="byk-set" id="apparence" tabIndex={-1}>
          <h2 className="byk-set__title">Apparence</h2>
          <div className="byk-modes3" role="radiogroup" aria-label="Mode d'affichage">
            {MODES.map((m) => (
              <button key={m.key} type="button" role="radio" aria-checked={tc.mode === m.key} className={`byk-mode3 ${tc.mode === m.key ? 'is-on' : ''}`} onClick={() => setMode(m.key)}>
                <span className={`byk-mode3__pre is-${m.key}`} aria-hidden><Icon name={m.icon} size={22} /></span>
                <strong>{m.label}</strong><small>{m.hint}</small>
              </button>
            ))}
          </div>
          {(tc.mode !== 'dark') && <StylePick title={tc.mode === 'system' ? 'Style en clair' : 'Style'} keys={LIGHT_THEMES} value={tc.light} onPick={(k) => set({ lightTheme: k, colorMode: tc.mode, theme: tc.mode === 'system' ? 'auto' : k })} />}
          {(tc.mode !== 'light') && <StylePick title={tc.mode === 'system' ? 'Style en sombre' : 'Style'} keys={DARK_THEMES} value={tc.dark} onPick={(k) => set({ darkTheme: k, colorMode: tc.mode, theme: tc.mode === 'system' ? 'auto' : k })} />}
          <h3 className="byk-set__sub" id="set-accent">Couleur d'accent</h3>
          <div className="byk-accents" role="radiogroup" aria-labelledby="set-accent">
            {ACCENTS.map((a) => {
              const on = (s.accent ?? 'theme') === a.key;
              const theme = THEMES.find((t) => t.key === shown);
              return (
                <button key={a.key} type="button" role="radio" aria-checked={on} className={`byk-accent ${on ? 'is-on' : ''}`} onClick={() => set({ accent: a.key })}>
                  <span className="byk-accent__sw" style={{ background: a.key === 'theme' ? theme?.swatch[2] : `var(--acc-${a.key})` }} aria-hidden>{on && <Icon name="check" size={16} />}</span>
                  <span>{a.label}</span>
                </button>
              );
            })}
          </div>
        </section>

        <section className="byk-set" id="affichage" tabIndex={-1}>
          <h2 className="byk-set__title">Affichage</h2>
          <h3 className="byk-set__sub" id="set-tones">Couleurs secondaires</h3>
          <p className="byk-muted byk-set__hint">Teintes des espaces, des listes, des habitudes et des pastilles. « Selon le thème » : vives en Écran clair, douces sur papier.</p>
          <div className="byk-tonemodes" role="radiogroup" aria-labelledby="set-tones">
            {TONE_MODES.map((t) => {
              const on = (s.tones ?? 'auto') === t.key;
              const mode = t.key === 'auto' ? (['screen', 'clair', 'nuit'].includes(shown) ? 'vivid' : 'soft') : t.key;
              return (
                <button key={t.key} type="button" role="radio" aria-checked={on} className={`byk-tonemode ${on ? 'is-on' : ''}`} data-preview={mode} onClick={() => set({ tones: t.key })}>
                  <span className="byk-tonemode__dots" aria-hidden>{TONE_DOTS.map((d) => <i key={d} className={`byk-tone--${d}`} />)}</span>
                  <span>{t.label}</span>
                </button>
              );
            })}
          </div>
          <label className="byk-switch"><input type="checkbox" checked={s.cardArt !== false} onChange={(e) => set({ cardArt: e.target.checked })} /> Décor paysage discret sur les cartes</label>
          <label className="byk-switch"><input type="checkbox" checked={s.texture && shown !== 'screen'} disabled={shown === 'screen'} onChange={(e) => set({ texture: e.target.checked })} /> Texture papier légère{shown === 'screen' && <span className="byk-muted"> (sans objet en Écran clair)</span>}</label>
          <label className="byk-switch"><input type="checkbox" checked={s.largeText} onChange={(e) => set({ largeText: e.target.checked })} /> Texte plus grand</label>
          <label className="byk-switch"><input type="checkbox" checked={s.fullscreen !== false} onChange={(e) => set({ fullscreen: e.target.checked })} /> Ouvrir en plein écran (dès le premier toucher, exigence des navigateurs)</label>
          {fs.supported && <button type="button" className="byk-btn" onClick={fs.toggle}><Icon name={fs.on ? 'shrink' : 'expand'} size={18} />{fs.on ? 'Quitter le plein écran' : 'Passer en plein écran'}</button>}
        </section>

        <section className="byk-set" id="preferences" tabIndex={-1}>
          <h2 className="byk-set__title">Date, heure et révisions</h2>
          <label className="byk-field"><span>Fuseau horaire</span>
            <select className="byk-input" value={s.timeZone} onChange={(e) => set({ timeZone: e.target.value })}>
              {(ZONES.includes(s.timeZone) ? ZONES : [s.timeZone, ...ZONES]).map((z) => <option key={z} value={z}>{z.replace(/_/g, ' ')}</option>)}
            </select>
          </label>
          <label className="byk-field"><span>Heure de l'arbitrage du soir</span>
            <input type="time" className="byk-input" value={s.arbitrationTime} onChange={(e) => e.target.value && set({ arbitrationTime: e.target.value })} />
          </label>
          <label className="byk-field"><span>Nombre maximal de fiches par session</span>
            <input type="number" className="byk-input" min={1} max={100} value={s.reviewLimit} onChange={(e) => { const v = Math.round(Number(e.target.value)); if (v >= 1 && v <= 100) set({ reviewLimit: v }); }} /></label>
          <p className="byk-hint">En cas de retard, les fiches restantes sont reportées aux sessions suivantes plutôt qu'imposées en une fois.</p>
        </section>

        <section className="byk-set" id="notifications" tabIndex={-1}>
          <h2 className="byk-set__title">Notifications</h2>
          <div className="byk-ntilegrid">
            {NOTIFS.map(([k, icon, label, hint]) => (
              <label key={k} className={`byk-ntile ${n[k] ? 'is-on' : ''}`}>
                <input type="checkbox" checked={n[k] !== false} onChange={(e) => set({ notify: { ...n, [k]: e.target.checked } })} />
                <span className="byk-ntile__ico" aria-hidden><Icon name={icon} size={18} /></span>
                <span className="byk-ntile__txt"><strong>{label}</strong><small>{hint}</small></span>
              </label>
            ))}
          </div>
          <fieldset className="byk-field"><legend>« Bientôt » : prévenir avant une échéance d'objectif ou un renouvellement</legend>
            <div className="byk-chips">{([3, 7] as const).map((d) => <button key={d} type="button" className={`byk-tabbtn ${s.soonDays === d ? 'is-on' : ''}`} aria-pressed={s.soonDays === d} onClick={() => set({ soonDays: d })}>{d} jours avant</button>)}</div>
          </fieldset>
          <h3 className="byk-set__sub">Sur l'appareil</h3>
          <div className="byk-set__row">
            <span>Notifications de l'appareil : {perm === 'granted' ? (s.deviceNotifications ? 'activées' : 'autorisées, désactivées') : perm === 'denied' ? 'bloquées par le navigateur' : perm === 'unsupported' ? 'non prises en charge' : 'non demandées'}</span>
            {perm === 'default' && <button type="button" className="byk-btn" onClick={() => void askPermission()}>Autoriser</button>}
            {perm === 'granted' && <button type="button" className="byk-btn" onClick={() => { const on = !s.deviceNotifications; set({ deviceNotifications: on }); void (on ? enablePush() : disablePush()); }}>{s.deviceNotifications ? 'Désactiver' : 'Activer'}</button>}
          </div>
          {perm === 'granted' && s.deviceNotifications && <p className="byk-hint" role="status">{PUSH_TEXT[push]}{push === 'error' && <> <button type="button" className="byk-btn" onClick={() => void enablePush()}>Réessayer</button></>}</p>}
          <div className="byk-notiftimes">
            <label className="byk-field"><span>Résumé du matin</span>
              <input type="time" className="byk-input" value={s.morningTime} onChange={(e) => e.target.value && set({ morningTime: e.target.value })} /></label>
            {s.quietHours.on && <>
              <label className="byk-field"><span>Heures calmes : de</span>
                <input type="time" className="byk-input" value={s.quietHours.from} onChange={(e) => e.target.value && set({ quietHours: { ...s.quietHours, from: e.target.value } })} /></label>
              <label className="byk-field"><span>Heures calmes : à</span>
                <input type="time" className="byk-input" value={s.quietHours.to} onChange={(e) => e.target.value && set({ quietHours: { ...s.quietHours, to: e.target.value } })} /></label>
            </>}
          </div>
          <label className="byk-switch"><input type="checkbox" checked={s.quietHours.on} onChange={(e) => set({ quietHours: { ...s.quietHours, on: e.target.checked } })} /><span>Heures calmes : rien sur l'appareil pendant ces heures</span></label>
          <div className="byk-set__actions"><button type="button" className="byk-btn" disabled={perm === 'unsupported' || perm === 'denied'} onClick={() => void tryNotification()}><Icon name="bell" size={20} />Envoyer une notification d'essai</button></div>
          <p className="byk-hint">À activer une fois sur chaque appareil. Le serveur vérifie chaque minute les rappels, échéances du jour, révisions et arbitrages ; le texte est chiffré jusqu'à ton appareil. Tout s'arrête si tu désactives ou te déconnectes. Sur iPhone, ajoute d'abord l'application à l'écran d'accueil.</p>
        </section>

        <section className="byk-set" id="donnees" tabIndex={-1}>
          <h2 className="byk-set__title">Données et sauvegarde</h2>
          <button type="button" className="byk-export" onClick={() => nav('/rapport')}>
            <span className="byk-export__ico" aria-hidden><Icon name="report" size={22} /></span>
            <span><strong>Rapport par période</strong><small>PDF clair et structuré, JSON pour IA ou Markdown, filtré par dates.</small></span>
            <Icon name="arrow-right" size={18} />
          </button>
          <p className="byk-hint">{sync.configured ? 'Tes données sont enregistrées dans ton compte. Tu peux en télécharger une copie à tout moment, dans le format de ton choix.' : 'Sauvegarde complète de cet appareil (à conserver en lieu sûr).'}</p>
          <div className="byk-set__actions">
            <button type="button" className="byk-btn byk-btn--accent" onClick={() => void exportJson()}><Icon name="download" size={20} />Sauvegarde complète (JSON)</button>
            <button type="button" className="byk-btn" onClick={() => void exportJson({ vault: true })}><Icon name="vault" size={20} />Sauvegarde avec le coffre</button>
            <button type="button" className="byk-btn" onClick={() => void exportCsv()}><Icon name="download" size={20} />Tâches (CSV tableur)</button>
            <button type="button" className="byk-btn" onClick={() => fileRef.current?.click()}><Icon name="upload" size={20} />Restaurer une sauvegarde…</button>
            <input ref={fileRef} type="file" accept="application/json,.json" hidden onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) void onFile(f); }} />
          </div>
          <h3 className="byk-set__sub">Stockage</h3>
          <div className="byk-set__row">
            <span>Stockage {storage.persisted ? 'persistant (protégé du nettoyage automatique)' : storage.persisted === false ? 'non persistant : le navigateur peut le vider en cas de manque d’espace' : 'inconnu'}</span>
            {storage.persisted === false && <button type="button" className="byk-btn" onClick={() => void navigator.storage.persist().then((p) => { setStorage((x) => ({ ...x, persisted: p })); toast(p ? 'Stockage protégé.' : 'Le navigateur a refusé ; installe l’application ou exporte régulièrement.'); })}>Protéger</button>}
          </div>
          {storage.usage != null && <p className="byk-muted">Utilisé : {(storage.usage / 1024 / 1024).toFixed(1)} Mo</p>}
          {!sync.configured && <div className="byk-set__row byk-reset">
            <span><strong>Réinitialiser cet appareil</strong><br /><small className="byk-muted">{sync.enabled ? 'Appareil relié à ton compte : utilise plutôt « Se déconnecter », qui retire ses données de cet appareil.' : 'Efface tâches, notes, journaux, objectifs, finances… de cet appareil pour repartir de zéro. Une sauvegarde est téléchargée avant.'}</small></span>
            <button type="button" className="byk-btn byk-btn--danger" disabled={sync.enabled} onClick={() => setWipe({ vault: false, word: '' })}><Icon name="trash" size={18} />Réinitialiser…</button>
          </div>}
        </section>

        <section className="byk-set" id="a-propos" tabIndex={-1}>
          <h2 className="byk-set__title">À propos</h2>
          <button type="button" className="byk-btn" onClick={openTour}><Icon name="play" size={18} />Revoir la présentation</button>
          <p className="byk-muted">B.I.KUGAN {__APP_VERSION__} · <strong>Version pilote</strong> — Think. Act. Remember. Evolve.<br />© {new Date().getFullYear()} B.I.KUGAN. Propulsé par gooroo · Patrick Dali. Tous droits réservés.<br />{sync.configured ? 'Application à compte : tes données sont enregistrées dans ton compte et synchronisées automatiquement sur tes appareils.' : 'Installation de développement sans compte : les données restent sur cet appareil.'}</p>
        </section>

        {sync.user && (
          <div className="byk-logout">
            <button type="button" className="byk-btn byk-btn--logout" disabled={out} onClick={() => { setOut(true); void S.signOut().finally(() => window.location.replace('/connexion')); }}><Icon name="logout" size={18} />{out ? 'Déconnexion…' : 'Se déconnecter'}</button>
            <small className="byk-muted">{sync.user.email}</small>
          </div>
        )}
      </div>

      {wipe && (
        <Dialog title="Réinitialiser cet appareil ?" onClose={() => setWipe(null)} footer={<>
          <button type="button" className="byk-btn" onClick={() => setWipe(null)}>Annuler</button>
          <button type="button" className="byk-btn byk-btn--danger" disabled={wipe.word.trim().toUpperCase() !== 'EFFACER'} onClick={() => void doWipe()}>Télécharger la sauvegarde puis effacer</button>
        </>}>
          <p><strong>Toutes les données de cet appareil seront effacées</strong> : tâches, listes, notes, pièces jointes, Savoirs, objectifs, ressources, habitudes, journaux, vision board, profil et finances. Les réglages (thème, fuseau, notifications) sont conservés.</p>
          <p className="byk-muted">Une sauvegarde complète est d’abord téléchargée : tu pourras tout restaurer avec « Restaurer une sauvegarde… ». Rien n’est effacé sur le serveur.</p>
          <label className="byk-switch"><input type="checkbox" checked={wipe.vault} onChange={(e) => setWipe({ ...wipe, vault: e.target.checked })} /> Effacer aussi le Coffre (il sera alors inclus dans la sauvegarde téléchargée)</label>
          <label className="byk-field"><span>Pour confirmer, écris EFFACER</span><input className="byk-input" value={wipe.word} onChange={(e) => setWipe({ ...wipe, word: e.target.value })} autoComplete="off" /></label>
        </Dialog>
      )}
      {pending && (
        <Dialog title="Remplacer les données ?" onClose={() => setPending(null)} footer={<>
          <button type="button" className="byk-btn" onClick={() => setPending(null)}>Annuler</button>
          <button type="button" className="byk-btn byk-btn--danger" onClick={() => void doRestore()}>Remplacer par la sauvegarde</button>
        </>}>
          <p><strong>Attention :</strong> la restauration remplace toutes les données actuelles {sync.user ? <>de ton compte <strong>{sync.user.email}</strong> (sur le serveur aussi, à la prochaine synchronisation)</> : 'de cet appareil'} par celles du fichier.</p>
          <p className="byk-muted">Fichier du {new Date(pending.exportedAt).toLocaleString('fr-FR')} (version {pending.version}) : {pending.data.tasks.length} tâche(s), {pending.data.lists.length} liste(s), {pending.data.notes.length} note(s).</p>
          <p className="byk-muted">{pending.data.vault ? 'Le fichier contient un coffre : il remplacera le coffre actuel.' : 'Le coffre actuel est conservé (le fichier n’en contient pas).'}</p>
        </Dialog>
      )}
    </div>
  );
}
