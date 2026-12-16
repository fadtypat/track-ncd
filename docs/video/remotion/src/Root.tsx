import { Composition } from "remotion";
import { TrackNCD } from "./TrackNCD";

export const FPS = 30;
export const DURATION = 62 * FPS;

export const Root: React.FC = () => (
  <Composition id="TrackNCD" component={TrackNCD} durationInFrames={DURATION} fps={FPS} width={1920} height={1080} />
);
