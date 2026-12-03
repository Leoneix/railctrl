// src/App.tsx
import { useEffect, useState } from "react";
import { initialStationAlphaState } from "./engine/stationAlpha";
import { setPointPosition, stepSimulation } from "./engine/simulation";
import type { SimulationState } from "./engine/types";

export default function App() {
  const [simState, setSimState] = useState<SimulationState>(
    initialStationAlphaState,
  );
  const [isRunning, setIsRunning] = useState<boolean>(true);
  const [simSpeed, setSimSpeed] = useState<number>(1);

  useEffect(() => {
    if (!isRunning) return;

    const tickIntervalMs = 100;
    const dtSeconds = (tickIntervalMs / 1000) * simSpeed;

    const timer = setInterval(() => {
      setSimState((prevState) => stepSimulation(prevState, dtSeconds));
    }, tickIntervalMs);

    return () => clearInterval(timer);
  }, [isRunning, simSpeed]);

  const train = simState.trains["12601"];
  const currentTrack = simState.tracks[train.currentTrackId];
  const point101 = simState.points["P101"];

  const togglePoint101 = () => {
    if (point101.isLocked) return; // UI guard (engine also enforces this)
    const nextPos = point101.position === "NORMAL" ? "REVERSE" : "NORMAL";
    setSimState((prev) => setPointPosition(prev, "P101", nextPos));
  };

  // Map meter position along T1, T2, T3, or diagonal-to-horizontal T4
  const getTrainCoordinates = () => {
    const ratio = Math.min(
      1,
      Math.max(0, train.position / currentTrack.length),
    );

    if (train.currentTrackId === "T1") {
      return { x: 50 + ratio * 230, y: 110 };
    }
    if (train.currentTrackId === "T2") {
      return { x: 290 + ratio * 170, y: 110 };
    }
    if (train.currentTrackId === "T3") {
      return { x: 470 + ratio * 260, y: 110 };
    }
    if (train.currentTrackId === "T4") {
      // First 20% of T4 is the turnout curve from y=110 down to y=195
      if (ratio < 0.2) {
        const subRatio = ratio / 0.2;
        return {
          x: 465 + subRatio * 55,
          y: 110 + subRatio * 85,
        };
      }
      const straightRatio = (ratio - 0.2) / 0.8;
      return {
        x: 520 + straightRatio * 210,
        y: 195,
      };
    }
    return { x: 50, y: 110 };
  };

  const trainPos = getTrainCoordinates();
  const speedKmh = (train.speed * 3.6).toFixed(0);

  // Helper to determine track stroke color (Occupied = Red, Set Route = Green/Amber, Clear = Slate)
  const getTrackColor = (trackId: string) => {
    if (train.currentTrackId === trackId) return "#ef4444"; // Occupied
    if (trackId === "T3" && point101.position === "NORMAL") return "#22c55e";
    if (trackId === "T4" && point101.position === "REVERSE") return "#f59e0b";
    return "#475569";
  };

  return (
    <div
      style={{
        backgroundColor: "#0a0f1c",
        color: "#e2e8f0",
        minHeight: "100vh",
        padding: "24px",
        fontFamily: "monospace",
      }}
    >
      <header style={{ marginBottom: "20px" }}>
        <h1 style={{ margin: 0, fontSize: "22px", color: "#38bdf8" }}>
          RAILCTRL v0.2 — STATION ALPHA (VDU)
        </h1>
        <p style={{ margin: "4px 0 0", color: "#94a3b8", fontSize: "13px" }}>
          Milestone 0.2: Turnout Points &amp; Route Selection (Platform 1 vs.
          Loop Line)
        </p>
      </header>

      {/* Simulation & Interlocking Controls */}
      <div
        style={{
          display: "flex",
          gap: "10px",
          marginBottom: "16px",
          alignItems: "center",
          flexWrap: "wrap",
        }}
      >
        <button
          onClick={() => setIsRunning(!isRunning)}
          style={{
            padding: "8px 14px",
            cursor: "pointer",
            background: isRunning ? "#dc2626" : "#16a34a",
            color: "#fff",
            border: "none",
            borderRadius: "4px",
            fontFamily: "monospace",
          }}
        >
          {isRunning ? "PAUSE" : "RESUME"}
        </button>

        <button
          onClick={() => setSimState(initialStationAlphaState)}
          style={{
            padding: "8px 14px",
            cursor: "pointer",
            background: "#334155",
            color: "#fff",
            border: "none",
            borderRadius: "4px",
            fontFamily: "monospace",
          }}
        >
          RESET
        </button>

        <button
          onClick={togglePoint101}
          disabled={point101.isLocked}
          style={{
            padding: "8px 14px",
            cursor: point101.isLocked ? "not-allowed" : "pointer",
            background: point101.isLocked
              ? "#475569"
              : point101.position === "NORMAL"
                ? "#15803d"
                : "#b45309",
            color: point101.isLocked ? "#cbd5e1" : "#fff",
            border: point101.isLocked
              ? "1px solid #ef4444"
              : "1px solid #94a3b8",
            borderRadius: "4px",
            fontFamily: "monospace",
            fontWeight: "bold",
            opacity: point101.isLocked ? 0.8 : 1,
          }}
        >
          POINT 101: {point101.position}{" "}
          {point101.isLocked ? "[LOCKED]" : "(CLICK TO THROW)"}
        </button>

        <span style={{ marginLeft: "8px", color: "#94a3b8" }}>Speed:</span>
        {[1, 2, 5].map((mult) => (
          <button
            key={mult}
            onClick={() => setSimSpeed(mult)}
            style={{
              padding: "6px 10px",
              cursor: "pointer",
              background: simSpeed === mult ? "#0284c7" : "#1e293b",
              color: "#fff",
              border: "1px solid #334155",
              borderRadius: "4px",
              fontFamily: "monospace",
            }}
          >
            {mult}x
          </button>
        ))}
      </div>

      {/* SVG Track Diagram */}
      <svg
        width="780"
        height="260"
        style={{
          backgroundColor: "#020617",
          border: "1px solid #1e293b",
          borderRadius: "6px",
          display: "block",
        }}
      >
        {/* Platform 1 Box */}
        <rect
          x="505"
          y="62"
          width="215"
          height="28"
          fill="#1e293b"
          stroke="#475569"
          strokeWidth="1.5"
        />
        <text x="568" y="80" fill="#cbd5e1" fontSize="12" fontWeight="bold">
          PLATFORM 1
        </text>

        {/* T1: Approach Line */}
        <line
          x1="50"
          y1="110"
          x2="280"
          y2="110"
          stroke={getTrackColor("T1")}
          strokeWidth="6"
          strokeLinecap="round"
        />
        <text x="95" y="135" fill="#94a3b8" fontSize="11">
          T1: Approach (1000m)
        </text>

        {/* T2: Main Line */}
        <line
          x1="290"
          y1="110"
          x2="460"
          y2="110"
          stroke={getTrackColor("T2")}
          strokeWidth="6"
          strokeLinecap="round"
        />
        <text x="320" y="135" fill="#94a3b8" fontSize="11">
          T2: Main (500m)
        </text>

        {/* T3: Platform 1 Track (Normal Route) */}
        <line
          x1="470"
          y1="110"
          x2="730"
          y2="110"
          stroke={getTrackColor("T3")}
          strokeWidth="6"
          strokeLinecap="round"
        />
        <text x="530" y="135" fill="#94a3b8" fontSize="11">
          T3: Platform 1 (400m)
        </text>
        <line
          x1="734"
          y1="98"
          x2="734"
          y2="122"
          stroke="#f59e0b"
          strokeWidth="4"
        />

        {/* T4: Loop Line Track (Reverse Route) */}
        <polyline
          points="465,110 520,195 730,195"
          fill="none"
          stroke={getTrackColor("T4")}
          strokeWidth="6"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <text x="545" y="218" fill="#94a3b8" fontSize="11">
          T4: Loop Line (600m)
        </text>
        <line
          x1="734"
          y1="183"
          x2="734"
          y2="207"
          stroke="#f59e0b"
          strokeWidth="4"
        />

        {/* Clickable Point 101 Indicator */}
        <g
          style={{ cursor: point101.isLocked ? "not-allowed" : "pointer" }}
          onClick={togglePoint101}
        >
          <circle
            cx="465"
            cy="110"
            r="10"
            fill={point101.position === "NORMAL" ? "#22c55e" : "#f59e0b"}
            stroke={point101.isLocked ? "#ef4444" : "#ffffff"}
            strokeWidth={point101.isLocked ? "3" : "2"}
          />
          <text
            x="412"
            y="88"
            fill={point101.isLocked ? "#fca5a5" : "#f8fafc"}
            fontSize="11"
            fontWeight="bold"
          >
            P101 [{point101.position === "NORMAL" ? "N" : "R"}]
            {point101.isLocked ? " LOCKED" : ""}
          </text>
        </g>

        {/* Train 12601 Marker */}
        <g transform={`translate(${trainPos.x}, ${trainPos.y})`}>
          <rect
            x="-24"
            y="-13"
            width="48"
            height="26"
            rx="4"
            fill="#2563eb"
            stroke="#93c5fd"
            strokeWidth="2"
          />
          <text x="-19" y="4" fill="#ffffff" fontSize="12" fontWeight="bold">
            {train.number}
          </text>
        </g>
      </svg>

      {/* Telemetry Panel */}
      <div
        style={{
          marginTop: "16px",
          padding: "14px",
          backgroundColor: "#0f172a",
          border: "1px solid #1e293b",
          borderRadius: "6px",
          maxWidth: "752px",
          display: "grid",
          gridTemplateColumns: "repeat(4, 1fr)",
          gap: "12px",
        }}
      >
        <div>
          <div style={{ fontSize: "11px", color: "#64748b" }}>TRAIN</div>
          <div
            style={{ fontSize: "15px", fontWeight: "bold", color: "#38bdf8" }}
          >
            {train.number}
          </div>
        </div>
        <div>
          <div style={{ fontSize: "11px", color: "#64748b" }}>
            CURRENT TRACK
          </div>
          <div style={{ fontSize: "15px", fontWeight: "bold" }}>
            {train.currentTrackId} ({currentTrack.name})
          </div>
        </div>
        <div>
          <div style={{ fontSize: "11px", color: "#64748b" }}>
            SECTION POSITION
          </div>
          <div style={{ fontSize: "15px", fontWeight: "bold" }}>
            {train.position.toFixed(1)}m / {currentTrack.length}m
          </div>
        </div>
        <div>
          <div style={{ fontSize: "11px", color: "#64748b" }}>
            POINT 101 / CLOCK
          </div>
          <div
            style={{
              fontSize: "15px",
              fontWeight: "bold",
              color: point101.isLocked ? "#f87171" : "#e2e8f0",
            }}
          >
            {point101.position} {point101.isLocked ? "(LOCKED)" : ""} •{" "}
            {simState.elapsedSeconds.toFixed(1)}s
          </div>
        </div>
      </div>
    </div>
  );
}
