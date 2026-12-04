import { TOTAL_FRAMES, renderFrameUncached, type ResolutionMode } from './asciiFrames';

interface WorkerRequest {
  type: 'init' | 'prioritize';
  resolution?: ResolutionMode;
  workerId?: number;
  workerCount?: number;
  skipIndex?: number;
  skipIndices?: number[];
  startIndex?: number;
  index?: number;
}

const workerScope = self as unknown as {
  postMessage: (message: unknown, transfer?: Transferable[]) => void;
};

let activeResolution: ResolutionMode = 'standard';
let workerId = 0;
let workerCount = 1;
const rendered = new Uint8Array(TOTAL_FRAMES);
const priorityQueue: number[] = [];
let bgIndices: number[] = [];
let bgCursor = 0;
let running = false;

function pickNextFrame(): number {
  while (priorityQueue.length > 0) {
    const idx = priorityQueue.shift()!;
    if (idx >= 0 && idx < TOTAL_FRAMES && !rendered[idx]) {
      return idx;
    }
  }
  while (bgCursor < bgIndices.length) {
    const idx = bgIndices[bgCursor++];
    if (!rendered[idx]) {
      return idx;
    }
  }
  return -1;
}

function renderNext() {
  const idx = pickNextFrame();
  if (idx < 0) {
    running = false;
    return;
  }

  rendered[idx] = 1;
  const res = activeResolution;
  const frame = renderFrameUncached(idx, res);
  workerScope.postMessage(
    {
      index: idx,
      resolution: res,
      chars: frame.chars,
      rgb: frame.rgb,
      cols: frame.cols,
      rows: frame.rows,
      phase: frame.phase,
      weight: frame.weight,
    },
    [frame.chars.buffer, frame.rgb.buffer]
  );

  setTimeout(renderNext, 0);
}

function ensureRunning() {
  if (!running) {
    running = true;
    setTimeout(renderNext, 0);
  }
}

self.addEventListener('message', (event: MessageEvent<WorkerRequest>) => {
  const data = event.data;
  if (!data) return;

  if (data.type === 'init') {
    activeResolution = data.resolution ?? 'standard';
    workerId = data.workerId ?? 0;
    workerCount = Math.max(1, data.workerCount ?? 1);
    rendered.fill(0);
    priorityQueue.length = 0;
    if (typeof data.skipIndex === 'number' && data.skipIndex >= 0 && data.skipIndex < TOTAL_FRAMES) {
      rendered[data.skipIndex] = 1;
    }
    if (data.skipIndices) {
      for (let i = 0; i < data.skipIndices.length; i++) {
        const s = data.skipIndices[i];
        if (s >= 0 && s < TOTAL_FRAMES) rendered[s] = 1;
      }
    }
    const start = ((data.startIndex ?? 0) % TOTAL_FRAMES + TOTAL_FRAMES) % TOTAL_FRAMES;
    bgIndices = [];
    for (let offset = workerId; offset < TOTAL_FRAMES; offset += workerCount) {
      const idx = (start + offset) % TOTAL_FRAMES;
      if (!rendered[idx]) bgIndices.push(idx);
    }
    bgCursor = 0;
    ensureRunning();
  } else if (data.type === 'prioritize' && typeof data.index === 'number') {
    const idx = ((data.index % TOTAL_FRAMES) + TOTAL_FRAMES) % TOTAL_FRAMES;
    if (!rendered[idx]) {
      priorityQueue.unshift(idx);
      ensureRunning();
    }
  }
});
