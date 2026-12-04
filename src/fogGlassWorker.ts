import { FG_TOTAL_FRAMES, renderFogGlassFrame } from './fogGlassFrames';

interface InitMsg {
  type: 'init';
  workerId: number;
  workerCount: number;
  skipIndex?: number;
  skipIndices?: number[];
  startIndex?: number;
}

interface PrioritizeMsg {
  type: 'prioritize';
  index: number;
}

type WorkerInMsg = InitMsg | PrioritizeMsg;

const rendered = new Uint8Array(FG_TOTAL_FRAMES);
const priorityQueue: number[] = [];
let bgIndices: number[] = [];
let bgCursor = 0;
let running = false;

function sendFrame(index: number) {
  if (index < 0 || index >= FG_TOTAL_FRAMES || rendered[index]) return;
  rendered[index] = 1;
  const frame = renderFogGlassFrame(index);
  (self as unknown as Worker).postMessage(
    {
      index,
      chars: frame.chars,
      rgb: frame.rgb,
      cols: frame.cols,
      rows: frame.rows,
      phase: frame.phase,
      weight: frame.weight,
    },
    [frame.chars.buffer, frame.rgb.buffer]
  );
}

function pump() {
  running = true;
  if (priorityQueue.length > 0) {
    const idx = priorityQueue.shift()!;
    sendFrame(idx);
    setTimeout(pump, 0);
    return;
  }

  while (bgCursor < bgIndices.length && rendered[bgIndices[bgCursor]]) {
    bgCursor++;
  }
  if (bgCursor < bgIndices.length) {
    const idx = bgIndices[bgCursor++];
    sendFrame(idx);
    setTimeout(pump, 0);
    return;
  }

  running = false;
}

self.onmessage = (event: MessageEvent<WorkerInMsg>) => {
  const msg = event.data;
  if (msg.type === 'init') {
    rendered.fill(0);
    if (typeof msg.skipIndex === 'number' && msg.skipIndex >= 0 && msg.skipIndex < FG_TOTAL_FRAMES) {
      rendered[msg.skipIndex] = 1;
    }
    if (msg.skipIndices) {
      for (let i = 0; i < msg.skipIndices.length; i++) {
        const s = msg.skipIndices[i];
        if (s >= 0 && s < FG_TOTAL_FRAMES) rendered[s] = 1;
      }
    }
    priorityQueue.length = 0;
    const start = ((msg.startIndex ?? 0) % FG_TOTAL_FRAMES + FG_TOTAL_FRAMES) % FG_TOTAL_FRAMES;
    bgIndices = [];
    for (let offset = msg.workerId; offset < FG_TOTAL_FRAMES; offset += msg.workerCount) {
      const idx = (start + offset) % FG_TOTAL_FRAMES;
      if (!rendered[idx]) bgIndices.push(idx);
    }
    bgCursor = 0;
    if (!running) pump();
  } else if (msg.type === 'prioritize') {
    if (msg.index >= 0 && msg.index < FG_TOTAL_FRAMES && !rendered[msg.index]) {
      priorityQueue.unshift(msg.index);
      if (!running) pump();
    }
  }
};
