import { SZ_TOTAL_FRAMES, renderScaleZoomFrame } from './scaleZoomFrames';
import { attachFrameWorker } from './workerRunner';

attachFrameWorker(SZ_TOTAL_FRAMES, renderScaleZoomFrame);
