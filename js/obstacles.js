/**
 * ObstacleManager
 * Populates the racing circuit with varied coastal hazards and buoyant props:
 * - Course rocks / small sea stacks with pulsing foam surge rings
 * - Drifting driftwood logs that gently bob and get bumped by the boat
 * - Floating harbor crates & barrels with realistic water bounce
 * - Anchored hazard buoys marking tight chicane hazards
 * - Floating kelp patches that gently slow the boat when cutting corners
 */
class ObstacleManager {
  /**
   * @param {OceanEnvironment} ocean
   */
  constructor(ocean) {
    this.ocean = ocean;
    this.scale = ocean.scale;

    this.rocks = [];
    this.floating = [];
    this.hazardBuoys = [];
    this.kelpPatches = [];
    this.splashes = [];
    this.collisionCooldown = 0;

    this._initObstacles();
  }

  _initObstacles() {
    const s = this.scale;

    // 1. Additional course rocks flanking curves, chicanes & narrow passages
    const rockDefs = [
      { x: 422, y: 472, rx: 14, ry: 10, rot: 0.25 }, // Approaching Sea Stack Bend
      { x: 562, y: 454, rx: 15, ry: 11, rot: -0.3 }, // Inner bend after CP1
      { x: 616, y: 498, rx: 16, ry: 11, rot: 0.12 }, // Outer edge of Deepwater Sweep
      { x: 738, y: 468, rx: 15, ry: 10, rot: -0.2 }, // Approach to East Channel
      { x: 806, y: 382, rx: 12, ry: 9, rot: 0.4 },   // Chicane rock before East Narrow Gate
      { x: 726, y: 268, rx: 10, ry: 8, rot: -0.15 }, // Inner apex of East Cove Hairpin
      { x: 598, y: 342, rx: 13, ry: 9, rot: 0.28 },  // Flanking Reef Gorge entry
      { x: 456, y: 344, rx: 11, ry: 8, rot: -0.35 }, // Flanking Reef Gorge exit
      { x: 274, y: 260, rx: 10, ry: 8, rot: 0.2 },   // Inner apex of West Cove Hairpin
      { x: 260, y: 332, rx: 12, ry: 9, rot: -0.18 }, // Guiding Stack Narrows exit
    ];

    this.rocks = rockDefs.map((r, i) => ({
      x: r.x * s,
      y: r.y * s,
      rx: r.rx * s * 0.85,
      ry: r.ry * s * 0.85,
      rot: r.rot,
      points: this._makeBlob(r.x * s, r.y * s, r.rx * s * 0.85, r.ry * s * 0.85, r.rot, 9, i * 17 + 7),
      topPoints: this._makeBlob(
        r.x * s - r.rx * 0.15 * s,
        r.y * s - r.ry * 0.15 * s,
        r.rx * s * 0.5,
        r.ry * s * 0.45,
        r.rot,
        8,
        i * 31 + 3
      ),
    }));

    // 2. Anchored warning hazard buoys inside curves & channel edges
    const buoyDefs = [
      { x: 518, y: 498 },
      { x: 696, y: 438 },
      { x: 868, y: 386 },
      { x: 660, y: 364 },
      { x: 378, y: 332 },
      { x: 184, y: 366 },
    ];
    this.hazardBuoys = buoyDefs.map((b, i) => ({
      x: b.x * s,
      y: b.y * s,
      r: 13,
      phase: i * 1.15,
    }));

    // 3. Floating kelp patches (soft drag zone: cuts corner risk vs reward)
    const kelpDefs = [
      { x: 446, y: 442, rx: 32, ry: 20, rot: -0.2 },
      { x: 626, y: 446, rx: 34, ry: 22, rot: 0.15 },
      { x: 786, y: 442, rx: 30, ry: 18, rot: -0.1 },
      { x: 758, y: 262, rx: 24, ry: 16, rot: 0.35 },
      { x: 552, y: 388, rx: 28, ry: 17, rot: 0.08 },
      { x: 312, y: 246, rx: 26, ry: 17, rot: -0.22 },
      { x: 244, y: 416, rx: 30, ry: 19, rot: 0.18 },
    ];
    this.kelpPatches = kelpDefs.map((k, i) => ({
      x: k.x * s,
      y: k.y * s,
      rx: k.rx * s * 0.72,
      ry: k.ry * s * 0.72,
      rot: k.rot,
      phase: i * 0.9,
      strands: this._makeKelpStrands(k.x * s, k.y * s, k.rx * s * 0.55, k.ry * s * 0.55, i + 1),
    }));

    // 4. Dynamic floating objects (driftwood logs, wooden crates, barrels)
    this._resetFloating();
  }

  _resetFloating() {
    const s = this.scale;
    const defs = [
      // Driftwood logs
      { type: "log", x: 454, y: 492, angle: 0.4, w: 46, h: 12 },
      { type: "log", x: 644, y: 486, angle: -0.3, w: 50, h: 12 },
      { type: "log", x: 816, y: 428, angle: 1.1, w: 42, h: 11 },
      { type: "log", x: 544, y: 356, angle: 0.25, w: 44, h: 11 },
      { type: "log", x: 298, y: 310, angle: -0.6, w: 42, h: 11 },
      { type: "log", x: 248, y: 374, angle: 0.85, w: 46, h: 12 },
      // Wooden harbor crates
      { type: "crate", x: 590, y: 472, angle: 0.3, size: 22 },
      { type: "crate", x: 760, y: 344, angle: -0.2, size: 20 },
      { type: "crate", x: 416, y: 392, angle: 0.5, size: 21 },
      { type: "crate", x: 312, y: 206, angle: -0.4, size: 20 },
      // Banded oak barrels
      { type: "barrel", x: 716, y: 480, angle: 0.1, r: 11 },
      { type: "barrel", x: 706, y: 238, angle: 0.8, r: 11 },
      { type: "barrel", x: 496, y: 382, angle: -0.3, r: 10.5 },
      { type: "barrel", x: 204, y: 318, angle: 0.4, r: 11 },
    ];

    this.floating = defs.map((d, i) => ({
      ...d,
      x: d.x * s,
      y: d.y * s,
      homeX: d.x * s,
      homeY: d.y * s,
      vx: 0,
      vy: 0,
      angVel: 0,
      radius: d.type === "log" ? d.w * 0.42 : d.type === "crate" ? d.size * 0.65 : d.r,
      phase: i * 0.85,
    }));
  }

  _makeBlob(cx, cy, rx, ry, rot, segments, seed) {
    let s = seed >>> 0;
    const rng = () => {
      s = (s * 1664525 + 1013904223) >>> 0;
      return s / 4294967296;
    };
    const pts = [];
    const cos = Math.cos(rot);
    const sin = Math.sin(rot);
    for (let i = 0; i < segments; i++) {
      const a = (i / segments) * Math.PI * 2;
      const w = 0.86 + rng() * 0.24;
      const lx = Math.cos(a) * rx * w;
      const ly = Math.sin(a) * ry * w;
      pts.push({ x: cx + lx * cos - ly * sin, y: cy + lx * sin + ly * cos });
    }
    return pts;
  }

  _makeKelpStrands(cx, cy, rx, ry, seed) {
    let s = (seed * 997) >>> 0;
    const rng = () => {
      s = (s * 1664525 + 1013904223) >>> 0;
      return s / 4294967296;
    };
    const list = [];
    for (let i = 0; i < 11; i++) {
      list.push({
        ox: (rng() - 0.5) * rx * 1.8,
        oy: (rng() - 0.5) * ry * 1.8,
        len: 10 + rng() * 14,
        phase: rng() * Math.PI * 2,
      });
    }
    return list;
  }

  reset() {
    this._resetFloating();
    this.splashes = [];
    this.collisionCooldown = 0;
  }

  /**
   * Updates floating props, splash particles, and resolves collisions with the player's boat.
   * @param {number} dt
   * @param {PlayerBoat} player
   */
  update(dt, player) {
    if (this.collisionCooldown > 0) {
      this.collisionCooldown = Math.max(0, this.collisionCooldown - dt);
    }

    // 1. Update drifting floating objects (logs, crates, barrels)
    for (const obj of this.floating) {
      const cur = this.ocean.getCurrentAt(obj.x, obj.y);
      // Gentle current sway + elastic tether toward home area so route stays richly populated
      const homePullX = (obj.homeX - obj.x) * 0.14;
      const homePullY = (obj.homeY - obj.y) * 0.14;

      obj.vx += (cur.vx * 0.22 + homePullX) * dt;
      obj.vy += (cur.vy * 0.22 + homePullY) * dt;
      obj.vx *= Math.exp(-1.9 * dt);
      obj.vy *= Math.exp(-1.9 * dt);
      obj.x += obj.vx * dt;
      obj.y += obj.vy * dt;

      obj.angle += (obj.angVel + 0.08 * Math.sin(this.ocean.time * 0.8 + obj.phase)) * dt;
      obj.angVel *= Math.exp(-2.4 * dt);

      // Collision with player's boat (elastic bump + momentum transfer!)
      const dx = player.x - obj.x;
      const dy = player.y - obj.y;
      const dist = Math.hypot(dx, dy);
      const minDist = player.radius + obj.radius;
      if (dist < minDist && dist > 0.01) {
        const nx = dx / dist;
        const ny = dy / dist;
        const overlap = minDist - dist;

        // Separate boat and floating object smoothly
        player.x += nx * overlap * 0.4;
        player.y += ny * overlap * 0.4;
        obj.x -= nx * overlap * 0.65;
        obj.y -= ny * overlap * 0.65;

        // Impulse exchange (logs/crates spin & get pushed away)
        const relVx = player.vx - obj.vx;
        const relVy = player.vy - obj.vy;
        const impact = relVx * nx + relVy * ny;
        if (impact < 0) {
          const push = Math.max(26, -impact * 0.85);
          obj.vx -= nx * push * 1.45;
          obj.vy -= ny * push * 1.45;
          obj.angVel += (Math.random() - 0.5) * 3.8;

          player.vx += nx * push * 0.34;
          player.vy += ny * push * 0.34;
          this._spawnSplash((player.x + obj.x) * 0.5, (player.y + obj.y) * 0.5, 6);
        }
      }
    }

    // 2. Solid collisions with course rocks
    for (const r of this.rocks) {
      const dx = player.x - r.x;
      const dy = player.y - r.y;
      const rx = r.rx + player.radius * 0.85;
      const ry = r.ry + player.radius * 0.85;
      const norm = (dx * dx) / (rx * rx) + (dy * dy) / (ry * ry);
      if (norm < 1 && norm > 0.0001) {
        const scale = 1 / Math.sqrt(norm);
        const nx = dx / (rx * Math.sqrt(norm));
        const ny = dy / (ry * Math.sqrt(norm));
        const nLen = Math.hypot(nx, ny) || 1;
        const ux = nx / nLen;
        const uy = ny / nLen;

        player.x = r.x + dx * scale;
        player.y = r.y + dy * scale;

        const vn = player.vx * ux + player.vy * uy;
        if (vn < 0) {
          player.vx -= ux * vn * 1.45;
          player.vy -= uy * vn * 1.45;
          if (this.collisionCooldown <= 0) {
            this.collisionCooldown = 0.22;
            this._spawnSplash(player.x - ux * player.radius * 0.6, player.y - uy * player.radius * 0.6, 8);
          }
        }
      }
    }

    // 3. Solid collisions with anchored hazard buoys
    for (const b of this.hazardBuoys) {
      const dx = player.x - b.x;
      const dy = player.y - b.y;
      const dist = Math.hypot(dx, dy);
      const minDist = player.radius + b.r;
      if (dist < minDist && dist > 0.01) {
        const nx = dx / dist;
        const ny = dy / dist;
        player.x = b.x + nx * minDist;
        player.y = b.y + ny * minDist;
        const vn = player.vx * nx + player.vy * ny;
        if (vn < 0) {
          player.vx -= nx * vn * 1.5;
          player.vy -= ny * vn * 1.5;
          if (this.collisionCooldown <= 0) {
            this.collisionCooldown = 0.2;
            this._spawnSplash((player.x + b.x) * 0.5, (player.y + b.y) * 0.5, 6);
          }
        }
      }
    }

    // 4. Soft drag when sailing through floating kelp patches
    for (const k of this.kelpPatches) {
      const dx = player.x - k.x;
      const dy = player.y - k.y;
      if ((dx * dx) / (k.rx * k.rx) + (dy * dy) / (k.ry * k.ry) < 1) {
        const drag = Math.exp(-2.1 * dt);
        player.vx *= drag;
        player.vy *= drag;
      }
    }

    // 5. Update splash particles
    for (let i = this.splashes.length - 1; i >= 0; i--) {
      const p = this.splashes[i];
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vx *= Math.exp(-3.5 * dt);
      p.vy *= Math.exp(-3.5 * dt);
      p.age += dt;
      if (p.age >= p.maxAge) {
        this.splashes.splice(i, 1);
      }
    }
  }

  _spawnSplash(x, y, count) {
    this.ocean.addRipple(x, y);
    for (let i = 0; i < count; i++) {
      const a = Math.random() * Math.PI * 2;
      const spd = 28 + Math.random() * 52;
      this.splashes.push({
        x,
        y,
        vx: Math.cos(a) * spd,
        vy: Math.sin(a) * spd,
        r: 2 + Math.random() * 2.5,
        age: 0,
        maxAge: 0.35 + Math.random() * 0.25,
      });
    }
  }

  /**
   * Renders all obstacles, kelp mats, floating logs/crates/barrels, hazard buoys, and splash effects.
   */
  render(ctx, time) {
    this._renderKelp(ctx, time);
    this._renderRocks(ctx, time);
    this._renderFloatingObjects(ctx, time);
    this._renderHazardBuoys(ctx, time);
    this._renderSplashes(ctx);
  }

  _traceClosed(ctx, pts) {
    const n = pts.length;
    ctx.beginPath();
    ctx.moveTo((pts[n - 1].x + pts[0].x) / 2, (pts[n - 1].y + pts[0].y) / 2);
    for (let i = 0; i < n; i++) {
      const p = pts[i];
      const next = pts[(i + 1) % n];
      ctx.quadraticCurveTo(p.x, p.y, (p.x + next.x) / 2, (p.y + next.y) / 2);
    }
    ctx.closePath();
  }

  _renderKelp(ctx, time) {
    ctx.save();
    for (const k of this.kelpPatches) {
      ctx.save();
      ctx.translate(k.x, k.y);
      ctx.rotate(k.rot);
      ctx.beginPath();
      ctx.ellipse(0, 0, k.rx, k.ry, 0, 0, Math.PI * 2);
      ctx.fillStyle = "rgba(18, 86, 62, 0.32)";
      ctx.fill();
      ctx.restore();

      // Swaying translucent kelp fronds
      ctx.lineCap = "round";
      for (const st of k.strands) {
        const sx = k.x + st.ox;
        const sy = k.y + st.oy;
        const sway = Math.sin(time * 2.1 + st.phase + k.phase) * 4.5;
        ctx.beginPath();
        ctx.moveTo(sx, sy);
        ctx.quadraticCurveTo(sx + st.len * 0.5, sy + sway * 0.6, sx + st.len, sy + sway);
        ctx.strokeStyle = "rgba(44, 138, 88, 0.58)";
        ctx.lineWidth = 2.6;
        ctx.stroke();
      }
    }
    ctx.restore();
  }

  _renderRocks(ctx, time) {
    for (const r of this.rocks) {
      // Pulsing foam surge ring around course rock
      const pulse = (Math.sin(time * 2.2 + r.x * 0.04) + 1) * 0.5;
      ctx.save();
      ctx.beginPath();
      ctx.ellipse(r.x, r.y + 2, r.rx + 4 + pulse * 6, r.ry + 3 + pulse * 4.5, r.rot, 0, Math.PI * 2);
      ctx.strokeStyle = `rgba(235, 250, 255, ${(0.52 - pulse * 0.28).toFixed(3)})`;
      ctx.lineWidth = 2.0;
      ctx.stroke();

      // Underwater shadow
      ctx.save();
      ctx.translate(4, 6);
      this._traceClosed(ctx, r.points);
      ctx.fillStyle = "rgba(4, 24, 42, 0.4)";
      ctx.fill();
      ctx.restore();

      // Rock body
      this._traceClosed(ctx, r.points);
      const rg = ctx.createLinearGradient(r.x - r.rx, r.y - r.ry, r.x + r.rx, r.y + r.ry);
      rg.addColorStop(0, "#9ea4a8");
      rg.addColorStop(0.5, "#697179");
      rg.addColorStop(1, "#37424c");
      ctx.fillStyle = rg;
      ctx.fill();
      ctx.strokeStyle = "rgba(24, 34, 42, 0.55)";
      ctx.lineWidth = 1.4;
      ctx.stroke();

      // Sunlit top facet
      this._traceClosed(ctx, r.topPoints);
      ctx.fillStyle = "rgba(230, 228, 218, 0.28)";
      ctx.fill();
      ctx.restore();
    }
  }

  _renderFloatingObjects(ctx, time) {
    for (const obj of this.floating) {
      const wave = this.ocean.getWaveSample(obj.x, obj.y);
      const bobY = wave.height * 3.0;

      ctx.save();
      ctx.translate(obj.x, obj.y + bobY);

      // Gentle concentric ripple ring around floating object
      const rp = (time * 0.5 + obj.phase * 0.2) % 1;
      ctx.beginPath();
      ctx.ellipse(0, 0, obj.radius + rp * 12, (obj.radius + rp * 12) * 0.78, 0, 0, Math.PI * 2);
      ctx.strokeStyle = `rgba(232, 249, 255, ${((1 - rp) * 0.34).toFixed(3)})`;
      ctx.lineWidth = 1.3;
      ctx.stroke();

      ctx.rotate(obj.angle);

      if (obj.type === "log") {
        // Shadow
        ctx.fillStyle = "rgba(4, 24, 42, 0.34)";
        ctx.beginPath();
        ctx.roundRect(-obj.w / 2 + 2, -obj.h / 2 + 4, obj.w, obj.h, 5);
        ctx.fill();

        // Driftwood body
        const lg = ctx.createLinearGradient(0, -obj.h / 2, 0, obj.h / 2);
        lg.addColorStop(0, "#9c7046");
        lg.addColorStop(0.5, "#785231");
        lg.addColorStop(1, "#4d331d");
        ctx.fillStyle = lg;
        ctx.beginPath();
        ctx.roundRect(-obj.w / 2, -obj.h / 2, obj.w, obj.h, 5);
        ctx.fill();
        ctx.strokeStyle = "#362211";
        ctx.lineWidth = 1.2;
        ctx.stroke();

        // Bark stripe highlight
        ctx.strokeStyle = "rgba(218, 184, 146, 0.38)";
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.moveTo(-obj.w * 0.34, -2);
        ctx.lineTo(obj.w * 0.32, -1.5);
        ctx.stroke();
      } else if (obj.type === "crate") {
        const hs = obj.size / 2;
        ctx.fillStyle = "rgba(4, 24, 42, 0.34)";
        ctx.fillRect(-hs + 2, -hs + 4, obj.size, obj.size);

        ctx.fillStyle = "#c0894f";
        ctx.strokeStyle = "#5c3b1b";
        ctx.lineWidth = 1.5;
        ctx.fillRect(-hs, -hs, obj.size, obj.size);
        ctx.strokeRect(-hs, -hs, obj.size, obj.size);

        // Diagonal brace
        ctx.beginPath();
        ctx.moveTo(-hs + 3, -hs + 3);
        ctx.lineTo(hs - 3, hs - 3);
        ctx.moveTo(hs - 3, -hs + 3);
        ctx.lineTo(-hs + 3, hs - 3);
        ctx.strokeStyle = "rgba(92, 59, 27, 0.55)";
        ctx.lineWidth = 1.3;
        ctx.stroke();
      } else if (obj.type === "barrel") {
        ctx.fillStyle = "rgba(4, 24, 42, 0.34)";
        ctx.beginPath();
        ctx.arc(2, 4, obj.r, 0, Math.PI * 2);
        ctx.fill();

        const bg = ctx.createRadialGradient(-2, -2, 2, 0, 0, obj.r);
        bg.addColorStop(0, "#b87a44");
        bg.addColorStop(1, "#6b411e");
        ctx.fillStyle = bg;
        ctx.beginPath();
        ctx.arc(0, 0, obj.r, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = "#334155";
        ctx.lineWidth = 2.0;
        ctx.stroke();

        // Inner iron hoop ring
        ctx.beginPath();
        ctx.arc(0, 0, obj.r * 0.55, 0, Math.PI * 2);
        ctx.strokeStyle = "rgba(30, 41, 59, 0.55)";
        ctx.lineWidth = 1.2;
        ctx.stroke();
      }

      ctx.restore();
    }
  }

  _renderHazardBuoys(ctx, time) {
    for (const b of this.hazardBuoys) {
      const wave = this.ocean.getWaveSample(b.x, b.y);
      const bobY = wave.height * 2.8;
      const blink = Math.sin(time * 4.5 + b.phase) > 0.35;

      ctx.save();
      ctx.translate(b.x, b.y + bobY);

      // Shadow
      ctx.beginPath();
      ctx.arc(2, 4, b.r, 0, Math.PI * 2);
      ctx.fillStyle = "rgba(4, 24, 42, 0.34)";
      ctx.fill();

      // Orange/white hazard stripes
      ctx.beginPath();
      ctx.arc(0, 0, b.r, 0, Math.PI * 2);
      ctx.fillStyle = "#ea580c";
      ctx.fill();
      ctx.strokeStyle = "#1e293b";
      ctx.lineWidth = 1.4;
      ctx.stroke();

      ctx.beginPath();
      ctx.arc(0, 0, b.r * 0.58, 0, Math.PI * 2);
      ctx.fillStyle = "#f8fafc";
      ctx.fill();

      // Blinking amber beacon light
      ctx.beginPath();
      ctx.arc(0, 0, b.r * 0.28, 0, Math.PI * 2);
      ctx.fillStyle = blink ? "#fde047" : "#92400e";
      ctx.fill();

      if (blink) {
        const g = ctx.createRadialGradient(0, 0, 1, 0, 0, 18);
        g.addColorStop(0, "rgba(253, 224, 71, 0.45)");
        g.addColorStop(1, "rgba(253, 224, 71, 0)");
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(0, 0, 18, 0, Math.PI * 2);
        ctx.fill();
      }

      ctx.restore();
    }
  }

  _renderSplashes(ctx) {
    ctx.save();
    for (const p of this.splashes) {
      const alpha = Math.max(0, 0.85 * (1 - p.age / p.maxAge));
      ctx.fillStyle = `rgba(244, 252, 255, ${alpha.toFixed(3)})`;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }
}
