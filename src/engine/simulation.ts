// src/engine/simulation.ts
import type { PointPosition, SimulationState, Track, Train } from "./types";

/**
 * Checks whether any train is currently occupying the point's facing track.
 */
function isPointOccupied(
  facingTrackId: string,
  trains: Record<string, Train>,
): boolean {
  return Object.values(trains).some(
    (train) => train.currentTrackId === facingTrackId,
  );
}

/**
 * Determines which track a train enters when leaving `currentTrack`.
 */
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

/**
 * Command handler to throw a point between NORMAL and REVERSE.
 * Enforces interlocking safety: rejects command if the point is locked.
 */
export function setPointPosition(
  state: SimulationState,
  pointId: string,
  newPosition: PointPosition,
): SimulationState {
  const point = state.points[pointId];
  if (!point) return state;

  // Interlocking guard: never allow point operation when locked
  if (point.isLocked || isPointOccupied(point.facingTrackId, state.trains)) {
    return state;
  }

  return {
    ...state,
    points: {
      ...state.points,
      [pointId]: {
        ...point,
        position: newPosition,
      },
    },
  };
}

/**
 * Advances the simulation forward by `dtSeconds`.
 */
export function stepSimulation(
  state: SimulationState,
  dtSeconds: number,
): SimulationState {
  const nextTrains = { ...state.trains };

  for (const trainId of Object.keys(nextTrains)) {
    const train = nextTrains[trainId];
    const currentTrack = state.tracks[train.currentTrackId];

    if (!currentTrack || train.speed <= 0) {
      continue;
    }

    const distanceMoved = train.speed * dtSeconds;
    let nextPosition = train.position + distanceMoved;
    let nextTrackId = train.currentTrackId;
    let nextSpeed = train.speed;

    if (nextPosition >= currentTrack.length) {
      const overflowDistance = nextPosition - currentTrack.length;
      const targetTrackId = resolveNextTrackId(currentTrack, state);

      if (targetTrackId && state.tracks[targetTrackId]) {
        nextTrackId = targetTrackId;
        nextPosition = overflowDistance;
      } else {
        nextPosition = currentTrack.length;
        nextSpeed = 0;
      }
    }

    nextTrains[trainId] = {
      ...train,
      currentTrackId: nextTrackId,
      position: nextPosition,
      speed: nextSpeed,
    };
  }

  // Update track-circuit point locking based on updated train positions
  const nextPoints = { ...state.points };
  for (const pointId of Object.keys(nextPoints)) {
    const point = nextPoints[pointId];
    nextPoints[pointId] = {
      ...point,
      isLocked: isPointOccupied(point.facingTrackId, nextTrains),
    };
  }

  return {
    ...state,
    trains: nextTrains,
    points: nextPoints,
    elapsedSeconds: state.elapsedSeconds + dtSeconds,
    tickCount: state.tickCount + 1,
  };
}
