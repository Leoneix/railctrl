// src/engine/simulation.ts
import type {
  LogEntry,
  PointPosition,
  Signal,
  SignalRouteRule,
  SimulationState,
  Track,
  Train,
} from "./types";

const ACCEL_RATE = 0.65;
const BRAKE_RATE = 0.85;
const SIGNAL_STOP_MARGIN = 10;
const TURNOUT_SPEED_LIMIT = 15; // 54 km/h
const SAFE_FOLLOW_GAP = 60;

function computeOccupiedTracks(
  tracks: Record<string, Track>,
  trains: Record<string, Train>,
): Record<string, boolean> {
  const occupied: Record<string, boolean> = {};
  for (const trackId of Object.keys(tracks)) {
    occupied[trackId] = false;
  }
  for (const train of Object.values(trains)) {
    if (
      train.status === "ACTIVE" &&
      occupied[train.currentTrackId] !== undefined
    ) {
      occupied[train.currentTrackId] = true;
    }
  }
  return occupied;
}

function appendLog(
  logs: LogEntry[],
  timeSeconds: number,
  level: "INFO" | "WARN",
  message: string,
): LogEntry[] {
  const nextId = logs.length > 0 ? logs[0].id + 1 : 1;
  return [{ id: nextId, timeSeconds, level, message }, ...logs].slice(0, 18);
}

export function resolveNextTrackId(
  currentTrack: Track,
  state: SimulationState,
): string | null {
  if (currentTrack.exitPointId) {
    const point = state.points[currentTrack.exitPointId];
    if (!point) return null;
    return point.position === "NORMAL"
      ? point.normalTrackId
      : point.reverseTrackId;
  }
  return currentTrack.nextTrackId ?? null;
}

function computePointLocks(state: SimulationState) {
  // Collect all points currently route-locked by cleared signals
  const routeLockedSet = new Set<string>();
  for (const sig of Object.values(state.signals)) {
    if (sig.isCleared) {
      for (const ptId of sig.activeLockedPoints) {
        routeLockedSet.add(ptId);
      }
    }
  }

  const nextPoints = { ...state.points };
  for (const ptId of Object.keys(nextPoints)) {
    const pt = nextPoints[ptId];
    const lockedByOccupancy = Boolean(state.occupiedTracks[pt.zoneTrackId]);
    nextPoints[ptId] = {
      ...pt,
      isLocked: lockedByOccupancy || routeLockedSet.has(ptId),
    };
  }
  return nextPoints;
}

export function setPointPosition(
  state: SimulationState,
  pointId: string,
  newPosition: PointPosition,
): SimulationState {
  const point = state.points[pointId];
  if (!point) return state;

  if (point.isLocked) {
    return {
      ...state,
      eventLog: appendLog(
        state.eventLog,
        state.elapsedSeconds,
        "WARN",
        `INTERLOCK REJECTED: ${point.id} is locked by route or track occupancy.`,
      ),
    };
  }

  return {
    ...state,
    points: {
      ...state.points,
      [pointId]: { ...point, position: newPosition },
    },
    eventLog: appendLog(
      state.eventLog,
      state.elapsedSeconds,
      "INFO",
      `${point.id} set to ${newPosition}.`,
    ),
  };
}

export function toggleSignal(
  state: SimulationState,
  signalId: string,
): SimulationState {
  const signal = state.signals[signalId];
  if (!signal) return state;

  // Replacing a cleared signal back to RED is always permitted
  if (signal.isCleared) {
    const updated: Signal = {
      ...signal,
      isCleared: false,
      aspect: "RED",
      activeLockedPoints: [],
    };
    const nextState: SimulationState = {
      ...state,
      signals: { ...state.signals, [signalId]: updated },
      eventLog: appendLog(
        state.eventLog,
        state.elapsedSeconds,
        "INFO",
        `${signal.id} replaced to RED.`,
      ),
    };
    return { ...nextState, points: computePointLocks(nextState) };
  }

  // If this is a Starter signal on a station/platform track, verify mandatory dwell is complete
  const sourceTrack = state.tracks[signal.trackId];
  if (sourceTrack?.isStationTrack) {
    const dwellingTrain = Object.values(state.trains).find(
      (t) =>
        t.status === "ACTIVE" &&
        t.currentTrackId === sourceTrack.id &&
        t.schedule.dwellRemaining > 0,
    );
    if (dwellingTrain) {
      return {
        ...state,
        eventLog: appendLog(
          state.eventLog,
          state.elapsedSeconds,
          "WARN",
          `HOLD DEPARTURE: Train ${dwellingTrain.number} boarding/ops (${dwellingTrain.schedule.dwellRemaining.toFixed(0)}s left).`,
        ),
      };
    }
  }

  // Evaluate interlocking rules to find a valid aligned route
  let matchedRule: SignalRouteRule | null = null;
  let lastRejectionReason =
    "No valid route aligned for current point positions.";

  for (const rule of signal.interlockRules) {
    // 1. Check required point positions
    const pointsAligned = Object.entries(rule.requiredPoints).every(
      ([ptId, reqPos]) => state.points[ptId]?.position === reqPos,
    );
    if (!pointsAligned) continue;

    // 2. Check conflicting signals
    const conflictActive = rule.conflictingSignals.some(
      (otherSigId) => state.signals[otherSigId]?.isCleared,
    );
    if (conflictActive) {
      lastRejectionReason = `Conflicting signal active on route for ${signal.id}.`;
      continue;
    }

    // 3. Check track circuit occupancy
    const blockedTrack = rule.protectedTracks.find(
      (tId) => state.occupiedTracks[tId],
    );
    if (blockedTrack) {
      lastRejectionReason = `Route track ${blockedTrack} is currently occupied.`;
      continue;
    }

    matchedRule = rule;
    break;
  }

  if (!matchedRule) {
    return {
      ...state,
      eventLog: appendLog(
        state.eventLog,
        state.elapsedSeconds,
        "WARN",
        `INTERLOCK REJECTED (${signal.id}): ${lastRejectionReason}`,
      ),
    };
  }

  const updatedSignal: Signal = {
    ...signal,
    isCleared: true,
    aspect: matchedRule.aspect,
    activeLockedPoints: matchedRule.lockedPoints,
  };

  const tempState: SimulationState = {
    ...state,
    signals: { ...state.signals, [signalId]: updatedSignal },
  };

  return {
    ...tempState,
    points: computePointLocks(tempState),
    eventLog: appendLog(
      state.eventLog,
      state.elapsedSeconds,
      "INFO",
      `${signal.id} cleared (${matchedRule.aspect}) → [${matchedRule.protectedTracks.join(" → ")}].`,
    ),
  };
}

export function stepSimulation(
  state: SimulationState,
  dtSeconds: number,
): SimulationState {
  const nextTrains = { ...state.trains };
  const nextSignals = { ...state.signals };
  const nextSpawns = state.scheduledSpawns.map((s) => ({ ...s }));
  let nextLogs = state.eventLog;
  const nextTime = state.elapsedSeconds + dtSeconds;

  // 1. Check scheduled incoming trains
  for (const entry of nextSpawns) {
    if (!entry.spawned && nextTime >= entry.spawnAtSeconds) {
      const entryBlocked = Object.values(nextTrains).some(
        (t) =>
          t.status === "ACTIVE" &&
          t.currentTrackId === entry.train.currentTrackId &&
          t.position < 340,
      );

      if (!entryBlocked) {
        entry.spawned = true;
        nextTrains[entry.train.id] = {
          ...entry.train,
          schedule: { ...entry.train.schedule },
        };
        nextLogs = appendLog(
          nextLogs,
          nextTime,
          "INFO",
          `Train ${entry.train.number} (${entry.train.name}) entered ${entry.train.currentTrackId}.`,
        );
      }
    }
  }

  // 2. Advance active trains
  for (const trainId of Object.keys(nextTrains)) {
    const train = nextTrains[trainId];
    if (train.status !== "ACTIVE") continue;

    const currentTrack = state.tracks[train.currentTrackId];
    if (!currentTrack) continue;

    let nextSchedule = { ...train.schedule };

    // Dwell timer on platform / goods tracks
    if (
      currentTrack.isStationTrack &&
      !nextSchedule.isNonStop &&
      train.speed === 0 &&
      nextSchedule.dwellRemaining > 0
    ) {
      const prevDwell = nextSchedule.dwellRemaining;
      nextSchedule.dwellRemaining = Math.max(0, prevDwell - dtSeconds);
      if (prevDwell > 0 && nextSchedule.dwellRemaining === 0) {
        nextLogs = appendLog(
          nextLogs,
          nextTime,
          "INFO",
          `Train ${train.number} halt complete on ${currentTrack.name} — ready for departure.`,
        );
      }
    }

    const exitSignal = currentTrack.exitSignalId
      ? nextSignals[currentTrack.exitSignalId]
      : undefined;

    const nextTrackIdCandidate = resolveNextTrackId(currentTrack, state);
    const isWorldBoundaryExit = !exitSignal && !nextTrackIdCandidate;
    const mustStopAtSignal = Boolean(exitSignal && exitSignal.aspect === "RED");

    let targetSpeed = train.maxSpeed;
    if (exitSignal && exitSignal.aspect === "YELLOW") {
      targetSpeed = Math.min(train.maxSpeed, TURNOUT_SPEED_LIMIT);
    }

    // Same-track following distance protection
    const leadTrain = Object.values(nextTrains)
      .filter(
        (other) =>
          other.status === "ACTIVE" &&
          other.id !== train.id &&
          other.currentTrackId === train.currentTrackId &&
          other.position > train.position,
      )
      .sort((a, b) => a.position - b.position)[0];

    let maxAllowedPosition = currentTrack.length;

    if (leadTrain) {
      const safeTailTarget = Math.max(
        0,
        leadTrain.position - leadTrain.length - SAFE_FOLLOW_GAP,
      );
      maxAllowedPosition = Math.min(maxAllowedPosition, safeTailTarget);
      const distToLead = Math.max(0, safeTailTarget - train.position);
      const followApproachSpeed = Math.sqrt(2 * BRAKE_RATE * distToLead);
      targetSpeed = Math.min(targetSpeed, followApproachSpeed);
    }

    if (mustStopAtSignal) {
      const stopPoint = Math.max(0, currentTrack.length - SIGNAL_STOP_MARGIN);
      maxAllowedPosition = Math.min(maxAllowedPosition, stopPoint);
      const distanceToStop = Math.max(0, stopPoint - train.position);
      const safeApproachSpeed = Math.sqrt(2 * BRAKE_RATE * distanceToStop);
      targetSpeed = Math.min(targetSpeed, safeApproachSpeed);
    }

    let nextSpeed = train.speed;
    if (nextSpeed < targetSpeed) {
      nextSpeed = Math.min(targetSpeed, nextSpeed + ACCEL_RATE * dtSeconds);
    } else if (nextSpeed > targetSpeed) {
      nextSpeed = Math.max(targetSpeed, nextSpeed - BRAKE_RATE * dtSeconds);
    }

    if (
      (mustStopAtSignal || leadTrain) &&
      nextSpeed < 0.15 &&
      maxAllowedPosition - train.position <= 0.6
    ) {
      nextSpeed = 0;
    }

    let nextPosition = train.position + nextSpeed * dtSeconds;
    let nextTrackId = train.currentTrackId;
    let nextStatus: "ACTIVE" | "COMPLETED" = "ACTIVE";

    if (nextPosition >= currentTrack.length) {
      if (isWorldBoundaryExit) {
        nextStatus = "COMPLETED";
        nextSpeed = 0;
        nextLogs = appendLog(
          nextLogs,
          nextTime,
          "INFO",
          `Train ${train.number} exited NCB control zone via ${currentTrack.name}.`,
        );
      } else if (
        !mustStopAtSignal &&
        nextTrackIdCandidate &&
        state.tracks[nextTrackIdCandidate]
      ) {
        const overflow = nextPosition - currentTrack.length;
        nextTrackId = nextTrackIdCandidate;
        nextPosition = overflow;

        const enteredTrack = state.tracks[nextTrackId];

        // Arrival timestamp when entering a station platform/yard track
        if (
          enteredTrack.isStationTrack &&
          nextSchedule.actualArrival === null
        ) {
          nextSchedule.actualArrival = nextTime;
          if (nextTrackId !== nextSchedule.assignedTrackId) {
            nextLogs = appendLog(
              nextLogs,
              nextTime,
              "WARN",
              `PLATFORM MISMATCH: ${train.number} routed to ${enteredTrack.name} instead of ${nextSchedule.platformLabel}.`,
            );
          } else {
            nextLogs = appendLog(
              nextLogs,
              nextTime,
              "INFO",
              `Train ${train.number} arrived at ${enteredTrack.name} (${nextTime.toFixed(0)}s).`,
            );
          }
        }

        // Departure timestamp when leaving a station track
        if (
          currentTrack.isStationTrack &&
          nextSchedule.actualDeparture === null
        ) {
          nextSchedule.actualDeparture = nextTime;
          const delay = Math.max(0, nextTime - nextSchedule.scheduledDeparture);
          nextLogs = appendLog(
            nextLogs,
            nextTime,
            delay > 5 ? "WARN" : "INFO",
            `Train ${train.number} departed ${currentTrack.name} at ${nextTime.toFixed(0)}s (${
              delay > 0 ? `+${delay.toFixed(0)}s delay` : "ON TIME"
            }).`,
          );
        }

        // Automatic Signal Reversion to RED
        if (exitSignal && exitSignal.isCleared) {
          nextSignals[exitSignal.id] = {
            ...exitSignal,
            isCleared: false,
            aspect: "RED",
            activeLockedPoints: [],
          };
        }
      } else {
        nextPosition = maxAllowedPosition;
        nextSpeed = 0;
      }
    } else if (nextPosition > maxAllowedPosition) {
      nextPosition = maxAllowedPosition;
      nextSpeed = 0;
    }

    nextTrains[trainId] = {
      ...train,
      currentTrackId: nextTrackId,
      position: nextPosition,
      speed: nextSpeed,
      status: nextStatus,
      schedule: nextSchedule,
    };
  }

  const nextOccupied = computeOccupiedTracks(state.tracks, nextTrains);
  const intermediateState: SimulationState = {
    ...state,
    trains: nextTrains,
    signals: nextSignals,
    scheduledSpawns: nextSpawns,
    occupiedTracks: nextOccupied,
    eventLog: nextLogs,
    elapsedSeconds: nextTime,
    tickCount: state.tickCount + 1,
  };

  return {
    ...intermediateState,
    points: computePointLocks(intermediateState),
  };
}
