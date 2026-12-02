// Step state machine for one pass between the two phones. Pure: the component renders it.

export type Side = 'a' | 'b';
export const other = (s: Side): Side => (s === 'a' ? 'b' : 'a');

export type FailReason = 'nothing' | 'incomplete' | 'error';

export type Phase =
  | { kind: 'idle' }
  | { kind: 'running'; from: Side; frame: number; frames: number; have: number; total: number }
  | { kind: 'done'; from: Side; added: number; addedIds: string[]; known: number; rejected: number }
  | { kind: 'failed'; from: Side; reason: FailReason };

export type PhaseEvent =
  | { type: 'start'; from: Side; frames: number }
  | { type: 'frame'; frame: number }
  | { type: 'progress'; have: number; total: number }
  | { type: 'complete'; added: number; addedIds: string[]; known: number; rejected: number }
  | { type: 'fail'; reason: FailReason }
  | { type: 'reset' };

export const IDLE: Phase = { kind: 'idle' };

export function reduce(p: Phase, e: PhaseEvent): Phase {
  switch (e.type) {
    case 'start':
      return { kind: 'running', from: e.from, frame: 0, frames: e.frames, have: 0, total: 0 };
    case 'frame':
      return p.kind === 'running' ? { ...p, frame: e.frame } : p;
    case 'progress':
      return p.kind === 'running' ? { ...p, have: e.have, total: e.total } : p;
    case 'complete':
      return p.kind === 'running' ? { kind: 'done', from: p.from, added: e.added, addedIds: e.addedIds, known: e.known, rejected: e.rejected } : p;
    case 'fail':
      return p.kind === 'running' ? { kind: 'failed', from: p.from, reason: e.reason } : p;
    case 'reset':
      return IDLE;
  }
}

/** 0..1 for the Flame on the receiving phone. */
export function flameProgress(p: Phase): number {
  if (p.kind === 'done') return 1;
  if (p.kind === 'running' && p.total > 0) return Math.min(1, p.have / p.total);
  return 0;
}
