/**
 * RaceTrack
 * Complete closed-loop coastal ocean racing circuit with smooth Catmull-Rom
 * curved paths, narrow rocky passages, bobbing gate buoys, active checkpoint
 * highlighting, guide arrow, lap tracking, and lap timing.
 */
class RaceTrack {
  /**
   * @param {OceanEnvironment} ocean
   * @param {object} config
   */
  constructor(ocean, config) {
    this.ocean = ocean;
    this.config = config;
    this.totalLaps = config.TOTAL_LAPS ?? 3;

    // Local ocean waypoints (960×560 space, automatically scaled by ocean.scale to 1920×1120)
    // Carefully routed around all exposed rocks, through both sheltered coves & narrow passages.
    this.localWaypoints = [
      { x: 355, y: 446, width: 64, label: "Start / Finish", narrow: false },
      { x: 486, y: 488, width: 66, label: "Sea Stack Bend", narrow: false },
      { x: 668, y: 472, width: 68, label: "Deepwater Sweep", narrow: false },
      { x: 842, y: 416, width: 62, label: "East Channel", narrow: false },
      { x: 758, y: 312, width: 46, label: "East Narrow Gate", narrow: true },
      { x: 736, y: 222, width: 52, label: "East Cove Hairpin", narrow: false },
      { x: 684, y: 320, width: 48, label: "Promontory Exit", narrow: true },
      { x: 520, y: 368, width: 44, label: "Reef Gorge", narrow: true },
      { x: 344, y: 288, width: 48, label: "West Cove Entry", narrow: true },
      { x: 284, y: 208, width: 52, label: "West Cove Hairpin", narrow: false },
      { x: 218, y: 344, width: 46, label: "Stack Narrows", narrow: true },
    ];

    this.scale = ocean.scale;
    this.checkpoints = [];
    this.splinePoints = [];
    this.chevrons = [];

    this._buildTrackGeometry();
    this.reset();
  }

  _buildTrackGeometry() {
    const s = this.scale;
    const pts = this.localWaypoints.map((p) => ({
      x: p.x * s,
      y: p.y * s,
      width: p.width * s,
      label: p.label,
      narrow: p.narrow,
    }));

    // Build smooth closed Catmull-Rom spline samples
    const samplesPerSeg = 18;
    const n = pts.length;
    this.splinePoints = [];
    for (let i = 0; i < n; i++) {
      const p0 = pts[(i - 1 + n) % n];
      const p1 = pts[i];
      const p2 = pts[(i + 1) % n];
      const p3 = pts[(i + 2) % n];
      for (let j = 0; j < samplesPerSeg; j++) {
        const t = j / samplesPerSeg;
        this.splinePoints.push(this._catmullRom(p0, p1, p2, p3, t));
      }
    }

    // Build checkpoint gates with perpendicular buoy pairs oriented along course tangent
    this.checkpoints = pts.map((p, i) => {
      const prev = pts[(i - 1 + n) % n];
      const next = pts[(i + 1) % n];
      const tx = next.x - prev.x;
      const ty = next.y - prev.y;
      const len = Math.hypot(tx, ty) || 1;
      const dirX = tx / len;
      const dirY = ty / len;
      const nx = -dirY;
      const ny = dirX;
      const halfW = p.width * 0.52;

      return {
        index: i,
        x: p.x,
        y: p.y,
        dirX,
        dirY,
        angle: Math.atan2(dirY, dirX),
        halfWidth: halfW,
        leftBuoy: { x: p.x - nx * halfW, y: p.y - ny * halfW },
        rightBuoy: { x: p.x + nx * halfW, y: p.y + ny * halfW },
        label: p.label,
        narrow: p.narrow,
        isStart: i === 0,
      };
    });

    // Subtle directional chevron arrows spaced along the racing line
    this.chevrons = [];
    const step = 11;
    for (let i = 0; i < this.splinePoints.length; i += step) {
      const a = this.splinePoints[i];
      const b = this.splinePoints[(i + 1) % this.splinePoints.length];
      this.chevrons.push({
        x: a.x,
        y: a.y,
        angle: Math.atan2(b.y - a.y, b.x - a.x),
      });
    }
  }

  _catmullRom(p0, p1, p2, p3, t) {
    const t2 = t * t;
    const t3 = t2 * t;
    return {
      x:
        0.5 *
        (2 * p1.x +
          (-p0.x + p2.x) * t +
          (2 * p0.x - 5 * p1.x + 4 * p2.x - p3.x) * t2 +
          (-p0.x + 3 * p1.x - 3 * p2.x + p3.x) * t3),
      y:
        0.5 *
        (2 * p1.y +
          (-p0.y + p2.y) * t +
          (2 * p0.y - 5 * p1.y + 4 * p2.y - p3.y) * t2 +
          (-p0.y + 3 * p1.y - 3 * p2.y + p3.y) * t3),
    };
  }

  getSpawnPoint() {
    const start = this.checkpoints[0];
    return {
      x: start.x - start.dirX * 42,
      y: start.y - start.dirY * 42,
      angle: start.angle,
    };
  }

  reset() {
    // First checkpoint to pass after launch is CP 1 (since boat starts right behind Start/Finish)
    this.nextCheckpoint = 1;
    this.lap = 1;
    this.raceTime = 0;
    this.currentLapTime = 0;
    this.bestLapTime = null;
    this.started = false;
    this.finished = false;
    this.bannerText = "";
    this.bannerTimer = 0;
    this.flashTimer = 0;
  }

  /**
   * Updates race timers and checks if the player's boat passes through the active gate.
   * @param {number} dt
   * @param {PlayerBoat} player
   */
  update(dt, player) {
    if (this.bannerTimer > 0) {
      this.bannerTimer = Math.max(0, this.bannerTimer - dt);
    }
    if (this.flashTimer > 0) {
      this.flashTimer = Math.max(0, this.flashTimer - dt);
    }

    if (this.finished) return;

    // Begin race timer as soon as player accelerates
    if (!this.started && Math.abs(player.throttleInput) > 0.05) {
      this.started = true;
    }

    if (this.started) {
      this.raceTime += dt;
      this.currentLapTime += dt;
    }

    const cp = this.checkpoints[this.nextCheckpoint];
    const dist = Math.hypot(player.x - cp.x, player.y - cp.y);

    // Generous trigger radius slightly larger than gate half-width so narrow gates feel fair
    if (dist <= cp.halfWidth + player.radius * 0.65) {
      this.flashTimer = 0.45;
      this.ocean.addRipple(cp.x, cp.y);

      if (this.nextCheckpoint === 0) {
        // Completed a lap!
        if (this.bestLapTime === null || this.currentLapTime < this.bestLapTime) {
          this.bestLapTime = this.currentLapTime;
        }
        if (this.lap >= this.totalLaps) {
          this.finished = true;
          this.bannerText = `Finish! ${this.formatTime(this.raceTime)}`;
          this.bannerTimer = 999;
        } else {
          this.lap += 1;
          this.currentLapTime = 0;
          this.bannerText = `Lap ${this.lap} / ${this.totalLaps}`;
          this.bannerTimer = 2.0;
        }
      } else if (cp.narrow) {
        this.bannerText = cp.label;
        this.bannerTimer = 1.4;
      }

      if (!this.finished) {
        this.nextCheckpoint = (this.nextCheckpoint + 1) % this.checkpoints.length;
      }
    }
  }

  formatTime(sec) {
    const mins = Math.floor(sec / 60);
    const rem = sec % 60;
    const whole = Math.floor(rem);
    const tenths = Math.floor((rem - whole) * 10);
    return `${mins}:${String(whole).padStart(2, "0")}.${tenths}`;
  }

  /**
   * Renders the racing lane, directional chevrons, checkered start line, and bobbing buoys
   * in world space.
   */
  render(ctx, time, player) {
    // 1. Subtle curved racing lane guide path
    this._renderRacingLine(ctx, time);

    // 2. Checkered Start / Finish line & checkpoint gates
    for (const cp of this.checkpoints) {
      const isNext = !this.finished && cp.index === this.nextCheckpoint;
      const isPassed =
        !isNext &&
        (cp.index !== 0 && cp.index < this.nextCheckpoint);
      this._renderGate(ctx, cp, time, isNext, isPassed);
    }

    // 3. Compact directional guide arrow hovering gently around the boat pointing to next gate
    if (!this.finished && player) {
      this._renderGuideArrow(ctx, player, time);
    }
  }

  _renderRacingLine(ctx, time) {
    const pts = this.splinePoints;
    if (pts.length < 3) return;

    ctx.save();
    ctx.beginPath();
    ctx.moveTo(pts[0].x, pts[0].y);
    for (let i = 1; i < pts.length; i++) {
      ctx.lineTo(pts[i].x, pts[i].y);
    }
    ctx.closePath();

    // Soft wide translucent water corridor tint
    ctx.strokeStyle = "rgba(186, 245, 255, 0.11)";
    ctx.lineWidth = 42;
    ctx.lineJoin = "round";
    ctx.stroke();

    // Animated dashed centerline
    ctx.strokeStyle = "rgba(240, 252, 255, 0.34)";
    ctx.lineWidth = 3;
    ctx.setLineDash([16, 18]);
    ctx.lineDashOffset = -time * 24;
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.restore();

    // Subtle directional chevrons along curves & narrow passages
    ctx.save();
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    for (let i = 0; i < this.chevrons.length; i++) {
      const c = this.chevrons[i];
      const pulse = 0.22 + 0.18 * Math.max(0, Math.sin(time * 2.8 - i * 0.65));
      ctx.save();
      ctx.translate(c.x, c.y);
      ctx.rotate(c.angle);
      ctx.beginPath();
      ctx.moveTo(-6, -8);
      ctx.lineTo(5, 0);
      ctx.lineTo(-6, 8);
      ctx.strokeStyle = `rgba(255, 247, 200, ${pulse.toFixed(3)})`;
      ctx.lineWidth = 2.4;
      ctx.stroke();
      ctx.restore();
    }
    ctx.restore();
  }

  _renderGate(ctx, cp, time, isNext, isPassed) {
    const l = cp.leftBuoy;
    const r = cp.rightBuoy;

    // Gate water line
    ctx.save();
    if (cp.isStart) {
      // Checkered floating start/finish banner line
      const segments = 10;
      const dx = (r.x - l.x) / segments;
      const dy = (r.y - l.y) / segments;
      for (let i = 0; i < segments; i++) {
        ctx.beginPath();
        ctx.moveTo(l.x + dx * i, l.y + dy * i);
        ctx.lineTo(l.x + dx * (i + 1), l.y + dy * (i + 1));
        ctx.strokeStyle = i % 2 === 0 ? "rgba(255, 255, 255, 0.82)" : "rgba(15, 23, 42, 0.72)";
        ctx.lineWidth = 7;
        ctx.stroke();
      }
    } else if (isNext) {
      const pulse = 0.55 + Math.sin(time * 5.2) * 0.28;
      ctx.beginPath();
      ctx.moveTo(l.x, l.y);
      ctx.lineTo(r.x, r.y);
      ctx.strokeStyle = `rgba(253, 224, 71, ${pulse.toFixed(3)})`;
      ctx.lineWidth = 5;
      ctx.setLineDash([10, 8]);
      ctx.lineDashOffset = -time * 32;
      ctx.stroke();
      ctx.setLineDash([]);
    } else if (isPassed) {
      ctx.beginPath();
      ctx.moveTo(l.x, l.y);
      ctx.lineTo(r.x, r.y);
      ctx.strokeStyle = "rgba(52, 211, 153, 0.28)";
      ctx.lineWidth = 2.5;
      ctx.stroke();
    } else {
      ctx.beginPath();
      ctx.moveTo(l.x, l.y);
      ctx.lineTo(r.x, r.y);
      ctx.strokeStyle = cp.narrow
        ? "rgba(251, 146, 60, 0.34)"
        : "rgba(224, 242, 254, 0.24)";
      ctx.lineWidth = 2;
      ctx.setLineDash([6, 8]);
      ctx.stroke();
      ctx.setLineDash([]);
    }
    ctx.restore();

    // Render bobbing gate buoys
    this._renderBuoy(ctx, l.x, l.y, time, cp, isNext, isPassed);
    this._renderBuoy(ctx, r.x, r.y, time + 0.9, cp, isNext, isPassed);
  }

  _renderBuoy(ctx, x, y, time, cp, isNext, isPassed) {
    const wave = this.ocean.getWaveSample(x, y);
    const bobY = wave.height * 2.8;
    const radius = cp.isStart ? 10.5 : isNext ? 9.5 : 8;

    ctx.save();
    ctx.translate(x, y + bobY);

    // Expanding buoy ripple ring
    const ringPhase = (time * 0.65 + x * 0.01) % 1;
    ctx.beginPath();
    ctx.arc(0, 0, radius + ringPhase * 15, 0, Math.PI * 2);
    ctx.strokeStyle = isNext
      ? `rgba(253, 224, 71, ${((1 - ringPhase) * 0.6).toFixed(3)})`
      : `rgba(232, 249, 255, ${((1 - ringPhase) * 0.35).toFixed(3)})`;
    ctx.lineWidth = 1.6;
    ctx.stroke();

    // Water shadow
    ctx.beginPath();
    ctx.arc(2, 4, radius, 0, Math.PI * 2);
    ctx.fillStyle = "rgba(4, 24, 42, 0.34)";
    ctx.fill();

    // Buoy body
    let bodyColor = cp.narrow ? "#f97316" : "#ef4444";
    if (cp.isStart) bodyColor = "#0ea5e9";
    else if (isNext) bodyColor = "#facc15";
    else if (isPassed) bodyColor = "#10b981";

    ctx.beginPath();
    ctx.arc(0, 0, radius, 0, Math.PI * 2);
    ctx.fillStyle = bodyColor;
    ctx.fill();
    ctx.strokeStyle = "#1e293b";
    ctx.lineWidth = 1.4;
    ctx.stroke();

    // Crisp white collar band
    ctx.beginPath();
    ctx.arc(0, 0, radius * 0.56, 0, Math.PI * 2);
    ctx.strokeStyle = "#f8fafc";
    ctx.lineWidth = 2.2;
    ctx.stroke();

    // Top beacon cap
    ctx.beginPath();
    ctx.arc(0, 0, radius * 0.24, 0, Math.PI * 2);
    ctx.fillStyle = isNext ? "#fef08a" : "#ffffff";
    ctx.fill();

    // Soft glow pulse on active target buoys
    if (isNext) {
      const g = ctx.createRadialGradient(0, 0, 2, 0, 0, 22);
      g.addColorStop(0, "rgba(253, 224, 71, 0.45)");
      g.addColorStop(1, "rgba(253, 224, 71, 0)");
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(0, 0, 22, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.restore();
  }

  _renderGuideArrow(ctx, player, time) {
    const cp = this.checkpoints[this.nextCheckpoint];
    const dx = cp.x - player.x;
    const dy = cp.y - player.y;
    const dist = Math.hypot(dx, dy);
    if (dist < 85) return;

    const angle = Math.atan2(dy, dx);
    const orbit = 48 + Math.sin(time * 4) * 3;
    const ax = player.x + Math.cos(angle) * orbit;
    const ay = player.y + Math.sin(angle) * orbit;

    ctx.save();
    ctx.translate(ax, ay);
    ctx.rotate(angle);
    ctx.beginPath();
    ctx.moveTo(9, 0);
    ctx.lineTo(-5, -6);
    ctx.lineTo(-2, 0);
    ctx.lineTo(-5, 6);
    ctx.closePath();
    ctx.fillStyle = "rgba(253, 224, 71, 0.9)";
    ctx.fill();
    ctx.strokeStyle = "rgba(15, 23, 42, 0.7)";
    ctx.lineWidth = 1.2;
    ctx.stroke();
    ctx.restore();
  }

  /**
   * Draws clean screen-space race HUD (lap, checkpoints, timer, banners).
   */
  renderHUD(ctx, viewWidth, stationsDone = 0, stationsTotal = 0, shaftsDone = 0, shaftsTotal = 0) {
    ctx.save();
    ctx.font = "600 13px ui-monospace, SFMono-Regular, Menlo, monospace";
    ctx.textBaseline = "middle";

    const cpPassed =
      this.finished
        ? this.checkpoints.length
        : this.nextCheckpoint === 0
          ? this.checkpoints.length - 1
          : this.nextCheckpoint - 1;

    const bestText = this.bestLapTime !== null ? `  ·  Best ${this.formatTime(this.bestLapTime)}` : "";
    const stText = stationsTotal > 0 ? `  ·  Baro ${stationsDone}/${stationsTotal}` : "";
    const shText = shaftsTotal > 0 ? `  ·  Δh ${shaftsDone}/${shaftsTotal}` : "";
    const hudText = `Lap ${this.lap}/${this.totalLaps}  ·  CP ${cpPassed}/${this.checkpoints.length}${stText}${shText}  ·  ${this.formatTime(this.raceTime)}${bestText}`;
    const w = ctx.measureText(hudText).width + 26;
    const x = (viewWidth - w) / 2;

    ctx.fillStyle = "rgba(5, 28, 44, 0.62)";
    this._roundRect(ctx, x, 14, w, 30, 999);
    ctx.fill();
    ctx.strokeStyle = "rgba(125, 211, 252, 0.35)";
    ctx.lineWidth = 1;
    ctx.stroke();

    ctx.fillStyle = "#f0f9ff";
    ctx.textAlign = "center";
    ctx.fillText(hudText, viewWidth / 2, 29);

    // Optional checkpoint/lap announcement banner
    if (this.bannerTimer > 0 && this.bannerText) {
      const alpha = this.finished ? 1 : Math.min(1, this.bannerTimer);
      ctx.globalAlpha = alpha;
      ctx.font = "700 22px system-ui, -apple-system, sans-serif";
      const bw = ctx.measureText(this.bannerText).width + 44;
      ctx.fillStyle = this.finished ? "rgba(16, 185, 129, 0.88)" : "rgba(5, 28, 44, 0.72)";
      this._roundRect(ctx, (viewWidth - bw) / 2, 58, bw, 40, 12);
      ctx.fill();
      ctx.fillStyle = "#ffffff";
      ctx.fillText(this.bannerText, viewWidth / 2, 78);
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
