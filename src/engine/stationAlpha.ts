// src/engine/stationAlpha.ts
import type { SimulationState } from "./types";

export const initialStationAlphaState: SimulationState = {
  elapsedSeconds: 0,
  tickCount: 0,
  tracks: {
    T1: {
      id: "T1",
      name: "Up Approach Line",
      length: 1000,
      nextTrackId: "T2",
    },
    T2: {
      id: "T2",
      name: "Up Main Line",
      length: 500,
      exitPointId: "P101", // Exit is governed by Point 101
    },
    T3: {
      id: "T3",
      name: "Platform 1",
      length: 400,
      nextTrackId: null,
    },
    T4: {
      id: "T4",
      name: "Up Loop Line",
      length: 600,
      nextTrackId: null,
    },
  },
  points: {
    P101: {
      id: "P101",
      name: "Point 101",
      facingTrackId: "T2",
      normalTrackId: "T3",
      reverseTrackId: "T4",
      position: "NORMAL", // Defaults to straight route (Platform 1)
      isLocked: false,
    },
  },
  trains: {
    "12601": {
      id: "12601",
      number: "12601",
      name: "Superfast Express",
      currentTrackId: "T1",
      position: 0,
      speed: 25,
    },
  },
};
