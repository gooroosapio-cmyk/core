import { useState } from 'react';
import * as A from '../data/actions';
import { useLists, useNotes, useTasks } from '../data/hooks';
import type { Task } from '../data/types';
import { Dialog, EmptyState, Icon, toast } from '../ui/primitives';

export function TrashView() {
  const tasks = useTasks();
  const notes = useNotes();
  const lists = useLists();
  const trashed = tasks.filter((t) => t.deletedAt).sort((a, b) => b.deletedAt!.localeCompare(a.deletedAt!));
  const [purge, setPurge] = useState<Task[] | null>(null);
  const [keepNotes, setKeepNotes] = useState(true);
  const listName = new Map(lists.map((l) => [l.id, l.title]));
  const noteCount = (ids: string[]) => notes.filter((n) => ids.includes(n.taskId)).length;

  const doPurge = async () => {
    for (const t of purge!) await A.purgeTask(t.id, keepNotes);
    toast(`${purge!.length} tâche${purge!.length > 1 ? 's' : ''} supprimée${purge!.length > 1 ? 's' : ''} définitivement.`);
    setPurge(null);
  };

  return (
    <div className="byk-view">
      <header className="byk-viewhead"><h1 className="byk-hand byk-viewhead__title">Corbeille</h1></header>
      <div className="byk-page">
        <p className="byk-hint">Les tâches restent ici jusqu'à ce que tu les supprimes toi-même : aucune purge automatique.</p>
        {trashed.length > 0 && <button type="button" className="byk-btn byk-btn--danger" onClick={() => setPurge(trashed)}><Icon name="trash" size={20} />Vider la corbeille ({trashed.length})</button>}
        {!trashed.length && <EmptyState title="Corbeille vide" />}
        <ul className="byk-plain byk-history">
          {trashed.map((t) => (
            <li key={t.id} className="byk-history__row">
              <span className="byk-result__body">
                <span className="byk-result__title">{t.title}</span>
                <span className="byk-result__origin">{listName.get(t.listId) ?? 'Liste supprimée'} · supprimée le {new Date(t.deletedAt!).toLocaleDateString('fr-FR')}</span>
              </span>
              <button type="button" className="byk-btn" onClick={() => void A.restoreTask(t.id).then(() => toast(listName.has(t.listId) ? 'Tâche restaurée.' : 'Tâche restaurée dans « Tâches » (sa liste n’existe plus).'))}><Icon name="restore" size={20} />Restaurer</button>
              <button type="button" className="byk-iconbtn" aria-label={`Supprimer définitivement « ${t.title} »`} onClick={() => setPurge([t])}><Icon name="trash" size={20} /></button>
            </li>
          ))}
        </ul>
      </div>
      {purge && (
        <Dialog title="Suppression définitive" onClose={() => setPurge(null)} footer={<>
          <button type="button" className="byk-btn" onClick={() => setPurge(null)}>Annuler</button>
          <button type="button" className="byk-btn byk-btn--danger" onClick={() => void doPurge()}>Supprimer définitivement</button>
        </>}>
          <p>{purge.length === 1 ? `« ${purge[0].title} »` : `${purge.length} tâches`} {purge.length > 1 ? 'seront effacées' : 'sera effacée'} de cet appareil. Cette action est irréversible.</p>
          {noteCount(purge.map((t) => t.id)) > 0 && (
            <label className="byk-switch"><input type="checkbox" checked={keepNotes} onChange={(e) => setKeepNotes(e.target.checked)} /> Conserver les {noteCount(purge.map((t) => t.id))} note(s) associée(s)</label>
          )}
        </Dialog>
      )}
    </div>
  );
}
