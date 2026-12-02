import type { ReactNode } from 'react';

export interface DetailsPanelProps {
  title: string;
  rows: readonly (readonly [label: string, value: ReactNode])[];
  /** Fires when the panel opens or closes, so a screen can poll only while it is open. */
  onToggle?: (open: boolean) => void;
}

/** A collapsed, text-only list of facts. Collapsed by default; the summary is a 48 px target. */
export function DetailsPanel({ title, rows, onToggle }: DetailsPanelProps) {
  return (
    <details
      className="rounded-xl border border-white/10 px-4"
      onToggle={(e) => onToggle?.((e.currentTarget as HTMLDetailsElement).open)}
    >
      <summary className="flex min-h-12 cursor-pointer items-center font-semibold">{title}</summary>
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
