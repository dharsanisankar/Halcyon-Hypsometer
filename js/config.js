const GAME_CONFIG = Object.freeze({
  WIDTH: 800,
  HEIGHT: 500,
  GRID_SIZE: 40,
  MAX_DELTA_TIME: 0.05,
  COLORS: Object.freeze({
    BACKGROUND: "#0b1120",
    GRID: "rgba(148, 163, 184, 0.09)",
    TEXT: "#f8fafc",
    MUTED: "#94a3b8",
    ACCENT: "#38bdf8",
    RUNNING: "#22c55e",
    PAUSED: "#f59e0b",
  }),
  STATES: Object.freeze({
    READY: "ready",
    RUNNING: "running",
    PAUSED: "paused",
  }),
});
