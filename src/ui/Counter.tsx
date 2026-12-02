/** Monospace readout, a nod to BBS screens. The label is always visible text. */
export function Counter({ label, value }: { label: string; value: string | number }) {
  return (
    <span className="inline-flex items-baseline gap-2 font-mono">
      <span className="text-sm text-bone/70">{label}</span>
      <span className="text-lg font-semibold tabular-nums text-fire">{value}</span>
    </span>
  );
}
