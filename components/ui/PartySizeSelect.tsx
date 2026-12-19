'use client';

import React, { useEffect, useRef, useState } from 'react';
import { Check, ChevronDown, Users } from 'lucide-react';
import { PARTY_SIZE_OPTIONS } from '@/lib/queue';

interface PartySizeSelectProps {
  id?: string;
  value: string;
  onChange: (value: string) => void;
  options?: readonly string[];
}

export function PartySizeSelect({
  id,
  value,
  onChange,
  options = PARTY_SIZE_OPTIONS,
}: PartySizeSelectProps) {
  const [open, setOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState(() =>
    Math.max(0, options.indexOf(value))
  );
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;

    const handlePointerDown = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        setOpen(false);
      } else if (e.key === 'ArrowDown') {
        e.preventDefault();
        setActiveIndex((prev) => (prev + 1) % options.length);
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        setActiveIndex((prev) => (prev - 1 + options.length) % options.length);
      } else if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        const chosen = options[activeIndex];
        if (chosen) {
          onChange(chosen);
        }
        setOpen(false);
      }
    };

    document.addEventListener('mousedown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [activeIndex, onChange, open, options]);

  function handleTriggerClick() {
    if (!open) {
      const idx = options.indexOf(value);
      setActiveIndex(idx >= 0 ? idx : 0);
    }
    setOpen((prev) => !prev);
  }

  return (
    <div ref={containerRef} className="relative">
      <button
        id={id}
        type="button"
        aria-haspopup="listbox"
        aria-expanded={open}
        onClick={handleTriggerClick}
        className={`flex h-11 w-full items-center justify-between rounded-[4px] border bg-[var(--bg-paper)] px-3 text-left text-[14px] font-medium text-[var(--text-ink)] transition cursor-pointer focus:outline-none ${
          open
            ? 'border-[var(--border-accent)]'
            : 'border-[var(--border-tactile)] hover:border-[var(--text-stone)]'
        }`}
      >
        <span className="inline-flex items-center gap-2 truncate">
          <Users className="h-3.5 w-3.5 shrink-0 text-[var(--text-stone)]" />
          <span className="truncate">{value}</span>
        </span>
        <ChevronDown
          className={`h-4 w-4 shrink-0 text-[var(--text-stone)] transition-transform duration-150 ${
            open ? 'rotate-180 text-[var(--text-accent)]' : ''
          }`}
        />
      </button>

      {open && (
        <ul
          role="listbox"
          aria-labelledby={id}
          className="absolute z-50 mt-1.5 max-h-60 w-full overflow-y-auto rounded-[4px] border border-[var(--border-tactile)] bg-[var(--bg-card)] py-1 shadow-[var(--shadow-float)]"
        >
          {options.map((opt, idx) => {
            const selected = opt === value;
            const highlighted = idx === activeIndex;
            return (
              <li
                key={opt}
                role="option"
                aria-selected={selected}
                onMouseEnter={() => setActiveIndex(idx)}
                onClick={() => {
                  onChange(opt);
                  setOpen(false);
                }}
                className={`flex items-center justify-between px-3 py-2 text-[13px] transition cursor-pointer ${
                  selected
                    ? 'bg-[var(--bg-accent-soft)] font-semibold text-[var(--text-ink)]'
                    : highlighted
                    ? 'bg-[var(--bg-inset)] text-[var(--text-ink)]'
                    : 'text-[var(--text-ink)] hover:bg-[var(--bg-inset)]'
                }`}
              >
                <span className="inline-flex items-center gap-2">
                  <span
                    className={`h-1.5 w-1.5 rounded-full ${
                      selected ? 'bg-[var(--bg-accent)]' : 'bg-transparent'
                    }`}
                  />
                  <span>{opt}</span>
                </span>
                {selected && <Check className="h-3.5 w-3.5 text-[var(--text-accent)]" />}
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
