class Game {
  constructor(canvas, config, hooks = {}) {
    if (!canvas) {
      throw new Error("Game canvas element not found.");
    }

    const ctx = canvas.getContext("2d");
    if (!ctx) {
      throw new Error("Could not initialize 2D canvas context.");
    }

    this.canvas = canvas;
    this.ctx = ctx;
    this.config = config;
    this.hooks = hooks;

    this.width = config.WIDTH;
    this.height = config.HEIGHT;
    this.state = config.STATES.READY;

    this.keys = new Set();
    this.rafId = null;
    this.lastTimestamp = 0;
    this.elapsedTime = 0;
    this.fps = 0;
    this.frameCount = 0;
    this.fpsTimer = 0;

    this._handleKeyDown = this._handleKeyDown.bind(this);
    this._handleKeyUp = this._handleKeyUp.bind(this);
    this._handleResize = this._handleResize.bind(this);
    this._loop = this._loop.bind(this);
  }

  init() {
    this.resize();
    window.addEventListener("keydown", this._handleKeyDown);
    window.addEventListener("keyup", this._handleKeyUp);
    window.addEventListener("resize", this._handleResize);

    this.setState(this.config.STATES.READY);
    this.lastTimestamp = performance.now();
    this.render();
    this.rafId = requestAnimationFrame(this._loop);
  }

  destroy() {
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }

    window.removeEventListener("keydown", this._handleKeyDown);
    window.removeEventListener("keyup", this._handleKeyUp);
    window.removeEventListener("resize", this._handleResize);
  }

  resize() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.canvas.width = this.width * dpr;
    this.canvas.height = this.height * dpr;
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    this.render();
  }

  setState(nextState) {
    this.state = nextState;
    if (typeof this.hooks.onStateChange === "function") {
      this.hooks.onStateChange(nextState);
    }
  }

  start() {
    if (this.state !== this.config.STATES.RUNNING) {
      this.setState(this.config.STATES.RUNNING);
    }
  }

  pause() {
    if (this.state === this.config.STATES.RUNNING) {
      this.setState(this.config.STATES.PAUSED);
    }
  }

  toggleStartPause() {
    if (this.state === this.config.STATES.RUNNING) {
      this.pause();
    } else {
      this.start();
    }
  }

  reset() {
    this.elapsedTime = 0;
    this.keys.clear();
    this.setState(this.config.STATES.READY);
    this.render();
  }

  isKeyPressed(code) {
    return this.keys.has(code);
  }

  _handleResize() {
    this.resize();
  }

  _handleKeyDown(event) {
    if (event.code === "Space" || event.code === "Enter") {
      event.preventDefault();
      if (!event.repeat) {
        this.toggleStartPause();
      }
      return;
    }

    if (event.code === "KeyR" && !event.repeat) {
      this.reset();
      return;
    }

    if (event.code === "KeyP" || event.code === "Escape") {
      if (!event.repeat && this.state === this.config.STATES.RUNNING) {
        this.pause();
      }
      return;
    }

    this.keys.add(event.code);
  }

  _handleKeyUp(event) {
    this.keys.delete(event.code);
  }

  _loop(timestamp) {
    const rawDt = (timestamp - this.lastTimestamp) / 1000;
    const dt = Math.min(Math.max(rawDt, 0), this.config.MAX_DELTA_TIME);
    this.lastTimestamp = timestamp;

    this._updateFps(rawDt);

    if (this.state === this.config.STATES.RUNNING) {
      this.update(dt);
    }

    this.render();
    this.rafId = requestAnimationFrame(this._loop);
  }

  _updateFps(rawDt) {
    this.frameCount += 1;
    this.fpsTimer += Math.max(rawDt, 0);

    if (this.fpsTimer >= 0.5) {
      this.fps = Math.round(this.frameCount / this.fpsTimer);
      this.frameCount = 0;
      this.fpsTimer = 0;
    }
  }

  update(dt) {
    this.elapsedTime += dt;
    // Add game entity updates, physics, and collision logic here.
  }

  render() {
    const { ctx, width, height, config } = this;
    const { COLORS, STATES } = config;

    // Background
    ctx.fillStyle = COLORS.BACKGROUND;
    ctx.fillRect(0, 0, width, height);

    // Reference grid
    this._drawGrid(ctx, width, height, config.GRID_SIZE, COLORS.GRID);

    // Status accent color
    let accentColor = COLORS.ACCENT;
    let headline = "Canvas Initialized";
    let subtitle = "Press Start, Enter, or Space to begin the loop";

    if (this.state === STATES.RUNNING) {
      accentColor = COLORS.RUNNING;
      headline = "Game Running";
      subtitle = "Update & render your game entities inside Game.update() and Game.render()";
    } else if (this.state === STATES.PAUSED) {
      accentColor = COLORS.PAUSED;
      headline = "Paused";
      subtitle = "Press Resume, Enter, or Space to continue";
    }

    // Center indicator ring
    const centerX = width / 2;
    const centerY = height / 2 - 20;
    const pulse = this.state === STATES.RUNNING ? Math.sin(this.elapsedTime * 4) * 5 : 0;

    ctx.save();
    ctx.beginPath();
    ctx.arc(centerX, centerY, 28 + pulse, 0, Math.PI * 2);
    ctx.strokeStyle = accentColor;
    ctx.lineWidth = 2.5;
    ctx.stroke();

    ctx.beginPath();
    ctx.arc(centerX, centerY, 6, 0, Math.PI * 2);
    ctx.fillStyle = accentColor;
    ctx.fill();
    ctx.restore();

    // Center text
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";

    ctx.fillStyle = COLORS.TEXT;
    ctx.font = "700 24px system-ui, -apple-system, sans-serif";
    ctx.fillText(headline, centerX, centerY + 58);

    ctx.fillStyle = COLORS.MUTED;
    ctx.font = "400 14px system-ui, -apple-system, sans-serif";
    ctx.fillText(subtitle, centerX, centerY + 86);

    // Top HUD debug telemetry
    ctx.textAlign = "left";
    ctx.textBaseline = "top";
    ctx.fillStyle = COLORS.MUTED;
    ctx.font = "500 12px ui-monospace, SFMono-Regular, Menlo, monospace";
    ctx.fillText(`Canvas: ${width}×${height}`, 16, 14);
    ctx.fillText(`Time: ${this.elapsedTime.toFixed(1)}s`, 16, 32);

    ctx.textAlign = "right";
    ctx.fillText(`FPS: ${this.fps || "--"}`, width - 16, 14);
    ctx.fillText(`State: ${this.state.toUpperCase()}`, width - 16, 32);
  }

  _drawGrid(ctx, width, height, size, color) {
    ctx.save();
    ctx.strokeStyle = color;
    ctx.lineWidth = 1;
    ctx.beginPath();

    for (let x = size; x < width; x += size) {
      ctx.moveTo(x + 0.5, 0);
      ctx.lineTo(x + 0.5, height);
    }

    for (let y = size; y < height; y += size) {
      ctx.moveTo(0, y + 0.5);
      ctx.lineTo(width, y + 0.5);
    }

    ctx.stroke();
    ctx.restore();
  }
}
