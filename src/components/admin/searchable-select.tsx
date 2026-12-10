'use client';

import { useEffect, useRef, useState } from 'react';
import { ChevronDown, Search, X } from 'lucide-react';
import { Input } from '@/components/ui/input';
import { cn } from '@/lib/utils';
import { matchesQuery } from './admin-utils';

export type SearchableOption = { value: string; label: string };

/**
 * Searchable single-select: type to filter, click to choose. Controlled via
 * value/onChange; optionally renders a hidden input so it can join a form.
 */
export function SearchableSelect({
  id,
  name,
  value,
  onChange,
  options,
  placeholder,
  disabled,
  required,
  className,
}: {
  id?: string;
  name?: string;
  value: string;
  onChange: (value: string) => void;
  options: SearchableOption[];
  placeholder?: string;
  disabled?: boolean;
  required?: boolean;
  className?: string;
}) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const rootRef = useRef<HTMLDivElement>(null);

  const selected = options.find((o) => o.value === value);
  const display = open ? query : selected?.label ?? '';

  useEffect(() => {
    function onDocClick(event: MouseEvent) {
      if (rootRef.current && !rootRef.current.contains(event.target as Node)) {
        setOpen(false);
        setQuery('');
      }
    }
    document.addEventListener('mousedown', onDocClick);
    return () => document.removeEventListener('mousedown', onDocClick);
  }, []);

  const filtered = options.filter((o) => matchesQuery([o.label], open ? query : ''));

  return (
    <div ref={rootRef} className={cn('relative', className)}>
      {name && <input type="hidden" name={name} value={value} />}
      <Search aria-hidden className="pointer-events-none absolute start-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
      <Input
        id={id}
        value={display}
        disabled={disabled}
        required={required && !value}
        placeholder={placeholder ?? selected?.label ?? ''}
        autoComplete="off"
        onChange={(e) => {
          setQuery(e.target.value);
          setOpen(true);
        }}
        onFocus={() => setOpen(true)}
        className="ps-9 pe-16"
      />
      {value && !disabled && (
        <button
          type="button"
          aria-label="Clear"
          className="absolute end-8 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
          onClick={() => {
            onChange('');
            setQuery('');
          }}
        >
          <X className="h-4 w-4" aria-hidden />
        </button>
      )}
      <button
        type="button"
        aria-label="Toggle"
        disabled={disabled}
        className="absolute end-2.5 top-1/2 -translate-y-1/2 text-muted-foreground"
        onClick={() => {
          setOpen((v) => !v);
          setQuery('');
        }}
      >
        <ChevronDown className="h-4 w-4" aria-hidden />
      </button>
      {open && !disabled && (
        <ul className="absolute z-40 mt-1 max-h-56 w-full overflow-auto rounded-md border bg-popover p-1 shadow-md">
          {filtered.length === 0 ? (
            <li className="px-2 py-1.5 text-sm text-muted-foreground">—</li>
          ) : (
            filtered.map((option) => (
              <li key={option.value}>
                <button
                  type="button"
                  className={cn(
                    'w-full rounded px-2 py-1.5 text-start text-sm hover:bg-accent',
                    option.value === value && 'bg-accent font-medium',
                  )}
                  onClick={() => {
                    onChange(option.value);
                    setOpen(false);
                    setQuery('');
                  }}
                >
                  {option.label}
                </button>
              </li>
            ))
          )}
        </ul>
      )}
    </div>
  );
}
