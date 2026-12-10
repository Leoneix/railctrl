# RailCtrl - Railway Section-Control & Interlocking Simulator

![React](https://img.shields.io/badge/React-19.3-20232A?style=flat-square&logo=react)
![TypeScript](https://img.shields.io/badge/TypeScript-7-007ACC?style=flat-square&logo=typescript)
![Vite](https://img.shields.io/badge/Vite-8-646CFF?style=flat-square&logo=vite)
![Oxlint](https://img.shields.io/badge/Linter-Oxlint-3178C6?style=flat-square)
![Station](https://img.shields.io/badge/Station-NCB%20(NFR)-B8860B?style=flat-square)

**RailCtrl** is an interactive railway section-control and route-interlocking simulator built with React, TypeScript, and Vite. Modeling **New Cooch Behar Junction (Station Code: NCB, Northeast Frontier Railway)**, it presents a real-time Visual Display Unit (VDU) control panel rendered in native SVG, complete with Entry–Exit (NX) route setting, coupled crossover points, automatic block signaling, timetable management, and priority-weighted train kinematics.

## Contents

* [Technology Stack](#technology-stack)
* [Project Structure](#project-structure)
* [Getting Started](#getting-started)
* [Station Topology (NCB)](#station-topology-ncb)
* [Core Domain Model](#core-domain-model)
* [Simulation Engine](#simulation-engine)
* [Operator Controls and Interface](#operator-controls-and-interface)
* [Architectural Notes](#architectural-notes)

<img width="1910" height="1028" alt="image" src="https://github.com/user-attachments/assets/852ca29b-9e48-47dc-ad30-80f67217a46f" />

## Technology Stack

* **UI Framework:** React 19.3 & React DOM 19.3 (Strict Mode)
* **Language:** TypeScript 7
* **Build Tool & Dev Server:** Vite 8
* **Linting:** Oxc / Oxlint
* **Rendering:** Native SVG control diagram with custom CSS (`src/index.css`)
* **Dependencies:** Zero external state-management, routing, or UI component libraries

## Project Structure

```text
src/
├── main.tsx               # React entry point (mounts App in Strict Mode)
├── App.tsx                # Main VDU layout, SVG track diagram, and user interactions
├── index.css              # Dark control-room theme, typography, and panel styles
├── App.css                # Unused Vite template stylesheet
└── engine/
    ├── types.ts           # Core domain interfaces (tracks, points, signals, trains, routes)
    ├── simulation.ts      # Discrete-time interlocking, signaling, and train physics engine
    ├── newCoochBehar.ts # Active initial state configuration for NCB
    └── stationAlpha.ts    # Alternate example station state (currently unreferenced)
```

## Getting Started

### Prerequisites

* Node.js (LTS recommended) and npm

### Installation & Scripts

```bash
# Install dependencies
npm install

# Start the Vite development server
npm run dev

# Run TypeScript compilation and build the production bundle
npm run build

# Run Oxlint across the codebase
npm run lint

# Preview the production build locally
npm run preview
```

## Station Topology (NCB)

The active simulation models **New Cooch Behar Junction (`NCB`)** along a west-to-east (**UP**) and east-to-west (**DOWN**) mainline corridor:

* **West ABS Corridor:** `W1_OUT`, `W1_HOME`, `W2`
* **West Throat Crossovers:** Coupled crossover `P101A/P101B`, turnouts `P102`, `P103`
* **Station Platforms & Yard:**
  * `T1` — Platform 1
  * `T2` — Platform 2
  * `T3` — Platform 3
  * `T4` — Goods Yard
* **East Throat Crossovers:** Coupled crossover `P104A/P104B`, turnouts `P105`, `P106`
* **East ABS Corridors:** Branches toward **Alipurduar**, **Golokganj–Dhubri**, and **Cooch Behar–Bamanhat**

## Core Domain Model

All domain entities and immutable simulation states are defined in `src/engine/types.ts`:

* **Tracks:** Defined by physical length, display identifier, station-berth flag, `UP` (west-to-east) and `DOWN` (east-to-west) topological links, exit points, and exit signals.
* **Points (Turnouts):** Operate in `NORMAL` or `REVERSE` states, support route locking, and can be paired into coupled crossovers (`P101A/P101B`, `P104A/P104B`) that throw synchronously.
* **Signals:** Classified as `HOME`, `STARTER`, or `AUTOMATIC`, displaying four-aspect indications (`RED`, `YELLOW`, `DOUBLE_YELLOW`, `GREEN`). Signals encapsulate directional rules, protected tracks, locked points, conflicting signals, and downstream aspect cascading.
* **NX Routes:** Connect an entry signal to an exit button, automatically validating point availability, setting required turnout alignments, locking flank points, and clearing the route.
* **Trains:** Tracked with train number, name, category, priority tier (`3.0x` for Rajdhani/Vande Bharat down to `0.5x` for freight), physical length, velocity, timetable schedule, platform assignment, and accumulated signal delay.

## Simulation Engine

`src/engine/simulation.ts` executes a deterministic, immutable tick loop running at **100 ms** intervals (scalable to `1x`, `2x`, and `5x` simulation speeds):

1. **Train Spawning:** Injects scheduled trains onto entry corridors at their designated timetable timestamps.
2. **Kinematics & Braking:** Applies continuous acceleration (`0.7 units/s`) and service braking (`0.9 units/s`), enforcing aspect speed restrictions (`22` under `DOUBLE_YELLOW`, `15` under `YELLOW`), a `65-unit` safe-following headway, and a `15-unit` signal stop margin.
3. **Station Dwell & Berthing:** Halts stopping trains at `68%` track length in the `UP` direction and `32%` in the `DOWN` direction, manages dwell countdowns, and flags platform mismatches.
4. **Interlocking & Aspect Cascading:** Re-evaluates automatic and controlled signals based on track occupation, opposing traffic locks, turnout speed restrictions (capping diverging routes at `DOUBLE_YELLOW`), and downstream signal states.
5. **Scoring & Telemetry:** Computes priority-weighted signal delays, updates the controller punctuality score, and records operational events in the console log.

### Interlocking Protection & Manual Overrides

Normal point throws are rejected if a turnout is occupied, locked by an active route, locked via its coupled crossover partner, or situated within an occupied zone track. Right-clicking any signal or point opens an override menu allowing forced aspect selection (`GREEN`, `DOUBLE_YELLOW`, `YELLOW`, `RED`) or forced `NORMAL`/`REVERSE` throws—bypassing standard interlocking and logging an explicit override warning.

## Operator Controls and Interface

The interface uses a dark control-room VDU aesthetic (deep navy/slate panels, brass accents, and high-contrast aspect indicators):

* **Interactive SVG Track Diagram:** Pan via click-and-drag, zoom via scroll wheel or toolbar controls, and reset the viewport. Left-click signals to initiate or cancel NX routes; left-click points to throw unlocked turnouts; right-click either for manual overrides.
* **Header Bar:** Displays station metadata, live controller score, weighted delay metrics, simulation clock, pause/resume toggle, and full state reset.
* **Control Strip:** Provides quick-access manual signal controls, simulation speed selectors (`1x`, `2x`, `5x`), and drawers for the Traffic Register and Interlocking Panel.
* **Traffic Register:** Live timetable displaying upcoming and active trains, priority tiers, platform assignments, scheduled vs. actual timings, accumulated delays, and punctuality status.
* **Interlocking Side Panel:** Monitors active section traffic, automatic signal aspects, route actions, interlocking warnings, and the chronological event log.

## Architectural Notes

* **Self-Contained Client Execution:** The simulator runs entirely in-browser with no external backend, persistence layer, or third-party state library; resetting restores the initial `newCoochBehar.ts` state.
* **Component Consolidation:** `src/App.tsx` (~1,380 lines) houses the SVG geometry, viewport controls, and VDU panels, while `src/engine/simulation.ts` isolates the domain logic.
* **Extensibility:** `src/engine/stationAlpha.ts` is included in the repository as an unreferenced reference template for defining additional station layouts.
