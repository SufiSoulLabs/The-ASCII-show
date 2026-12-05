import type { AsciiFrame } from './frameTypes';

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

/**
 * Shared frame-caching worker runner supporting skipIndices, startIndex look-ahead,
 * and on-demand frame prioritization via zero-copy Transferable ArrayBuffers.
 */
export function attachFrameWorker(
  totalFrames: number,
  renderFrame: (index: number) => AsciiFrame
): void {
  const rendered = new Uint8Array(totalFrames);
  const priorityQueue: number[] = [];
  let bgIndices: number[] = [];
  let bgCursor = 0;
  let running = false;

  const sendFrame = (index: number) => {
    if (index < 0 || index >= totalFrames || rendered[index]) return;
    rendered[index] = 1;
    const frame = renderFrame(index);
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
  };

  const pump = () => {
    running = true;
    if (priorityQueue.length > 0) {
      sendFrame(priorityQueue.shift()!);
      setTimeout(pump, 0);
      return;
    }

    while (bgCursor < bgIndices.length && rendered[bgIndices[bgCursor]]) {
      bgCursor++;
    }
    if (bgCursor < bgIndices.length) {
      sendFrame(bgIndices[bgCursor++]);
      setTimeout(pump, 0);
      return;
    }

    running = false;
  };

  self.onmessage = (event: MessageEvent<WorkerInMsg>) => {
    const msg = event.data;
    if (!msg) return;
    if (msg.type === 'init') {
      rendered.fill(0);
      if (typeof msg.skipIndex === 'number' && msg.skipIndex >= 0 && msg.skipIndex < totalFrames) {
        rendered[msg.skipIndex] = 1;
      }
      if (msg.skipIndices) {
        for (let i = 0; i < msg.skipIndices.length; i++) {
          const s = msg.skipIndices[i];
          if (s >= 0 && s < totalFrames) rendered[s] = 1;
        }
      }
      priorityQueue.length = 0;
      const start = ((msg.startIndex ?? 0) % totalFrames + totalFrames) % totalFrames;
      bgIndices = [];
      const count = Math.max(1, msg.workerCount || 1);
      for (let offset = msg.workerId || 0; offset < totalFrames; offset += count) {
        const idx = (start + offset) % totalFrames;
        if (!rendered[idx]) bgIndices.push(idx);
      }
      bgCursor = 0;
      if (!running) pump();
    } else if (msg.type === 'prioritize') {
      const idx = ((msg.index % totalFrames) + totalFrames) % totalFrames;
      if (!rendered[idx]) {
        priorityQueue.unshift(idx);
        if (!running) pump();
      }
    }
  };
}
