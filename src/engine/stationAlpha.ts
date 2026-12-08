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
      exitSignalId: "S1",
    },
    T2: {
      id: "T2",
      name: "Up Main Line",
      length: 500,
      exitPointId: "P101",
    },
    T3: {
      id: "T3",
      name: "Platform 1",
      length: 400,
      nextTrackId: "T5",
      exitSignalId: "S2",
    },
    T4: {
      id: "T4",
      name: "Up Loop Line",
      length: 600,
      nextTrackId: "T5",
      exitSignalId: "S3",
    },
    T5: {
      id: "T5",
      name: "Up Departure Line",
      length: 1000,
      nextTrackId: null, // Station boundary exit
    },
  },
  points: {
    P101: {
      id: "P101",
      name: "Point 101 (Entry)",
      zoneTrackId: "T2",
      normalTrackId: "T3",
      reverseTrackId: "T4",
      position: "NORMAL",
      isLocked: false,
    },
    P102: {
      id: "P102",
      name: "Point 102 (Exit)",
      zoneTrackId: "T5",
      normalTrackId: "T3",
      reverseTrackId: "T4",
      position: "NORMAL",
      isLocked: false,
    },
  },
  signals: {
    S1: {
      id: "S1",
      name: "Home S1",
      type: "HOME",
      trackId: "T1",
      aspect: "RED",
      isCleared: false,
    },
    S2: {
      id: "S2",
      name: "Starter S2 (PF-1)",
      type: "STARTER",
      trackId: "T3",
      aspect: "RED",
      isCleared: false,
    },
    S3: {
      id: "S3",
      name: "Starter S3 (Loop)",
      type: "STARTER",
      trackId: "T4",
      aspect: "RED",
      isCleared: false,
    },
  },
  trains: {
    "56214": {
      id: "56214",
      number: "56214",
      name: "Slow Passenger",
      category: "PASSENGER",
      length: 220,
      currentTrackId: "T1",
      position: 0,
      speed: 18,
      maxSpeed: 18, // 65 km/h
      status: "ACTIVE",
    },
  },
  scheduledSpawns: [
    {
      spawnAtSeconds: 28,
      spawned: false,
      train: {
        id: "12601",
        number: "12601",
        name: "Superfast Express",
        category: "SUPERFAST",
        length: 300,
        currentTrackId: "T1",
        position: 0,
        speed: 28,
        maxSpeed: 28, // 100 km/h
        status: "ACTIVE",
      },
    },
  ],
  occupiedTracks: {
    T1: true,
    T2: false,
    T3: false,
    T4: false,
    T5: false,
  },
  eventLog: [
    {
      id: 1,
      timeSeconds: 0,
      level: "INFO",
      message:
        "56214 Passenger approaching. Route to Loop (T4) to let 12601 overtake!",
    },
  ],
};
