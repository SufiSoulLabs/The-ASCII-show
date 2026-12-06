import { AB_TOTAL_FRAMES, renderAbyssFrame } from './abyssFrames';
import { attachFrameWorker } from './workerRunner';

attachFrameWorker(AB_TOTAL_FRAMES, renderAbyssFrame);
