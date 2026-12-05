import { BR_TOTAL_FRAMES, renderBreathlessFrame } from './breathlessFrames';
import { attachFrameWorker } from './workerRunner';

attachFrameWorker(BR_TOTAL_FRAMES, renderBreathlessFrame);
