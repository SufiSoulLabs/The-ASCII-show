import { FG_TOTAL_FRAMES, renderFogGlassFrame } from './fogGlassFrames';
import { attachFrameWorker } from './workerRunner';

attachFrameWorker(FG_TOTAL_FRAMES, renderFogGlassFrame);
