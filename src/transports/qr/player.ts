export interface FramePlayer {
  stop(): void;
  readonly index: number;
}

/**
 * Shows frames[0], frames[1], ... and loops, one frame every 1000/fps ms.
 * onFrame fires immediately for the first frame.
 */
export function playFrames(
  frames: readonly string[],
  fps: number,
  onFrame: (text: string, index: number) => void,
): FramePlayer {
  if (frames.length === 0) throw new RangeError('no frames');
  if (!(fps > 0)) throw new RangeError('fps must be positive');
  let i = 0;
  const show = () => onFrame(frames[i] as string, i);
  show();
  const timer =
    frames.length > 1
      ? setInterval(() => {
          i = (i + 1) % frames.length;
          show();
        }, 1000 / fps)
      : undefined;
  return {
    stop() {
      if (timer) clearInterval(timer);
    },
    get index() {
      return i;
    },
  };
}
