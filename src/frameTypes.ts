export type AnimationPhase =
  | 'The Ember'
  | 'Smoke Veil'
  | 'Coalescing'
  | 'Manifesting'
  | 'Tipping Hat'
  | 'Lighting Up'
  | 'Walking Off';

export interface AsciiFrame {
  chars: Uint8Array;
  rgb: Uint8Array;
  cols: number;
  rows: number;
  phase: AnimationPhase;
  weight: number;
}

// Tight cinema-leading monospace aspect ratio for denser, engraving-grade photographic ASCII
export const CELL_ASPECT = 1.66;
