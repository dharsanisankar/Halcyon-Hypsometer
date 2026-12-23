/**
 * MovingGateManager
 * Animated harbor lock / tidal boom gates positioned across narrow racing passages.
 * Each gate cycles smoothly through Open -> Closing -> Closed -> Opening with
 * color-coded beacon lights, timing indicator bars, and accurate segment collision.
 */
class MovingGateManager {
  /**
   * @param {OceanEnvironment} ocean
   * @param {RaceTrack} track
   */
  constructor(ocean, track) {
    this.ocean = ocean;
    this.track = track;
    this.time = 0;
    this.cooldown = 0;
    this.splashes = [];
    this.gates = [];

    this._initGates();
  }

  _initGates() {
    // Attach moving gates to the three signature narrow passages on the track
    const specs = [
      { cpIndex: 4, cycle: 6.2, phase: 0.0, widthScale: 1.05 }, // East Narrow Gate
      { cpIndex: 7, cycle: 5.4, phase: 1.9, widthScale: 1.05 }, // Reef Gorge
      { cpIndex: 10, cycle: 4.8, phase: 3.1, widthScale: 1.08 }, // Stack Narrows
    ];

    this.gates = specs
      .map((spec) => {
        const cp = this.track.checkpoints[spec.cpIndex];
        if (!cp) return null;

        const nx = -cp.dirY;
        const ny = cp.dirX;
        const halfSpan = cp.halfWidth * spec.widthScale;

        return {
          cpIndex: spec.cpIndex,
          label: cp.label,
          cx: cp.x,
          cy: cp.y,
          dirX: cp.dirX,
          dirY: cp.dirY,
          nx,
          ny,
          angle: Math.atan2(ny, nx),
          halfSpan,
          leftPost: { x: cp.x - nx * halfSpan, y: cp.y - ny * halfSpan },
          rightPost: { x: cp.x + nx * halfSpan, y: cp.y + ny * halfSpan },
          cycle: spec.cycle,
          phase: spec.phase,
          openAmount: 1, // 0 = closed, 1 = fully open
          state: "open", // 'open' | 'closing' | 'closed' | 'opening'
          phaseProgress: 0,
        };
      })
      .filter(Boolean);
  }

  reset() {
    this.time = 0;
    this.cooldown = 0;
    this.splashes = [];
    this._updateGateStates();
  }

  _smoothstep(t) {
    const c = Math.max(0, Math.min(1, t));
    return c * c * (3 - 2 * c);
  }

  _updateGateStates() {
    for (const g of this.gates) {
      const p = ((this.time + g.phase) % g.cycle) / g.cycle;
      g.phaseProgress = p;

      // Cycle layout:
      // 0.00 - 0.38: Open (green beacons)
      // 0.38 - 0.56: Closing (amber flashing)
      // 0.56 - 0.82: Closed (red beacons)
      // 0.82 - 1.00: Opening (amber flashing)
      if (p < 0.38) {
        g.state = "open";
        g.openAmount = 1;
      } else if (p < 0.56) {
        g.state = "closing";
        g.openAmount = 1 - this._smoothstep((p - 0.38) / 0.18);
      } else if (p < 0.82) {
        g.state = "closed";
        g.openAmount = 0;
      } else {
        g.state = "opening";
        g.openAmount = this._smoothstep((p - 0.82) / 0.18);
      }
    }
  }

  /**
   * Returns current left and right boom arm endpoints in world space.
   */
  _getArmSegments(g) {
    const maxArmLen = g.halfSpan - 10;
    const minArmLen = g.halfSpan * 0.16; // Arms retract partly into piers when open
    const armLen = minArmLen + (maxArmLen - minArmLen) * (1 - g.openAmount);

    const leftStart = g.leftPost;
    const leftEnd = {
      x: g.leftPost.x + g.nx * armLen,
      y: g.leftPost.y + g.ny * armLen,
    };

    const rightStart = g.rightPost;
    const rightEnd = {
      x: g.rightPost.x - g.nx * armLen,
      y: g.rightPost.y - g.ny * armLen,
    };

    return {
      left: { ax: leftStart.x, ay: leftStart.y, bx: leftEnd.x, by: leftEnd.y },
      right: { ax: rightStart.x, ay: rightStart.y, bx: rightEnd.x, by: rightEnd.y },
    };
  }

  /**
   * Updates gate animation cycles and resolves collisions with the player's boat.
   * @param {number} dt
   * @param {PlayerBoat} player
   */
  update(dt, player) {
    this.time += dt;
    if (this.cooldown > 0) this.cooldown = Math.max(0, this.cooldown - dt);

    this._updateGateStates();

    // Check collisions with both boom arms and pier posts of every gate
    const armThickness = 8;
    for (const g of this.gates) {
      const segs = this._getArmSegments(g);
      this._collideSegment(player, segs.left, armThickness);
      this._collideSegment(player, segs.right, armThickness);
      this._collideCircle(player, g.leftPost.x, g.leftPost.y, 13);
      this._collideCircle(player, g.rightPost.x, g.rightPost.y, 13);
    }

    // Update impact splash droplets
    for (let i = this.splashes.length - 1; i >= 0; i--) {
      const s = this.splashes[i];
      s.x += s.vx * dt;
      s.y += s.vy * dt;
      s.vx *= Math.exp(-3.4 * dt);
      s.vy *= Math.exp(-3.4 * dt);
      s.age += dt;
      if (s.age >= s.maxAge) this.splashes.splice(i, 1);
    }
  }

  _collideCircle(player, cx, cy, cr) {
    const dx = player.x - cx;
    const dy = player.y - cy;
    const dist = Math.hypot(dx, dy);
    const minDist = player.radius + cr;
    if (dist < minDist && dist > 0.001) {
      const nx = dx / dist;
      const ny = dy / dist;
      player.x = cx + nx * minDist;
      player.y = cy + ny * minDist;
      const vn = player.vx * nx + player.vy * ny;
      if (vn < 0) {
        player.vx -= nx * vn * 1.45;
        player.vy -= ny * vn * 1.45;
        this._triggerSplash(cx + nx * cr, cy + ny * cr, 5);
      }
    }
  }

  _collideSegment(player, seg, halfThick) {
    const abx = seg.bx - seg.ax;
    const aby = seg.by - seg.ay;
    const abLenSq = abx * abx + aby * aby || 1;
    const t = Math.max(
      0,
      Math.min(1, ((player.x - seg.ax) * abx + (player.y - seg.ay) * aby) / abLenSq)
    );
    const closestX = seg.ax + abx * t;
    const closestY = seg.ay + aby * t;

    const dx = player.x - closestX;
    const dy = player.y - closestY;
    const dist = Math.hypot(dx, dy);
    const minDist = player.radius + halfThick;

    if (dist < minDist && dist > 0.001) {
      const nx = dx / dist;
      const ny = dy / dist;
      player.x = closestX + nx * minDist;
      player.y = closestY + ny * minDist;

      const vn = player.vx * nx + player.vy * ny;
      if (vn < 0) {
        player.vx -= nx * vn * 1.55;
        player.vy -= ny * vn * 1.55;
        this._triggerSplash(closestX, closestY, 7);
      }
    }
  }

  _triggerSplash(x, y, count) {
    if (this.cooldown > 0) return;
    this.cooldown = 0.2;
    this.ocean.addRipple(x, y);
    for (let i = 0; i < count; i++) {
      const a = Math.random() * Math.PI * 2;
      const spd = 28 + Math.random() * 48;
      this.splashes.push({
        x,
        y,
        vx: Math.cos(a) * spd,
        vy: Math.sin(a) * spd,
        r: 2 + Math.random() * 2.2,
        age: 0,
        maxAge: 0.35 + Math.random() * 0.2,
      });
    }
  }

  render(ctx, time) {
    for (const g of this.gates) {
      const segs = this._getArmSegments(g);
      const beaconColor =
        g.state === "open"
          ? "#22c55e"
          : g.state === "closed"
            ? "#ef4444"
            : Math.sin(time * 12) > 0
              ? "#facc15"
              : "#78350f";

      // Submerged guide channel bar so players can read the gate opening clearly
      ctx.save();
      ctx.beginPath();
      ctx.moveTo(g.leftPost.x, g.leftPost.y);
      ctx.lineTo(g.rightPost.x, g.rightPost.y);
      ctx.strokeStyle =
        g.state === "open"
          ? "rgba(34, 197, 94, 0.26)"
          : g.state === "closed"
            ? "rgba(239, 68, 68, 0.28)"
            : "rgba(250, 204, 21, 0.26)";
      ctx.lineWidth = 4;
      ctx.setLineDash([8, 8]);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.restore();

      // Render sliding hazard-striped boom arms
      this._renderBoomArm(ctx, segs.left.ax, segs.left.ay, segs.left.bx, segs.left.by);
      this._renderBoomArm(ctx, segs.right.ax, segs.right.ay, segs.right.bx, segs.right.by);

      // Render anchored timber pier pilings with status beacon & timing ring
      this._renderPierPost(ctx, g.leftPost.x, g.leftPost.y, beaconColor, g, time);
      this._renderPierPost(ctx, g.rightPost.x, g.rightPost.y, beaconColor, g, time);
    }

    // Impact splashes
    ctx.save();
    for (const s of this.splashes) {
      const alpha = Math.max(0, 0.85 * (1 - s.age / s.maxAge));
      ctx.fillStyle = `rgba(244, 252, 255, ${alpha.toFixed(3)})`;
      ctx.beginPath();
      ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  _renderBoomArm(ctx, ax, ay, bx, by) {
    const dx = bx - ax;
    const dy = by - ay;
    const len = Math.hypot(dx, dy);
    if (len < 2) return;
    const angle = Math.atan2(dy, dx);

    ctx.save();
    ctx.translate(ax, ay);
    ctx.rotate(angle);

    // Water shadow
    ctx.fillStyle = "rgba(4, 24, 42, 0.36)";
    ctx.beginPath();
    ctx.roundRect(0, -3.5, len, 11, 3.5);
    ctx.fill();

    // Base timber boom
    ctx.fillStyle = "#5b3b1e";
    ctx.strokeStyle = "#1e293b";
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.roundRect(0, -6.5, len, 13, 3.5);
    ctx.fill();
    ctx.stroke();

    // Diagonal warning stripes (amber & white) clipped cleanly inside arm
    ctx.save();
    ctx.beginPath();
    ctx.roundRect(1, -5.5, len - 2, 11, 3);
    ctx.clip();
    const stripeW = 11;
    for (let sx = -10; sx < len + 12; sx += stripeW * 2) {
      ctx.fillStyle = "#f59e0b";
      ctx.beginPath();
      ctx.moveTo(sx, -7);
      ctx.lineTo(sx + stripeW, -7);
      ctx.lineTo(sx + stripeW - 6, 7);
      ctx.lineTo(sx - 6, 7);
      ctx.closePath();
      ctx.fill();

      ctx.fillStyle = "#f8fafc";
      ctx.beginPath();
      ctx.moveTo(sx + stripeW, -7);
      ctx.lineTo(sx + stripeW * 2, -7);
      ctx.lineTo(sx + stripeW * 2 - 6, 7);
      ctx.lineTo(sx + stripeW - 6, 7);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();

    // Brass tip cap
    ctx.fillStyle = "#fde68a";
    ctx.strokeStyle = "#78350f";
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.arc(len - 2, 0, 3.6, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    ctx.restore();
  }

  _renderPierPost(ctx, x, y, beaconColor, g, time) {
    ctx.save();
    ctx.translate(x, y);

    // Subtle foaming water ring around piling
    const pulse = (Math.sin(time * 2.4 + x * 0.03) + 1) * 0.5;
    ctx.beginPath();
    ctx.arc(0, 0, 15 + pulse * 4, 0, Math.PI * 2);
    ctx.strokeStyle = `rgba(232, 249, 255, ${(0.42 - pulse * 0.22).toFixed(3)})`;
    ctx.lineWidth = 1.6;
    ctx.stroke();

    // Timing progress arc around pier base so players can time their approach
    ctx.beginPath();
    ctx.arc(0, 0, 18, -Math.PI / 2, -Math.PI / 2 + g.phaseProgress * Math.PI * 2);
    ctx.strokeStyle = beaconColor;
    ctx.lineWidth = 2.6;
    ctx.stroke();

    // Drop shadow
    ctx.beginPath();
    ctx.arc(3, 5, 13, 0, Math.PI * 2);
    ctx.fillStyle = "rgba(4, 24, 42, 0.42)";
    ctx.fill();

    // Heavy stone/timber pier base
    ctx.beginPath();
    ctx.arc(0, 0, 13, 0, Math.PI * 2);
    ctx.fillStyle = "#475569";
    ctx.fill();
    ctx.strokeStyle = "#1e293b";
    ctx.lineWidth = 2;
    ctx.stroke();

    // Inner wooden cap
    ctx.beginPath();
    ctx.arc(0, 0, 9.2, 0, Math.PI * 2);
    ctx.fillStyle = "#7c5230";
    ctx.fill();

    // Status beacon light
    ctx.beginPath();
    ctx.arc(0, 0, 4.6, 0, Math.PI * 2);
    ctx.fillStyle = beaconColor;
    ctx.fill();
    ctx.strokeStyle = "#0f172a";
    ctx.lineWidth = 1;
    ctx.stroke();

    // Soft beacon glow halo
    if (beaconColor !== "#78350f") {
      const grad = ctx.createRadialGradient(0, 0, 2, 0, 0, 22);
      grad.addColorStop(
        0,
        beaconColor === "#22c55e"
          ? "rgba(34, 197, 94, 0.42)"
          : beaconColor === "#ef4444"
            ? "rgba(239, 68, 68, 0.42)"
            : "rgba(250, 204, 21, 0.46)"
      );
      grad.addColorStop(1, "rgba(0,0,0,0)");
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(0, 0, 22, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.restore();
  }
}
