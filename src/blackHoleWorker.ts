import { BH_TOTAL_FRAMES, renderBlackHoleFrame } from './blackHoleFrames';
import { attachFrameWorker } from './workerRunner';

attachFrameWorker(BH_TOTAL_FRAMES, renderBlackHoleFrame);
