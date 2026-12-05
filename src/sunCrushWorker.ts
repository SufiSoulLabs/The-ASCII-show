import { SC_TOTAL_FRAMES, renderSunCrushFrame } from './sunCrushFrames';
import { attachFrameWorker } from './workerRunner';

attachFrameWorker(SC_TOTAL_FRAMES, renderSunCrushFrame);
