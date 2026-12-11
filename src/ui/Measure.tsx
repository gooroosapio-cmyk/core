/**
 * Affiche une mesure avec l'unité plus petite que le nombre : « 78 kg », « 350 000 FCFA », « 7 h ».
 * Plusieurs montants séparés par « · » sont traités un par un. Le texte lu reste identique.
 */
export function Measure({ text }: { text: string }) {
  return <>{text.split(' · ').map((part, i) => {
    const m = /^([-−+]?[\d\s  .,]*\d)\s*([A-Za-zÀ-ÿ%€$£][^\d]*)?$/.exec(part.trim());
    return <span key={i}>{i > 0 && ' · '}{m ? <span className="byk-measure">{m[1]}{m[2] && <span className="byk-unit">{'\u00a0'}{m[2]}</span>}</span> : part}</span>;
  })}</>;
}
