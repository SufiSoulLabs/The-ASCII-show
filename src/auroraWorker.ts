import { AU_TOTAL_FRAMES, renderAuroraFrame } from './auroraFrames';
import { attachFrameWorker } from './workerRunner';

attachFrameWorker(AU_TOTAL_FRAMES, renderAuroraFrame);
