// src/engine/newCoochBehar.ts
import type { SimulationState } from "./types";

export const initialNCBState: SimulationState = {
  stationCode: "NCB",
  stationName: "New Cooch Behar Junction (NFR)",
  elapsedSeconds: 0,
  tickCount: 0,
  tracks: {
    // --- WEST APPROACHES ---
    W1: {
      id: "W1",
      name: "NJP–Falakata Main (110 km/h)",
      length: 1000,
      nextTrackId: "WT1",
      exitSignalId: "S1",
    },
    W2: {
      id: "W2",
      name: "Mathabhanga Line (110 km/h)",
      length: 1000,
      nextTrackId: "WT1",
      exitSignalId: "S2",
    },

    // --- WEST THROAT LADDER ---
    WT1: {
      id: "WT1",
      name: "West Throat (P101)",
      length: 250,
      exitPointId: "P101",
    },
    WT2: {
      id: "WT2",
      name: "West Loop Ladder (P102)",
      length: 200,
      exitPointId: "P102",
    },
    WT3: {
      id: "WT3",
      name: "South Branch Lead (P103)",
      length: 200,
      exitPointId: "P103",
    },

    // --- NCB STATION PLATFORMS & GOODS YARD (North to South) ---
    T4: {
      id: "T4",
      name: "NCB Goods Yard",
      length: 680,
      nextTrackId: "ET1",
      exitSignalId: "S6",
      isStationTrack: true,
    },
    T3: {
      id: "T3",
      name: "Platform 3 (Loop)",
      length: 550,
      nextTrackId: "ET1",
      exitSignalId: "S5",
      isStationTrack: true,
    },
    T2: {
      id: "T2",
      name: "Platform 2 (Main)",
      length: 550,
      nextTrackId: "ET1",
      exitSignalId: "S4",
      isStationTrack: true,
    },
    T1: {
      id: "T1",
      name: "Platform 1 (Branch)",
      length: 500,
      nextTrackId: "ET1",
      exitSignalId: "S3",
      isStationTrack: true,
    },

    // --- EAST THROAT & CORRIDOR SPLIT ---
    ET1: {
      id: "ET1",
      name: "East Throat (P104)",
      length: 250,
      exitPointId: "P104",
    },
    ET2: {
      id: "ET2",
      name: "South-East Branch Lead (P105)",
      length: 200,
      exitPointId: "P105",
    },

    // --- EAST / SOUTH DEPARTURE CORRIDORS ---
    E1: {
      id: "E1",
      name: "New Alipurduar Main (110 km/h)",
      length: 1000,
      nextTrackId: null,
    },
    E2: {
      id: "E2",
      name: "Golokganj–Dhubri Line (75 km/h)",
      length: 1000,
      nextTrackId: null,
    },
    E3: {
      id: "E3",
      name: "Cooch Behar–Bamanhat (80 km/h)",
      length: 1000,
      nextTrackId: null,
    },
  },

  points: {
    // West Entry Ladder
    P101: {
      id: "P101",
      name: "P101 (Main/Yard Split)",
      zoneTrackId: "WT1",
      normalTrackId: "WT3", // Towards PF-2 Main & PF-1
      reverseTrackId: "WT2", // Diverge North to PF-3 Loop & Goods Yard
      position: "NORMAL",
      isLocked: false,
    },
    P102: {
      id: "P102",
      name: "P102 (PF-3 / Goods Yard)",
      zoneTrackId: "WT2",
      normalTrackId: "T3", // Platform 3 (Loop)
      reverseTrackId: "T4", // NCB Goods Yard
      position: "NORMAL",
      isLocked: false,
    },
    P103: {
      id: "P103",
      name: "P103 (PF-2 Main / PF-1)",
      zoneTrackId: "WT3",
      normalTrackId: "T2", // Platform 2 (Main)
      reverseTrackId: "T1", // Platform 1 (South/Branch)
      position: "NORMAL",
      isLocked: false,
    },

    // East Departure Split
    P104: {
      id: "P104",
      name: "P104 (Alipurduar / Branch Split)",
      zoneTrackId: "ET1",
      normalTrackId: "E1", // Straight to New Alipurduar Main
      reverseTrackId: "ET2", // Diverge South to Dhubri / Bamanhat
      position: "NORMAL",
      isLocked: false,
    },
    P105: {
      id: "P105",
      name: "P105 (Dhubri / Bamanhat Split)",
      zoneTrackId: "ET2",
      normalTrackId: "E2", // Golokganj - Dhubri Line
      reverseTrackId: "E3", // Cooch Behar - Bamanhat Line
      position: "NORMAL",
      isLocked: false,
    },
  },

  signals: {
    // Home Signal S1: NJP Main Line
    S1: {
      id: "S1",
      name: "Home S1 (NJP Main)",
      type: "HOME",
      trackId: "W1",
      aspect: "RED",
      isCleared: false,
      activeLockedPoints: [],
      interlockRules: [
        {
          // Route to PF-2 (Main) — High-speed GREEN
          requiredPoints: { P101: "NORMAL", P103: "NORMAL" },
          protectedTracks: ["WT1", "WT3", "T2"],
          lockedPoints: ["P101", "P103"],
          conflictingSignals: ["S2"],
          aspect: "GREEN",
        },
        {
          // Route to PF-1 (Branch) — Diverging YELLOW
          requiredPoints: { P101: "NORMAL", P103: "REVERSE" },
          protectedTracks: ["WT1", "WT3", "T1"],
          lockedPoints: ["P101", "P103"],
          conflictingSignals: ["S2"],
          aspect: "YELLOW",
        },
        {
          // Route to PF-3 (Loop) — Diverging YELLOW
          requiredPoints: { P101: "REVERSE", P102: "NORMAL" },
          protectedTracks: ["WT1", "WT2", "T3"],
          lockedPoints: ["P101", "P102"],
          conflictingSignals: ["S2"],
          aspect: "YELLOW",
        },
        {
          // Route to NCB Goods Yard — Diverging YELLOW
          requiredPoints: { P101: "REVERSE", P102: "REVERSE" },
          protectedTracks: ["WT1", "WT2", "T4"],
          lockedPoints: ["P101", "P102"],
          conflictingSignals: ["S2"],
          aspect: "YELLOW",
        },
      ],
    },

    // Home Signal S2: Mathabhanga Branch Line
    S2: {
      id: "S2",
      name: "Home S2 (Mathabhanga)",
      type: "HOME",
      trackId: "W2",
      aspect: "RED",
      isCleared: false,
      activeLockedPoints: [],
      interlockRules: [
        {
          requiredPoints: { P101: "NORMAL", P103: "REVERSE" },
          protectedTracks: ["WT1", "WT3", "T1"],
          lockedPoints: ["P101", "P103"],
          conflictingSignals: ["S1"],
          aspect: "YELLOW",
        },
        {
          requiredPoints: { P101: "NORMAL", P103: "NORMAL" },
          protectedTracks: ["WT1", "WT3", "T2"],
          lockedPoints: ["P101", "P103"],
          conflictingSignals: ["S1"],
          aspect: "YELLOW",
        },
        {
          requiredPoints: { P101: "REVERSE", P102: "NORMAL" },
          protectedTracks: ["WT1", "WT2", "T3"],
          lockedPoints: ["P101", "P102"],
          conflictingSignals: ["S1"],
          aspect: "YELLOW",
        },
      ],
    },

    // Starter S3: Platform 1 -> Alipurduar / Dhubri / Bamanhat
    S3: {
      id: "S3",
      name: "Starter S3 (PF-1)",
      type: "STARTER",
      trackId: "T1",
      aspect: "RED",
      isCleared: false,
      activeLockedPoints: [],
      interlockRules: [
        {
          requiredPoints: { P104: "NORMAL" },
          protectedTracks: ["ET1", "E1"],
          lockedPoints: ["P104"],
          conflictingSignals: ["S4", "S5", "S6"],
          aspect: "YELLOW",
        },
        {
          requiredPoints: { P104: "REVERSE", P105: "NORMAL" },
          protectedTracks: ["ET1", "ET2", "E2"],
          lockedPoints: ["P104", "P105"],
          conflictingSignals: ["S4", "S5", "S6"],
          aspect: "YELLOW",
        },
        {
          requiredPoints: { P104: "REVERSE", P105: "REVERSE" },
          protectedTracks: ["ET1", "ET2", "E3"],
          lockedPoints: ["P104", "P105"],
          conflictingSignals: ["S4", "S5", "S6"],
          aspect: "YELLOW",
        },
      ],
    },

    // Starter S4: Platform 2 (Main) -> Alipurduar / Dhubri / Bamanhat
    S4: {
      id: "S4",
      name: "Starter S4 (PF-2 Main)",
      type: "STARTER",
      trackId: "T2",
      aspect: "RED",
      isCleared: false,
      activeLockedPoints: [],
      interlockRules: [
        {
          requiredPoints: { P104: "NORMAL" },
          protectedTracks: ["ET1", "E1"],
          lockedPoints: ["P104"],
          conflictingSignals: ["S3", "S5", "S6"],
          aspect: "GREEN",
        },
        {
          requiredPoints: { P104: "REVERSE", P105: "NORMAL" },
          protectedTracks: ["ET1", "ET2", "E2"],
          lockedPoints: ["P104", "P105"],
          conflictingSignals: ["S3", "S5", "S6"],
          aspect: "YELLOW",
        },
        {
          requiredPoints: { P104: "REVERSE", P105: "REVERSE" },
          protectedTracks: ["ET1", "ET2", "E3"],
          lockedPoints: ["P104", "P105"],
          conflictingSignals: ["S3", "S5", "S6"],
          aspect: "YELLOW",
        },
      ],
    },

    // Starter S5: Platform 3 (Loop) -> Alipurduar
    S5: {
      id: "S5",
      name: "Starter S5 (PF-3 Loop)",
      type: "STARTER",
      trackId: "T3",
      aspect: "RED",
      isCleared: false,
      activeLockedPoints: [],
      interlockRules: [
        {
          requiredPoints: { P104: "NORMAL" },
          protectedTracks: ["ET1", "E1"],
          lockedPoints: ["P104"],
          conflictingSignals: ["S3", "S4", "S6"],
          aspect: "YELLOW",
        },
        {
          requiredPoints: { P104: "REVERSE", P105: "NORMAL" },
          protectedTracks: ["ET1", "ET2", "E2"],
          lockedPoints: ["P104", "P105"],
          conflictingSignals: ["S3", "S4", "S6"],
          aspect: "YELLOW",
        },
      ],
    },

    // Starter S6: NCB Goods Yard -> Alipurduar
    S6: {
      id: "S6",
      name: "Starter S6 (Goods Yard)",
      type: "STARTER",
      trackId: "T4",
      aspect: "RED",
      isCleared: false,
      activeLockedPoints: [],
      interlockRules: [
        {
          requiredPoints: { P104: "NORMAL" },
          protectedTracks: ["ET1", "E1"],
          lockedPoints: ["P104"],
          conflictingSignals: ["S3", "S4", "S5"],
          aspect: "YELLOW",
        },
      ],
    },
  },

  trains: {
    BCN410: {
      id: "BCN410",
      number: "BCN-410",
      name: "NJP–Guwahati Goods",
      category: "FREIGHT",
      length: 520,
      currentTrackId: "W1",
      position: 0,
      speed: 16,
      maxSpeed: 16, // ~58 km/h
      status: "ACTIVE",
      schedule: {
        assignedTrackId: "T4",
        platformLabel: "GOODS YARD (T4)",
        isNonStop: false,
        scheduledArrival: 110,
        scheduledDeparture: 210,
        minDwellSeconds: 20,
        dwellRemaining: 20,
        actualArrival: null,
        actualDeparture: null,
      },
    },
  },

  scheduledSpawns: [
    {
      spawnAtSeconds: 25,
      spawned: false,
      train: {
        id: "12501",
        number: "12501",
        name: "Poorvottar Sampark Kranti",
        category: "SUPERFAST",
        length: 320,
        currentTrackId: "W1",
        position: 0,
        speed: 30,
        maxSpeed: 30, // ~108 km/h (matches 110 km/h NJP-Alipurduar trunk limit)
        status: "ACTIVE",
        schedule: {
          assignedTrackId: "T2",
          platformLabel: "PF-2 MAIN → ALIPURDUAR",
          isNonStop: false,
          scheduledArrival: 85,
          scheduledDeparture: 115,
          minDwellSeconds: 12,
          dwellRemaining: 12,
          actualArrival: null,
          actualDeparture: null,
        },
      },
    },
    {
      spawnAtSeconds: 45,
      spawned: false,
      train: {
        id: "07541",
        number: "07541",
        name: "Siliguri–Dhubri DEMU",
        category: "PASSENGER",
        length: 200,
        currentTrackId: "W2", // Arriving via Mathabhanga branch!
        position: 0,
        speed: 20,
        maxSpeed: 20,
        status: "ACTIVE",
        schedule: {
          assignedTrackId: "T1",
          platformLabel: "PF-1 → DHUBRI (E2)",
          isNonStop: false,
          scheduledArrival: 115,
          scheduledDeparture: 145,
          minDwellSeconds: 15,
          dwellRemaining: 15,
          actualArrival: null,
          actualDeparture: null,
        },
      },
    },
    {
      spawnAtSeconds: 85,
      spawned: false,
      train: {
        id: "15467",
        number: "15467",
        name: "NJP–Bamanhat Express",
        category: "EXPRESS",
        length: 240,
        currentTrackId: "W1",
        position: 0,
        speed: 24,
        maxSpeed: 24,
        status: "ACTIVE",
        schedule: {
          assignedTrackId: "T3",
          platformLabel: "PF-3 → BAMANHAT (E3)",
          isNonStop: false,
          scheduledArrival: 150,
          scheduledDeparture: 180,
          minDwellSeconds: 12,
          dwellRemaining: 12,
          actualArrival: null,
          actualDeparture: null,
        },
      },
    },
  ],

  occupiedTracks: {
    W1: true,
    W2: false,
    WT1: false,
    WT2: false,
    WT3: false,
    T4: false,
    T3: false,
    T2: false,
    T1: false,
    ET1: false,
    ET2: false,
    E1: false,
    E2: false,
    E3: false,
  },

  eventLog: [
    {
      id: 1,
      timeSeconds: 0,
      level: "INFO",
      message:
        "NCB Panel Online. BCN-410 Goods on NJP Main — route to Goods Yard (T4).",
    },
  ],
};
