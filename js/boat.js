/**
 * PlayerBoat
 * Detailed top-down wooden coastal sailboat with smooth inertial physics,
 * articulated rudder/tiller, billowing animated sail, fluttering pennant,
 * bow spray, fading V-wake, and gentle wave bobbing.
 */
class PlayerBoat {
  /**
   * @param {number} x - Starting X position
   * @param {number} y - Starting Y position
   * @param {number} angle - Starting heading in radians
   */
  constructor(x, y, angle = -0.35) {
    this.spawnX = x;
    this.spawnY = y;
    this.spawnAngle = angle;

    this.x = x;
    this.y = y;
    this.angle = angle;
    this.vx = 0;
    this.vy = 0;
    this.speed = 0;
    this.turnRate = 0;
    this.rudderAngle = 0;
    this.throttleInput = 0;
    this.steerInput = 0;
    this.sailBillow = 0.25;
    this.bobPhase = 0;
    this.boostAmount = 0;
    this.waveHeight = 0;
    this.waveRoll = 0;
    this.wavePitch = 0;
    this.currentSpeed = 0;

    this.radius = 18; // Collision radius
    this.wake = [];
    this.wakeTimer = 0;
    this.idleRingTimer = 0;
    this.idleRings = [];
  }

  reset() {
    this.x = this.spawnX;
    this.y = this.spawnY;
    this.angle = this.spawnAngle;
    this.vx = 0;
    this.vy = 0;
    this.speed = 0;
    this.turnRate = 0;
    this.rudderAngle = 0;
    this.throttleInput = 0;
    this.steerInput = 0;
    this.sailBillow = 0.25;
    this.bobPhase = 0;
    this.boostAmount = 0;
    this.waveHeight = 0;
    this.waveRoll = 0;
    this.wavePitch = 0;
    this.currentSpeed = 0;
    this.wake = [];
    this.wakeTimer = 0;
    this.idleRingTimer = 0;
    this.idleRings = [];
  }

  /**
   * @param {number} dt
   * @param {{ forward: boolean, backward: boolean, left: boolean, right: boolean, boost: boolean }} input
   * @param {OceanEnvironment} ocean
   */
  update(dt, input, ocean) {
    this.bobPhase += dt;

    const rawThrottle = (input.forward ? 1 : 0) - (input.backward ? 1 : 0);
    const rawSteer = (input.right ? 1 : 0) - (input.left ? 1 : 0);

    // Smooth input ramping so starts, stops, and turns ease naturally
    const throttleEase = rawThrottle !== 0 ? 7.5 : 5.5;
    const steerEase = rawSteer !== 0 ? 9.5 : 8.0;
    this.throttleInput += (rawThrottle - this.throttleInput) * Math.min(1, dt * throttleEase);
    this.steerInput += (rawSteer - this.steerInput) * Math.min(1, dt * steerEase);
    if (Math.abs(this.throttleInput) < 0.005 && rawThrottle === 0) this.throttleInput = 0;
    if (Math.abs(this.steerInput) < 0.005 && rawSteer === 0) this.steerInput = 0;

    const boosting = input.boost && this.throttleInput > 0.1;

    // Smooth boost ramp
    const targetBoost = boosting ? 1 : 0;
    this.boostAmount += (targetBoost - this.boostAmount) * Math.min(1, dt * 5);

    // Sample local ocean current & wave buoyancy
    const current = ocean.getCurrentAt(this.x, this.y);
    const wave = ocean.getWaveSample(this.x, this.y);
    this.currentSpeed = Math.hypot(current.vx, current.vy);

    // Smoothly track wave bobbing, pitch, and roll
    const buoyEase = Math.min(1, dt * 6.5);
    this.waveHeight += (wave.height - this.waveHeight) * buoyEase;

    const fx = Math.cos(this.angle);
    const fy = Math.sin(this.angle);
    const rightX = -fy;
    const rightY = fx;

    const targetPitch = (wave.slopeX * fx + wave.slopeY * fy) * 0.045;
    const targetRoll = (wave.slopeX * rightX + wave.slopeY * rightY) * 0.055;
    this.wavePitch += (targetPitch - this.wavePitch) * buoyEase;
    this.waveRoll += (targetRoll - this.waveRoll) * buoyEase;

    // Velocity relative to moving water (true hydrodynamic feel)
    const relVx = this.vx - current.vx;
    const relVy = this.vy - current.vy;
    const relForward = relVx * fx + relVy * fy;
    const relLateral = relVx * rightX + relVy * rightY;

    // Smooth rudder deflection
    const targetRudder = this.steerInput * 0.58;
    this.rudderAngle += (targetRudder - this.rudderAngle) * Math.min(1, dt * 11);

    // Heading physics (responsive at standstill, sharper carving with water flow past rudder)
    const waterFlow = Math.abs(relForward);
    const speedFactor = 0.68 + Math.min(waterFlow / 110, 1) * 0.62;
    const reverseSign = relForward < -14 ? -1 : 1;
    const targetTurn = this.steerInput * 2.25 * speedFactor * reverseSign;
    this.turnRate += (targetTurn - this.turnRate) * Math.min(1, dt * 8.5);
    const currentSpin = typeof ocean.getCurrentSpinAt === "function" ? ocean.getCurrentSpinAt(this.x, this.y) : 0;
    this.angle += (this.turnRate + currentSpin) * dt;

    // Updated heading basis after rotation
    const nfx = Math.cos(this.angle);
    const nfy = Math.sin(this.angle);
    const nrx = -nfy;
    const nry = nfx;

    // Forward/reverse propulsion along heading + subtle wave-slope drift
    let newForward = relForward;
    let newLateral = relLateral;

    if (this.throttleInput > 0) {
      const forwardAccel = 165 + this.boostAmount * 80;
      newForward += forwardAccel * this.throttleInput * dt;
    } else if (this.throttleInput < 0) {
      const reverseAccel = 120;
      newForward += reverseAccel * this.throttleInput * dt;
    }

    // Subtle push down wave slope for organic floating feel
    const slopeAccel = 18;
    newForward += (wave.slopeX * nfx + wave.slopeY * nfy) * slopeAccel * dt;
    newLateral += (wave.slopeX * nrx + wave.slopeY * nry) * slopeAccel * 0.7 * dt;

    // Hydrodynamic drag & keel damping applied relative to the moving water
    const forwardDrag = Math.exp(-1.45 * dt);
    const lateralDrag = Math.exp(-4.9 * dt);
    newForward *= forwardDrag;
    newLateral *= lateralDrag;

    const maxSpeed = 128 + this.boostAmount * 48;
    const maxReverse = -64;
    const clampedForward = Math.max(maxReverse, Math.min(maxSpeed, newForward));

    // Recombine relative water velocity + ocean current drift into world velocity
    this.vx = current.vx + nfx * clampedForward + nrx * newLateral;
    this.vy = current.vy + nfy * clampedForward + nry * newLateral;
    this.speed = clampedForward;

    // Move with terrain & rock sliding collision inside the full world bounds
    const nextX = this.x + this.vx * dt;
    const nextY = this.y + this.vy * dt;

    const minX = 32;
    const maxX = ocean.worldWidth - 32;
    const minY = 140;
    const maxY = ocean.worldHeight - 32;

    let resolvedX = Math.max(minX, Math.min(maxX, nextX));
    let resolvedY = Math.max(minY, Math.min(maxY, nextY));

    if (ocean.isWaterNavigable(resolvedX, resolvedY, this.radius)) {
      this.x = resolvedX;
      this.y = resolvedY;
    } else {
      // Try sliding along X or Y individually
      if (ocean.isWaterNavigable(resolvedX, this.y, this.radius)) {
        this.x = resolvedX;
        this.vy *= -0.25;
      } else if (ocean.isWaterNavigable(this.x, resolvedY, this.radius)) {
        this.y = resolvedY;
        this.vx *= -0.25;
      } else {
        // Gentle bounce back away from shoreline/rock
        this.vx *= -0.35;
        this.vy *= -0.35;
      }
    }

    // Dynamic sail billow
    const speedRatio = Math.min(Math.abs(this.speed) / 115, 1);
    const targetBillow = 0.25 + speedRatio * 0.72 + this.boostAmount * 0.2;
    this.sailBillow += (targetBillow - this.sailBillow) * Math.min(1, dt * 5);

    // Emit trailing wake foam particles when moving
    this.wakeTimer += dt;
    if (Math.abs(this.speed) > 10 && this.wakeTimer >= 0.04) {
      this.wakeTimer = 0;
      const sternX = this.x - fx * 22;
      const sternY = this.y - fy * 22;
      const spread = 8 + speedRatio * 4;
      this.wake.push({
        lx: sternX + rightX * spread,
        ly: sternY + rightY * spread,
        rx: sternX - rightX * spread,
        ry: sternY - rightY * spread,
        age: 0,
        maxAge: 1.05 + speedRatio * 0.55,
        width: 2.2 + speedRatio * 2.1,
      });
      if (this.wake.length > 42) {
        this.wake.shift();
      }
    }

    for (let i = this.wake.length - 1; i >= 0; i--) {
      const p = this.wake[i];
      p.age += dt;
      // Wake foam drifts naturally with the ocean current
      p.lx += current.vx * dt * 0.65;
      p.ly += current.vy * dt * 0.65;
      p.rx += current.vx * dt * 0.65;
      p.ry += current.vy * dt * 0.65;

      // Gently expand wake outward like a Kelvin V-wave
      const dx = p.lx - p.rx;
      const dy = p.ly - p.ry;
      const len = Math.hypot(dx, dy) || 1;
      const nx = dx / len;
      const ny = dy / len;
      const expand = dt * (16 + speedRatio * 10);
      p.lx += nx * expand;
      p.ly += ny * expand;
      p.rx -= nx * expand;
      p.ry -= ny * expand;
      if (p.age >= p.maxAge) {
        this.wake.splice(i, 1);
      }
    }

    // Gentle idle concentric water rings while resting
    this.idleRingTimer += dt;
    if (Math.abs(this.speed) <= 14 && this.idleRingTimer >= 1.1) {
      this.idleRingTimer = 0;
      this.idleRings.push({ x: this.x, y: this.y, r: 16, maxR: 46, age: 0 });
    }
    for (let i = this.idleRings.length - 1; i >= 0; i--) {
      const ring = this.idleRings[i];
      ring.age += dt;
      ring.r = 16 + (ring.age / 1.8) * (ring.maxR - 16);
      if (ring.age >= 1.8) {
        this.idleRings.splice(i, 1);
      }
    }
  }

  render(ctx) {
    // 1. Water rings & trailing V-shaped foam wake (world space)
    this._renderIdleRings(ctx);
    this._renderWake(ctx);

    // 2. Boat body in local space with wave-driven buoyancy bob, pitch, roll & turn heel
    const bobY = this.waveHeight * 3.2;
    const pitchScale = 1 + this.wavePitch * 0.85;
    const rollScale = 1 + this.waveRoll * 1.15 - Math.abs(this.turnRate) * 0.025;
    const bankAngle = this.turnRate * 0.055;
    const speedRatio = Math.min(Math.abs(this.speed) / 115, 1);

    ctx.save();
    ctx.translate(this.x, this.y + bobY);
    ctx.rotate(this.angle + bankAngle * 0.25);
    ctx.scale(pitchScale, rollScale);

    // Bow foam mustache when moving forward
    if (this.speed > 14) {
      this._renderBowSpray(ctx, speedRatio);
    }

    // Soft underwater drop shadow
    ctx.save();
    ctx.translate(4, 7);
    this._traceHullPath(ctx, 1.03);
    ctx.fillStyle = "rgba(4, 24, 42, 0.34)";
    ctx.fill();
    ctx.restore();

    // Articulated wooden rudder behind stern
    this._renderRudder(ctx);

    // Outer hull shell (warm cream & dark teal coastal stripe)
    this._traceHullPath(ctx, 1.0);
    const hullGrad = ctx.createLinearGradient(0, -13, 0, 13);
    hullGrad.addColorStop(0, "#fdf6e7");
    hullGrad.addColorStop(0.5, "#f0e2c6");
    hullGrad.addColorStop(1, "#c7b292");
    ctx.fillStyle = hullGrad;
    ctx.fill();
    ctx.strokeStyle = "#3f2e21";
    ctx.lineWidth = 1.6;
    ctx.stroke();

    // Accent gunwale stripe
    this._traceHullPath(ctx, 0.91);
    ctx.strokeStyle = "#1d6f8a";
    ctx.lineWidth = 1.7;
    ctx.stroke();

    // Inner planked teak deck
    this._traceHullPath(ctx, 0.84);
    const deckGrad = ctx.createLinearGradient(-22, 0, 22, 0);
    deckGrad.addColorStop(0, "#a87043");
    deckGrad.addColorStop(0.5, "#c58c56");
    deckGrad.addColorStop(1, "#a0693d");
    ctx.fillStyle = deckGrad;
    ctx.fill();

    // Subtle deck planking seams
    ctx.save();
    this._traceHullPath(ctx, 0.83);
    ctx.clip();
    ctx.strokeStyle = "rgba(62, 34, 16, 0.35)";
    ctx.lineWidth = 0.8;
    for (let y = -8; y <= 8; y += 3.2) {
      ctx.beginPath();
      ctx.moveTo(-24, y);
      ctx.lineTo(24, y);
      ctx.stroke();
    }
    ctx.restore();

    // Cross benches (thwarts) & recessed stern cockpit shadow
    ctx.fillStyle = "rgba(48, 28, 14, 0.25)";
    ctx.beginPath();
    ctx.roundRect(-19, -7.2, 13, 14.4, 2.5);
    ctx.fill();

    // Wooden benches
    ctx.fillStyle = "#8a522a";
    ctx.strokeStyle = "#4d2a12";
    ctx.lineWidth = 0.8;
    for (const bx of [-16, -2, 10]) {
      ctx.beginPath();
      ctx.roundRect(bx, -8.2 + Math.abs(bx) * 0.08, 4.2, 16.4 - Math.abs(bx) * 0.16, 1.4);
      ctx.fill();
      ctx.stroke();
    }

    // Coiled rope on foredeck
    ctx.beginPath();
    ctx.arc(13.5, -4.5, 2.4, 0, Math.PI * 2);
    ctx.strokeStyle = "#e8cfa2";
    ctx.lineWidth = 1.1;
    ctx.stroke();

    // Brass bow lantern with soft warm glint
    ctx.beginPath();
    ctx.arc(21.5, 0, 2.1, 0, Math.PI * 2);
    ctx.fillStyle = "#fde68a";
    ctx.fill();
    ctx.strokeStyle = "#7c5115";
    ctx.lineWidth = 0.9;
    ctx.stroke();

    const glint = 0.28 + Math.sin(this.bobPhase * 3.8) * 0.08;
    const glow = ctx.createRadialGradient(21.5, 0, 1, 21.5, 0, 10);
    glow.addColorStop(0, `rgba(255, 236, 168, ${glint.toFixed(3)})`);
    glow.addColorStop(1, "rgba(255, 236, 168, 0)");
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(21.5, 0, 10, 0, Math.PI * 2);
    ctx.fill();

    // Animated captain/sailor steering the tiller
    this._renderCaptain(ctx);

    // Billowing canvas sail, mast, boom & fluttering pennant
    this._renderSailAndRigging(ctx, speedRatio);

    ctx.restore();
  }

  _traceHullPath(ctx, scale = 1) {
    const s = scale;
    ctx.beginPath();
    ctx.moveTo(27 * s, 0); // Pointed bow
    ctx.bezierCurveTo(17 * s, -11.5 * s, -4 * s, -12.5 * s, -22 * s, -8.5 * s);
    ctx.quadraticCurveTo(-24.5 * s, 0, -22 * s, 8.5 * s); // Gently rounded transom stern
    ctx.bezierCurveTo(-4 * s, 12.5 * s, 17 * s, 11.5 * s, 27 * s, 0);
    ctx.closePath();
  }

  _renderRudder(ctx) {
    ctx.save();
    ctx.translate(-22.5, 0);
    ctx.rotate(this.rudderAngle);
    ctx.fillStyle = "#6e3f1d";
    ctx.strokeStyle = "#3a1f0c";
    ctx.lineWidth = 0.8;
    ctx.beginPath();
    ctx.roundRect(-7.5, -1.6, 8.5, 3.2, 1.2);
    ctx.fill();
    ctx.stroke();

    // Tiller arm extending forward into cockpit
    ctx.strokeStyle = "#965b2e";
    ctx.lineWidth = 1.8;
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(7, 0);
    ctx.stroke();
    ctx.restore();
  }

  _renderCaptain(ctx) {
    const sway = Math.sin(this.bobPhase * 3.1) * 0.6;
    const scarfFlutter = Math.sin(this.bobPhase * 8.5) * (1.8 + Math.min(Math.abs(this.speed) / 80, 1) * 2.2);

    ctx.save();
    ctx.translate(-12.5, sway * 0.4);

    // Trailing coral scarf in sea breeze
    ctx.strokeStyle = "#ef5a5a";
    ctx.lineWidth = 2.0;
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(-2, -1.5);
    ctx.quadraticCurveTo(-6.5, -1.5 + scarfFlutter * 0.5, -10.5, -1.0 + scarfFlutter);
    ctx.stroke();

    // Shoulders (navy sailor jacket)
    ctx.fillStyle = "#1e3a5f";
    ctx.beginPath();
    ctx.ellipse(0, 0, 3.8, 5.2, 0, 0, Math.PI * 2);
    ctx.fill();

    // Cream straw sun hat with navy band
    ctx.fillStyle = "#f5e3be";
    ctx.strokeStyle = "#8c6b3d";
    ctx.lineWidth = 0.8;
    ctx.beginPath();
    ctx.arc(0.4, 0, 4.1, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = "#1d4ed8";
    ctx.beginPath();
    ctx.arc(0.4, 0, 2.2, 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();
  }

  _renderSailAndRigging(ctx, speedRatio) {
    // Dynamic sail angle swings slightly away from turn direction
    const sailSwing = -this.rudderAngle * 0.42 + Math.sin(this.bobPhase * 2.0) * 0.04;
    const belly = 4.5 + this.sailBillow * 7.8 + Math.sin(this.bobPhase * 6.5) * (1.1 - speedRatio * 0.6);

    ctx.save();
    ctx.translate(4, 0);
    ctx.rotate(sailSwing);

    // Soft sail shadow onto the deck
    ctx.save();
    ctx.translate(1.5, 4);
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.quadraticCurveTo(-11, belly * 0.9, -22, 1.5);
    ctx.quadraticCurveTo(-11, 1.5, 0, 0);
    ctx.fillStyle = "rgba(42, 24, 10, 0.24)";
    ctx.fill();
    ctx.restore();

    // Wooden boom
    ctx.strokeStyle = "#7a4a24";
    ctx.lineWidth = 2.0;
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(-22, 0.6);
    ctx.stroke();

    // Billowing cream canvas mainsail
    const sailGrad = ctx.createLinearGradient(0, 0, -20, belly);
    sailGrad.addColorStop(0, "#fffdf8");
    sailGrad.addColorStop(0.6, "#f7eedb");
    sailGrad.addColorStop(1, "#e1d0b3");

    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.quadraticCurveTo(-10, belly * 1.18, -22, 0.6);
    ctx.quadraticCurveTo(-10, belly * 0.48, 0, 0);
    ctx.closePath();
    ctx.fillStyle = sailGrad;
    ctx.fill();
    ctx.strokeStyle = "rgba(120, 92, 62, 0.45)";
    ctx.lineWidth = 0.9;
    ctx.stroke();

    // Subtle coral reefing stripe across sail
    ctx.beginPath();
    ctx.moveTo(-7, belly * 0.56);
    ctx.quadraticCurveTo(-10.5, belly * 0.9, -14.5, belly * 0.56);
    ctx.strokeStyle = "#e05a47";
    ctx.lineWidth = 1.6;
    ctx.stroke();

    // Mast cap
    ctx.beginPath();
    ctx.arc(0, 0, 2.8, 0, Math.PI * 2);
    ctx.fillStyle = "#5c361a";
    ctx.fill();
    ctx.strokeStyle = "#e7c994";
    ctx.lineWidth = 0.8;
    ctx.stroke();

    // Fluttering crimson masthead pennant
    const wave = Math.sin(this.bobPhase * 11) * (1.8 + speedRatio * 1.6);
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.quadraticCurveTo(-5, -2.5 + wave * 0.6, -10.5, wave);
    ctx.lineTo(-8, -1.8 + wave * 0.4);
    ctx.closePath();
    ctx.fillStyle = "#ef4444";
    ctx.fill();

    ctx.restore();
  }

  _renderBowSpray(ctx, speedRatio) {
    const alpha = 0.25 + speedRatio * 0.52;
    const flutter = Math.sin(this.bobPhase * 14) * 1.5;

    ctx.save();
    ctx.strokeStyle = `rgba(244, 252, 255, ${alpha.toFixed(3)})`;
    ctx.lineCap = "round";

    // Port & starboard bow curl
    ctx.lineWidth = 2.2 + speedRatio * 1.8;
    ctx.beginPath();
    ctx.moveTo(27.5, 0);
    ctx.quadraticCurveTo(21, -8 - speedRatio * 3, 12, -13.5 - speedRatio * 4 + flutter * 0.3);
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(27.5, 0);
    ctx.quadraticCurveTo(21, 8 + speedRatio * 3, 12, 13.5 + speedRatio * 4 - flutter * 0.3);
    ctx.stroke();

    // Fine spray dots flanking the bow
    for (let i = 0; i < 4; i++) {
      const side = i % 2 === 0 ? -1 : 1;
      const sx = 20 - i * 2.5 + Math.sin(this.bobPhase * 12 + i) * 1.5;
      const sy = side * (9 + i * 2 + speedRatio * 3);
      ctx.fillStyle = `rgba(255, 255, 255, ${(alpha * 0.75).toFixed(3)})`;
      ctx.beginPath();
      ctx.arc(sx, sy, 1.3 + speedRatio * 0.9, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  _renderWake(ctx) {
    if (this.wake.length < 2) return;

    ctx.save();
    ctx.lineCap = "round";
    for (let i = 1; i < this.wake.length; i++) {
      const prev = this.wake[i - 1];
      const curr = this.wake[i];
      const life = 1 - curr.age / curr.maxAge;
      const alpha = life * 0.44;
      if (alpha <= 0.01) continue;

      ctx.strokeStyle = `rgba(235, 250, 255, ${alpha.toFixed(3)})`;
      ctx.lineWidth = curr.width * (0.4 + life * 0.75);

      // Left V-ribbon
      ctx.beginPath();
      ctx.moveTo(prev.lx, prev.ly);
      ctx.lineTo(curr.lx, curr.ly);
      ctx.stroke();

      // Right V-ribbon
      ctx.beginPath();
      ctx.moveTo(prev.rx, prev.ry);
      ctx.lineTo(curr.rx, curr.ry);
      ctx.stroke();
    }
    ctx.restore();
  }

  _renderIdleRings(ctx) {
    ctx.save();
    for (const ring of this.idleRings) {
      const alpha = Math.max(0, 0.34 * (1 - ring.age / 1.8));
      ctx.beginPath();
      ctx.ellipse(ring.x, ring.y, ring.r, ring.r * 0.78, 0, 0, Math.PI * 2);
      ctx.strokeStyle = `rgba(236, 250, 255, ${alpha.toFixed(3)})`;
      ctx.lineWidth = 1.4;
      ctx.stroke();
    }
    ctx.restore();
  }
}
