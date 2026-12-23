/**
 * ElevationShaftManager
 * Vertical tidal lock shaft sections carved beside the coastal headlands.
 * Players sail inside a flooded shaft chamber and measure the exact elevation
 * difference (Δh in meters) between the Lower and Upper water levels using
 * a live cross-section hypsometer gauge (Hold [F] or click/hold the panel).
 */
class ElevationShaftManager {
  /**
   * @param {OceanEnvironment} ocean
   * @param {RaceTrack} track
   */
  constructor(ocean, track) {
    this.ocean = ocean;
    this.track = track;
    this.scale = ocean.scale;

    this.shafts = [];
    this.activeShaft = null;
    this.interactHeld = false;
    this.toastText = "";
    this.toastTimer = 0;

    this._initShafts();
  }

  _initShafts() {
    const s = this.scale;
    const baseHpa = 1013.2;

    const defs = [
      {
        id: "east-shaft",
        name: "East Cliff Shaft",
        x: 816,
        y: 236,
        lowerMeters: 0.0,
        upperMeters: 4.8,
        tolerance: 0.42,
        baseHpa,
      },
      {
        id: "west-shaft",
        name: "West Grotto Shaft",
        x: 204,
        y: 236,
        lowerMeters: 0.0,
        upperMeters: 7.2,
        tolerance: 0.48,
        baseHpa,
      },
    ];

    this.shafts = defs.map((d, i) => ({
      ...d,
      x: d.x * s,
      y: d.y * s,
      dockRadius: 68,
      currentMeters: 0.4,
      meterVel: 0,
      holdProgress: 0,
      measured: false,
      inZone: false,
      phase: i * 1.9,
      maxScaleMeters: d.upperMeters + 2.0,
    }));
  }

  reset() {
    for (const sh of this.shafts) {
      sh.currentMeters = 0.4;
      sh.meterVel = 0;
      sh.holdProgress = 0;
      sh.measured = false;
      sh.inZone = false;
    }
    this.activeShaft = null;
    this.interactHeld = false;
    this.toastText = "";
    this.toastTimer = 0;
  }

  getMeasuredCount() {
    return this.shafts.reduce((sum, sh) => sum + (sh.measured ? 1 : 0), 0);
  }

  setInteractHeld(held) {
    this.interactHeld = held;
  }

  isPointInWidget(sx, sy, viewHeight) {
    if (!this.activeShaft || this.activeShaft.measured) return false;
    const panelW = 166;
    const panelH = 278;
    const px = 18;
    const py = Math.round((viewHeight - panelH) / 2);
    return sx >= px && sx <= px + panelW && sy >= py && sy <= py + panelH;
  }

  update(dt, player) {
    if (this.toastTimer > 0) {
      this.toastTimer = Math.max(0, this.toastTimer - dt);
    }

    let nearest = null;
    let nearestDist = Infinity;

    for (const sh of this.shafts) {
      const dist = Math.hypot(player.x - sh.x, player.y - sh.y);
      sh.inZone = dist <= sh.dockRadius;

      if (sh.inZone && !sh.measured && dist < nearestDist) {
        nearest = sh;
        nearestDist = dist;
      }

      if (!sh.inZone && !sh.measured) {
        sh.meterVel *= Math.exp(-3 * dt);
        sh.currentMeters += (0.4 - sh.currentMeters) * Math.min(1, dt * 1.4);
        sh.holdProgress = Math.max(0, sh.holdProgress - dt * 0.55);
      }
    }

    this.activeShaft = nearest;

    if (nearest && !nearest.measured) {
      // Hold [F] (or mouse on panel) to flood/raise the shaft level; release to drain gently
      const accel = this.interactHeld ? 9.5 : -5.4;
      nearest.meterVel += accel * dt;
      nearest.meterVel *= Math.exp(-3.1 * dt);
      nearest.currentMeters += nearest.meterVel * dt;

      if (nearest.currentMeters < nearest.lowerMeters) {
        nearest.currentMeters = nearest.lowerMeters;
        nearest.meterVel *= -0.2;
      }
      if (nearest.currentMeters > nearest.maxScaleMeters) {
        nearest.currentMeters = nearest.maxScaleMeters;
        nearest.meterVel *= -0.2;
      }

      const diff = Math.abs(nearest.currentMeters - nearest.upperMeters);
      if (diff <= nearest.tolerance) {
        nearest.holdProgress = Math.min(1, nearest.holdProgress + dt / 1.05);
        if (nearest.holdProgress >= 1) {
          nearest.measured = true;
          this.ocean.addRipple(nearest.x, nearest.y);
          // Award -2.5s race time bonus
          this.track.raceTime = Math.max(0, this.track.raceTime - 2.5);
          this.track.currentLapTime = Math.max(0, this.track.currentLapTime - 2.5);
          this.toastText = `${nearest.name}: Δh = +${nearest.upperMeters.toFixed(1)} m measured! (-2.5s)`;
          this.toastTimer = 2.8;
          this.activeShaft = null;
        }
      } else {
        nearest.holdProgress = Math.max(0, nearest.holdProgress - dt * 0.4);
      }
    }
  }

  /**
   * Renders the stone-walled vertical shaft chambers in world space.
   */
  renderWorld(ctx, time) {
    for (const sh of this.shafts) {
      const levelNorm = sh.currentMeters / sh.maxScaleMeters;
      const pulse = 0.28 + Math.sin(time * 2.8 + sh.phase) * 0.14;

      ctx.save();
      ctx.translate(sh.x, sh.y);

      // Soft mooring zone ring on water
      ctx.beginPath();
      ctx.arc(0, 0, sh.dockRadius, 0, Math.PI * 2);
      ctx.strokeStyle = sh.measured
        ? "rgba(52, 211, 153, 0.36)"
        : sh.inZone
          ? "rgba(250, 204, 21, 0.78)"
          : `rgba(125, 211, 252, ${pulse.toFixed(3)})`;
      ctx.lineWidth = sh.inZone ? 2.8 : 1.8;
      ctx.setLineDash([7, 7]);
      ctx.lineDashOffset = time * 16;
      ctx.stroke();
      ctx.setLineDash([]);

      // Progress ring around chamber when locking in elevation measurement
      if (sh.holdProgress > 0 && !sh.measured) {
        ctx.beginPath();
        ctx.arc(0, 0, 34, -Math.PI / 2, -Math.PI / 2 + sh.holdProgress * Math.PI * 2);
        ctx.strokeStyle = "#34d399";
        ctx.lineWidth = 4;
        ctx.stroke();
      }

      // Stone masonry outer shadow
      ctx.fillStyle = "rgba(4, 24, 42, 0.4)";
      ctx.beginPath();
      ctx.roundRect(-24, -22, 52, 48, 8);
      ctx.fill();

      // Masonry vertical shaft walls
      ctx.fillStyle = "#4b5563";
      ctx.strokeStyle = "#1f2937";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.roundRect(-24, -24, 48, 48, 7);
      ctx.fill();
      ctx.stroke();

      // Inner flooded shaft water rising/falling visually in brightness & depth
      const wg = ctx.createRadialGradient(-4, -4, 3, 0, 0, 20);
      if (sh.measured) {
        wg.addColorStop(0, "#6ee7b7");
        wg.addColorStop(1, "#047857");
      } else {
        wg.addColorStop(0, levelNorm > 0.5 ? "#7dd3fc" : "#22d3ee");
        wg.addColorStop(1, "#0c4a6e");
      }
      ctx.fillStyle = wg;
      ctx.beginPath();
      ctx.roundRect(-16, -16, 32, 32, 4);
      ctx.fill();

      // Expanding concentric level ripple inside shaft
      const rp = (time * 0.65 + sh.phase) % 1;
      ctx.strokeStyle = `rgba(240, 253, 255, ${((1 - rp) * 0.48).toFixed(3)})`;
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.arc(0, 0, 4 + rp * 11, 0, Math.PI * 2);
      ctx.stroke();

      // Corner brass bollards
      for (const [bx, by] of [
        [-20, -20],
        [20, -20],
        [-20, 20],
        [20, 20],
      ]) {
        ctx.fillStyle = "#d4a84f";
        ctx.strokeStyle = "#451a03";
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.arc(bx, by, 3.2, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }

      // World prompt label
      ctx.font = "700 11px system-ui, -apple-system, sans-serif";
      ctx.textAlign = "center";
      if (sh.measured) {
        ctx.fillStyle = "#6ee7b7";
        ctx.fillText(`Δh +${sh.upperMeters.toFixed(1)}m`, 0, -32);
      } else if (sh.inZone) {
        ctx.fillStyle = "#fef08a";
        ctx.fillText("HOLD [F]", 0, -32);
      } else {
        ctx.fillStyle = "#bae6fd";
        ctx.fillText("SHAFT", 0, -32);
      }

      ctx.restore();
    }
  }

  /**
   * Renders the interactive vertical shaft cross-section HUD on the left edge
   * of the canvas when docked inside a shaft, plus completion toast.
   */
  renderHUD(ctx, viewWidth, viewHeight) {
    if (this.toastTimer > 0 && this.toastText) {
      ctx.save();
      ctx.globalAlpha = Math.min(1, this.toastTimer);
      ctx.font = "600 13px system-ui, -apple-system, sans-serif";
      const tw = ctx.measureText(this.toastText).width + 32;
      const tx = (viewWidth - tw) / 2;
      ctx.fillStyle = "rgba(12, 74, 110, 0.9)";
      this._roundRect(ctx, tx, 94, tw, 32, 999);
      ctx.fill();
      ctx.strokeStyle = "rgba(125, 211, 252, 0.55)";
      ctx.lineWidth = 1.2;
      ctx.stroke();
      ctx.fillStyle = "#e0f2fe";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(this.toastText, viewWidth / 2, 110);
      ctx.restore();
    }

    const sh = this.activeShaft;
    if (!sh || sh.measured) return;

    const panelW = 166;
    const panelH = 278;
    const px = 18;
    const py = Math.round((viewHeight - panelH) / 2);

    ctx.save();
    ctx.fillStyle = "rgba(7, 26, 40, 0.88)";
    this._roundRect(ctx, px, py, panelW, panelH, 14);
    ctx.fill();
    ctx.strokeStyle = "rgba(125, 211, 252, 0.72)";
    ctx.lineWidth = 2;
    ctx.stroke();

    // Header
    ctx.textAlign = "center";
    ctx.fillStyle = "#7dd3fc";
    ctx.font = "700 11px system-ui, -apple-system, sans-serif";
    ctx.fillText("ELEVATION SHAFT", px + panelW / 2, py + 20);
    ctx.fillStyle = "#cbd5e1";
    ctx.font = "500 10px system-ui, -apple-system, sans-serif";
    ctx.fillText(sh.name, px + panelW / 2, py + 34);

    // Cross-section shaft chamber
    const chX = px + 44;
    const chY = py + 50;
    const chW = 54;
    const chH = 148;
    const upperNorm = sh.upperMeters / sh.maxScaleMeters;
    const tolNorm = sh.tolerance / sh.maxScaleMeters;
    const curNorm = sh.currentMeters / sh.maxScaleMeters;

    // Stone outer chamber
    ctx.fillStyle = "rgba(15, 23, 42, 0.92)";
    this._roundRect(ctx, chX, chY, chW, chH, 6);
    ctx.fill();

    // Target upper-level green tolerance band
    const targetY = chY + (1 - upperNorm) * chH;
    const bandH = tolNorm * 2 * chH;
    ctx.fillStyle = "rgba(52, 211, 153, 0.25)";
    ctx.fillRect(chX + 2, targetY - bandH / 2, chW - 4, bandH);

    // Live rising water column inside the shaft cross-section
    const waterH = Math.max(4, curNorm * chH);
    const waterY = chY + chH - waterH;
    const inTarget = Math.abs(sh.currentMeters - sh.upperMeters) <= sh.tolerance;
    const wg = ctx.createLinearGradient(0, waterY, 0, chY + chH);
    if (inTarget) {
      wg.addColorStop(0, "#6ee7b7");
      wg.addColorStop(1, "#047857");
    } else {
      wg.addColorStop(0, "#38bdf8");
      wg.addColorStop(1, "#0c4a6e");
    }
    ctx.fillStyle = wg;
    this._roundRect(ctx, chX + 3, waterY, chW - 6, waterH, 4);
    ctx.fill();

    // Upper level reference line
    ctx.strokeStyle = "#34d399";
    ctx.lineWidth = 1.6;
    ctx.setLineDash([4, 3]);
    ctx.beginPath();
    ctx.moveTo(chX - 8, targetY);
    ctx.lineTo(chX + chW + 8, targetY);
    ctx.stroke();
    ctx.setLineDash([]);

    // Chamber frame
    ctx.strokeStyle = "rgba(148, 163, 184, 0.65)";
    ctx.lineWidth = 1.8;
    this._roundRect(ctx, chX, chY, chW, chH, 6);
    ctx.stroke();

    // Meter scale labels beside shaft
    ctx.font = "500 9px ui-monospace, SFMono-Regular, Menlo, monospace";
    ctx.textAlign = "left";
    ctx.fillStyle = "#6ee7b7";
    ctx.fillText(`+${sh.upperMeters.toFixed(1)}m`, chX + chW + 10, targetY + 3);
    ctx.fillStyle = "#94a3b8";
    ctx.fillText("0.0m", chX + chW + 10, chY + chH - 2);

    // Live barometric pressure delta calculation (approx -0.12 hPa per meter)
    const curHpa = sh.baseHpa - sh.currentMeters * 0.12;
    ctx.textAlign = "center";
    ctx.fillStyle = inTarget ? "#6ee7b7" : "#f0f9ff";
    ctx.font = "700 13px ui-monospace, SFMono-Regular, Menlo, monospace";
    ctx.fillText(`Δh: +${sh.currentMeters.toFixed(1)} m`, px + panelW / 2, py + 216);

    ctx.fillStyle = "#94a3b8";
    ctx.font = "500 10px ui-monospace, SFMono-Regular, Menlo, monospace";
    ctx.fillText(`${curHpa.toFixed(1)} hPa  (target +${sh.upperMeters.toFixed(1)}m)`, px + panelW / 2, py + 231);

    // Progress bar
    const barX = px + 22;
    const barY = py + 242;
    const barW = panelW - 44;
    ctx.fillStyle = "rgba(15, 23, 42, 0.85)";
    this._roundRect(ctx, barX, barY, barW, 8, 4);
    ctx.fill();
    if (sh.holdProgress > 0) {
      ctx.fillStyle = "#34d399";
      this._roundRect(ctx, barX, barY, barW * sh.holdProgress, 8, 4);
      ctx.fill();
    }

    ctx.fillStyle = this.interactHeld ? "#fde047" : "#94a3b8";
    ctx.font = "600 10px system-ui, -apple-system, sans-serif";
    ctx.fillText(this.interactHeld ? "RAISING LEVEL..." : "Hold [F] or Click to Raise", px + panelW / 2, py + 263);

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
