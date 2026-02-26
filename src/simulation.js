import { CELL_TYPES } from './Grid';

// Utility: Heuristic for A*
const heuristic = (a, b) => Math.abs(a.x - b.x) + Math.abs(a.y - b.y);

// Find shortest path using A*
export const findPath = (start, goals, grid) => {
  if (goals.length === 0) return [];

  // We'll search for the closest goal among the available ones
  // A* implementation
  const openSet = [start];
  const cameFrom = new Map();
  const gScore = new Map();
  gScore.set(`${start.x},${start.y}`, 0);

  const fScore = new Map();
  const initialH = Math.min(...goals.map(g => heuristic(start, g)));
  fScore.set(`${start.x},${start.y}`, initialH);

  while (openSet.length > 0) {
    // get node in openSet with lowest fScore
    openSet.sort((a, b) => (fScore.get(`${a.x},${a.y}`) || Infinity) - (fScore.get(`${b.x},${b.y}`) || Infinity));
    const current = openSet.shift();

    // Check if current is one of the goals
    if (goals.some(g => g.x === current.x && g.y === current.y)) {
      // Reconstruct path
      const path = [];
      let currObj = current;
      while (cameFrom.has(`${currObj.x},${currObj.y}`)) {
        currObj = cameFrom.get(`${currObj.x},${currObj.y}`);
        path.unshift(currObj);
      }
      return path; // Return next step is path[0] or path[1]
    }

    // Neighbors
    const neighbors = [
      { x: current.x, y: current.y - 1 },
      { x: current.x, y: current.y + 1 },
      { x: current.x - 1, y: current.y },
      { x: current.x + 1, y: current.y },
      // Diagonals
      { x: current.x - 1, y: current.y - 1 },
      { x: current.x + 1, y: current.y - 1 },
      { x: current.x - 1, y: current.y + 1 },
      { x: current.x + 1, y: current.y + 1 },
    ];

    for (const neighbor of neighbors) {
      if (
        neighbor.y < 0 || neighbor.y >= grid.length ||
        neighbor.x < 0 || neighbor.x >= grid[0].length
      ) continue;

      const cell = grid[neighbor.y][neighbor.x];
      // Check invalid cells (Walls, Restricted, Large amount of fire, or Agents occupying it unless it's a goal)
      if (cell.type === CELL_TYPES.WALL || cell.type === CELL_TYPES.RESTRICTED || cell.fireValue > 0.5 || (cell.hasAgent && cell.type !== CELL_TYPES.EXIT)) {
        continue;
      }

      const tentativeGScore = (gScore.get(`${current.x},${current.y}`) || Infinity) + 1;
      const neighborKey = `${neighbor.x},${neighbor.y}`;
      if (tentativeGScore < (gScore.get(neighborKey) || Infinity)) {
        cameFrom.set(neighborKey, current);
        gScore.set(neighborKey, tentativeGScore);

        const h = Math.min(...goals.map(g => heuristic(neighbor, g)));
        fScore.set(neighborKey, tentativeGScore + h);

        if (!openSet.some(n => n.x === neighbor.x && n.y === neighbor.y)) {
          openSet.push(neighbor);
        }
      }
    }
  }

  return []; // No path found
};

// Tick function to update agents
export const updateAgents = (agents, grid, safeCountRef, casualtiesCountRef) => {
  const newAgents = [];

  // Find all available exits
  const exits = [];
  for (let y = 0; y < grid.length; y++) {
    for (let x = 0; x < grid[0].length; x++) {
      if (grid[y][x].type === CELL_TYPES.EXIT && grid[y][x].fireValue < 0.8) {
        exits.push({ x, y });
      }
    }
  }

  // Next positions mapping to check collisions/bottlenecks
  const plannedMoves = new Map();

  agents.forEach((agent) => {
    // If agent is dead or already safe, skip
    if (!agent.alive || agent.safe) return;

    // Check if agent is touching fire
    if (grid[agent.y][agent.x].fireValue > 0.3) {
      agent.alive = false;
      casualtiesCountRef.current += 1;
      return;
    }

    // A* Pathfinding to the closest exit
    // In real app, we cache paths, but for web simulation up to 200 agents, we can recalculate or use BFS flow field.
    // For simplicity, we just move one tile towards the exit.
    // We update every few ticks to save performance.

    // To optimize since A* on 50 agents every tick is heavy:
    let bestMove = null;
    let minDist = Infinity;

    // Naive local movement (Gradient descent / greedy approach towards closest exit)
    // Find closest exit
    if (exits.length === 0) return; // trapped

    let targetExit = exits[0];
    let minExitDist = heuristic(agent, targetExit);
    for (const exit of exits) {
      const d = heuristic(agent, exit);
      if (d < minExitDist) {
        targetExit = exit;
        minExitDist = d;
      }
    }

    // Neighbors
    const neighbors = [
      { x: 0, y: -1 },
      { x: 0, y: 1 },
      { x: -1, y: 0 },
      { x: 1, y: 0 },
      { x: -1, y: -1 },
      { x: 1, y: -1 },
      { x: -1, y: 1 },
      { x: 1, y: 1 },
      { x: 0, y: 0 }, // Option to stay
    ];

    for (const n of neighbors) {
      const nx = agent.x + n.x;
      const ny = agent.y + n.y;

      if (ny < 0 || ny >= grid.length || nx < 0 || nx >= grid[0].length) continue;

      const cell = grid[ny][nx];
      // Can't walk on walls, fire is dangerous
      if (cell.type === CELL_TYPES.WALL || cell.type === CELL_TYPES.RESTRICTED || cell.fireValue > 0.5) continue;

      // Calculate distance heuristic to target exit + small jitter
      const dist = heuristic({ x: nx, y: ny }, targetExit);

      // We want to minimize distance
      if (dist < minDist) {
        minDist = dist;
        bestMove = { x: nx, y: ny };
      }
    }

    if (bestMove) {
      const moveKey = `${bestMove.x},${bestMove.y}`;
      if (!plannedMoves.has(moveKey)) {
        plannedMoves.set(moveKey, []);
      }
      plannedMoves.get(moveKey).push(agent);
    } else {
      // Stay in place
      newAgents.push(agent);
    }
  });

  // Resolve Moves
  plannedMoves.forEach((competingAgents, pos) => {
    // If multiple agents try to move to the same empty square, only one succeeds (bottleneck)
    // Or if the square is an exit, multiple could escape depending on flow rate
    const [xStr, yStr] = pos.split(',');
    const mx = parseInt(xStr, 10);
    const my = parseInt(yStr, 10);

    const cellType = grid[my][mx].type;

    if (cellType === CELL_TYPES.EXIT) {
      // Allow max 2 per tick per exit
      competingAgents.forEach((agent, i) => {
        if (i < 2) {
          agent.safe = true;
          agent.x = mx;
          agent.y = my;
          safeCountRef.current += 1;
        } else {
          // Stay
          newAgents.push(agent);
        }
      });
    } else {
      // Only 1 agent can occupy a regular cell
      competingAgents[0].x = mx;
      competingAgents[0].y = my;
      newAgents.push(competingAgents[0]);

      // Others are blocked (bottleneck)
      for (let i = 1; i < competingAgents.length; i++) {
        newAgents.push(competingAgents[i]); // they just stay in their old position
      }
    }
  });

  return newAgents;
};

// Fire Spread update
export const updateFire = (grid, fireRate = 0.05) => {
  const newGrid = grid.map(row => row.map(cell => ({ ...cell })));

  for (let y = 0; y < grid.length; y++) {
    for (let x = 0; x < grid[0].length; x++) {
      if (grid[y][x].fireValue > 0) {
        // Increase intensity
        newGrid[y][x].fireValue = Math.min(1.0, newGrid[y][x].fireValue + 0.1);

        // Spread to neighbors randomly
        if (Math.random() < fireRate) {
          const neighbors = [
            { x: x, y: y - 1 }, { x: x, y: y + 1 },
            { x: x - 1, y: y }, { x: x + 1, y: y }
          ];
          for (const n of neighbors) {
            if (n.y >= 0 && n.y < grid.length && n.x >= 0 && n.x < grid[0].length) {
              const cell = newGrid[n.y][n.x];
              // Fire doesn't spread as easily inside walls or exits
              if (cell.type !== CELL_TYPES.WALL && cell.type !== CELL_TYPES.EXIT && cell.fireValue === 0) {
                if (Math.random() < 0.5) { // Probability modifier
                  cell.fireValue = 0.1;
                }
              }
            }
          }
        }
      }
    }
  }
  return newGrid;
};
