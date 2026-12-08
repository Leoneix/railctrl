// src/engine/types.ts

export type PointPosition = "NORMAL" | "REVERSE";

export type SignalAspect = "RED" | "YELLOW" | "GREEN";

export type SignalType = "HOME" | "STARTER";

export type TrainCategory = "SUPERFAST" | "EXPRESS" | "PASSENGER" | "FREIGHT";

export interface Track {
  id: string;
  name: string;
  length: number;
  nextTrackId?: string | null;
  exitPointId?: string;
  exitSignalId?: string;
  isStationTrack?: boolean;
}

export interface Point {
  id: string;
  name: string;
  zoneTrackId: string;
  normalTrackId: string;
  reverseTrackId: string;
  position: PointPosition;
  isLocked: boolean;
}

export interface SignalRouteRule {
  requiredPoints: Record<string, PointPosition>;
  protectedTracks: string[];
  lockedPoints: string[];
  conflictingSignals: string[];
  aspect: "GREEN" | "YELLOW";
}

export interface Signal {
  id: string;
  name: string;
  type: SignalType;
  trackId: string;
  aspect: SignalAspect;
  isCleared: boolean;
  activeLockedPoints: string[];
  activeLockedTracks: string[];
  interlockRules: SignalRouteRule[];
}

export interface NXExitButton {
  id: string;
  label: string;
  trackId: string;
}

export interface NXRoute {
  id: string;
  entrySignalId: string;
  exitButtonId: string;
  label: string;
  requiredPoints: Record<string, PointPosition>;
}

export interface TrainSchedule {
  assignedTrackId: string;
  platformLabel: string;
  isNonStop: boolean;
  scheduledArrival: number;
  scheduledDeparture: number;
  minDwellSeconds: number;
  dwellRemaining: number;
  actualArrival: number | null;
  actualDeparture: number | null;
}

export interface Train {
  id: string;
  number: string;
  name: string;
  category: TrainCategory;
  length: number;
  currentTrackId: string;
  position: number;
  speed: number;
  maxSpeed: number;
  status: "ACTIVE" | "COMPLETED";
  schedule: TrainSchedule;
}

export interface ScheduledTrainSpawn {
  spawnAtSeconds: number;
  spawned: boolean;
  train: Train;
}

export interface LogEntry {
  id: number;
  timeSeconds: number;
  level: "INFO" | "WARN";
  message: string;
}

export interface SimulationState {
  stationCode: string;
  stationName: string;
  tracks: Record<string, Track>;
  points: Record<string, Point>;
  signals: Record<string, Signal>;
  nxExitButtons: Record<string, NXExitButton>;
  nxRoutes: NXRoute[];
  trains: Record<string, Train>;
  scheduledSpawns: ScheduledTrainSpawn[];
  occupiedTracks: Record<string, boolean>;
  lockedTracks: Record<string, boolean>;
  eventLog: LogEntry[];
  elapsedSeconds: number;
  tickCount: number;
}
