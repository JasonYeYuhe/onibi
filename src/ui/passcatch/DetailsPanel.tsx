import { useState, type ReactNode } from 'react';

export interface DetailsPanelProps {
  title: string;
  rows: readonly (readonly [label: string, value: ReactNode])[];
  /** Fires when the panel opens or closes, so a screen can poll only while it is open. */
  onToggle?: (open: boolean) => void;
}

/** A collapsed, text-only list of facts. Collapsed by default; the summary is a 48 px target. */
export function DetailsPanel({ title, rows, onToggle }: DetailsPanelProps) {
  const [open, setOpen] = useState(false);
  return (
    <details
      className="rounded-xl border border-white/10 px-4"
      onToggle={(e) => {
        const o = (e.currentTarget as HTMLDetailsElement).open;
        setOpen(o);
        onToggle?.(o);
      }}
    >
      <summary aria-expanded={open} className="flex min-h-12 cursor-pointer list-none items-center justify-between gap-3 font-semibold [&::-webkit-details-marker]:hidden">
        {title}
        <svg width="20" height="20" viewBox="0 0 24 24" aria-hidden="true" className={`shrink-0 fill-none stroke-current transition-transform ${open ? 'rotate-180' : ''}`} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <path d="M6 9l6 6 6-6" />
        </svg>
      </summary>
      <dl className="grid grid-cols-[1fr_auto] gap-x-4 gap-y-1 pb-3 font-mono text-sm tabular-nums">
        {rows.map(([label, value]) => (
          <div key={label} className="contents">
            <dt className="text-bone/70">{label}</dt>
            <dd className="text-right">{value}</dd>
          </div>
        ))}
      </dl>
    </details>
  );
}
