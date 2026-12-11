import { useCallback } from 'react';
import { useLocation, useNavigate, useSearchParams } from 'react-router-dom';

/**
 * La tâche ouverte vit dans l'URL (?t=…) : pliage, dépliage ou rotation du Fold7
 * ne perdent ni la liste affichée ni la fiche ouverte.
 */
export function useOpenTask() {
  const [params] = useSearchParams();
  const nav = useNavigate();
  const loc = useLocation();
  const openId = params.get('t');
  const open = useCallback((id: string | null, path?: string) => {
    const p = new URLSearchParams(path ? '' : loc.search);
    if (id) p.set('t', id); else p.delete('t');
    const q = p.toString();
    nav(`${path ?? loc.pathname}${q ? `?${q}` : ''}`, { replace: !path && !!openId && !!id });
  }, [loc.pathname, loc.search, nav, openId]);
  return { openId, open };
}

export const viewPath = {
  myday: '/', important: '/important', planned: '/planifie', overdue: '/en-retard', recurring: '/recurrentes', tasks: '/taches', all: '/toutes', completed: '/terminees',
  list: (id: string) => `/liste/${id}`,
} as const;
