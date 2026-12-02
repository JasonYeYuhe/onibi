import { describe, expect, it } from 'vitest';
import { readTrackControls } from './camera';

describe('readTrackControls', () => {
  it('offers nothing for missing or odd capabilities', () => {
    expect(readTrackControls(undefined)).toEqual({ torch: false, zoom: null });
    expect(readTrackControls({ torch: 'yes', zoom: { min: 1 } })).toEqual({ torch: false, zoom: null });
    expect(readTrackControls({ zoom: { min: 2, max: 2 } }).zoom).toBeNull();
  });
  it('reads torch and zoom, defaulting the step', () => {
    expect(readTrackControls({ torch: true, zoom: { min: 1, max: 5, step: 0.5 } })).toEqual({
      torch: true,
      zoom: { min: 1, max: 5, step: 0.5 },
    });
    expect(readTrackControls({ zoom: { min: 1, max: 5 } }).zoom?.step).toBe(0.1);
  });
});
