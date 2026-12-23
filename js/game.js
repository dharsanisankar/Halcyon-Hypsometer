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

    this.ocean = new OceanEnvironment(this.width, this.height, config);
    this.track = new RaceTrack(this.ocean, config);
    this.gates = new MovingGateManager(this.ocean, this.track);
    this.obstacles = new ObstacleManager(this.ocean);
    this.stations = new BarometricStationManager(this.ocean, this.track);
    this.shafts = new ElevationShaftManager(this.ocean, this.track);
    this._pointerOnShaftWidget = false;
    const spawn = this.track.getSpawnPoint();
    this.player = new PlayerBoat(spawn.x, spawn.y, spawn.angle);
    this.camera = new Camera(
      this.width,
      this.height,
      this.ocean.worldWidth,
      this.ocean.worldHeight,
      { smoothness: 6.5, lookAhead: 0.25, maxLookAhead: 44 }
    );
    this.camera.snapTo(this.player);

    this.keys = new Set();
    this.rafId = null;
    this.lastTimestamp = 0;
    this.elapsedTime = 0;
    this.fps = 0;
    this.frameCount = 0;
    this.fpsTimer = 0;

    this._handleKeyDown = this._handleKeyDown.bind(this);
    this._handleKeyUp = this._handleKeyUp.bind(this);
    this._handleBlur = this._handleBlur.bind(this);
    this._handleResize = this._handleResize.bind(this);
    this._handlePointerDown = this._handlePointerDown.bind(this);
    this._handlePointerUp = this._handlePointerUp.bind(this);
    this._loop = this._loop.bind(this);
  }

  init() {
    this.resize();
    window.addEventListener("keydown", this._handleKeyDown);
    window.addEventListener("keyup", this._handleKeyUp);
    window.addEventListener("blur", this._handleBlur);
    window.addEventListener("resize", this._handleResize);
    this.canvas.addEventListener("pointerdown", this._handlePointerDown);
    window.addEventListener("pointerup", this._handlePointerUp);

    // Start immediately so the living ocean environment animates on load
    this.setState(this.config.STATES.RUNNING);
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
    window.removeEventListener("blur", this._handleBlur);
    window.removeEventListener("resize", this._handleResize);
    this.canvas.removeEventListener("pointerdown", this._handlePointerDown);
    window.removeEventListener("pointerup", this._handlePointerUp);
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

  cycleTideMode() {
    const modes = this.config.TIDE_MODES;
    const idx = modes.indexOf(this.ocean.tideMode);
    const next = modes[(idx + 1) % modes.length];
    this.ocean.setTideMode(next);
    if (typeof this.hooks.onTideChange === "function") {
      this.hooks.onTideChange(next);
    }
    this.render();
  }

  reset() {
    this.elapsedTime = 0;
    this.keys.clear();
    this._pointerOnStationWidget = false;
    this.stations.setInteractHeld(false);
    this._pointerOnShaftWidget = false;
    this.shafts.setInteractHeld(false);
    this.ocean.reset();
    this.track.reset();
    this.gates.reset();
    this.obstacles.reset();
    this.stations.reset();
    this.shafts.reset();
    this.player.reset();
    this.camera.snapTo(this.player);
    this.setState(this.config.STATES.RUNNING);
    this.render();
  }

  isKeyPressed(code) {
    return this.keys.has(code);
  }

  _handleResize() {
    this.resize();
  }

  _handlePointerDown(event) {
    const rect = this.canvas.getBoundingClientRect();
    const sx = ((event.clientX - rect.left) / rect.width) * this.width;
    const sy = ((event.clientY - rect.top) / rect.height) * this.height;
    if (this.stations.isPointInWidget(sx, sy, this.width, this.height)) {
      this._pointerOnStationWidget = true;
      this.stations.setInteractHeld(true);
      return;
    }
    const world = this.camera.screenToWorld(sx, sy);
    this.ocean.addRipple(world.x, world.y);
  }

  _handlePointerUp() {
    this._pointerOnStationWidget = false;
    this.stations.setInteractHeld(false);
    this._pointerOnShaftWidget = false;
    this.shafts.setInteractHeld(false);
  }

  _handleKeyDown(event) {
    if (
      event.code === "ArrowUp" ||
      event.code === "ArrowDown" ||
      event.code === "ArrowLeft" ||
      event.code === "ArrowRight"
    ) {
      event.preventDefault();
    }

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

    if (event.code === "KeyT" && !event.repeat) {
      this.cycleTideMode();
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

  _handleBlur() {
    // Prevent stuck movement keys when switching tabs or windows
    this.keys.clear();
    this._pointerOnStationWidget = false;
    this.stations.setInteractHeld(false);
    this._pointerOnShaftWidget = false;
    this.shafts.setInteractHeld(false);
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
    this.ocean.update(dt);

    const input = {
      forward: this.isKeyPressed("KeyW") || this.isKeyPressed("ArrowUp"),
      backward: this.isKeyPressed("KeyS") || this.isKeyPressed("ArrowDown"),
      left: this.isKeyPressed("KeyA") || this.isKeyPressed("ArrowLeft"),
      right: this.isKeyPressed("KeyD") || this.isKeyPressed("ArrowRight"),
      boost: this.isKeyPressed("ShiftLeft") || this.isKeyPressed("ShiftRight"),
    };
    this.player.update(dt, input, this.ocean);
    this.obstacles.update(dt, this.player);
    this.gates.update(dt, this.player);
    this.stations.setInteractHeld(
      this.stations.interactHeld || this.isKeyPressed("KeyE")
    );
    if (!this.isKeyPressed("KeyE") && !this._pointerOnStationWidget) {
      this.stations.setInteractHeld(false);
    }
    this.stations.update(dt, this.player);
    this.shafts.setInteractHeld(
      this.isKeyPressed("KeyF") || this._pointerOnShaftWidget
    );
    this.shafts.update(dt, this.player);
    this.track.update(dt, this.player);
    this.camera.follow(this.player, dt);
  }

  render() {
    const { ctx, width, height } = this;

    // Clear with deep ocean base color
    ctx.fillStyle = this.config.COLORS.DEEP_OCEAN;
    ctx.fillRect(0, 0, width, height);

    // World-space pass transformed by follow camera
    ctx.save();
    this.camera.apply(ctx);
    this.ocean.render(ctx, (c) => {
      this.track.render(c, this.elapsedTime, this.player);
      this.obstacles.render(c, this.elapsedTime);
      this.gates.render(c, this.elapsedTime);
      this.stations.renderWorld(c, this.elapsedTime);
      this.shafts.renderWorld(c, this.elapsedTime);
      this.player.render(c);
    });
    ctx.restore();

    // Screen-space atmospheric sunlight glow & subtle vignette
    this.ocean.renderScreenAtmosphere(ctx, width, height);

    // Screen-space race HUD (lap, checkpoints, timer & announcements)
    this.track.renderHUD(
      ctx,
      width,
      this.stations.getCalibratedCount(),
      this.stations.stations.length,
      this.shafts.getMeasuredCount(),
      this.shafts.shafts.length
    );

    // Interactive barometric tube & vertical elevation shaft widgets
    this.stations.renderHUD(ctx, width, height);
    this.shafts.renderHUD(ctx, width, height);

    // Subtle frosted corner badges for live telemetry (non-intrusive)
    ctx.save();
    ctx.font = "500 12px ui-monospace, SFMono-Regular, Menlo, monospace";
    ctx.textBaseline = "middle";

    // Bottom-left Tide, Boat Speed & Current indicator pill
    const knots = (Math.abs(this.player.speed) / 14).toFixed(1);
    const curKnots = (this.player.currentSpeed / 14).toFixed(1);
    const dir = this.player.speed < -4 ? "REV" : this.player.speed > 4 ? "FWD" : "IDLE";
    const tideText = `Tide: ${this.ocean.getTideLabel()}  ·  Boat ${knots} kt ${dir}  ·  Current ${curKnots} kt`;
    const tideW = ctx.measureText(tideText).width + 20;
    ctx.fillStyle = "rgba(5, 28, 44, 0.52)";
    this._roundRect(ctx, 14, height - 38, tideW, 24, 999);
    ctx.fill();
    ctx.fillStyle = "#e0f7fa";
    ctx.textAlign = "left";
    ctx.fillText(tideText, 24, height - 26);

    // Bottom-right FPS pill
    const fpsText = `${this.fps || "--"} FPS`;
    const fpsW = ctx.measureText(fpsText).width + 20;
    ctx.fillStyle = "rgba(5, 28, 44, 0.52)";
    this._roundRect(ctx, width - fpsW - 14, height - 38, fpsW, 24, 999);
    ctx.fill();
    ctx.fillStyle = "#e0f7fa";
    ctx.textAlign = "right";
    ctx.fillText(fpsText, width - 24, height - 26);

    // Paused indicator overlay
    if (this.state === this.config.STATES.PAUSED) {
      ctx.fillStyle = "rgba(4, 20, 34, 0.4)";
      ctx.fillRect(0, 0, width, height);

      ctx.textAlign = "center";
      ctx.fillStyle = "#f8fafc";
      ctx.font = "700 28px system-ui, -apple-system, sans-serif";
      ctx.fillText("Paused", width / 2, height / 2 - 8);

      ctx.fillStyle = "#d8eef5";
      ctx.font = "400 14px system-ui, -apple-system, sans-serif";
      ctx.fillText("Press Resume, Enter, or Space to continue", width / 2, height / 2 + 20);
    }

    ctx.restore();
  }

  _roundRect(ctx, x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.lineTo(x + w - r, y);
    ctx.quadraticCurveTo(x + w, y, x + w, y + r);
    ctx.lineTo(x + w, y + h - r);
    ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
    ctx.lineTo(x + r, y + h);
    ctx.quadraticCurveTo(x, y + h, x, y + h - r);
    ctx.lineTo(x, y + r);
    ctx.quadraticCurveTo(x, y, x + r, y);
    ctx.closePath();
  }
}
