// The real pass between two lanterns, without any DOM: frames from the sender are put through a
// QR "screen and camera" (injected) and the decoded text is fed to the receiver's catcher.
import type { Lantern } from '../../app/engine.types';
import { frameDwellMs, remainingDwellMs } from './pacing';
import type { PhaseEvent } from './phase';

export interface ExchangeIO {
  /** Show one frame as a QR code and read it back. Returns every text decoded from it. */
  showAndRead(frameText: string, index: number, total: number): Promise<string[]>;
  /** Wait; resolves early when the signal aborts. */
  sleep(ms: number, signal?: AbortSignal): Promise<void>;
  now(): number;
}

export interface ExchangeOptions {
  dispatch(e: PhaseEvent): void;
  signal?: AbortSignal;
  /** How many times the frame loop may repeat when a pass was not complete (a frame missed). */
  maxRounds?: number;
}

export async function runExchange(
  sender: Lantern,
  receiver: Lantern,
  from: 'a' | 'b',
  io: ExchangeIO,
  opts: ExchangeOptions,
): Promise<boolean> {
  const { dispatch, signal } = opts;
  const plan = sender.preparePass();
  if (plan.frames.length === 0) {
    dispatch({ type: 'start', from, frames: 0 });
    dispatch({ type: 'fail', reason: 'nothing' });
    return false;
  }
  const total = plan.frames.length;
  const dwell = frameDwellMs(total);
  const catcher = receiver.startCatch();
  dispatch({ type: 'start', from, frames: total });
  try {
    for (let round = 0; round < (opts.maxRounds ?? 3); round++) {
      for (let i = 0; i < total; i++) {
        if (signal?.aborted) return false;
        const t0 = io.now();
        dispatch({ type: 'frame', frame: i + 1 });
        const texts = await io.showAndRead(plan.frames[i] as string, i, total);
        for (const text of texts) {
          const ev = catcher.accept(text);
          if (ev.status === 'progress') dispatch({ type: 'progress', have: ev.have, total: ev.total });
          if (ev.status === 'complete') {
            const { added, known, rejected } = ev.received;
            dispatch({ type: 'complete', added: added.length, addedIds: added.map((i) => i.id), known, rejected });
            return true;
          }
        }
        // Only the first round is paced for show; repeats are quick.
        await io.sleep(round === 0 ? remainingDwellMs(dwell, io.now() - t0) : 0, signal);
      }
    }
    dispatch({ type: 'fail', reason: 'incomplete' });
    return false;
  } catch {
    dispatch({ type: 'fail', reason: 'error' });
    return false;
  } finally {
    catcher.reset();
  }
}
