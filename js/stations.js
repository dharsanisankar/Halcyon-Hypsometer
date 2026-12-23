/**
 * BarometricStationManager
 * Floating coastal hypsometer / barometric measurement stations along the race route.
 * Sailing into a station's glowing docking zone reveals an interactive brass barometric
 * tube mechanism: hold [E] (or click/hold the tube) to pump the column into the target
 * pressure band and hold it steady to record a reading for a -2.0s race time bonus.
 */
class BarometricStationManager {
  /**
   * @param {OceanEnvironment} ocean
   * @param {RaceTrack} track
   */
  constructor(ocean, track) {
    this.ocean = ocean;
    this.track = track;
    this.scale = ocean.scale;

    this.stations = [];
    this.activeStation = null;
    this.interactHeld = false;
    this.toastText = "";
    this.toastTimer = 0;

    this._initStations();
  }

  _initStations() {
    const s = this.scale;
    const defs = [
      {
        id: "east-cove",
        name: "East Cove Observatory",
        x: 764,
        y: 178,
        targetHpa: 1014,
        minHpa: 990,
        maxHpa: 1030,
        tolerance: 3.2,
      },
      {
        id: "reef-pier",
        name: "Tide-Pool Hypsometer",
        x: 562,
        y: 334,
        targetHpa: 1006,
        minHpa: 990,
        maxHpa: 1030,
        tolerance: 3.0,
      },
      {
        id: "west-cove",
        name: "West Cove Barometer",
        x: 248,
        y: 172,
        targetHpa: 1021,
        minHpa: 990,
        maxHpa: 1030,
        tolerance: 3.0,
      },
    ];

    this.stations = defs.map((d, i) => ({
      ...d,
      x: d.x * s,
      y: d.y * s,
      dockRadius: 72,
      pressure: d.minHpa + 6,
      pressureVel: 0,
      holdProgress: 0, // 0..1 calibrated progress
      calibrated: false,
      inZone: false,
      phase: i * 1.4,
    }));
  }

  reset() {
    for (const st of this.stations) {
      st.pressure = st.minHpa + 6;
      st.pressureVel = 0;
      st.holdProgress = 0;
      st.calibrated = false;
      st.inZone = false;
    }
    this.activeStation = null;
    this.interactHeld = false;
    this.toastText = "";
    this.toastTimer = 0;
  }

  getCalibratedCount() {
    return this.stations.reduce((sum, st) => sum + (st.calibrated ? 1 : 0), 0);
  }

  setInteractHeld(held) {
    this.interactHeld = held;
  }

  /**
   * Returns true if the player clicked inside the interactive barometric tube widget.
   */
  isPointInWidget(sx, sy, viewWidth, viewHeight) {
    if (!this.activeStation || this.activeStation.calibrated) return false;
    const panelW = 158;
    const panelH = 264;
    const px = viewWidth - panelW - 18;
    const py = Math.round((viewHeight - panelH) / 2);
    return sx >= px && sx <= px + panelW && sy >= py && sy <= py + panelH;
  }

  /**
   * @param {number} dt
   * @param {PlayerBoat} player
   */
  update(dt, player) {
    if (this.toastTimer > 0) {
      this.toastTimer = Math.max(0, this.toastTimer - dt);
    }

    let nearest = null;
    let nearestDist = Infinity;

    for (const st of this.stations) {
      const dist = Math.hypot(player.x - st.x, player.y - st.y);
      st.inZone = dist <= st.dockRadius;

      if (st.inZone && !st.calibrated && dist < nearestDist) {
        nearest = st;
        nearestDist = dist;
      }

      // Gently decay uncalibrated stations when boat leaves
      if (!st.inZone && !st.calibrated) {
        st.pressureVel *= Math.exp(-3 * dt);
        st.pressure += (st.minHpa + 6 - st.pressure) * Math.min(1, dt * 1.5);
        st.holdProgress = Math.max(0, st.holdProgress - dt * 0.6);
      }
    }

    this.activeStation = nearest;

    if (nearest && !nearest.calibrated) {
      const t = this.ocean.time;
      // Subtle ambient atmospheric breathing wobble inside the glass tube
      const ambientWave = Math.sin(t * 2.8 + nearest.phase) * 2.2;

      // Hold E (or mouse button on panel) to pump pressure UP; release to let it settle DOWN
      const force = this.interactHeld ? 42 : -22;
      nearest.pressureVel += force * dt;
      nearest.pressureVel *= Math.exp(-3.6 * dt);
      nearest.pressure += (nearest.pressureVel + ambientWave * 0.35) * dt;
      nearest.pressure = Math.max(
        nearest.minHpa,
        Math.min(nearest.maxHpa, nearest.pressure)
      );

      // Bounce slightly at ends of tube
      if (nearest.pressure <= nearest.minHpa || nearest.pressure >= nearest.maxHpa) {
        nearest.pressureVel *= -0.25;
      }

      const inTarget = Math.abs(nearest.pressure - nearest.targetHpa) <= nearest.tolerance;
      if (inTarget) {
        nearest.holdProgress = Math.min(1, nearest.holdProgress + dt / 1.15);
        if (nearest.holdProgress >= 1) {
          nearest.calibrated = true;
          this.ocean.addRipple(nearest.x, nearest.y);
          // Award -2.0s race time bonus!
          this.track.raceTime = Math.max(0, this.track.raceTime - 2.0);
          this.track.currentLapTime = Math.max(0, this.track.currentLapTime - 2.0);
          this.toastText = `${nearest.name}: ${nearest.targetHpa} hPa recorded! (-2.0s)`;
          this.toastTimer = 2.6;
          this.activeStation = null;
        }
      } else {
        nearest.holdProgress = Math.max(0, nearest.holdProgress - dt * 0.45);
      }
    }
  }

  /**
   * Renders the floating measurement stations in world space.
   */
  renderWorld(ctx, time) {
    for (const st of this.stations) {
      const wave = this.ocean.getWaveSample(st.x, st.y);
      const bobY = wave.height * 2.2;

      ctx.save();
      ctx.translate(st.x, st.y + bobY);

      // Docking zone water ring
      const ringPulse = 0.3 + Math.sin(time * 3.0 + st.phase) * 0.14;
      ctx.beginPath();
      ctx.arc(0, 0, st.dockRadius, 0, Math.PI * 2);
      ctx.strokeStyle = st.calibrated
        ? "rgba(52, 211, 153, 0.38)"
        : st.inZone
          ? "rgba(250, 204, 21, 0.78)"
          : `rgba(56, 189, 248, ${ringPulse.toFixed(3)})`;
      ctx.lineWidth = st.inZone ? 3 : 2;
      ctx.setLineDash([8, 8]);
      ctx.lineDashOffset = -time * 18;
      ctx.stroke();
      ctx.setLineDash([]);

      // Calibration progress arc directly around the station platform
      if (st.holdProgress > 0 && !st.calibrated) {
        ctx.beginPath();
        ctx.arc(0, 0, 32, -Math.PI / 2, -Math.PI / 2 + st.holdProgress * Math.PI * 2);
        ctx.strokeStyle = "#34d399";
        ctx.lineWidth = 4;
        ctx.stroke();
      }

      // Platform water shadow
      ctx.fillStyle = "rgba(4, 24, 42, 0.36)";
      ctx.beginPath();
      ctx.roundRect(-20, -14, 44, 34, 6);
      ctx.fill();

      // Corner float barrels
      for (const [bx, by] of [
        [-20, -14],
        [20, -14],
        [-20, 14],
        [20, 14],
      ]) {
        ctx.beginPath();
        ctx.arc(bx, by, 5.5, 0, Math.PI * 2);
        ctx.fillStyle = st.calibrated ? "#10b981" : "#f97316";
        ctx.fill();
        ctx.strokeStyle = "#1e293b";
        ctx.lineWidth = 1.2;
        ctx.stroke();
      }

      // Timber deck platform
      ctx.fillStyle = "#8c5c34";
      ctx.strokeStyle = "#3f2612";
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.roundRect(-20, -14, 40, 28, 4);
      ctx.fill();
      ctx.stroke();

      // Brass deck trim & plank lines
      ctx.strokeStyle = "rgba(56, 30, 12, 0.45)";
      ctx.lineWidth = 0.9;
      for (let py = -8; py <= 8; py += 5) {
        ctx.beginPath();
        ctx.moveTo(-18, py);
        ctx.lineTo(18, py);
        ctx.stroke();
      }

      // Central brass barometer dome & glass column silhouette
      ctx.beginPath();
      ctx.arc(0, 0, 10, 0, Math.PI * 2);
      ctx.fillStyle = "#d4a84f";
      ctx.fill();
      ctx.strokeStyle = "#5c4212";
      ctx.lineWidth = 1.5;
      ctx.stroke();

      ctx.beginPath();
      ctx.arc(0, 0, 5.5, 0, Math.PI * 2);
      ctx.fillStyle = st.calibrated ? "#34d399" : st.inZone ? "#fde047" : "#38bdf8";
      ctx.fill();

      // Small floating prompt above uncalibrated station when nearby
      if (!st.calibrated && st.inZone) {
        ctx.font = "700 11px system-ui, -apple-system, sans-serif";
        ctx.textAlign = "center";
        ctx.fillStyle = "#fef08a";
        ctx.fillText("HOLD [E]", 0, -24);
      } else if (st.calibrated) {
        ctx.font = "700 11px system-ui, -apple-system, sans-serif";
        ctx.textAlign = "center";
        ctx.fillStyle = "#6ee7b7";
        ctx.fillText("✓", 0, -24);
      }

      ctx.restore();
    }
  }

  /**
   * Renders the interactive brass barometric tube UI panel (screen space)
   * when docked at an uncalibrated measurement station, plus calibration toast.
   */
  renderHUD(ctx, viewWidth, viewHeight) {
    // Toast banner after recording a measurement
    if (this.toastTimer > 0 && this.toastText) {
      ctx.save();
      ctx.globalAlpha = Math.min(1, this.toastTimer);
      ctx.font = "600 13px system-ui, -apple-system, sans-serif";
      const tw = ctx.measureText(this.toastText).width + 32;
      const tx = (viewWidth - tw) / 2;
      ctx.fillStyle = "rgba(6, 78, 59, 0.88)";
      this._roundRect(ctx, tx, 56, tw, 32, 999);
      ctx.fill();
      ctx.strokeStyle = "rgba(110, 231, 183, 0.5)";
      ctx.lineWidth = 1.2;
      ctx.stroke();
      ctx.fillStyle = "#ecfdf5";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(this.toastText, viewWidth / 2, 72);
      ctx.restore();
    }

    const st = this.activeStation;
    if (!st || st.calibrated) return;

    const panelW = 158;
    const panelH = 264;
    const px = viewWidth - panelW - 18;
    const py = Math.round((viewHeight - panelH) / 2);

    ctx.save();
    // Frosted brass-trimmed instrument card
    ctx.fillStyle = "rgba(7, 26, 40, 0.86)";
    this._roundRect(ctx, px, py, panelW, panelH, 14);
    ctx.fill();
    ctx.strokeStyle = "rgba(212, 168, 79, 0.78)";
    ctx.lineWidth = 2;
    ctx.stroke();

    // Header
    ctx.fillStyle = "#fde68a";
    ctx.font = "700 11px system-ui, -apple-system, sans-serif";
    ctx.textAlign = "center";
    ctx.fillText("BAROMETER", px + panelW / 2, py + 20);
    ctx.fillStyle = "#cbd5e1";
    ctx.font = "500 10px system-ui, -apple-system, sans-serif";
    ctx.fillText(st.name, px + panelW / 2, py + 34);

    // Glass tube geometry
    const tubeX = px + panelW / 2 - 14;
    const tubeY = py + 50;
    const tubeW = 28;
    const tubeH = 148;
    const range = st.maxHpa - st.minHpa;

    // Target calibration band inside glass tube
    const targetTopNorm = 1 - (st.targetHpa + st.tolerance - st.minHpa) / range;
    const targetBotNorm = 1 - (st.targetHpa - st.tolerance - st.minHpa) / range;
    const bandY = tubeY + targetTopNorm * tubeH;
    const bandH = (targetBotNorm - targetTopNorm) * tubeH;

    // Glass background
    ctx.fillStyle = "rgba(15, 23, 42, 0.9)";
    this._roundRect(ctx, tubeX, tubeY, tubeW, tubeH, 14);
    ctx.fill();

    // Target emerald zone glow
    ctx.fillStyle = "rgba(52, 211, 153, 0.28)";
    ctx.fillRect(tubeX + 2, bandY, tubeW - 4, bandH);
    ctx.strokeStyle = "#34d399";
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(tubeX - 6, bandY + bandH / 2);
    ctx.lineTo(tubeX + tubeW + 6, bandY + bandH / 2);
    ctx.stroke();

    // Live mercury/fluid column
    const fillNorm = (st.pressure - st.minHpa) / range;
    const fluidH = Math.max(8, fillNorm * (tubeH - 6));
    const fluidY = tubeY + tubeH - fluidH - 3;
    const inTarget = Math.abs(st.pressure - st.targetHpa) <= st.tolerance;

    const fg = ctx.createLinearGradient(0, fluidY, 0, tubeY + tubeH);
    if (inTarget) {
      fg.addColorStop(0, "#6ee7b7");
      fg.addColorStop(1, "#059669");
    } else {
      fg.addColorStop(0, "#7dd3fc");
      fg.addColorStop(1, "#0284c7");
    }
    ctx.fillStyle = fg;
    this._roundRect(ctx, tubeX + 4, fluidY, tubeW - 8, fluidH, 10);
    ctx.fill();

    // Glass rim highlight
    ctx.strokeStyle = "rgba(226, 232, 240, 0.55)";
    ctx.lineWidth = 1.6;
    this._roundRect(ctx, tubeX, tubeY, tubeW, tubeH, 14);
    ctx.stroke();

    // Scale tick marks
    ctx.strokeStyle = "rgba(148, 163, 184, 0.55)";
    ctx.lineWidth = 1;
    for (let i = 0; i <= 8; i++) {
      const ty = tubeY + (i / 8) * tubeH;
      const tickLen = i % 2 === 0 ? 7 : 4;
      ctx.beginPath();
      ctx.moveTo(tubeX + tubeW + 3, ty);
      ctx.lineTo(tubeX + tubeW + 3 + tickLen, ty);
      ctx.stroke();
    }

    // Current vs target readout
    ctx.fillStyle = inTarget ? "#6ee7b7" : "#f0f9ff";
    ctx.font = "700 13px ui-monospace, SFMono-Regular, Menlo, monospace";
    ctx.fillText(`${Math.round(st.pressure)} / ${st.targetHpa} hPa`, px + panelW / 2, py + 216);

    // Calibration progress bar
    const barX = px + 22;
    const barY = py + 228;
    const barW = panelW - 44;
    ctx.fillStyle = "rgba(15, 23, 42, 0.85)";
    this._roundRect(ctx, barX, barY, barW, 8, 4);
    ctx.fill();
    if (st.holdProgress > 0) {
      ctx.fillStyle = "#34d399";
      this._roundRect(ctx, barX, barY, barW * st.holdProgress, 8, 4);
      ctx.fill();
    }

    // Control prompt
    ctx.fillStyle = this.interactHeld ? "#fde047" : "#94a3b8";
    ctx.font = "600 10px system-ui, -apple-system, sans-serif";
    ctx.fillText(this.interactHeld ? "PUMPING PRESSURE..." : "Hold [E] or Click to Pump", px + panelW / 2, py + 250);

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
