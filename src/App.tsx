// src/App.tsx
import { useEffect, useState } from "react";
import { initialNCBState } from "./engine/newCoochBehar";
import {
  setPointPosition,
  stepSimulation,
  toggleSignal,
} from "./engine/simulation";
import type { Point, Signal, SimulationState, Train } from "./engine/types";

export default function App() {
  const [simState, setSimState] = useState<SimulationState>(initialNCBState);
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

  const handleTogglePoint = (point: Point) => {
    const nextPos = point.position === "NORMAL" ? "REVERSE" : "NORMAL";
    setSimState((prev) => setPointPosition(prev, point.id, nextPos));
  };

  const handleToggleSignal = (signalId: string) => {
    setSimState((prev) => toggleSignal(prev, signalId));
  };

  // Map every NCB track segment to SVG pixel coordinates
  const getTrainCoordinates = (train: Train) => {
    const track = simState.tracks[train.currentTrackId];
    const ratio = Math.min(1, Math.max(0, train.position / track.length));

    switch (train.currentTrackId) {
      // West approaches
      case "W1":
        return { x: 25 + ratio * 155, y: 175 };
      case "W2":
        return { x: 25 + ratio * 155, y: 245 };

      // West throat ladders
      case "WT1":
        return { x: 190 + ratio * 65, y: 175 };
      case "WT2":
        return { x: 255 + ratio * 65, y: 175 - ratio * 60 };
      case "WT3":
        return { x: 255 + ratio * 65, y: 175 + ratio * 25 };

      // NCB Platforms & Goods Yard (North to South)
      case "T4": // Goods Yard (y = 75)
        return { x: 330 + ratio * 300, y: 75 };
      case "T3": // PF-3 Loop (y = 135)
        return { x: 330 + ratio * 300, y: 135 };
      case "T2": // PF-2 Main (y = 195)
        return { x: 330 + ratio * 300, y: 195 };
      case "T1": // PF-1 Branch (y = 255)
        return { x: 330 + ratio * 300, y: 255 };

      // East throat & branch leads
      case "ET1":
        return { x: 650 + ratio * 75, y: 195 };
      case "ET2":
        return { x: 725 + ratio * 65, y: 195 + ratio * 60 };

      // East / South departure lines
      case "E1": // New Alipurduar Main
        return { x: 735 + ratio * 235, y: 135 };
      case "E2": // Golokganj - Dhubri
        return { x: 795 + ratio * 175, y: 215 };
      case "E3": // Cooch Behar - Bamanhat
        return { x: 795 + ratio * 175, y: 285 };

      default:
        return { x: 40, y: 175 };
    }
  };

  const getTrackColor = (trackId: string) => {
    if (simState.occupiedTracks[trackId]) return "#ef4444";
    return "#475569";
  };

  const renderSignalPost = (sig: Signal, x: number, y: number) => {
    const color =
      sig.aspect === "GREEN"
        ? "#22c55e"
        : sig.aspect === "YELLOW"
          ? "#eab308"
          : "#ef4444";

    return (
      <g
        key={sig.id}
        style={{ cursor: "pointer" }}
        onClick={() => handleToggleSignal(sig.id)}
      >
        <line
          x1={x}
          y1={y - 10}
          x2={x}
          y2={y - 30}
          stroke="#cbd5e1"
          strokeWidth="2"
        />
        <rect
          x={x - 6}
          y={y - 44}
          width="12"
          height="17"
          rx="5"
          fill="#0f172a"
          stroke="#94a3b8"
          strokeWidth="1.3"
        />
        <circle cx={x} cy={y - 35.5} r="4" fill={color} />
        <text x={x - 8} y={y - 48} fill={color} fontSize="10" fontWeight="bold">
          {sig.id}
        </text>
      </g>
    );
  };

  const renderPointNode = (
    point: Point,
    x: number,
    y: number,
    labelOffsetY = -14,
  ) => (
    <g
      key={point.id}
      style={{ cursor: point.isLocked ? "not-allowed" : "pointer" }}
      onClick={() => handleTogglePoint(point)}
    >
      <circle
        cx={x}
        cy={y}
        r="8"
        fill={point.position === "NORMAL" ? "#22c55e" : "#f59e0b"}
        stroke={point.isLocked ? "#ef4444" : "#ffffff"}
        strokeWidth={point.isLocked ? "2.5" : "1.8"}
      />
      <text
        x={x - 22}
        y={y + labelOffsetY}
        fill={point.isLocked ? "#fca5a5" : "#f8fafc"}
        fontSize="10"
        fontWeight="bold"
      >
        {point.id}[{point.position === "NORMAL" ? "N" : "R"}]
      </text>
    </g>
  );

  const getTrainBadgeColor = (cat: Train["category"]) => {
    if (cat === "SUPERFAST") return "#2563eb";
    if (cat === "EXPRESS") return "#0284c7";
    if (cat === "FREIGHT") return "#d97706";
    return "#7c3aed";
  };

  return (
    <div
      style={{
        backgroundColor: "#0a0f1c",
        color: "#e2e8f0",
        minHeight: "100vh",
        padding: "18px",
        fontFamily: "monospace",
      }}
    >
      <header
        style={{
          marginBottom: "12px",
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          maxWidth: "1000px",
        }}
      >
        <div>
          <h1 style={{ margin: 0, fontSize: "20px", color: "#38bdf8" }}>
            RAILCTRL — NEW COOCH BEHAR JUNCTION (NCB) • NFR
          </h1>
          <p style={{ margin: "3px 0 0", color: "#94a3b8", fontSize: "12px" }}>
            Alipurduar Division • Double-Line Trunk (NJP–Alipurduar) &amp;
            Mathabhanga / Dhubri / Bamanhat Branches
          </p>
        </div>
        <div style={{ fontSize: "15px", fontWeight: "bold", color: "#38bdf8" }}>
          NCB CLOCK: {simState.elapsedSeconds.toFixed(1)}s
        </div>
      </header>

      {/* Control Toolbar: Points & Signals */}
      <div
        style={{
          display: "flex",
          gap: "6px",
          marginBottom: "12px",
          alignItems: "center",
          flexWrap: "wrap",
          maxWidth: "1000px",
        }}
      >
        <button
          onClick={() => setIsRunning(!isRunning)}
          style={{
            padding: "6px 10px",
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
          onClick={() => setSimState(initialNCBState)}
          style={{
            padding: "6px 10px",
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

        {[1, 2, 5].map((mult) => (
          <button
            key={mult}
            onClick={() => setSimSpeed(mult)}
            style={{
              padding: "6px 8px",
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

        <span style={{ color: "#475569", margin: "0 4px" }}>|</span>

        {Object.values(simState.points).map((pt) => (
          <button
            key={pt.id}
            onClick={() => handleTogglePoint(pt)}
            style={{
              padding: "6px 9px",
              cursor: pt.isLocked ? "not-allowed" : "pointer",
              background: pt.isLocked
                ? "#334155"
                : pt.position === "NORMAL"
                  ? "#15803d"
                  : "#b45309",
              color: "#fff",
              border: pt.isLocked ? "1px solid #ef4444" : "1px solid #64748b",
              borderRadius: "4px",
              fontFamily: "monospace",
              fontSize: "11px",
            }}
          >
            {pt.id}:{pt.position === "NORMAL" ? "N" : "R"}
          </button>
        ))}

        <span style={{ color: "#475569", margin: "0 4px" }}>|</span>

        {Object.values(simState.signals).map((sig) => (
          <button
            key={sig.id}
            onClick={() => handleToggleSignal(sig.id)}
            style={{
              padding: "6px 9px",
              cursor: "pointer",
              background:
                sig.aspect === "GREEN"
                  ? "#15803d"
                  : sig.aspect === "YELLOW"
                    ? "#a16207"
                    : "#991b1b",
              color: "#fff",
              border: "1px solid #64748b",
              borderRadius: "4px",
              fontFamily: "monospace",
              fontSize: "11px",
            }}
          >
            {sig.id}
          </button>
        ))}
      </div>

      {/* NCB Schematic VDU Canvas */}
      <svg
        width="1000"
        height="340"
        style={{
          backgroundColor: "#020617",
          border: "1px solid #1e293b",
          borderRadius: "6px",
          display: "block",
        }}
      >
        {/* Corridor Direction Headers */}
        <text x="20" y="24" fill="#38bdf8" fontSize="11" fontWeight="bold">
          ◄ WEST THROAT (NJP / MATHABHANGA)
        </text>
        <text x="720" y="24" fill="#38bdf8" fontSize="11" fontWeight="bold">
          EAST / SOUTH THROAT (ALIPURDUAR / ASSAM) ►
        </text>

        {/* Satellite Yard Landmarks */}
        <rect
          x="355"
          y="42"
          width="245"
          height="20"
          rx="3"
          fill="#1e293b"
          stroke="#475569"
        />
        <text x="392" y="56" fill="#fbbf24" fontSize="10" fontWeight="bold">
          NEW COOCH BEHAR GOODS YARD
        </text>

        {/* Island Platform PF-2 / PF-3 */}
        <rect
          x="355"
          y="153"
          width="245"
          height="24"
          rx="2"
          fill="#1e293b"
          stroke="#64748b"
        />
        <text x="415" y="169" fill="#e2e8f0" fontSize="11" fontWeight="bold">
          PLATFORM 3 | PLATFORM 2
        </text>

        {/* Side Platform PF-1 & Crew Lobby */}
        <rect
          x="355"
          y="272"
          width="245"
          height="24"
          rx="2"
          fill="#1e293b"
          stroke="#64748b"
        />
        <text x="380" y="288" fill="#e2e8f0" fontSize="11" fontWeight="bold">
          PLATFORM 1 • NCB CREW LOBBY
        </text>

        {/* --- WEST APPROACH LINES --- */}
        <line
          x1="20"
          y1="175"
          x2="180"
          y2="175"
          stroke={getTrackColor("W1")}
          strokeWidth="5"
        />
        <text x="22" y="164" fill="#94a3b8" fontSize="10">
          W1: NJP–Falakata Main (110)
        </text>

        <polyline
          points="20,245 165,245 190,175"
          fill="none"
          stroke={getTrackColor("W2")}
          strokeWidth="5"
        />
        <text x="22" y="262" fill="#94a3b8" fontSize="10">
          W2: Mathabhanga Line (110)
        </text>

        {/* --- WEST THROAT LADDERS --- */}
        <line
          x1="185"
          y1="175"
          x2="255"
          y2="175"
          stroke={getTrackColor("WT1")}
          strokeWidth="5"
        />
        <polyline
          points="255,175 290,115 320,115"
          fill="none"
          stroke={getTrackColor("WT2")}
          strokeWidth="5"
        />
        <line
          x1="255"
          y1="175"
          x2="320"
          y2="200"
          stroke={getTrackColor("WT3")}
          strokeWidth="5"
        />

        {/* Turnout fan into T4, T3, T2, T1 */}
        <line
          x1="320"
          y1="115"
          x2="335"
          y2="75"
          stroke="#334155"
          strokeWidth="4"
        />
        <line
          x1="320"
          y1="115"
          x2="335"
          y2="135"
          stroke="#334155"
          strokeWidth="4"
        />
        <line
          x1="320"
          y1="200"
          x2="335"
          y2="195"
          stroke="#334155"
          strokeWidth="4"
        />
        <line
          x1="320"
          y1="200"
          x2="335"
          y2="255"
          stroke="#334155"
          strokeWidth="4"
        />

        {/* --- NCB STATION TRACKS (T4, T3, T2, T1) --- */}
        <line
          x1="335"
          y1="75"
          x2="625"
          y2="75"
          stroke={getTrackColor("T4")}
          strokeWidth="5"
        />
        <text x="342" y="90" fill="#94a3b8" fontSize="10">
          T4: Goods Line (680m)
        </text>

        <line
          x1="335"
          y1="135"
          x2="625"
          y2="135"
          stroke={getTrackColor("T3")}
          strokeWidth="5"
        />
        <text x="342" y="126" fill="#94a3b8" fontSize="10">
          T3: PF-3 Loop (550m)
        </text>

        <line
          x1="335"
          y1="195"
          x2="625"
          y2="195"
          stroke={getTrackColor("T2")}
          strokeWidth="5"
        />
        <text x="342" y="210" fill="#94a3b8" fontSize="10">
          T2: PF-2 Main (550m)
        </text>

        <line
          x1="335"
          y1="255"
          x2="625"
          y2="255"
          stroke={getTrackColor("T1")}
          strokeWidth="5"
        />
        <text x="342" y="246" fill="#94a3b8" fontSize="10">
          T1: PF-1 Branch (500m)
        </text>

        {/* East convergence fan into ET1 */}
        <line
          x1="625"
          y1="75"
          x2="655"
          y2="195"
          stroke="#334155"
          strokeWidth="4"
        />
        <line
          x1="625"
          y1="135"
          x2="655"
          y2="195"
          stroke="#334155"
          strokeWidth="4"
        />
        <line
          x1="625"
          y1="195"
          x2="655"
          y2="195"
          stroke="#334155"
          strokeWidth="4"
        />
        <line
          x1="625"
          y1="255"
          x2="655"
          y2="195"
          stroke="#334155"
          strokeWidth="4"
        />

        {/* --- EAST THROAT & DEPARTURE LINES --- */}
        <line
          x1="655"
          y1="195"
          x2="725"
          y2="195"
          stroke={getTrackColor("ET1")}
          strokeWidth="5"
        />

        {/* E1: New Alipurduar Main (Curves North-East like OpenRailwayMap) */}
        <polyline
          points="725,195 765,135 975,135"
          fill="none"
          stroke={getTrackColor("E1")}
          strokeWidth="5"
        />
        <text x="775" y="124" fill="#94a3b8" fontSize="10">
          E1: New Alipurduar Main (110 km/h)
        </text>

        {/* ET2 -> E2 (Dhubri) & E3 (Bamanhat) */}
        <line
          x1="725"
          y1="195"
          x2="795"
          y2="255"
          stroke={getTrackColor("ET2")}
          strokeWidth="5"
        />

        <polyline
          points="795,255 820,215 975,215"
          fill="none"
          stroke={getTrackColor("E2")}
          strokeWidth="5"
        />
        <text x="815" y="204" fill="#94a3b8" fontSize="10">
          E2: Golokganj–Dhubri (75)
        </text>

        <polyline
          points="795,255 820,285 975,285"
          fill="none"
          stroke={getTrackColor("E3")}
          strokeWidth="5"
        />
        <text x="810" y="302" fill="#94a3b8" fontSize="10">
          E3: Cooch Behar–Bamanhat (80)
        </text>

        {/* --- SIGNALS --- */}
        {renderSignalPost(simState.signals["S1"], 175, 175)}
        {renderSignalPost(simState.signals["S2"], 160, 245)}
        {renderSignalPost(simState.signals["S6"], 615, 75)}
        {renderSignalPost(simState.signals["S5"], 615, 135)}
        {renderSignalPost(simState.signals["S4"], 615, 195)}
        {renderSignalPost(simState.signals["S3"], 615, 255)}

        {/* --- POINTS --- */}
        {renderPointNode(simState.points["P101"], 255, 175, -14)}
        {renderPointNode(simState.points["P102"], 320, 115, -14)}
        {renderPointNode(simState.points["P103"], 320, 200, 20)}
        {renderPointNode(simState.points["P104"], 725, 195, -14)}
        {renderPointNode(simState.points["P105"], 795, 255, 20)}

        {/* --- ACTIVE TRAINS --- */}
        {activeTrains.map((train) => {
          const pos = getTrainCoordinates(train);
          const isBoarding =
            simState.tracks[train.currentTrackId]?.isStationTrack &&
            train.speed === 0 &&
            train.schedule.dwellRemaining > 0;

          return (
            <g key={train.id} transform={`translate(${pos.x}, ${pos.y})`}>
              <rect
                x="-26"
                y="-11"
                width="52"
                height="22"
                rx="4"
                fill={getTrainBadgeColor(train.category)}
                stroke={isBoarding ? "#fbbf24" : "#e2e8f0"}
                strokeWidth="1.8"
              />
              <text
                x="-22"
                y="4"
                fill="#ffffff"
                fontSize="10"
                fontWeight="bold"
              >
                {train.number}
              </text>
              {isBoarding && (
                <text
                  x="-22"
                  y="21"
                  fill="#fbbf24"
                  fontSize="9"
                  fontWeight="bold"
                >
                  HALT {train.schedule.dwellRemaining.toFixed(0)}s
                </text>
              )}
            </g>
          );
        })}
      </svg>

      {/* NCB Working Timetable */}
      <div
        style={{
          maxWidth: "1000px",
          marginTop: "12px",
          padding: "12px",
          backgroundColor: "#0f172a",
          border: "1px solid #1e293b",
          borderRadius: "6px",
        }}
      >
        <div
          style={{
            fontSize: "12px",
            color: "#38bdf8",
            fontWeight: "bold",
            marginBottom: "6px",
          }}
        >
          NEW COOCH BEHAR (NCB) — JUNCTION WORKING TIMETABLE
        </div>
        <table
          style={{
            width: "100%",
            borderCollapse: "collapse",
            fontSize: "12px",
            textAlign: "left",
          }}
        >
          <thead>
            <tr style={{ borderBottom: "1px solid #334155", color: "#94a3b8" }}>
              <th style={{ padding: "5px 4px" }}>TRAIN</th>
              <th style={{ padding: "5px 4px" }}>ORIGIN</th>
              <th style={{ padding: "5px 4px" }}>ALLOCATED PLATFORM / DEST</th>
              <th style={{ padding: "5px 4px" }}>SCH ARR / DEP</th>
              <th style={{ padding: "5px 4px" }}>LIVE STATUS</th>
              <th style={{ padding: "5px 4px" }}>PUNCTUALITY</th>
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
                  statusText = "READY TO DEPART";
                } else {
                  statusText = `${train.currentTrackId} (${(train.speed * 3.6).toFixed(0)} km/h)`;
                }
              }

              return (
                <tr
                  key={train.id}
                  style={{ borderBottom: "1px solid #1e293b" }}
                >
                  <td
                    style={{
                      padding: "5px 4px",
                      fontWeight: "bold",
                      color: "#e2e8f0",
                    }}
                  >
                    {train.number} {train.name}
                  </td>
                  <td style={{ padding: "5px 4px", color: "#94a3b8" }}>
                    {train.currentTrackId === "W2" ? "Mathabhanga" : "NJP Main"}
                  </td>
                  <td style={{ padding: "5px 4px", color: "#38bdf8" }}>
                    {sch.platformLabel}
                  </td>
                  <td style={{ padding: "5px 4px" }}>
                    {sch.scheduledArrival}s / {sch.scheduledDeparture}s
                  </td>
                  <td
                    style={{
                      padding: "5px 4px",
                      color:
                        statusText === "READY TO DEPART"
                          ? "#4ade80"
                          : "#e2e8f0",
                    }}
                  >
                    {statusText}
                  </td>
                  <td
                    style={{
                      padding: "5px 4px",
                      color: depDelay > 5 ? "#fbbf24" : "#22c55e",
                      fontWeight: "bold",
                    }}
                  >
                    {depDelay > 5 ? `+${depDelay.toFixed(0)}s LATE` : "ON TIME"}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {/* EI Log */}
      <div
        style={{
          maxWidth: "1000px",
          marginTop: "10px",
          padding: "10px",
          backgroundColor: "#0f172a",
          border: "1px solid #1e293b",
          borderRadius: "6px",
          maxHeight: "120px",
          overflowY: "auto",
        }}
      >
        <div
          style={{
            fontSize: "11px",
            color: "#38bdf8",
            fontWeight: "bold",
            marginBottom: "4px",
          }}
        >
          NCB ELECTRONIC INTERLOCKING LOG
        </div>
        {simState.eventLog.map((entry) => (
          <div
            key={entry.id}
            style={{
              fontSize: "11px",
              color: entry.level === "WARN" ? "#fbbf24" : "#cbd5e1",
              marginBottom: "3px",
            }}
          >
            [{entry.timeSeconds.toFixed(1)}s] {entry.message}
          </div>
        ))}
      </div>
    </div>
  );
}
