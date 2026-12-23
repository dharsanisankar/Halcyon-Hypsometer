/**
 * Camera
 * Smoothly follows a target entity (the player's boat) and keeps it centered
 * within the viewport, with gentle velocity look-ahead and world-edge clamping.
 */
class Camera {
  /**
   * @param {number} viewWidth
   * @param {number} viewHeight
   * @param {number} worldWidth
   * @param {number} worldHeight
   * @param {object} [options]
   */
  constructor(viewWidth, viewHeight, worldWidth, worldHeight, options = {}) {
    this.viewWidth = viewWidth;
    this.viewHeight = viewHeight;
    this.worldWidth = worldWidth;
    this.worldHeight = worldHeight;

    this.smoothness = options.smoothness ?? 6.5;
    this.lookAhead = options.lookAhead ?? 0.25;
    this.maxLookAhead = options.maxLookAhead ?? 44;

    this.x = 0;
    this.y = 0;
    this.offsetX = 0;
    this.offsetY = 0;
  }

  /**
   * Instantly centers the camera on the target (used on init & reset).
   * @param {{ x: number, y: number }} target
   */
  snapTo(target) {
    this.offsetX = 0;
    this.offsetY = 0;
    const rawX = target.x - this.viewWidth / 2;
    const rawY = target.y - this.viewHeight / 2;
    this.x = this._clampX(rawX);
    this.y = this._clampY(rawY);
  }

  /**
   * Smoothly tracks the target entity each frame.
   * @param {{ x: number, y: number, vx?: number, vy?: number }} target
   * @param {number} dt
   */
  follow(target, dt) {
    const targetVx = target.vx ?? 0;
    const targetVy = target.vy ?? 0;

    // Gentle look-ahead so you see more water ahead while keeping the boat centered
    let desiredOffX = targetVx * this.lookAhead;
    let desiredOffY = targetVy * this.lookAhead;
    const offMag = Math.hypot(desiredOffX, desiredOffY);
    if (offMag > this.maxLookAhead) {
      const scale = this.maxLookAhead / offMag;
      desiredOffX *= scale;
      desiredOffY *= scale;
    }

    const lookEase = 1 - Math.exp(-3.5 * dt);
    this.offsetX += (desiredOffX - this.offsetX) * lookEase;
    this.offsetY += (desiredOffY - this.offsetY) * lookEase;

    const desiredX = this._clampX(target.x + this.offsetX - this.viewWidth / 2);
    const desiredY = this._clampY(target.y + this.offsetY - this.viewHeight / 2);

    const ease = 1 - Math.exp(-this.smoothness * dt);
    this.x += (desiredX - this.x) * ease;
    this.y += (desiredY - this.y) * ease;
  }

  _clampX(x) {
    const maxX = Math.max(0, this.worldWidth - this.viewWidth);
    return Math.max(0, Math.min(maxX, x));
  }

  _clampY(y) {
    const maxY = Math.max(0, this.worldHeight - this.viewHeight);
    return Math.max(0, Math.min(maxY, y));
  }

  /**
   * Applies the camera translation to a 2D canvas context.
   * @param {CanvasRenderingContext2D} ctx
   */
  apply(ctx) {
    ctx.translate(-Math.round(this.x * 10) / 10, -Math.round(this.y * 10) / 10);
  }

  /**
   * Converts viewport (canvas CSS/logical) coordinates to world coordinates.
   */
  screenToWorld(sx, sy) {
    return {
      x: sx + this.x,
      y: sy + this.y,
    };
  }
}
