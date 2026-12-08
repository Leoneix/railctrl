// src/App.tsx
import React, { useEffect, useRef, useState } from "react";
import { initialNCBState } from "./engine/newCoochBehar";
import {
  setNXRoute,
  setPointPosition,
  stepSimulation,
  toggleSignal,
} from "./engine/simulation";
import type { Point, Signal, SimulationState, Train } from "./engine/types";

interface Waypoint {
  x: number;
  y: number;
}

/**
 * Single source of truth for track rendering AND train interpolation.
 * Trains follow the exact polyline arc-length and rotate along each segment.
 */
const TRACK_PATHS: Record<string, Waypoint[]> = {
  // West Approaches
  W1: [
    { x: 40, y: 260 },
    { x: 260, y: 260 },
  ],
  W2: [
    { x: 40, y: 365 },
    { x: 215, y: 365 },
    { x: 265, y: 260 },
  ],

  // West Throat Ladders
  WT1: [
    { x: 265, y: 260 },
    { x: 360, y: 260 },
  ],
  WT2: [
    { x: 360, y: 260 },
    { x: 410, y: 170 },
    { x: 460, y: 170 },
  ],
  WT3: [
    { x: 360, y: 260 },
    { x: 410, y: 300 },
    { x: 460, y: 300 },
  ],

  // NCB Station Yard (North to South)
  T4: [
    { x: 460, y: 170 },
    { x: 495, y: 110 },
    { x: 920, y: 110 },
  ],
  T3: [
    { x: 460, y: 170 },
    { x: 495, y: 195 },
    { x: 920, y: 195 },
  ],
  T2: [
    { x: 460, y: 300 },
    { x: 495, y: 280 },
    { x: 920, y: 280 },
  ],
  T1: [
    { x: 460, y: 300 },
    { x: 495, y: 365 },
    { x: 920, y: 365 },
  ],

  // East Throat & Branch Split
  ET1: [
    { x: 920, y: 280 },
    { x: 980, y: 280 },
    { x: 1050, y: 280 },
  ],
  ET2: [
    { x: 1050, y: 280 },
    { x: 1105, y: 365 },
    { x: 1155, y: 365 },
  ],

  // East / South Corridors
  E1: [
    { x: 1050, y: 280 },
    { x: 1115, y: 185 },
    { x: 1440, y: 185 },
  ],
  E2: [
    { x: 1155, y: 365 },
    { x: 1195, y: 310 },
    { x: 1440, y: 310 },
  ],
  E3: [
    { x: 1155, y: 365 },
    { x: 1195, y: 420 },
    { x: 1440, y: 420 },
  ],
};

// Decorative converging connectors between station tracks and ET1
const PASSIVE_CONNECTORS: Waypoint[][] = [
  [
    { x: 920, y: 110 },
    { x: 980, y: 280 },
  ],
  [
    { x: 920, y: 195 },
    { x: 980, y: 280 },
  ],
  [
    { x: 920, y: 365 },
    { x: 980, y: 280 },
  ],
];

function pointsToSvgString(pts: Waypoint[]): string {
  return pts.map((p) => `${p.x},${p.y}`).join(" ");
}

/**
 * Computes exact (x, y) position and tangent angle (degrees) along a multi-segment polyline.
 */
function interpolateAlongPolyline(
  pts: Waypoint[],
  ratio: number,
): { x: number; y: number; angleDeg: number } {
  if (!pts || pts.length === 0) return { x: 0, y: 0, angleDeg: 0 };
  if (pts.length === 1) return { x: pts[0].x, y: pts[0].y, angleDeg: 0 };

  const clamped = Math.min(1, Math.max(0, ratio));

  // Build cumulative segment lengths
  const segLengths: number[] = [];
  let totalLength = 0;
  for (let i = 0; i < pts.length - 1; i++) {
    const dx = pts[i + 1].x - pts[i].x;
    const dy = pts[i + 1].y - pts[i].y;
    const len = Math.hypot(dx, dy);
    segLengths.push(len);
    totalLength += len;
  }

  if (totalLength === 0) return { x: pts[0].x, y: pts[0].y, angleDeg: 0 };

  const targetDist = clamped * totalLength;
  let accumulated = 0;

  for (let i = 0; i < segLengths.length; i++) {
    const segLen = segLengths[i];
    if (accumulated + segLen >= targetDist || i === segLengths.length - 1) {
      const localRatio = segLen > 0 ? (targetDist - accumulated) / segLen : 0;
      const p0 = pts[i];
      const p1 = pts[i + 1];
      const x = p0.x + (p1.x - p0.x) * localRatio;
      const y = p0.y + (p1.y - p0.y) * localRatio;
      const angleDeg = (Math.atan2(p1.y - p0.y, p1.x - p0.x) * 180) / Math.PI;
      return { x, y, angleDeg };
    }
    accumulated += segLen;
  }

  const last = pts[pts.length - 1];
  return { x: last.x, y: last.y, angleDeg: 0 };
}

export default function App() {
  const [simState, setSimState] = useState<SimulationState>(initialNCBState);
  const [isRunning, setIsRunning] = useState<boolean>(true);
  const [simSpeed, setSimSpeed] = useState<number>(1);
  const [selectedEntrySignal, setSelectedEntrySignal] = useState<string | null>(
    null,
  );

  // Floating HUD visibility toggles
  const [showTimetable, setShowTimetable] = useState<boolean>(true);
  const [showLog, setShowLog] = useState<boolean>(true);

  // Google Maps-style Pan & Zoom state
  const [viewport, setViewport] = useState({ x: 30, y: 65, scale: 0.92 });
  const [isDragging, setIsDragging] = useState<boolean>(false);
  const dragStartRef = useRef<{ x: number; y: number }>({ x: 0, y: 0 });
  const svgContainerRef = useRef<HTMLDivElement | null>(null);

  // Simulation Clock Loop
  useEffect(() => {
    if (!isRunning) return;
    const tickIntervalMs = 100;
    const dtSeconds = (tickIntervalMs / 1000) * simSpeed;
    const timer = setInterval(() => {
      setSimState((prevState) => stepSimulation(prevState, dtSeconds));
    }, tickIntervalMs);
    return () => clearInterval(timer);
  }, [isRunning, simSpeed]);

  // ESC key cancels active NX entry selection
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setSelectedEntrySignal(null);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  // Mouse-wheel zoom centered on cursor
  const handleWheel = (e: React.WheelEvent<HTMLDivElement>) => {
    e.preventDefault();
    if (!svgContainerRef.current) return;

    const rect = svgContainerRef.current.getBoundingClientRect();
    const pointerX = e.clientX - rect.left;
    const pointerY = e.clientY - rect.top;

    const zoomFactor = e.deltaY < 0 ? 1.12 : 0.89;
    const newScale = Math.min(2.6, Math.max(0.5, viewport.scale * zoomFactor));

    const worldX = (pointerX - viewport.x) / viewport.scale;
    const worldY = (pointerY - viewport.y) / viewport.scale;

    setViewport({
      scale: newScale,
      x: pointerX - worldX * newScale,
      y: pointerY - worldY * newScale,
    });
  };

  const handleMouseDown = (e: React.MouseEvent<HTMLDivElement>) => {
    if (e.button !== 0) return;
    setIsDragging(true);
    dragStartRef.current = {
      x: e.clientX - viewport.x,
      y: e.clientY - viewport.y,
    };
  };

  const handleMouseMove = (e: React.MouseEvent<HTMLDivElement>) => {
    if (!isDragging) return;
    setViewport((prev) => ({
      ...prev,
      x: e.clientX - dragStartRef.current.x,
      y: e.clientY - dragStartRef.current.y,
    }));
  };

  const handleMouseUp = () => setIsDragging(false);

  const zoomStep = (factor: number) => {
    setViewport((prev) => {
      const nextScale = Math.min(2.6, Math.max(0.5, prev.scale * factor));
      return { ...prev, scale: nextScale };
    });
  };

  const resetViewport = () => setViewport({ x: 30, y: 65, scale: 0.92 });

  const activeTrains = Object.values(simState.trains).filter(
    (t) => t.status === "ACTIVE",
  );

  const allTimetableTrains: { train: Train; isUpcoming: boolean }[] = [
    ...Object.values(simState.trains).map((train) => ({
      train,
      isUpcoming: false,
    })),
    ...simState.scheduledSpawns
      .filter((s) => !s.spawned)
      .map((s) => ({ train: s.train, isUpcoming: true })),
  ];

  const validExitIds = new Set(
    selectedEntrySignal
      ? simState.nxRoutes
          .filter((r) => r.entrySignalId === selectedEntrySignal)
          .map((r) => r.exitButtonId)
      : [],
  );

  const handleTogglePoint = (e: React.MouseEvent, point: Point) => {
    e.stopPropagation();
    const nextPos = point.position === "NORMAL" ? "REVERSE" : "NORMAL";
    setSimState((prev) => setPointPosition(prev, point.id, nextPos));
  };

  const handleSignalClick = (e: React.MouseEvent, signal: Signal) => {
    e.stopPropagation();
    if (signal.isCleared) {
      setSelectedEntrySignal(null);
      setSimState((prev) => toggleSignal(prev, signal.id));
      return;
    }
    setSelectedEntrySignal((prev) => (prev === signal.id ? null : signal.id));
  };

  const handleExitButtonClick = (e: React.MouseEvent, exitButtonId: string) => {
    e.stopPropagation();
    if (!selectedEntrySignal) return;
    setSimState((prev) => setNXRoute(prev, selectedEntrySignal, exitButtonId));
    setSelectedEntrySignal(null);
  };

  const getTrackColor = (trackId: string) => {
    if (simState.occupiedTracks[trackId]) return "#ef4444"; // Occupied (Red)
    if (simState.lockedTracks[trackId]) return "#22c55e"; // Route Locked Clear (Green)
    return "#475569"; // Normal Unassigned (Flat Slate)
  };

  const getTrainBadgeColor = (cat: Train["category"]) => {
    if (cat === "SUPERFAST") return "#2563eb";
    if (cat === "EXPRESS") return "#0284c7";
    if (cat === "FREIGHT") return "#d97706";
    return "#7c3aed";
  };

  const renderSignalPost = (sig: Signal, x: number, y: number) => {
    const color =
      sig.aspect === "GREEN"
        ? "#22c55e"
        : sig.aspect === "YELLOW"
          ? "#eab308"
          : "#ef4444";
    const isSelected = selectedEntrySignal === sig.id;

    return (
      <g
        key={sig.id}
        style={{ cursor: "pointer" }}
        onMouseDown={(e) => e.stopPropagation()}
        onClick={(e) => handleSignalClick(e, sig)}
      >
        {isSelected && (
          <circle
            cx={x}
            cy={y - 36}
            r="14"
            fill="none"
            stroke="#38bdf8"
            strokeWidth="2"
            strokeDasharray="3 2"
          />
        )}
        <line
          x1={x}
          y1={y - 8}
          x2={x}
          y2={y - 30}
          stroke="#cbd5e1"
          strokeWidth="2"
        />
        <rect
          x={x - 7}
          y={y - 45}
          width="14"
          height="18"
          rx="4"
          fill="#0f172a"
          stroke={isSelected ? "#38bdf8" : "#94a3b8"}
          strokeWidth="1.5"
        />
        <circle cx={x} cy={y - 36} r="4.5" fill={color} />
        <text
          x={x}
          y={y - 51}
          textAnchor="middle"
          fill={isSelected ? "#38bdf8" : color}
          fontSize="11"
          fontWeight="bold"
        >
          {sig.id}
        </text>
      </g>
    );
  };

  const renderNXExitNode = (exitId: string, x: number, y: number) => {
    const btn = simState.nxExitButtons[exitId];
    if (!btn) return null;
    const isValidTarget = validExitIds.has(exitId);

    return (
      <g
        key={exitId}
        style={{ cursor: isValidTarget ? "pointer" : "default" }}
        onMouseDown={(e) => e.stopPropagation()}
        onClick={(e) => isValidTarget && handleExitButtonClick(e, exitId)}
      >
        <rect
          x={x - 42}
          y={y - 11}
          width="84"
          height="22"
          rx="3"
          fill={isValidTarget ? "#0284c7" : "#111827"}
          stroke={isValidTarget ? "#7dd3fc" : "#334155"}
          strokeWidth={isValidTarget ? "1.8" : "1"}
        />
        <text
          x={x}
          y={y + 4}
          textAnchor="middle"
          fill={isValidTarget ? "#ffffff" : "#64748b"}
          fontSize="10"
          fontWeight="bold"
        >
          {btn.label}
        </text>
      </g>
    );
  };

  const renderPointNode = (
    point: Point,
    x: number,
    y: number,
    labelOffsetY = -15,
  ) => (
    <g
      key={point.id}
      style={{ cursor: point.isLocked ? "not-allowed" : "pointer" }}
      onMouseDown={(e) => e.stopPropagation()}
      onClick={(e) => handleTogglePoint(e, point)}
    >
      <circle
        cx={x}
        cy={y}
        r="8.5"
        fill={point.position === "NORMAL" ? "#22c55e" : "#eab308"}
        stroke={point.isLocked ? "#ef4444" : "#ffffff"}
        strokeWidth={point.isLocked ? "2.5" : "1.8"}
      />
      <text
        x={x}
        y={y + labelOffsetY}
        textAnchor="middle"
        fill={point.isLocked ? "#fca5a5" : "#f8fafc"}
        fontSize="10"
        fontWeight="bold"
      >
        {point.id}[{point.position === "NORMAL" ? "N" : "R"}]
      </text>
    </g>
  );

  return (
    <div
      style={{
        position: "relative",
        width: "100vw",
        height: "100vh",
        overflow: "hidden",
        backgroundColor: "#0b0f17",
        color: "#e2e8f0",
        fontFamily:
          "ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace",
        userSelect: "none",
      }}
    >
      {/* FULL-VIEWPORT INTERACTIVE GOOGLE MAPS-STYLE CANVAS */}
      <div
        ref={svgContainerRef}
        onWheel={handleWheel}
        onMouseDown={handleMouseDown}
        onMouseMove={handleMouseMove}
        onMouseUp={handleMouseUp}
        onMouseLeave={handleMouseUp}
        style={{
          width: "100%",
          height: "100%",
          cursor: isDragging ? "grabbing" : "grab",
        }}
      >
        <svg width="100%" height="100%" style={{ display: "block" }}>
          {/* Subtle Engineering Grid Background (Flat, Zero Gradients) */}
          <defs>
            <pattern
              id="vduGrid"
              width="48"
              height="48"
              patternUnits="userSpaceOnUse"
            >
              <path
                d="M 48 0 L 0 0 0 48"
                fill="none"
                stroke="#141b29"
                strokeWidth="1"
              />
            </pattern>
          </defs>
          <rect width="100%" height="100%" fill="url(#vduGrid)" />

          {/* Pan & Zoom Transform Group */}
          <g
            transform={`translate(${viewport.x}, ${viewport.y}) scale(${viewport.scale})`}
          >
            {/* Corridor Headers */}
            <text x="40" y="55" fill="#38bdf8" fontSize="13" fontWeight="bold">
              ◄ WEST THROAT (NJP / MATHABHANGA)
            </text>
            <text
              x="1155"
              y="55"
              fill="#38bdf8"
              fontSize="13"
              fontWeight="bold"
            >
              EAST / SOUTH THROAT (ALIPURDUAR / ASSAM) ►
            </text>

            {/* Satellite Yard & Platform Blocks (Flat Colors) */}
            <rect
              x="525"
              y="72"
              width="320"
              height="24"
              rx="2"
              fill="#161f30"
              stroke="#334155"
            />
            <text
              x="685"
              y="88"
              textAnchor="middle"
              fill="#eab308"
              fontSize="11"
              fontWeight="bold"
            >
              NEW COOCH BEHAR GOODS YARD
            </text>

            <rect
              x="525"
              y="224"
              width="320"
              height="28"
              rx="2"
              fill="#161f30"
              stroke="#475569"
            />
            <text
              x="685"
              y="242"
              textAnchor="middle"
              fill="#e2e8f0"
              fontSize="11"
              fontWeight="bold"
            >
              PLATFORM 3 (LOOP) | PLATFORM 2 (MAIN)
            </text>

            <rect
              x="525"
              y="384"
              width="320"
              height="26"
              rx="2"
              fill="#161f30"
              stroke="#475569"
            />
            <text
              x="685"
              y="401"
              textAnchor="middle"
              fill="#e2e8f0"
              fontSize="11"
              fontWeight="bold"
            >
              PLATFORM 1 (BRANCH) • NCB CREW LOBBY
            </text>

            {/* Passive Convergence Leads */}
            {PASSIVE_CONNECTORS.map((pts, idx) => (
              <polyline
                key={`conn-${idx}`}
                points={pointsToSvgString(pts)}
                fill="none"
                stroke="#334155"
                strokeWidth="4"
                strokeLinejoin="round"
              />
            ))}

            {/* All Active Simulated Track Polylines */}
            {Object.entries(TRACK_PATHS).map(([trackId, pts]) => (
              <polyline
                key={trackId}
                points={pointsToSvgString(pts)}
                fill="none"
                stroke={getTrackColor(trackId)}
                strokeWidth="5.5"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            ))}

            {/* Track Labels */}
            <text x="42" y="246" fill="#94a3b8" fontSize="11">
              W1: NJP–Falakata Main (110 km/h)
            </text>
            <text x="42" y="384" fill="#94a3b8" fontSize="11">
              W2: Mathabhanga Line (110 km/h)
            </text>

            <text x="530" y="128" fill="#94a3b8" fontSize="11">
              T4: Goods Line (680m)
            </text>
            <text x="530" y="185" fill="#94a3b8" fontSize="11">
              T3: PF-3 Loop (550m)
            </text>
            <text x="530" y="298" fill="#94a3b8" fontSize="11">
              T2: PF-2 Main (550m)
            </text>
            <text x="530" y="355" fill="#94a3b8" fontSize="11">
              T1: PF-1 Branch (500m)
            </text>

            <text x="1135" y="172" fill="#94a3b8" fontSize="11">
              E1: New Alipurduar Main (110 km/h)
            </text>
            <text x="1205" y="298" fill="#94a3b8" fontSize="11">
              E2: Golokganj–Dhubri (75 km/h)
            </text>
            <text x="1205" y="438" fill="#94a3b8" fontSize="11">
              E3: Cooch Behar–Bamanhat (80 km/h)
            </text>

            {/* NX Exit Destination Targets */}
            {renderNXExitNode("NX_T4", 820, 110)}
            {renderNXExitNode("NX_T3", 820, 195)}
            {renderNXExitNode("NX_T2", 820, 280)}
            {renderNXExitNode("NX_T1", 820, 365)}
            {renderNXExitNode("NX_E1", 1385, 185)}
            {renderNXExitNode("NX_E2", 1385, 310)}
            {renderNXExitNode("NX_E3", 1385, 420)}

            {/* Signals */}
            {renderSignalPost(simState.signals["S1"], 250, 260)}
            {renderSignalPost(simState.signals["S2"], 210, 365)}
            {renderSignalPost(simState.signals["S6"], 905, 110)}
            {renderSignalPost(simState.signals["S5"], 905, 195)}
            {renderSignalPost(simState.signals["S4"], 905, 280)}
            {renderSignalPost(simState.signals["S3"], 905, 365)}

            {/* Turnout Points */}
            {renderPointNode(simState.points["P101"], 360, 260, -15)}
            {renderPointNode(simState.points["P102"], 460, 170, -15)}
            {renderPointNode(simState.points["P103"], 460, 300, 22)}
            {renderPointNode(simState.points["P104"], 1050, 280, -15)}
            {renderPointNode(simState.points["P105"], 1155, 365, 22)}

            {/* Active Trains Following Exact Polyline Geometry & Tangent Angle */}
            {activeTrains.map((train) => {
              const track = simState.tracks[train.currentTrackId];
              const path = TRACK_PATHS[train.currentTrackId];
              const ratio = track ? train.position / track.length : 0;
              const pose = interpolateAlongPolyline(path, ratio);

              const isBoarding =
                track?.isStationTrack &&
                train.speed === 0 &&
                train.schedule.dwellRemaining > 0;

              return (
                <g key={train.id} transform={`translate(${pose.x}, ${pose.y})`}>
                  {/* Rotated Rake Body aligned with curved track */}
                  <g transform={`rotate(${pose.angleDeg})`}>
                    <rect
                      x="-28"
                      y="-11"
                      width="56"
                      height="22"
                      rx="3"
                      fill={getTrainBadgeColor(train.category)}
                      stroke={isBoarding ? "#eab308" : "#f8fafc"}
                      strokeWidth="1.8"
                    />
                  </g>
                  {/* Upright Readable Train Number */}
                  <text
                    x="0"
                    y="4"
                    textAnchor="middle"
                    fill="#ffffff"
                    fontSize="10.5"
                    fontWeight="bold"
                  >
                    {train.number}
                  </text>
                  {isBoarding && (
                    <rect
                      x="-28"
                      y="14"
                      width="56"
                      height="14"
                      rx="2"
                      fill="#111827"
                      stroke="#eab308"
                      strokeWidth="1"
                    />
                  )}
                  {isBoarding && (
                    <text
                      x="0"
                      y="24"
                      textAnchor="middle"
                      fill="#eab308"
                      fontSize="9"
                      fontWeight="bold"
                    >
                      HALT {train.schedule.dwellRemaining.toFixed(0)}s
                    </text>
                  )}
                </g>
              );
            })}
          </g>
        </svg>
      </div>

      {/* TOP FLOATING CONTROL BAR (TRANSLUCENT, FLAT) */}
      <div
        style={{
          position: "absolute",
          top: "14px",
          left: "14px",
          right: "14px",
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          padding: "10px 14px",
          backgroundColor: "rgba(15, 23, 42, 0.84)",
          backdropFilter: "blur(10px)",
          border: "1px solid #334155",
          borderRadius: "6px",
          gap: "12px",
          flexWrap: "wrap",
          zIndex: 20,
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: "12px" }}>
          <div>
            <div
              style={{
                fontSize: "15px",
                fontWeight: "bold",
                color: "#38bdf8",
                letterSpacing: "0.4px",
              }}
            >
              RAILCTRL • NEW COOCH BEHAR JUNCTION (NCB)
            </div>
            <div style={{ fontSize: "11px", color: "#94a3b8" }}>
              NFR Alipurduar Div • Drag to Pan • Scroll to Zoom • Click Signal →
              Destination for NX Route
            </div>
          </div>
        </div>

        {/* Simulation Playback & NX Signal Bar */}
        <div
          style={{
            display: "flex",
            alignItems: "center",
            gap: "6px",
            flexWrap: "wrap",
          }}
        >
          <button
            onClick={() => setIsRunning(!isRunning)}
            style={{
              padding: "6px 11px",
              cursor: "pointer",
              backgroundColor: isRunning ? "#dc2626" : "#16a34a",
              color: "#ffffff",
              border: "none",
              borderRadius: "4px",
              fontSize: "11px",
              fontWeight: "bold",
            }}
          >
            {isRunning ? "PAUSE" : "RESUME"}
          </button>

          <button
            onClick={() => {
              setSelectedEntrySignal(null);
              setSimState(initialNCBState);
            }}
            style={{
              padding: "6px 10px",
              cursor: "pointer",
              backgroundColor: "#1e293b",
              color: "#e2e8f0",
              border: "1px solid #475569",
              borderRadius: "4px",
              fontSize: "11px",
            }}
          >
            RESET
          </button>

          {[1, 2, 5].map((mult) => (
            <button
              key={mult}
              onClick={() => setSimSpeed(mult)}
              style={{
                padding: "6px 8px",
                cursor: "pointer",
                backgroundColor: simSpeed === mult ? "#0284c7" : "#1e293b",
                color: "#ffffff",
                border: "1px solid #334155",
                borderRadius: "4px",
                fontSize: "11px",
              }}
            >
              {mult}x
            </button>
          ))}

          <span style={{ color: "#334155", margin: "0 2px" }}>|</span>

          {/* Quick NX Signal Buttons */}
          {Object.values(simState.signals).map((sig) => (
            <button
              key={sig.id}
              onClick={(e) => handleSignalClick(e, sig)}
              style={{
                padding: "6px 9px",
                cursor: "pointer",
                backgroundColor:
                  selectedEntrySignal === sig.id
                    ? "#0284c7"
                    : sig.aspect === "GREEN"
                      ? "#15803d"
                      : sig.aspect === "YELLOW"
                        ? "#a16207"
                        : "#991b1b",
                color: "#ffffff",
                border:
                  selectedEntrySignal === sig.id
                    ? "1px solid #7dd3fc"
                    : "1px solid #475569",
                borderRadius: "4px",
                fontSize: "11px",
                fontWeight: "bold",
              }}
            >
              {sig.id}
            </button>
          ))}

          <span style={{ color: "#334155", margin: "0 2px" }}>|</span>

          {/* HUD Toggle Buttons */}
          <button
            onClick={() => setShowTimetable((v) => !v)}
            style={{
              padding: "6px 9px",
              cursor: "pointer",
              backgroundColor: showTimetable ? "#334155" : "#0f172a",
              color: "#e2e8f0",
              border: "1px solid #475569",
              borderRadius: "4px",
              fontSize: "11px",
            }}
          >
            TIMETABLE {showTimetable ? "▾" : "▸"}
          </button>

          <button
            onClick={() => setShowLog((v) => !v)}
            style={{
              padding: "6px 9px",
              cursor: "pointer",
              backgroundColor: showLog ? "#334155" : "#0f172a",
              color: "#e2e8f0",
              border: "1px solid #475569",
              borderRadius: "4px",
              fontSize: "11px",
            }}
          >
            EI LOG {showLog ? "▾" : "▸"}
          </button>

          <div
            style={{
              marginLeft: "6px",
              padding: "5px 10px",
              backgroundColor: "#0f172a",
              border: "1px solid #334155",
              borderRadius: "4px",
              fontSize: "13px",
              fontWeight: "bold",
              color: "#38bdf8",
            }}
          >
            {simState.elapsedSeconds.toFixed(1)}s
          </div>
        </div>
      </div>

      {/* ACTIVE NX ROUTE PROMPT PILL */}
      {selectedEntrySignal && (
        <div
          style={{
            position: "absolute",
            top: "74px",
            left: "50%",
            transform: "translateX(-50%)",
            padding: "7px 16px",
            backgroundColor: "rgba(2, 132, 199, 0.92)",
            backdropFilter: "blur(8px)",
            border: "1px solid #7dd3fc",
            borderRadius: "4px",
            color: "#ffffff",
            fontSize: "12px",
            fontWeight: "bold",
            zIndex: 25,
            display: "flex",
            alignItems: "center",
            gap: "12px",
          }}
        >
          <span>
            NX ENTRY [{selectedEntrySignal}] SELECTED — CLICK BLUE DESTINATION
            BOX ON MAP
          </span>
          <button
            onClick={() => setSelectedEntrySignal(null)}
            style={{
              backgroundColor: "#0f172a",
              color: "#e2e8f0",
              border: "1px solid #7dd3fc",
              borderRadius: "3px",
              padding: "2px 7px",
              fontSize: "10px",
              cursor: "pointer",
            }}
          >
            CANCEL (ESC)
          </button>
        </div>
      )}

      {/* HOVERING TRANSLUCENT ARRIVALS & DEPARTURES BOARD (BOTTOM-LEFT) */}
      {showTimetable && (
        <div
          style={{
            position: "absolute",
            bottom: "16px",
            left: "16px",
            width: "670px",
            maxWidth: "calc(100vw - 32px)",
            backgroundColor: "rgba(15, 23, 42, 0.80)",
            backdropFilter: "blur(12px)",
            border: "1px solid #334155",
            borderRadius: "6px",
            padding: "10px 12px",
            zIndex: 20,
          }}
        >
          <div
            style={{
              display: "flex",
              justifyContent: "space-between",
              alignItems: "center",
              marginBottom: "6px",
            }}
          >
            <span
              style={{ fontSize: "11px", fontWeight: "bold", color: "#38bdf8" }}
            >
              NCB ARRIVALS &amp; DEPARTURES BOARD
            </span>
            <span style={{ fontSize: "10px", color: "#94a3b8" }}>
              {activeTrains.length} ACTIVE IN SECTION
            </span>
          </div>

          <table
            style={{
              width: "100%",
              borderCollapse: "collapse",
              fontSize: "11px",
              textAlign: "left",
            }}
          >
            <thead>
              <tr
                style={{ borderBottom: "1px solid #334155", color: "#94a3b8" }}
              >
                <th style={{ padding: "4px" }}>TRAIN</th>
                <th style={{ padding: "4px" }}>ORIGIN</th>
                <th style={{ padding: "4px" }}>PLATFORM / DEST</th>
                <th style={{ padding: "4px" }}>ARR / DEP</th>
                <th style={{ padding: "4px" }}>STATUS</th>
                <th style={{ padding: "4px" }}>PUNCTUALITY</th>
              </tr>
            </thead>
            <tbody>
              {allTimetableTrains.map(({ train, isUpcoming }) => {
                const sch = train.schedule;
                const depDelay =
                  sch.actualDeparture !== null
                    ? Math.max(0, sch.actualDeparture - sch.scheduledDeparture)
                    : Math.max(
                        0,
                        simState.elapsedSeconds - sch.scheduledDeparture,
                      );

                let statusText = "EXPECTED";
                if (!isUpcoming) {
                  if (train.status === "COMPLETED") {
                    statusText = `DEPARTED (${sch.actualDeparture?.toFixed(0)}s)`;
                  } else if (
                    simState.tracks[train.currentTrackId]?.isStationTrack &&
                    train.speed === 0 &&
                    sch.dwellRemaining > 0
                  ) {
                    statusText = `HALT (${sch.dwellRemaining.toFixed(0)}s)`;
                  } else if (
                    simState.tracks[train.currentTrackId]?.isStationTrack &&
                    sch.dwellRemaining === 0 &&
                    !sch.isNonStop
                  ) {
                    statusText = "READY";
                  } else {
                    statusText = `${train.currentTrackId} • ${(train.speed * 3.6).toFixed(0)} km/h`;
                  }
                }

                return (
                  <tr
                    key={train.id}
                    style={{ borderBottom: "1px solid rgba(51, 65, 85, 0.5)" }}
                  >
                    <td
                      style={{
                        padding: "4px",
                        fontWeight: "bold",
                        color: "#f8fafc",
                      }}
                    >
                      {train.number} {train.name}
                    </td>
                    <td style={{ padding: "4px", color: "#94a3b8" }}>
                      {train.currentTrackId === "W2"
                        ? "Mathabhanga"
                        : "NJP Main"}
                    </td>
                    <td style={{ padding: "4px", color: "#38bdf8" }}>
                      {sch.platformLabel}
                    </td>
                    <td style={{ padding: "4px", color: "#cbd5e1" }}>
                      {sch.scheduledArrival}s / {sch.scheduledDeparture}s
                    </td>
                    <td
                      style={{
                        padding: "4px",
                        fontWeight: statusText === "READY" ? "bold" : "normal",
                        color: statusText === "READY" ? "#22c55e" : "#e2e8f0",
                      }}
                    >
                      {statusText}
                    </td>
                    <td
                      style={{
                        padding: "4px",
                        fontWeight: "bold",
                        color: depDelay > 5 ? "#eab308" : "#22c55e",
                      }}
                    >
                      {depDelay > 5 ? `+${depDelay.toFixed(0)}s` : "ON TIME"}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {/* HOVERING TRANSLUCENT EI LOG (BOTTOM-RIGHT, ABOVE ZOOM CONTROLS) */}
      {showLog && (
        <div
          style={{
            position: "absolute",
            bottom: "58px",
            right: "16px",
            width: "390px",
            maxHeight: "155px",
            overflowY: "auto",
            backgroundColor: "rgba(15, 23, 42, 0.80)",
            backdropFilter: "blur(12px)",
            border: "1px solid #334155",
            borderRadius: "6px",
            padding: "9px 11px",
            zIndex: 20,
          }}
        >
          <div
            style={{
              fontSize: "10px",
              fontWeight: "bold",
              color: "#38bdf8",
              marginBottom: "4px",
            }}
          >
            NCB ELECTRONIC INTERLOCKING LOG
          </div>
          {simState.eventLog.map((entry) => (
            <div
              key={entry.id}
              style={{
                fontSize: "10.5px",
                color: entry.level === "WARN" ? "#eab308" : "#cbd5e1",
                marginBottom: "3px",
                lineHeight: 1.35,
              }}
            >
              [{entry.timeSeconds.toFixed(1)}s] {entry.message}
            </div>
          ))}
        </div>
      )}

      {/* GOOGLE MAPS-STYLE FLOATING ZOOM & RESET CONTROLS (BOTTOM-RIGHT) */}
      <div
        style={{
          position: "absolute",
          bottom: "16px",
          right: "16px",
          display: "flex",
          gap: "4px",
          backgroundColor: "rgba(15, 23, 42, 0.88)",
          backdropFilter: "blur(10px)",
          border: "1px solid #334155",
          borderRadius: "6px",
          padding: "4px",
          zIndex: 20,
        }}
      >
        <button
          onClick={() => zoomStep(1.18)}
          title="Zoom In"
          style={{
            width: "28px",
            height: "26px",
            backgroundColor: "#1e293b",
            color: "#f8fafc",
            border: "1px solid #475569",
            borderRadius: "4px",
            cursor: "pointer",
            fontSize: "14px",
            fontWeight: "bold",
          }}
        >
          +
        </button>
        <button
          onClick={() => zoomStep(0.85)}
          title="Zoom Out"
          style={{
            width: "28px",
            height: "26px",
            backgroundColor: "#1e293b",
            color: "#f8fafc",
            border: "1px solid #475569",
            borderRadius: "4px",
            cursor: "pointer",
            fontSize: "14px",
            fontWeight: "bold",
          }}
        >
          −
        </button>
        <button
          onClick={resetViewport}
          title="Reset Map View"
          style={{
            padding: "0 9px",
            height: "26px",
            backgroundColor: "#1e293b",
            color: "#cbd5e1",
            border: "1px solid #475569",
            borderRadius: "4px",
            cursor: "pointer",
            fontSize: "10.5px",
            fontWeight: "bold",
          }}
        >
          CENTER ({Math.round(viewport.scale * 100)}%)
        </button>
      </div>
    </div>
  );
}
