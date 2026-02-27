import { useState, useEffect, useRef } from 'react';
import Grid, { createMap, CELL_TYPES } from './Grid';
import { updateAgents, updateFire } from './simulation';
import './App.css';

const COLS = 50;
const ROWS = 35;

function App() {
  const [simulationState, setSimulationState] = useState('SETUP'); // SETUP, PLAYING, PAUSED, ENDED
  const [peopleCount, setPeopleCount] = useState(50);
  const [speed, setSpeed] = useState(2);
  const [alarmActive, setAlarmActive] = useState(false); // Fire Alarm State

  const [grid, setGrid] = useState(() => createMap(COLS, ROWS));
  const [agents, setAgents] = useState([]);

  const [stats, setStats] = useState({ time: 0, safe: 0, casualties: 0 });
  const safeCountRef = useRef(0);
  const casualtiesCountRef = useRef(0);
  const tickRef = useRef(0);

  // Auto-dismiss the toast notification after 5 seconds
  useEffect(() => {
    if (alarmActive) {
      const timer = setTimeout(() => {
        setAlarmActive(false);
      }, 5000);
      return () => clearTimeout(timer);
    }
  }, [alarmActive]);

  // Simulation Loop
  useEffect(() => {
    let intervalId;
    if (simulationState === 'PLAYING') {
      const msPerTick = 500 / speed; // Speed 1=500ms, 5=100ms
      intervalId = setInterval(() => {
        // Progress Time
        tickRef.current += 1;

        // Let's do a simulation frame
        setGrid(prevGrid => {
          let newGrid = updateFire(prevGrid, 0.05 + speed * 0.01);
          return newGrid;
        });

        setAgents(prevAgents => {
          if (prevAgents.length === 0) return prevAgents;

          let updatedAgents = updateAgents(prevAgents, grid, safeCountRef, casualtiesCountRef);

          // Check end condition
          const remaining = updatedAgents.filter(a => a.alive && !a.safe).length;
          if (remaining === 0) {
            setSimulationState('ENDED');
          }

          return updatedAgents;
        });

        // Sync stats
        setStats({
          time: tickRef.current,
          safe: safeCountRef.current,
          casualties: casualtiesCountRef.current
        });

      }, msPerTick);
    }
    return () => clearInterval(intervalId);
  }, [simulationState, speed, grid]);

  // Restart / Reset
  const handleReset = () => {
    setGrid(createMap(COLS, ROWS));
    setAgents([]);
    safeCountRef.current = 0;
    casualtiesCountRef.current = 0;
    tickRef.current = 0;
    setStats({ time: 0, safe: 0, casualties: 0 });
    setSimulationState('SETUP');
    setAlarmActive(false);
  };

  // Agent Initialization
  const randomizePeople = () => {
    const newAgents = [];
    const availableCells = [];

    // Find all empty/room cells
    for (let y = 0; y < ROWS; y++) {
      for (let x = 0; x < COLS; x++) {
        if (grid[y][x].type === CELL_TYPES.EMPTY || grid[y][x].type === CELL_TYPES.ROOM) {
          availableCells.push({ x, y });
        }
      }
    }

    // Shuffle and pick
    for (let i = availableCells.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [availableCells[i], availableCells[j]] = [availableCells[j], availableCells[i]];
    }

    for (let i = 0; i < Math.min(peopleCount, availableCells.length); i++) {
      newAgents.push({
        id: i,
        x: availableCells[i].x,
        y: availableCells[i].y,
        alive: true,
        safe: false
      });
    }

    setAgents(newAgents);
  };

  // Fire Initialization
  const setRandomFire = () => {
    setGrid(prev => {
      const nextGrid = prev.map(row => [...row]);
      // find a valid spot
      let rx, ry;
      do {
        rx = Math.floor(Math.random() * COLS);
        ry = Math.floor(Math.random() * ROWS);
      } while (nextGrid[ry][rx].type === CELL_TYPES.WALL || nextGrid[ry][rx].type === CELL_TYPES.RESTRICTED);

      nextGrid[ry][rx] = { ...nextGrid[ry][rx], fireValue: 1.0 };
      return nextGrid;
    });
  };

  const triggerFireAlarm = () => {
    setAlarmActive(true);
    // In a real application, an API call would go here
  };

  const remaining = agents.filter(a => a.alive && !a.safe).length;

  return (
    <div className="app-container">
      {/* Toast Notification */}
      {alarmActive && (
        <div className="toast-notification">
          <div className="toast-icon">🚨</div>
          <div className="toast-content">
            <div className="toast-title">Fire Alarm Activated</div>
            <div className="toast-message">Message has been sent to the respective officers.</div>
          </div>
        </div>
      )}

      {/* Sidebar Controls */}
      <div className="sidebar glass-panel">
        <div className="header">
          <h1>EvacSim</h1>
          <div className="subtitle">B-Block First Floor Simulation</div>
        </div>

        <div className="control-group">
          <div className="control-label">Phase 1: Environment</div>
          <button className="btn" onClick={handleReset}>Load Building Layout</button>
        </div>

        <div className="control-group">
          <div className="control-label">Phase 2: Agents & Fire</div>
          <div className="slider-container">
            <span className="subtitle">People:</span>
            <input
              type="range"
              min="10"
              max="200"
              value={peopleCount}
              onChange={(e) => setPeopleCount(parseInt(e.target.value))}
              disabled={simulationState !== 'SETUP'}
            />
            <span className="subtitle" style={{ minWidth: "3ch" }}>{peopleCount}</span>
          </div>
          <button className="btn" onClick={randomizePeople} disabled={simulationState !== 'SETUP'}>
            Randomize People Placement
          </button>
          <button className="btn btn-danger" onClick={setRandomFire} disabled={simulationState !== 'SETUP'}>
            Set Fire Start Location
          </button>
        </div>

        {/* New 2026 Fire Alarm Emergency Action */}
        <div className="control-group" style={{ marginTop: 'auto' }}>
          <div className="control-label" style={{ color: 'var(--fire-color)' }}>Emergency Actions</div>
          <button
            className="btn btn-alarm"
            onClick={triggerFireAlarm}
          >
            🚨 Trigger Fire Alarm
          </button>
        </div>
      </div>

      {/* Main Content Area */}
      <div className="main-content">
        <div className="simulation-area glass-panel" style={{ padding: 0 }}>
          <Grid cols={COLS} rows={ROWS} grid={grid} agents={agents} />
        </div>

        {/* Bottom Panel: Playback & Stats */}
        <div className="bottom-panel glass-panel">
          <div className="control-group" style={{ flexDirection: "row", alignItems: "center", gap: "24px" }}>
            {simulationState === 'SETUP' || simulationState === 'PAUSED' || simulationState === 'ENDED' ? (
              <button
                className="btn btn-primary"
                style={{ width: "140px", height: "52px", fontSize: "1.2rem", letterSpacing: "1px" }}
                onClick={() => simulationState === 'ENDED' ? handleReset() : setSimulationState('PLAYING')}
              >
                {simulationState === 'SETUP' ? 'START' : simulationState === 'ENDED' ? 'RESTART' : 'RESUME'}
              </button>
            ) : (
              <button className="btn" style={{ width: "140px", height: "52px", fontSize: "1.2rem", letterSpacing: "1px" }} onClick={() => setSimulationState('PAUSED')}>
                PAUSE
              </button>
            )}

            <div className="control-group" style={{ gap: "6px" }}>
              <div className="control-label">Speed</div>
              <input type="range" min="1" max="5" value={speed} onChange={(e) => setSpeed(parseInt(e.target.value))} />
            </div>
          </div>

          <div className="stats-container">
            <div className="stat-box">
              <div className="stat-value">{stats.time}s</div>
              <div className="stat-label">Elapsed Time</div>
            </div>
            <div className="stat-box">
              <div className="stat-value color-safe">{stats.safe}</div>
              <div className="stat-label">Safe / Escaped</div>
            </div>
            <div className="stat-box">
              <div className="stat-value color-fire">{stats.casualties}</div>
              <div className="stat-label">Casualties</div>
            </div>
            <div className="stat-box">
              <div className="stat-value color-accent">{simulationState === 'SETUP' ? peopleCount : remaining}</div>
              <div className="stat-label">In Building</div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

export default App;
