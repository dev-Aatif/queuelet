'use client';

import React, { useEffect, useRef, useState } from 'react';
import { Check, ChevronDown, Hash, Users } from 'lucide-react';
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
  const isPreset = options.includes(value);
  const [open, setOpen] = useState(false);
  const [customMode, setCustomMode] = useState(!isPreset);
  const [customCount, setCustomCount] = useState(() => {
    const match = value.match(/^(\d+)\s+people$/i);
    return match ? match[1] : '';
  });
  const [activeIndex, setActiveIndex] = useState(() => {
    const idx = options.indexOf(value);
    return idx >= 0 ? idx : options.length;
  });

  const containerRef = useRef<HTMLDivElement>(null);
  const customInputRef = useRef<HTMLInputElement>(null);
  const totalMenuItems = options.length + 1;

  useEffect(() => {
    if (!open) return;

    const handlePointerDown = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target?.tagName === 'INPUT') {
        if (e.key === 'Escape') {
          e.preventDefault();
          setOpen(false);
        }
        return;
      }

      if (e.key === 'Escape') {
        e.preventDefault();
        setOpen(false);
      } else if (e.key === 'ArrowDown') {
        e.preventDefault();
        setActiveIndex((prev) => (prev + 1) % totalMenuItems);
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        setActiveIndex((prev) => (prev - 1 + totalMenuItems) % totalMenuItems);
      } else if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        if (activeIndex < options.length) {
          const chosen = options[activeIndex];
          if (chosen) {
            setCustomMode(false);
            onChange(chosen);
          }
          setOpen(false);
        } else {
          setCustomMode(true);
          setOpen(false);
          setTimeout(() => customInputRef.current?.focus(), 0);
        }
      }
    };

    document.addEventListener('mousedown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [activeIndex, onChange, open, options, totalMenuItems]);

  function handleTriggerClick() {
    if (!open) {
      const idx = options.indexOf(value);
      setActiveIndex(idx >= 0 ? idx : options.length);
    }
    setOpen((prev) => !prev);
  }

  function handleSelectPreset(opt: string) {
    setCustomMode(false);
    setCustomCount('');
    onChange(opt);
    setOpen(false);
  }

  function handleEnableCustom() {
    setCustomMode(true);
    setOpen(false);
    setTimeout(() => customInputRef.current?.focus(), 0);
  }

  function handleCustomInputChange(raw: string) {
    const digitsOnly = raw.replace(/[^0-9]/g, '').slice(0, 2);
    setCustomCount(digitsOnly);
    const parsed = Number.parseInt(digitsOnly, 10);
    if (Number.isFinite(parsed) && parsed >= 1) {
      onChange(parsed === 1 ? options[0] : `${parsed} people`);
    }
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
          className="absolute z-50 mt-1.5 max-h-64 w-full overflow-y-auto rounded-[4px] border border-[var(--border-tactile)] bg-[var(--bg-card)] py-1 shadow-[var(--shadow-float)]"
        >
          {options.map((opt, idx) => {
            const selected = opt === value && !customMode;
            const highlighted = idx === activeIndex;
            return (
              <li
                key={opt}
                role="option"
                aria-selected={selected}
                onMouseEnter={() => setActiveIndex(idx)}
                onClick={() => handleSelectPreset(opt)}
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

          <li
            role="option"
            aria-selected={customMode || !isPreset}
            onMouseEnter={() => setActiveIndex(options.length)}
            onClick={handleEnableCustom}
            className={`mt-1 flex items-center justify-between border-t border-[var(--border-hairline)] px-3 py-2 text-[13px] transition cursor-pointer ${
              customMode || !isPreset
                ? 'bg-[var(--bg-accent-soft)] font-semibold text-[var(--text-ink)]'
                : activeIndex === options.length
                ? 'bg-[var(--bg-inset)] text-[var(--text-ink)]'
                : 'text-[var(--text-accent)] hover:bg-[var(--bg-inset)]'
            }`}
          >
            <span className="inline-flex items-center gap-2">
              <Hash className="h-3.5 w-3.5 text-[var(--text-accent)]" />
              <span>Custom number...</span>
            </span>
            {(customMode || !isPreset) && (
              <Check className="h-3.5 w-3.5 text-[var(--text-accent)]" />
            )}
          </li>
        </ul>
      )}

      {(customMode || !isPreset) && (
        <div className="mt-2 flex items-center gap-2">
          <input
            ref={customInputRef}
            type="number"
            min={1}
            max={99}
            inputMode="numeric"
            value={customCount}
            onChange={(e) => handleCustomInputChange(e.target.value)}
            placeholder="Exact guests (e.g. 12)"
            className="h-9 w-full rounded-[4px] border border-[var(--border-tactile)] bg-[var(--bg-paper)] px-3 font-mono text-[13px] font-medium text-[var(--text-ink)] placeholder:font-sans placeholder:text-[var(--text-muted)] focus:border-[var(--border-accent)] focus:outline-none"
          />
        </div>
      )}
    </div>
  );
}
