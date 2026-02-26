import { useEffect, useRef, useCallback } from 'react';
import './Grid.css';

// Types of grid cells
export const CELL_TYPES = {
  EMPTY: 0,
  WALL: 1,
  EXIT: 2,
  ROOM: 3,
  RESTRICTED: 4,
};

// Colors for rendering
const CELL_COLORS = {
  [CELL_TYPES.EMPTY]: '#121620',
  [CELL_TYPES.WALL]: '#2A3143', // Dark futuristic wall color
  [CELL_TYPES.EXIT]: '#3FB950', // Safe green exit
  [CELL_TYPES.ROOM]: '#1D2333', // Slightly lighter than empty for rooms
  [CELL_TYPES.RESTRICTED]: '#451D1D', // Dark red
};

// Generate a U-shaped building layout map representing B-Block First Floor
export const createMap = (cols, rows) => {
  const newGrid = [];
  for (let y = 0; y < rows; y++) {
    const row = [];
    for (let x = 0; x < cols; x++) {
      let type = CELL_TYPES.EMPTY;

      // Determine base shape (U-Shape)
      const isLeftWing = x < 10 && y > 5;
      const isRightWing = x > cols - 11 && y > 5;
      const isTopCorr = y <= 5;

      if (!isLeftWing && !isRightWing && !isTopCorr) {
        // "Outside" space, we treat as restricted or wall
        type = CELL_TYPES.WALL;
      } else {
        // Main structural walls
        if (x === 0 || x === cols - 1 || y === 0 || (y === rows - 1 && (isLeftWing || isRightWing))) {
          type = CELL_TYPES.WALL;
        } else if ((isLeftWing || isRightWing) && x !== 0 && x !== cols - 1) {
          // Rooms vs Corridors inside wings
          if ((x < 5 && isLeftWing) || (x > cols - 6 && isRightWing)) {
            type = CELL_TYPES.ROOM;
            // Room separating walls
            if (y % 6 === 0) type = CELL_TYPES.WALL;
          } else {
            type = CELL_TYPES.EMPTY; // Corridor
          }
        } else if (isTopCorr) {
          // Top corridor rooms
          if (y > 0 && y < 4) {
            type = CELL_TYPES.ROOM;
            if (x % 8 === 0) type = CELL_TYPES.WALL;
          } else {
            type = CELL_TYPES.EMPTY; // Corridor
          }
        }
      }

      // Add stairs (exits)
      if ((x === 6 && y === rows - 1) || (x === cols - 7 && y === rows - 1) || (x === Math.floor(cols / 2) && y === 0)) {
        type = CELL_TYPES.EXIT;
      }

      row.push({ x, y, type, fireValue: 0, hasAgent: false });
    }
    newGrid.push(row);
  }
  return newGrid;
};

export default function Grid({ cols = 40, rows = 30, grid = [], agents = [] }) {
  const canvasRef = useRef(null);

  // Drawing loop
  const draw = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas || grid.length === 0) return;

    const ctx = canvas.getContext('2d');
    const width = canvas.width;
    const height = canvas.height;

    const cellW = width / cols;
    const cellH = height / rows;

    // Clear background
    ctx.fillStyle = CELL_COLORS[CELL_TYPES.WALL]; // Outer area fill
    ctx.fillRect(0, 0, width, height);

    // Draw Grid Cells
    for (let y = 0; y < rows; y++) {
      if (!grid[y]) continue;
      for (let x = 0; x < cols; x++) {
        const cell = grid[y][x];
        if (!cell) continue;

        ctx.fillStyle = CELL_COLORS[cell.type];
        ctx.fillRect(x * cellW, y * cellH, cellW, cellH);

        // Draw Cell Borders (Grid lines)
        ctx.strokeStyle = 'rgba(255,255,255,0.02)';
        ctx.lineWidth = 1;
        ctx.strokeRect(x * cellW, y * cellH, cellW, cellH);

        // Render Fire effect if applicable
        if (cell.fireValue > 0) {
          ctx.fillStyle = `rgba(255, 123, 114, ${Math.min(cell.fireValue, 1)})`;
          ctx.fillRect(x * cellW, y * cellH, cellW, cellH);

          // Glow effect
          ctx.shadowBlur = Math.min(cell.fireValue * 20, 30);
          ctx.shadowColor = 'rgba(255, 123, 114, 0.8)';
          ctx.fillRect(x * cellW + cellW / 4, y * cellH + cellH / 4, cellW / 2, cellH / 2);
          ctx.shadowBlur = 0; // Reset
        }
      }
    }

    // Render Agents
    agents.forEach(agent => {
      if (!agent.alive || agent.safe) return;

      const cx = agent.x * cellW + cellW / 2;
      const cy = agent.y * cellH + cellH / 2;
      const radius = Math.min(cellW, cellH) * 0.35;

      ctx.beginPath();
      ctx.arc(cx, cy, radius, 0, 2 * Math.PI);

      // Agent aesthetics (cyan blue dot)
      ctx.fillStyle = '#58A6FF';
      ctx.fill();

      // Agent glow
      ctx.shadowBlur = 10;
      ctx.shadowColor = '#58A6FF';
      ctx.stroke();
      ctx.shadowBlur = 0;
    });

  }, [grid, cols, rows, agents]);

  useEffect(() => {
    // Handle resizing canvas dynamically to parent container
    const handleResize = () => {
      const canvas = canvasRef.current;
      if (canvas && canvas.parentElement) {
        canvas.width = canvas.parentElement.clientWidth;
        canvas.height = canvas.parentElement.clientHeight;
        draw();
      }
    };

    window.addEventListener('resize', handleResize);
    handleResize(); // Initial sizing

    return () => window.removeEventListener('resize', handleResize);
  }, [draw]);

  useEffect(() => {
    // Re-draw when dependencies change
    draw();
  }, [draw, grid, agents]);

  return (
    <div className="grid-container">
      <canvas ref={canvasRef} className="simulation-canvas"></canvas>
    </div>
  );
}
