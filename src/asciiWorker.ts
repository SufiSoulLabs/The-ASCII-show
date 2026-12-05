import { TOTAL_FRAMES, renderFrameUncached } from './asciiFrames';
import { attachFrameWorker } from './workerRunner';

attachFrameWorker(TOTAL_FRAMES, (index) => renderFrameUncached(index, 'standard'));
