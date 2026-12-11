import { useEffect, useRef, useState } from 'react';
import { Icon } from './primitives';

/** Recherche repliée en une loupe discrète ; s'ouvre au toucher et se replie seule quand elle est vide et quitte le focus. */
export function SearchToggle({ value, onChange, label, className = '' }: { value: string; onChange: (v: string) => void; label: string; className?: string }) {
  const [open, setOpen] = useState(!!value);
  const input = useRef<HTMLInputElement>(null);
  useEffect(() => { if (open) input.current?.focus(); }, [open]);
  useEffect(() => { if (value) setOpen(true); }, [value]);
  return (
    <div className={`byk-stoggle ${open ? 'is-open' : ''} ${className}`}>
      <button type="button" className="byk-iconbtn byk-stoggle__btn" aria-label={open ? `Fermer : ${label}` : label} aria-expanded={open} title={label}
        onClick={() => { if (open) { onChange(''); setOpen(false); } else setOpen(true); }}>
        <Icon name={open && value ? 'close' : 'search'} size={20} />
      </button>
      {open && (
        <input ref={input} type="search" className="byk-input byk-stoggle__input" value={value} placeholder={label} aria-label={label}
          onChange={(e) => onChange(e.target.value)}
          onKeyDown={(e) => { if (e.key === 'Escape') { onChange(''); setOpen(false); } }}
          onBlur={() => { if (!value.trim()) setTimeout(() => setOpen(false), 120); }} />
      )}
    </div>
  );
}
