// src/engine/types.ts

export type PointPosition = "NORMAL" | "REVERSE";

export interface Track {
  id: string;
  name: string;
  length: number; // Length in meters
  /**
   * Direct next track ID (used when there is no diverging switch at the exit).
   */
  nextTrackId?: string | null;
  /**
   * ID of the facing Point at the exit of this track.
   * When present, the Point's position determines the next track.
   */
  exitPointId?: string;
}

export interface Point {
  id: string;
  name: string;
  facingTrackId: string; // Track approaching the switch blades (T2)
  normalTrackId: string; // Straight path (T3 - Platform 1)
  reverseTrackId: string; // Diverging path (T4 - Loop Line)
  position: PointPosition;
  isLocked: boolean; // Foundation for interlocking safety
}

export interface Train {
  id: string;
  number: string;
  name: string;
  currentTrackId: string;
  position: number;
  speed: number;
}

export interface SimulationState {
  tracks: Record<string, Track>;
  points: Record<string, Point>;
  trains: Record<string, Train>;
  elapsedSeconds: number;
  tickCount: number;
}
