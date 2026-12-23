/**
 * OceanEnvironment
 * Renders a layered, sunlit 2D top-down coastal ocean scene featuring:
 * - Two sheltered sandy coves framed by rocky headlands
 * - A broad rocky shelf holding jewel-toned tide pools
 * - Multi-faceted boulders, submerged reef rocks, and sea stacks
 * - Animated caustics, rolling waves, shoreline foam, and rock surge rings
 * - Living anemones, starfish, swaying sea grass, swimming fish, and soaring gulls
 * - Interactive click/tap water ripples and smooth tide ebb/flow
 */
class OceanEnvironment {
  constructor(width, height, config) {
    this.width = width;
    this.height = height;
    this.config = config;
    this.scale = config.WORLD_SCALE ?? 1;
    this.worldWidth = width * this.scale;
    this.worldHeight = height * this.scale;

    this.time = 0;
    this.tideMode = "auto";
    this.tideLevel = 0.45; // 0 = low, 0.5 = mid, 1 = high
    this.ripples = [];

    // Offscreen cache for static terrain detail (sand grain, cliffs, shelf stone, pebbles)
    this.staticCanvas = document.createElement("canvas");
    this.staticCanvas.width = width;
    this.staticCanvas.height = height;
    this.staticCtx = this.staticCanvas.getContext("2d");

    // Pre-generate deterministic seeded scene data
    this.rng = this._createRng(20261223);
    this._initGeometry();
    this._initEntities();
    this._bakeStaticTerrain();
  }

  _createRng(seed) {
    let s = seed >>> 0;
    return () => {
      s = (s * 1664525 + 1013904223) >>> 0;
      return s / 4294967296;
    };
  }

  _initGeometry() {
    const W = this.width;
    const H = this.height;

    // Main curved shoreline control points (top landmass -> bottom open ocean)
    // Features: Left headland -> West Cove -> Central Tide-Pool Shelf -> East Cove -> Right Headland
    this.shoreline = [
      { x: -20, y: 270 },
      { x: 55, y: 288 },
      { x: 118, y: 300 },
      { x: 162, y: 268 },
      { x: 185, y: 195 },
      { x: 225, y: 132 },
      { x: 292, y: 108 },
      { x: 356, y: 134 },
      { x: 382, y: 192 },
      { x: 405, y: 256 },
      { x: 438, y: 302 },
      { x: 505, y: 320 },
      { x: 576, y: 310 },
      { x: 618, y: 268 },
      { x: 640, y: 205 },
      { x: 678, y: 144 },
      { x: 742, y: 124 },
      { x: 804, y: 152 },
      { x: 826, y: 215 },
      { x: 846, y: 282 },
      { x: 896, y: 318 },
      { x: 980, y: 305 },
    ];

    // Elevated grassy cliff headlands (left, central ridge, right)
    this.cliffs = [
      [
        { x: -20, y: -20 },
        { x: 210, y: -20 },
        { x: 196, y: 58 },
        { x: 156, y: 118 },
        { x: 138, y: 182 },
        { x: 112, y: 230 },
        { x: 48, y: 242 },
        { x: -20, y: 215 },
      ],
      [
        { x: 372, y: -20 },
        { x: 632, y: -20 },
        { x: 618, y: 52 },
        { x: 576, y: 92 },
        { x: 512, y: 112 },
        { x: 446, y: 100 },
        { x: 396, y: 66 },
      ],
      [
        { x: 798, y: -20 },
        { x: W + 20, y: -20 },
        { x: W + 20, y: 248 },
        { x: 904, y: 262 },
        { x: 862, y: 222 },
        { x: 846, y: 152 },
        { x: 822, y: 82 },
      ],
    ];

    // Rocky shelf hosting the tide pools (central promontory + small aprons on headlands)
    this.rockShelf = [
      { x: 390, y: 118 },
      { x: 448, y: 102 },
      { x: 530, y: 98 },
      { x: 604, y: 118 },
      { x: 634, y: 174 },
      { x: 632, y: 242 },
      { x: 604, y: 298 },
      { x: 540, y: 318 },
      { x: 462, y: 310 },
      { x: 408, y: 274 },
      { x: 382, y: 214 },
      { x: 378, y: 158 },
    ];

    // Tide pools carved into the central rocky shelf
    this.tidePools = [
      {
        x: 446,
        y: 176,
        rx: 42,
        ry: 27,
        rot: -0.18,
        deepColor: "#0e7c8a",
        midColor: "#24b6b8",
        shallowColor: "#75e3d7",
        seed: 11,
      },
      {
        x: 526,
        y: 222,
        rx: 56,
        ry: 34,
        rot: 0.1,
        deepColor: "#0b6a8d",
        midColor: "#1da8bd",
        shallowColor: "#6be1dc",
        seed: 23,
      },
      {
        x: 458,
        y: 256,
        rx: 32,
        ry: 21,
        rot: 0.28,
        deepColor: "#127d75",
        midColor: "#2ec2a9",
        shallowColor: "#86ebd4",
        seed: 37,
      },
      {
        x: 576,
        y: 162,
        rx: 34,
        ry: 22,
        rot: -0.25,
        deepColor: "#116f95",
        midColor: "#2eb4cf",
        shallowColor: "#8be6ee",
        seed: 51,
      },
      {
        x: 582,
        y: 266,
        rx: 27,
        ry: 18,
        rot: 0.22,
        deepColor: "#148085",
        midColor: "#3bc6c0",
        shallowColor: "#92eae1",
        seed: 73,
      },
      {
        x: 92,
        y: 264,
        rx: 26,
        ry: 15,
        rot: 0.12,
        deepColor: "#127785",
        midColor: "#34bcc4",
        shallowColor: "#8ce5e3",
        seed: 89,
      },
    ];

    // Precompute organic polygon points for each tide pool
    for (const pool of this.tidePools) {
      pool.points = this._makeOrganicBlob(pool.x, pool.y, pool.rx, pool.ry, pool.rot, 16, pool.seed);
      pool.innerPoints = this._makeOrganicBlob(pool.x, pool.y + 1, pool.rx * 0.84, pool.ry * 0.82, pool.rot, 16, pool.seed + 5);
    }

    // Coastal boulders, sea stacks (framing coves), and shoreline rocks
    this.rocks = [
      // Left headland / West Cove mouth sea stacks
      { x: 142, y: 292, rx: 30, ry: 22, rot: 0.2, kind: "stack", moss: true, foam: true },
      { x: 176, y: 318, rx: 19, ry: 14, rot: -0.35, kind: "stack", moss: false, foam: true },
      { x: 112, y: 318, rx: 22, ry: 15, rot: 0.1, kind: "stack", moss: false, foam: true },
      { x: 162, y: 215, rx: 18, ry: 13, rot: -0.2, kind: "land", moss: true, foam: false },
      { x: 52, y: 256, rx: 20, ry: 13, rot: 0.15, kind: "land", moss: true, foam: false },
      { x: 26, y: 288, rx: 15, ry: 11, rot: -0.1, kind: "land", moss: false, foam: true },

      // West Cove accents
      { x: 212, y: 158, rx: 14, ry: 10, rot: 0.4, kind: "land", moss: false, foam: false },
      { x: 344, y: 124, rx: 17, ry: 11, rot: -0.25, kind: "land", moss: true, foam: false },
      { x: 366, y: 166, rx: 14, ry: 10, rot: 0.15, kind: "land", moss: false, foam: false },

      // Central tide-pool shelf framing rocks
      { x: 392, y: 248, rx: 22, ry: 15, rot: 0.3, kind: "land", moss: true, foam: true },
      { x: 406, y: 292, rx: 18, ry: 13, rot: -0.2, kind: "stack", moss: false, foam: true },
      { x: 488, y: 140, rx: 18, ry: 12, rot: -0.15, kind: "land", moss: true, foam: false },
      { x: 534, y: 132, rx: 15, ry: 11, rot: 0.25, kind: "land", moss: true, foam: false },
      { x: 506, y: 314, rx: 20, ry: 13, rot: 0.08, kind: "stack", moss: false, foam: true },
      { x: 618, y: 286, rx: 22, ry: 16, rot: -0.28, kind: "stack", moss: true, foam: true },
      { x: 626, y: 218, rx: 16, ry: 12, rot: 0.2, kind: "land", moss: false, foam: false },
      { x: 540, y: 288, rx: 11, ry: 8, rot: 0.3, kind: "land", moss: false, foam: false },
      { x: 496, y: 176, rx: 10, ry: 7, rot: -0.4, kind: "land", moss: false, foam: false },

      // East Cove & Right Headland sea stacks
      { x: 656, y: 320, rx: 18, ry: 12, rot: 0.22, kind: "stack", moss: false, foam: true },
      { x: 684, y: 142, rx: 15, ry: 10, rot: -0.18, kind: "land", moss: false, foam: false },
      { x: 786, y: 134, rx: 19, ry: 12, rot: 0.35, kind: "land", moss: true, foam: false },
      { x: 834, y: 294, rx: 29, ry: 20, rot: -0.16, kind: "stack", moss: true, foam: true },
      { x: 812, y: 332, rx: 19, ry: 13, rot: 0.28, kind: "stack", moss: false, foam: true },
      { x: 892, y: 306, rx: 25, ry: 17, rot: 0.12, kind: "stack", moss: true, foam: true },
      { x: 928, y: 274, rx: 21, ry: 14, rot: -0.32, kind: "land", moss: true, foam: false },

      // Dramatic offshore sea stacks
      { x: 264, y: 378, rx: 24, ry: 15, rot: -0.14, kind: "stack", moss: false, foam: true },
      { x: 292, y: 392, rx: 12, ry: 9, rot: 0.3, kind: "stack", moss: false, foam: true },
      { x: 742, y: 388, rx: 26, ry: 17, rot: 0.18, kind: "stack", moss: false, foam: true },
      { x: 774, y: 368, rx: 14, ry: 10, rot: -0.25, kind: "stack", moss: false, foam: true },
      { x: 468, y: 416, rx: 19, ry: 12, rot: 0.08, kind: "stack", moss: false, foam: true },
    ];

    for (const rock of this.rocks) {
      rock.points = this._makeOrganicBlob(
        rock.x,
        rock.y,
        rock.rx,
        rock.ry,
        rock.rot,
        10,
        Math.floor(rock.x * 7 + rock.y * 13)
      );
      rock.topPoints = this._makeOrganicBlob(
        rock.x - rock.rx * 0.14,
        rock.y - rock.ry * 0.16,
        rock.rx * 0.62,
        rock.ry * 0.54,
        rock.rot,
        9,
        Math.floor(rock.x * 11 + rock.y * 3)
      );
    }

    // Submerged reef rocks visible under clear turquoise water
    this.submergedRocks = [
      { x: 248, y: 246, rx: 22, ry: 14, rot: 0.25 },
      { x: 318, y: 218, rx: 18, ry: 12, rot: -0.2 },
      { x: 288, y: 290, rx: 26, ry: 15, rot: 0.1 },
      { x: 356, y: 332, rx: 20, ry: 13, rot: -0.3 },
      { x: 422, y: 362, rx: 24, ry: 14, rot: 0.15 },
      { x: 548, y: 372, rx: 28, ry: 15, rot: -0.18 },
      { x: 608, y: 348, rx: 20, ry: 13, rot: 0.22 },
      { x: 696, y: 242, rx: 20, ry: 13, rot: -0.14 },
      { x: 758, y: 226, rx: 17, ry: 11, rot: 0.28 },
      { x: 718, y: 306, rx: 25, ry: 14, rot: 0.08 },
      { x: 792, y: 284, rx: 18, ry: 12, rot: -0.24 },
      { x: 118, y: 384, rx: 32, ry: 18, rot: 0.12 },
      { x: 642, y: 422, rx: 28, ry: 16, rot: -0.15 },
      { x: 862, y: 386, rx: 26, ry: 15, rot: 0.2 },
      { x: 348, y: 448, rx: 30, ry: 16, rot: 0.1 },
    ];

    for (const sr of this.submergedRocks) {
      sr.points = this._makeOrganicBlob(sr.x, sr.y, sr.rx, sr.ry, sr.rot, 10, Math.floor(sr.x * 5 + sr.y * 9));
    }

    // Coastal sea grass tufts
    this.grassTufts = [];
    const grassZones = [
      { x: 16, y: 50, rx: 125, ry: 120, count: 24 },
      { x: 405, y: 22, rx: 180, ry: 55, count: 16 },
      { x: 842, y: 35, rx: 105, ry: 140, count: 20 },
    ];
    for (const z of grassZones) {
      for (let i = 0; i < z.count; i++) {
        this.grassTufts.push({
          x: z.x + this.rng() * z.rx,
          y: z.y + this.rng() * z.ry,
          blades: 3 + Math.floor(this.rng() * 3),
          size: 7 + this.rng() * 7,
          phase: this.rng() * Math.PI * 2,
          hueShift: (this.rng() - 0.5) * 14,
        });
      }
    }

    // Decorative tide-pool starfish & anemones
    this.starfish = [
      { x: 428, y: 170, r: 7, color: "#ef6b4c", rot: 0.2 },
      { x: 546, y: 238, r: 8, color: "#f59e0b", rot: 1.1 },
      { x: 492, y: 214, r: 6.5, color: "#e85d75", rot: 2.3 },
      { x: 468, y: 262, r: 6, color: "#d97706", rot: 0.6 },
      { x: 584, y: 158, r: 7, color: "#a855f7", rot: 1.8 },
      { x: 572, y: 270, r: 5.5, color: "#f97316", rot: 0.9 },
      { x: 96, y: 265, r: 5, color: "#ef6b4c", rot: 1.4 },
    ];

    this.anemones = [
      { x: 458, y: 184, r: 7, color: "#f472b6", phase: 0.3 },
      { x: 438, y: 186, r: 5.5, color: "#34d399", phase: 1.9 },
      { x: 512, y: 205, r: 8, color: "#fb7185", phase: 0.8 },
      { x: 556, y: 216, r: 6.5, color: "#c084fc", phase: 2.4 },
      { x: 446, y: 252, r: 6, color: "#f472b6", phase: 1.2 },
      { x: 564, y: 168, r: 6, color: "#2dd4bf", phase: 3.1 },
      { x: 590, y: 260, r: 5.5, color: "#fb7185", phase: 0.5 },
      { x: 84, y: 262, r: 5, color: "#c084fc", phase: 2.0 },
    ];

    // Pre-generate sunlit water sparkle positions across ocean & coves
    this.sparkles = [];
    for (let i = 0; i < 65; i++) {
      this.sparkles.push({
        x: 30 + this.rng() * (W - 60),
        y: 160 + this.rng() * (H - 180),
        phase: this.rng() * Math.PI * 2,
        speed: 0.9 + this.rng() * 1.4,
        size: 1.2 + this.rng() * 1.9,
      });
    }

    // Animated drifting current flow particles (visualize ocean currents & cove calm)
    this.currentParticles = [];
    for (let i = 0; i < 58; i++) {
      this.currentParticles.push({
        x: 20 + this.rng() * (W - 40),
        y: 250 + this.rng() * (H - 265),
        life: this.rng(),
        speedScale: 0.75 + this.rng() * 0.6,
        length: 12 + this.rng() * 18,
      });
    }

    // Rotating water currents / whirlpool eddies along challenging track sections
    // dir: 1 = clockwise, -1 = counter-clockwise
    this.whirlpools = [
      { x: 586, y: 474, radius: 66, strength: 68, dir: -1, pull: 16, phase: 0.0 }, // Deepwater Vortex
      { x: 804, y: 396, radius: 52, strength: 58, dir: 1, pull: 14, phase: 1.7 },  // East Channel Eddy
      { x: 232, y: 396, radius: 54, strength: 62, dir: -1, pull: 15, phase: 3.1 }, // West Stack Maelstrom
    ];
  }

  _initEntities() {
    // Tiny fish swimming inside the sheltered coves and larger tide pools
    this.fish = [
      // West cove calm swimmers
      { cx: 282, cy: 206, rx: 46, ry: 22, angle: 0.2, speed: 0.42, size: 5.5, color: "#fbbf24" },
      { cx: 294, cy: 218, rx: 38, ry: 18, angle: 1.1, speed: 0.38, size: 4.5, color: "#f8fafc" },
      { cx: 260, cy: 236, rx: 34, ry: 16, angle: 3.4, speed: 0.35, size: 5, color: "#fb923c" },
      // East cove calm swimmers
      { cx: 734, cy: 212, rx: 42, ry: 20, angle: 0.6, speed: 0.46, size: 5.5, color: "#fde047" },
      { cx: 724, cy: 226, rx: 36, ry: 16, angle: 2.2, speed: 0.41, size: 4.5, color: "#7dd3fc" },
      // Tide pool minnows
      { cx: 526, cy: 222, rx: 24, ry: 12, angle: 0.0, speed: 0.65, size: 3.6, color: "#fef08a" },
      { cx: 522, cy: 226, rx: 18, ry: 9, angle: 2.5, speed: 0.72, size: 3.2, color: "#fed7aa" },
      { cx: 446, cy: 176, rx: 18, ry: 9, angle: 1.5, speed: 0.58, size: 3.2, color: "#bae6fd" },
    ];

    // Soaring coastal gulls
    this.gulls = [
      { x: 180, y: 120, speed: 24, drift: 10, phase: 0.4, scale: 1.0 },
      { x: 640, y: 310, speed: 19, drift: 14, phase: 2.1, scale: 0.85 },
      { x: 410, y: 420, speed: 28, drift: 8, phase: 4.0, scale: 0.75 },
    ];
  }

  _makeOrganicBlob(cx, cy, rx, ry, rot, segments, seed) {
    const rng = this._createRng(seed);
    const pts = [];
    const cos = Math.cos(rot);
    const sin = Math.sin(rot);

    for (let i = 0; i < segments; i++) {
      const a = (i / segments) * Math.PI * 2;
      const wobble = 0.86 + rng() * 0.24;
      const lx = Math.cos(a) * rx * wobble;
      const ly = Math.sin(a) * ry * wobble;
      pts.push({
        x: cx + lx * cos - ly * sin,
        y: cy + lx * sin + ly * cos,
      });
    }
    return pts;
  }

  _traceSmoothClosedPath(ctx, points) {
    const len = points.length;
    if (len < 3) return;
    ctx.beginPath();
    const firstMidX = (points[len - 1].x + points[0].x) / 2;
    const firstMidY = (points[len - 1].y + points[0].y) / 2;
    ctx.moveTo(firstMidX, firstMidY);
    for (let i = 0; i < len; i++) {
      const p = points[i];
      const next = points[(i + 1) % len];
      const midX = (p.x + next.x) / 2;
      const midY = (p.y + next.y) / 2;
      ctx.quadraticCurveTo(p.x, p.y, midX, midY);
    }
    ctx.closePath();
  }

  _traceShorelinePath(ctx, yOffset = 0, extraTop = false) {
    const pts = this.shoreline;
    ctx.beginPath();
    if (extraTop) {
      ctx.moveTo(-40, -40);
      ctx.lineTo(this.width + 40, -40);
      ctx.lineTo(pts[pts.length - 1].x, pts[pts.length - 1].y + yOffset);
      for (let i = pts.length - 1; i > 0; i--) {
        const p = pts[i];
        const prev = pts[i - 1];
        const midX = (p.x + prev.x) / 2;
        const midY = (p.y + prev.y) / 2 + yOffset;
        ctx.quadraticCurveTo(p.x, p.y + yOffset, midX, midY);
      }
      ctx.lineTo(pts[0].x, pts[0].y + yOffset);
      ctx.closePath();
    } else {
      ctx.moveTo(pts[0].x, pts[0].y + yOffset);
      for (let i = 1; i < pts.length - 1; i++) {
        const p = pts[i];
        const next = pts[i + 1];
        const midX = (p.x + next.x) / 2;
        const midY = (p.y + next.y) / 2 + yOffset;
        ctx.quadraticCurveTo(p.x, p.y + yOffset, midX, midY);
      }
      const last = pts[pts.length - 1];
      ctx.lineTo(last.x, last.y + yOffset);
    }
  }

  _bakeStaticTerrain() {
    const ctx = this.staticCtx;
    const W = this.width;
    const H = this.height;
    const C = this.config.COLORS;

    ctx.clearRect(0, 0, W, H);

    // 1. Deep-to-shallow ocean backdrop
    const oceanGrad = ctx.createLinearGradient(0, 120, 0, H);
    oceanGrad.addColorStop(0.0, "#38c5c4");
    oceanGrad.addColorStop(0.28, "#1fa3b1");
    oceanGrad.addColorStop(0.55, "#107391");
    oceanGrad.addColorStop(0.82, "#0a4c70");
    oceanGrad.addColorStop(1.0, C.DEEP_OCEAN);
    ctx.fillStyle = oceanGrad;
    ctx.fillRect(0, 0, W, H);

    // Bright shallow sandbar halos inside both sheltered coves
    this._drawRadialGlow(ctx, 290, 200, 165, "rgba(104, 228, 212, 0.55)");
    this._drawRadialGlow(ctx, 738, 210, 150, "rgba(104, 228, 212, 0.5)");
    this._drawRadialGlow(ctx, 510, 325, 190, "rgba(56, 196, 198, 0.28)");

    // Subtle sandy seabed ripples in the shallow coves
    ctx.save();
    ctx.strokeStyle = "rgba(255, 248, 225, 0.14)";
    ctx.lineWidth = 2;
    for (let y = 148; y < 320; y += 16) {
      ctx.beginPath();
      for (let x = 180; x <= 400; x += 20) {
        const wy = y + Math.sin(x * 0.05 + y * 0.08) * 3;
        if (x === 180) ctx.moveTo(x, wy);
        else ctx.lineTo(x, wy);
      }
      ctx.stroke();

      ctx.beginPath();
      for (let x = 635; x <= 835; x += 20) {
        const wy = y + Math.sin(x * 0.05 - y * 0.07) * 3;
        if (x === 635) ctx.moveTo(x, wy);
        else ctx.lineTo(x, wy);
      }
      ctx.stroke();
    }
    ctx.restore();

    // 2. Submerged reef rocks (baked beneath waves)
    for (const sr of this.submergedRocks) {
      ctx.save();
      this._traceSmoothClosedPath(ctx, sr.points);
      ctx.fillStyle = "rgba(8, 52, 76, 0.48)";
      ctx.fill();
      ctx.lineWidth = 2;
      ctx.strokeStyle = "rgba(116, 226, 224, 0.24)";
      ctx.stroke();
      ctx.restore();
    }

    // 3. Soft sandy wet apron just below the shoreline
    this._traceShorelinePath(ctx, 18, true);
    ctx.fillStyle = "rgba(163, 188, 166, 0.32)";
    ctx.fill();

    // 4. Wet sand band
    this._traceShorelinePath(ctx, 5, true);
    const wetSandGrad = ctx.createLinearGradient(0, 80, 0, 320);
    wetSandGrad.addColorStop(0, "#d4bb8e");
    wetSandGrad.addColorStop(1, C.WET_SAND);
    ctx.fillStyle = wetSandGrad;
    ctx.fill();

    // 5. Dry sunlit golden sand beach
    this._traceShorelinePath(ctx, -18, true);
    const drySandGrad = ctx.createLinearGradient(0, 0, 0, 290);
    drySandGrad.addColorStop(0, C.LIGHT_SAND);
    drySandGrad.addColorStop(0.65, C.DRY_SAND);
    drySandGrad.addColorStop(1, "#cfb385");
    ctx.fillStyle = drySandGrad;
    ctx.fill();

    // Subtle sand grain speckles clipped to landmass
    ctx.save();
    this._traceShorelinePath(ctx, 2, true);
    ctx.clip();
    const sandRng = this._createRng(909);
    for (let i = 0; i < 1600; i++) {
      const sx = sandRng() * W;
      const sy = sandRng() * 320;
      ctx.fillStyle =
        i % 3 === 0 ? "rgba(255, 250, 235, 0.38)" : "rgba(128, 98, 62, 0.16)";
      ctx.fillRect(sx, sy, 1.5, 1.5);
    }

    // Tiny scattered beach shells & pebbles inside the sheltered coves
    for (let i = 0; i < 70; i++) {
      const px = i < 35 ? 185 + sandRng() * 195 : 640 + sandRng() * 185;
      const py = 70 + sandRng() * 82;
      ctx.beginPath();
      ctx.arc(px, py, 1.2 + sandRng() * 2.1, 0, Math.PI * 2);
      ctx.fillStyle =
        i % 4 === 0 ? "rgba(255, 240, 224, 0.72)" : "rgba(130, 114, 96, 0.42)";
      ctx.fill();
    }
    ctx.restore();

    // 6. Central rocky tide-pool shelf (warm coastal granite slab)
    ctx.save();
    ctx.shadowColor = "rgba(10, 38, 56, 0.36)";
    ctx.shadowBlur = 14;
    ctx.shadowOffsetY = 6;
    this._traceSmoothClosedPath(ctx, this.rockShelf);
    const shelfGrad = ctx.createLinearGradient(390, 100, 620, 310);
    shelfGrad.addColorStop(0, "#8d928f");
    shelfGrad.addColorStop(0.5, "#747b7d");
    shelfGrad.addColorStop(1, "#576168");
    ctx.fillStyle = shelfGrad;
    ctx.fill();
    ctx.restore();

    // Shelf texture cracks & warm sunlit ledges
    ctx.save();
    this._traceSmoothClosedPath(ctx, this.rockShelf);
    ctx.clip();
    const shelfRng = this._createRng(404);
    for (let i = 0; i < 340; i++) {
      const rx = 380 + shelfRng() * 260;
      const ry = 100 + shelfRng() * 220;
      ctx.fillStyle =
        i % 2 === 0 ? "rgba(235, 232, 220, 0.14)" : "rgba(38, 48, 56, 0.18)";
      ctx.beginPath();
      ctx.ellipse(rx, ry, 2 + shelfRng() * 8, 1 + shelfRng() * 4, shelfRng() * Math.PI, 0, Math.PI * 2);
      ctx.fill();
    }
    // Subtle dark crevices radiating across the shelf
    ctx.strokeStyle = "rgba(32, 42, 50, 0.25)";
    ctx.lineWidth = 1.2;
    for (let i = 0; i < 14; i++) {
      const x1 = 395 + shelfRng() * 225;
      const y1 = 115 + shelfRng() * 185;
      ctx.beginPath();
      ctx.moveTo(x1, y1);
      ctx.lineTo(x1 + (shelfRng() - 0.5) * 44, y1 + (shelfRng() - 0.5) * 32);
      ctx.stroke();
    }
    // Rim highlight on top-left edge
    this._traceSmoothClosedPath(ctx, this.rockShelf);
    ctx.strokeStyle = "rgba(240, 240, 228, 0.22)";
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.restore();

    // 7. Tide pool stone basins (recessed rock walls + jewel water base)
    for (const pool of this.tidePools) {
      // Outer damp rock collar
      ctx.save();
      this._traceSmoothClosedPath(ctx, pool.points);
      ctx.fillStyle = "#3f4a54";
      ctx.fill();
      ctx.lineWidth = 3;
      ctx.strokeStyle = "rgba(28, 36, 44, 0.55)";
      ctx.stroke();

      // Jewel-toned water gradient
      this._traceSmoothClosedPath(ctx, pool.innerPoints);
      const pg = ctx.createRadialGradient(
        pool.x - pool.rx * 0.2,
        pool.y - pool.ry * 0.2,
        2,
        pool.x,
        pool.y,
        pool.rx * 0.95
      );
      pg.addColorStop(0, pool.shallowColor);
      pg.addColorStop(0.55, pool.midColor);
      pg.addColorStop(1, pool.deepColor);
      ctx.fillStyle = pg;
      ctx.fill();

      // Inner shadow along top-left rim for depth
      ctx.clip();
      ctx.strokeStyle = "rgba(5, 28, 38, 0.42)";
      ctx.lineWidth = 6;
      this._traceSmoothClosedPath(ctx, pool.innerPoints);
      ctx.stroke();

      // Tiny pebbles resting on the bottom of each tide pool
      const pRng = this._createRng(pool.seed * 17);
      for (let i = 0; i < 12; i++) {
        const px = pool.x + (pRng() - 0.5) * pool.rx * 1.15;
        const py = pool.y + (pRng() - 0.5) * pool.ry * 1.1;
        ctx.beginPath();
        ctx.arc(px, py, 1.4 + pRng() * 2.5, 0, Math.PI * 2);
        ctx.fillStyle =
          i % 3 === 0 ? "rgba(220, 232, 224, 0.45)" : "rgba(18, 52, 62, 0.35)";
        ctx.fill();
      }
      ctx.restore();
    }

    // 8. Elevated coastal cliffs & grassy headland plateaus
    for (const cliff of this.cliffs) {
      // Cliff drop shadow
      ctx.save();
      ctx.shadowColor = "rgba(22, 32, 40, 0.38)";
      ctx.shadowBlur = 12;
      ctx.shadowOffsetX = 4;
      ctx.shadowOffsetY = 6;
      this._traceSmoothClosedPath(ctx, cliff);
      const rockGrad = ctx.createLinearGradient(0, 0, 0, 240);
      rockGrad.addColorStop(0, C.CLIFF_LIGHT);
      rockGrad.addColorStop(0.6, C.CLIFF_MID);
      rockGrad.addColorStop(1, C.CLIFF_DARK);
      ctx.fillStyle = rockGrad;
      ctx.fill();
      ctx.restore();

      // Inset grassy crown
      ctx.save();
      const cx = cliff.reduce((sum, p) => sum + p.x, 0) / cliff.length;
      const cy = cliff.reduce((sum, p) => sum + p.y, 0) / cliff.length;
      const crown = cliff.map((p) => ({
        x: p.x < 0 || p.x > W ? p.x : p.x + (cx - p.x) * 0.14,
        y: p.y < 0 ? p.y : p.y + (cy - p.y) * 0.18 - 6,
      }));
      this._traceSmoothClosedPath(ctx, crown);
      const grassGrad = ctx.createLinearGradient(0, 0, 0, 220);
      grassGrad.addColorStop(0, C.GRASS_LIGHT);
      grassGrad.addColorStop(0.55, C.GRASS_MID);
      grassGrad.addColorStop(1, C.GRASS_DARK);
      ctx.fillStyle = grassGrad;
      ctx.fill();
      ctx.strokeStyle = "rgba(38, 66, 44, 0.35)";
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.restore();
    }

    // 9. Static rock shadows & faceted boulders
    for (const rock of this.rocks) {
      this._drawRock(ctx, rock);
    }

    // 10. Tide-pool starfish (static resting position)
    for (const s of this.starfish) {
      this._drawStarfish(ctx, s);
    }
  }

  _drawRadialGlow(ctx, x, y, r, color) {
    const g = ctx.createRadialGradient(x, y, 8, x, y, r);
    g.addColorStop(0, color);
    g.addColorStop(1, "rgba(0,0,0,0)");
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }

  _drawRock(ctx, rock) {
    // Ground / water shadow
    ctx.save();
    ctx.translate(4, 6);
    this._traceSmoothClosedPath(ctx, rock.points);
    ctx.fillStyle = rock.kind === "stack" ? "rgba(4, 28, 46, 0.42)" : "rgba(24, 34, 42, 0.32)";
    ctx.fill();
    ctx.restore();

    // Base boulder body
    ctx.save();
    this._traceSmoothClosedPath(ctx, rock.points);
    const rg = ctx.createLinearGradient(
      rock.x - rock.rx,
      rock.y - rock.ry,
      rock.x + rock.rx,
      rock.y + rock.ry
    );
    rg.addColorStop(0, "#9aa0a3");
    rg.addColorStop(0.5, "#687078");
    rg.addColorStop(1, "#3b4550");
    ctx.fillStyle = rg;
    ctx.fill();
    ctx.strokeStyle = "rgba(28, 36, 44, 0.48)";
    ctx.lineWidth = 1.2;
    ctx.stroke();

    // Sunlit top facet
    this._traceSmoothClosedPath(ctx, rock.topPoints);
    ctx.fillStyle = "rgba(226, 224, 214, 0.28)";
    ctx.fill();

    // Subtle coastal lichen / moss patch
    if (rock.moss) {
      ctx.beginPath();
      ctx.ellipse(
        rock.x - rock.rx * 0.22,
        rock.y - rock.ry * 0.22,
        rock.rx * 0.34,
        rock.ry * 0.22,
        rock.rot,
        0,
        Math.PI * 2
      );
      ctx.fillStyle = "rgba(98, 146, 92, 0.48)";
      ctx.fill();
    }
    ctx.restore();
  }

  _drawStarfish(ctx, s) {
    ctx.save();
    ctx.translate(s.x, s.y);
    ctx.rotate(s.rot);
    ctx.beginPath();
    const spikes = 5;
    for (let i = 0; i < spikes * 2; i++) {
      const r = i % 2 === 0 ? s.r : s.r * 0.42;
      const a = (i / (spikes * 2)) * Math.PI * 2;
      const px = Math.cos(a) * r;
      const py = Math.sin(a) * r;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.fillStyle = s.color;
    ctx.fill();
    ctx.strokeStyle = "rgba(40, 20, 20, 0.32)";
    ctx.lineWidth = 0.8;
    ctx.stroke();
    ctx.restore();
  }

  setTideMode(mode) {
    this.tideMode = mode;
    if (mode === "low") this.tideLevel = 0.1;
    else if (mode === "mid") this.tideLevel = 0.5;
    else if (mode === "high") this.tideLevel = 0.92;
  }

  getTideLabel() {
    if (this.tideMode !== "auto") {
      return `${this.tideMode.charAt(0).toUpperCase() + this.tideMode.slice(1)}`;
    }
    if (this.tideLevel < 0.32) return "Low";
    if (this.tideLevel < 0.68) return "Mid";
    return "High";
  }

  addRipple(wx, wy) {
    // Convert world coordinates to local ocean coordinates
    const x = wx / this.scale;
    const y = wy / this.scale;
    // Only spawn water ripples over the ocean, coves, or tide pools
    const inTidePool = this.tidePools.some(
      (p) => Math.hypot((x - p.x) / p.rx, (y - p.y) / p.ry) < 1.05
    );
    const inWater = y > 130 && (y > 305 || (x > 165 && x < 395) || (x > 635 && x < 835));
    if (!inWater && !inTidePool) return;

    this.ripples.push({
      x,
      y,
      r: 4,
      maxR: inTidePool ? 24 : 52,
      alpha: 0.72,
    });
    if (this.ripples.length > 24) {
      this.ripples.shift();
    }
  }

  reset() {
    this.time = 0;
    this.ripples = [];
    this.tideLevel = this.tideMode === "low" ? 0.1 : this.tideMode === "high" ? 0.92 : 0.45;
  }

  update(dt) {
    this.time += dt;

    // Gentle automatic tide breathing
    if (this.tideMode === "auto") {
      const cycle = (this.time / this.config.TIDE_CYCLE_SECONDS) * Math.PI * 2;
      this.tideLevel = 0.5 + 0.42 * Math.sin(cycle - Math.PI / 2);
    }

    // Update interactive ripples
    for (let i = this.ripples.length - 1; i >= 0; i--) {
      const r = this.ripples[i];
      r.r += dt * (r.maxR * 0.9);
      r.alpha = Math.max(0, 0.72 * (1 - r.r / r.maxR));
      if (r.r >= r.maxR) {
        this.ripples.splice(i, 1);
      }
    }

    // Update soaring gulls
    for (const g of this.gulls) {
      g.x += g.speed * dt;
      g.y += Math.sin(this.time * 0.6 + g.phase) * g.drift * dt;
      if (g.x > this.width + 60) {
        g.x = -60;
        g.y = 85 + ((g.y + 130) % (this.height - 150));
      }
    }

    // Advect visual current streak particles using the same field that moves the boat
    for (const p of this.currentParticles) {
      const c = this._getLocalCurrent(p.x, p.y);
      p.x += (c.vx / this.scale) * dt * 1.8 * p.speedScale;
      p.y += (c.vy / this.scale) * dt * 1.8 * p.speedScale;
      p.life += dt * 0.28;

      const shoreY = this.getShorelineY(p.x);
      if (p.life >= 1 || p.x < -20 || p.x > this.width + 20 || p.y < shoreY + 18 || p.y > this.height + 10) {
        p.x = 20 + Math.random() * (this.width - 40);
        p.y = 315 + Math.random() * (this.height - 330);
        p.life = 0;
      }
    }
  }

  /**
   * Computes ocean current velocity (world px/s) from local ocean coordinates.
   * Calm inside sheltered coves; stronger longshore drift in open deep ocean
   * with gentle eddies wrapping past headland points.
   */
  _getLocalCurrent(x, y) {
    // Check sheltered cove zones (very calm water)
    const inWestCove = Math.hypot((x - 286) / 96, (y - 210) / 86) < 1;
    const inEastCove = Math.hypot((x - 734) / 92, (y - 220) / 82) < 1;
    if (inWestCove || inEastCove) {
      const swirl = Math.sin(this.time * 0.55 + x * 0.02);
      return { vx: swirl * 3.5, vy: Math.cos(this.time * 0.45 + y * 0.02) * 2.5 };
    }

    // Depth factor ramps up smoothly moving away from shore into deep ocean
    const shoreY = this.getShorelineY(x);
    const distFromShore = Math.max(0, y - shoreY);
    const depthFactor = Math.min(1, distFromShore / 160);

    // Tide subtly boosts current strength around mid-tide flood/ebb
    const tideFlow = 0.78 + Math.sin(this.tideLevel * Math.PI) * 0.38;
    const wavePulse = 1 + Math.sin(this.time * 0.6 + x * 0.008) * 0.16;

    // Gentle eastward-to-westward coastal current curving slightly onshore near headlands
    let vx = (-24 * depthFactor - 6) * tideFlow * wavePulse;
    let vy = Math.sin(x * 0.012 + this.time * 0.4) * 7.5 * depthFactor;

    // Slight funneling ripple past the central rocky promontory
    const promDx = x - 510;
    const promDy = y - 340;
    const promDist = Math.hypot(promDx, promDy);
    if (promDist < 120) {
      const boost = (1 - promDist / 120) * 18;
      vx -= boost;
      vy += (promDy > 0 ? 1 : -1) * boost * 0.25;
    }

    // Add rotating whirlpool / eddy currents (tangential swirl + gentle inward pull)
    for (const wp of this.whirlpools) {
      const dx = x - wp.x;
      const dy = y - wp.y;
      const dist = Math.hypot(dx, dy);
      if (dist < wp.radius && dist > 1) {
        const norm = dist / wp.radius;
        // Strongest swirl in the mid-ring, smoothly tapering to zero at outer rim
        const falloff = Math.sin(norm * Math.PI) * 0.85 + (1 - norm) * 0.25;
        const rx = dx / dist;
        const ry = dy / dist;
        // Perpendicular tangent vector
        const tx = -ry * wp.dir;
        const ty = rx * wp.dir;

        const tangSpeed = wp.strength * falloff * tideFlow;
        const pullSpeed = wp.pull * (1 - norm) * falloff;

        vx += tx * tangSpeed - rx * pullSpeed;
        vy += ty * tangSpeed - ry * pullSpeed;
      }
    }

    return { vx, vy };
  }

  /**
   * Returns rotational yaw torque (rad/s) exerted by nearby whirlpools on the hull.
   */
  getCurrentSpinAt(wx, wy) {
    const x = wx / this.scale;
    const y = wy / this.scale;
    let spin = 0;
    for (const wp of this.whirlpools) {
      const dist = Math.hypot(x - wp.x, y - wp.y);
      if (dist < wp.radius) {
        const falloff = 1 - dist / wp.radius;
        spin += wp.dir * falloff * falloff * 0.85;
      }
    }
    return spin;
  }

  /**
   * Public world-space ocean current velocity in world px/sec.
   */
  getCurrentAt(wx, wy) {
    return this._getLocalCurrent(wx / this.scale, wy / this.scale);
  }

  /**
   * Public world-space wave elevation, slope, and local chop intensity.
   * Calm inside sheltered coves; rolling swells in open ocean.
   */
  getWaveSample(wx, wy) {
    const x = wx / this.scale;
    const y = wy / this.scale;
    const t = this.time;

    const inWestCove = Math.hypot((x - 286) / 96, (y - 210) / 86);
    const inEastCove = Math.hypot((x - 734) / 92, (y - 220) / 82);
    const coveCalm = Math.min(1, Math.min(inWestCove, inEastCove));
    const shoreY = this.getShorelineY(x);
    const openWater = Math.min(1, Math.max(0, (y - shoreY) / 140));
    const chop = 0.28 + openWater * 0.72 * Math.max(0.28, coveCalm);

    const p1 = x * 0.025 + y * 0.042 + t * 1.65;
    const p2 = x * -0.019 + y * 0.055 + t * 2.15;
    const p3 = x * 0.048 - y * 0.022 + t * 2.75;

    const height = (Math.sin(p1) * 0.55 + Math.cos(p2) * 0.3 + Math.sin(p3) * 0.15) * chop;
    const slopeX = (Math.cos(p1) * 0.55 + Math.sin(p2) * 0.22) * chop;
    const slopeY = (Math.cos(p1) * 0.62 - Math.sin(p2) * 0.35) * chop;

    return { height, slopeX, slopeY, chop };
  }

  getShorelineY(x) {
    const pts = this.shoreline;
    if (x <= pts[0].x) return pts[0].y;
    if (x >= pts[pts.length - 1].x) return pts[pts.length - 1].y;
    for (let i = 0; i < pts.length - 1; i++) {
      const a = pts[i];
      const b = pts[i + 1];
      if (x >= a.x && x <= b.x) {
        const t = (x - a.x) / (b.x - a.x || 1);
        return a.y + (b.y - a.y) * t;
      }
    }
    return 300;
  }

  /**
   * Returns true if a circle at world (wx, wy) with given margin lies in open navigable water
   * (below the shoreline contour and clear of exposed coastal rocks/sea stacks).
   */
  isWaterNavigable(wx, wy, margin = 16) {
    const x = wx / this.scale;
    const y = wy / this.scale;
    const localMargin = margin / this.scale;
    const tideShift = (this.tideLevel - 0.5) * 14;
    const shoreY = this.getShorelineY(x) - tideShift;
    if (y - localMargin * 0.72 < shoreY + 8) {
      return false;
    }

    for (const rock of this.rocks) {
      const dx = x - rock.x;
      const dy = y - rock.y;
      const rx = rock.rx + localMargin * 0.85;
      const ry = rock.ry + localMargin * 0.85;
      if ((dx * dx) / (rx * rx) + (dy * dy) / (ry * ry) < 1) {
        return false;
      }
    }
    return true;
  }

  /**
   * Renders the scaled ocean world beneath entities (boat), then gulls above.
   * World-space entities are drawn via renderEntities(ctx) with unscaled coordinates.
   */
  render(ctx, renderEntities) {
    const t = this.time;

    // Draw scaled ocean environment layers
    ctx.save();
    ctx.scale(this.scale, this.scale);

    // 1. Static cached terrain, coves, rocky shelf, tide pools, cliffs, and boulders
    ctx.drawImage(this.staticCanvas, 0, 0);

    // 2. Animated underwater caustics in the shallow ocean & coves
    this._renderCaustics(ctx, t);

    // 3. Dynamic rolling ocean waves & shoreline foam swash driven by tideLevel
    this._renderWavesAndFoam(ctx, t);

    // 3b. Subtle drifting surface current flow streaks
    this._renderCurrentStreaks(ctx);

    // 3c. Rotating whirlpool eddies / spiral currents
    this._renderWhirlpools(ctx, t);

    // 4. Surge foam rings around exposed sea stacks & coastal rocks
    this._renderRockSurge(ctx, t);

    // 5. Living tide-pool details (anemones, concentric ripples, sky glints)
    this._renderTidePoolLife(ctx, t);

    // 6. Swimming fish in sheltered coves and tide pools
    this._renderFish(ctx, t);

    // 7. Interactive user water ripples
    this._renderRipples(ctx);

    // 8. Swaying sea grass tufts along the headland plateaus
    this._renderGrass(ctx, t);

    // 9. Sunlit surface sparkles
    this._renderSparkles(ctx, t);

    ctx.restore();

    // 10. Foreground water entities (player boat) in true world coordinates
    if (typeof renderEntities === "function") {
      renderEntities(ctx);
    }

    // 11. Soaring coastal gulls above the boat
    ctx.save();
    ctx.scale(this.scale, this.scale);
    this._renderGulls(ctx, t);
    ctx.restore();
  }

  renderScreenAtmosphere(ctx, viewWidth, viewHeight) {
    // Warm sunlit highlight drifting from top-left
    const sunGrad = ctx.createRadialGradient(120, 40, 20, 120, 40, viewWidth * 0.56);
    sunGrad.addColorStop(0, "rgba(255, 244, 210, 0.12)");
    sunGrad.addColorStop(1, "rgba(255, 244, 210, 0)");
    ctx.fillStyle = sunGrad;
    ctx.fillRect(0, 0, viewWidth, viewHeight);

    // Subtle dark edge vignette to frame the viewport
    const vig = ctx.createRadialGradient(
      viewWidth / 2,
      viewHeight / 2,
      viewWidth * 0.36,
      viewWidth / 2,
      viewHeight / 2,
      viewWidth * 0.68
    );
    vig.addColorStop(0, "rgba(0,0,0,0)");
    vig.addColorStop(1, "rgba(4, 20, 36, 0.24)");
    ctx.fillStyle = vig;
    ctx.fillRect(0, 0, viewWidth, viewHeight);
  }

  _renderCurrentStreaks(ctx) {
    ctx.save();
    ctx.lineCap = "round";
    for (const p of this.currentParticles) {
      const c = this._getLocalCurrent(p.x, p.y);
      const mag = Math.hypot(c.vx, c.vy);
      if (mag < 4) continue;
      const nx = c.vx / mag;
      const ny = c.vy / mag;
      const alpha = Math.sin(p.life * Math.PI) * 0.28 * Math.min(1, mag / 26);

      ctx.beginPath();
      ctx.moveTo(p.x - nx * p.length * 0.5, p.y - ny * p.length * 0.5);
      ctx.lineTo(p.x + nx * p.length * 0.5, p.y + ny * p.length * 0.5);
      ctx.strokeStyle = `rgba(218, 249, 255, ${alpha.toFixed(3)})`;
      ctx.lineWidth = 1.4;
      ctx.stroke();
    }
    ctx.restore();
  }

  _renderWhirlpools(ctx, t) {
    ctx.save();
    for (const wp of this.whirlpools) {
      const { x, y, radius, dir, phase } = wp;

      ctx.save();
      ctx.translate(x, y);

      // Subtle deep-water vortex depression gradient
      const depthGrad = ctx.createRadialGradient(0, 0, 2, 0, 0, radius);
      depthGrad.addColorStop(0, "rgba(3, 24, 42, 0.56)");
      depthGrad.addColorStop(0.32, "rgba(6, 56, 82, 0.34)");
      depthGrad.addColorStop(0.75, "rgba(28, 152, 172, 0.14)");
      depthGrad.addColorStop(1, "rgba(0, 0, 0, 0)");
      ctx.fillStyle = depthGrad;
      ctx.beginPath();
      ctx.arc(0, 0, radius, 0, Math.PI * 2);
      ctx.fill();

      // Rotating outer boundary ring
      ctx.beginPath();
      ctx.arc(0, 0, radius * 0.94, 0, Math.PI * 2);
      ctx.strokeStyle = "rgba(190, 244, 255, 0.22)";
      ctx.lineWidth = 1.2;
      ctx.setLineDash([6, 10]);
      ctx.lineDashOffset = -t * 18 * dir;
      ctx.stroke();
      ctx.setLineDash([]);

      // 4 animated spiral foam ribbons showing rotation direction clearly
      ctx.rotate(t * 1.45 * dir + phase);
      const arms = 4;
      ctx.lineCap = "round";
      for (let a = 0; a < arms; a++) {
        const baseAngle = (a / arms) * Math.PI * 2;
        ctx.beginPath();
        const steps = 22;
        for (let i = 0; i <= steps; i++) {
          const u = i / steps;
          const r = 6 + u * (radius * 0.86);
          const theta = baseAngle + u * 2.55 * dir;
          const px = Math.cos(theta) * r;
          const py = Math.sin(theta) * r;
          if (i === 0) ctx.moveTo(px, py);
          else ctx.lineTo(px, py);
        }
        ctx.strokeStyle = a % 2 === 0 ? "rgba(232, 250, 255, 0.42)" : "rgba(148, 236, 245, 0.28)";
        ctx.lineWidth = 2.0;
        ctx.stroke();
      }

      // Orbiting bright foam flecks spiraling toward the eye
      for (let f = 0; f < 6; f++) {
        const u = ((t * 0.35 + f / 6 + phase * 0.1) % 1);
        const r = radius * 0.88 * (1 - u) + 5;
        const theta = f * 1.05 + u * 4.2 * dir;
        ctx.fillStyle = `rgba(245, 253, 255, ${(Math.sin(u * Math.PI) * 0.65).toFixed(3)})`;
        ctx.beginPath();
        ctx.arc(Math.cos(theta) * r, Math.sin(theta) * r, 1.5, 0, Math.PI * 2);
        ctx.fill();
      }

      // Dark foaming vortex eye
      ctx.beginPath();
      ctx.arc(0, 0, 7, 0, Math.PI * 2);
      ctx.fillStyle = "rgba(2, 18, 34, 0.62)";
      ctx.fill();
      ctx.strokeStyle = "rgba(218, 248, 255, 0.48)";
      ctx.lineWidth = 1.4;
      ctx.stroke();

      ctx.restore();
    }
    ctx.restore();
  }

  _renderCaustics(ctx, t) {
    ctx.save();
    // Clip to water region below shoreline + tide rise
    const tideShift = (this.tideLevel - 0.5) * 14;
    ctx.beginPath();
    ctx.moveTo(-20, this.height + 20);
    ctx.lineTo(this.width + 20, this.height + 20);
    const pts = this.shoreline;
    ctx.lineTo(pts[pts.length - 1].x, pts[pts.length - 1].y - tideShift);
    for (let i = pts.length - 1; i > 0; i--) {
      const p = pts[i];
      const prev = pts[i - 1];
      ctx.quadraticCurveTo(
        p.x,
        p.y - tideShift,
        (p.x + prev.x) / 2,
        (p.y + prev.y) / 2 - tideShift
      );
    }
    ctx.closePath();
    ctx.clip();

    ctx.strokeStyle = "rgba(170, 248, 245, 0.14)";
    ctx.lineWidth = 2;

    // Gentle drifting caustic ribbons
    for (let row = 0; row < 5; row++) {
      const baseY = 185 + row * 68;
      ctx.beginPath();
      for (let x = -20; x <= this.width + 20; x += 28) {
        const y =
          baseY +
          Math.sin(x * 0.018 + t * 0.9 + row * 1.4) * 10 +
          Math.cos(x * 0.032 - t * 0.6 + row) * 6;
        if (x === -20) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.stroke();
    }
    ctx.restore();
  }

  _renderWavesAndFoam(ctx, t) {
    const tideShift = (this.tideLevel - 0.5) * 18;
    const swash = Math.sin(t * 1.25) * 6;

    // Translucent high-tide swash wash hugging the shoreline
    ctx.save();
    this._traceShorelinePath(ctx, -tideShift + swash + 12, false);
    ctx.lineTo(this.width + 30, this.height + 30);
    ctx.lineTo(-30, this.height + 30);
    ctx.closePath();
    ctx.fillStyle = `rgba(38, 178, 194, ${0.14 + this.tideLevel * 0.1})`;
    ctx.fill();
    ctx.restore();

    // Primary scalloped shoreline foam crest
    ctx.save();
    ctx.lineCap = "round";
    this._traceShorelinePath(ctx, -tideShift + swash + 3, false);
    ctx.strokeStyle = "rgba(242, 251, 255, 0.68)";
    ctx.lineWidth = 5;
    ctx.stroke();

    // Secondary trailing lacy backwash foam
    const swash2 = Math.sin(t * 1.25 - 1.1) * 5;
    this._traceShorelinePath(ctx, -tideShift + swash2 + 16, false);
    ctx.strokeStyle = "rgba(218, 246, 252, 0.34)";
    ctx.lineWidth = 2.6;
    ctx.stroke();
    ctx.restore();

    // Rolling open-ocean wave bands moving softly toward shore
    ctx.save();
    for (let i = 0; i < 6; i++) {
      const progress = ((t * 0.11 + i / 6) % 1);
      const yBase = this.height + 10 - progress * 225;
      const alpha = Math.sin(progress * Math.PI) * 0.32;

      ctx.beginPath();
      for (let x = -20; x <= this.width + 20; x += 24) {
        const wy =
          yBase +
          Math.sin(x * 0.015 + t * 1.0 + i * 1.7) * 7 +
          Math.cos(x * 0.035 - t * 0.7) * 3;
        if (x === -20) ctx.moveTo(x, wy);
        else ctx.lineTo(x, wy);
      }
      ctx.strokeStyle = `rgba(232, 249, 255, ${alpha.toFixed(3)})`;
      ctx.lineWidth = 2.2 + (1 - progress) * 1.8;
      ctx.stroke();
    }
    ctx.restore();

    // Calm glassy ripple arcs tucked inside West & East sheltered coves
    ctx.save();
    ctx.strokeStyle = "rgba(240, 252, 255, 0.38)";
    ctx.lineWidth = 1.6;
    for (let i = 0; i < 3; i++) {
      const p = ((t * 0.22 + i / 3) % 1);
      const r = 42 + p * 46;
      const alpha = (1 - p) * 0.42;
      ctx.strokeStyle = `rgba(240, 252, 255, ${alpha.toFixed(3)})`;

      // West cove arc
      ctx.beginPath();
      ctx.arc(288, 130 - tideShift * 0.5, r, 0.35, Math.PI - 0.35);
      ctx.stroke();

      // East cove arc
      ctx.beginPath();
      ctx.arc(736, 146 - tideShift * 0.5, r * 0.9, 0.4, Math.PI - 0.4);
      ctx.stroke();
    }
    ctx.restore();
  }

  _renderRockSurge(ctx, t) {
    ctx.save();
    for (const rock of this.rocks) {
      if (!rock.foam) continue;
      const pulse = (Math.sin(t * 2.1 + rock.x * 0.07) + 1) * 0.5;
      const expand = 3 + pulse * 6;
      const alpha = 0.52 - pulse * 0.28;

      ctx.beginPath();
      ctx.ellipse(
        rock.x,
        rock.y + 2,
        rock.rx + expand,
        rock.ry + expand * 0.72,
        rock.rot,
        0,
        Math.PI * 2
      );
      ctx.strokeStyle = `rgba(236, 250, 255, ${alpha.toFixed(3)})`;
      ctx.lineWidth = 2.1;
      ctx.stroke();
    }
    ctx.restore();
  }

  _renderTidePoolLife(ctx, t) {
    // Swaying sea anemones
    for (const a of this.anemones) {
      const tentacles = 8;
      ctx.save();
      ctx.translate(a.x, a.y);
      for (let i = 0; i < tentacles; i++) {
        const baseAngle = (i / tentacles) * Math.PI * 2;
        const sway = Math.sin(t * 2.4 + a.phase + i * 0.7) * 0.22;
        const len = a.r + Math.sin(t * 1.8 + i) * 1.2;
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.lineTo(Math.cos(baseAngle + sway) * len, Math.sin(baseAngle + sway) * len);
        ctx.strokeStyle = a.color;
        ctx.lineWidth = 2;
        ctx.lineCap = "round";
        ctx.stroke();
      }
      ctx.beginPath();
      ctx.arc(0, 0, a.r * 0.35, 0, Math.PI * 2);
      ctx.fillStyle = "rgba(255, 245, 235, 0.85)";
      ctx.fill();
      ctx.restore();
    }

    // Subtle concentric micro-ripples & sky reflection glints inside each tide pool
    ctx.save();
    for (const pool of this.tidePools) {
      const p = (t * 0.32 + pool.seed * 0.13) % 1;
      ctx.beginPath();
      ctx.ellipse(
        pool.x,
        pool.y,
        4 + p * pool.rx * 0.62,
        3 + p * pool.ry * 0.62,
        pool.rot,
        0,
        Math.PI * 2
      );
      ctx.strokeStyle = `rgba(240, 253, 255, ${((1 - p) * 0.34).toFixed(3)})`;
      ctx.lineWidth = 1.2;
      ctx.stroke();

      // Crisp specular sky highlight on water surface
      ctx.beginPath();
      ctx.ellipse(
        pool.x - pool.rx * 0.28,
        pool.y - pool.ry * 0.28,
        pool.rx * 0.22,
        pool.ry * 0.11,
        pool.rot - 0.25,
        0,
        Math.PI * 2
      );
      ctx.fillStyle = "rgba(255, 255, 255, 0.24)";
      ctx.fill();
    }
    ctx.restore();
  }

  _renderFish(ctx, t) {
    for (const f of this.fish) {
      const theta = f.angle + t * f.speed;
      const x = f.cx + Math.cos(theta) * f.rx;
      const y = f.cy + Math.sin(theta) * f.ry;
      const vx = -Math.sin(theta) * f.rx;
      const vy = Math.cos(theta) * f.ry;
      const heading = Math.atan2(vy, vx);
      const tailWag = Math.sin(t * 10 + f.angle * 3) * 0.38;

      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(heading);

      // Soft underwater shadow
      ctx.beginPath();
      ctx.ellipse(0, 3, f.size * 0.9, f.size * 0.4, 0, 0, Math.PI * 2);
      ctx.fillStyle = "rgba(5, 32, 46, 0.28)";
      ctx.fill();

      // Fish body
      ctx.beginPath();
      ctx.ellipse(0, 0, f.size, f.size * 0.45, 0, 0, Math.PI * 2);
      ctx.fillStyle = f.color;
      ctx.fill();

      // Swishing tail fin
      ctx.beginPath();
      ctx.moveTo(-f.size * 0.75, 0);
      ctx.lineTo(-f.size * 1.55, -f.size * (0.45 + tailWag * 0.4));
      ctx.lineTo(-f.size * 1.55, f.size * (0.45 - tailWag * 0.4));
      ctx.closePath();
      ctx.fillStyle = f.color;
      ctx.fill();

      ctx.restore();
    }
  }

  _renderRipples(ctx) {
    ctx.save();
    for (const r of this.ripples) {
      ctx.beginPath();
      ctx.arc(r.x, r.y, r.r, 0, Math.PI * 2);
      ctx.strokeStyle = `rgba(242, 252, 255, ${r.alpha.toFixed(3)})`;
      ctx.lineWidth = 1.8;
      ctx.stroke();

      if (r.r > 8) {
        ctx.beginPath();
        ctx.arc(r.x, r.y, r.r * 0.6, 0, Math.PI * 2);
        ctx.strokeStyle = `rgba(210, 245, 252, ${(r.alpha * 0.55).toFixed(3)})`;
        ctx.lineWidth = 1.1;
        ctx.stroke();
      }
    }
    ctx.restore();
  }

  _renderGrass(ctx, t) {
    ctx.save();
    ctx.lineCap = "round";
    for (const tuft of this.grassTufts) {
      const breeze = Math.sin(t * 1.9 + tuft.phase + tuft.x * 0.02) * 3.2;
      for (let i = 0; i < tuft.blades; i++) {
        const spread = (i - (tuft.blades - 1) / 2) * 3.2;
        const h = tuft.size + (i % 2) * 2.5;
        ctx.beginPath();
        ctx.moveTo(tuft.x, tuft.y);
        ctx.quadraticCurveTo(
          tuft.x + spread * 0.5 + breeze * 0.5,
          tuft.y - h * 0.55,
          tuft.x + spread + breeze,
          tuft.y - h
        );
        ctx.strokeStyle = i % 2 === 0 ? "#85b570" : "#568a57";
        ctx.lineWidth = 1.6;
        ctx.stroke();
      }
    }
    ctx.restore();
  }

  _renderSparkles(ctx, t) {
    ctx.save();
    for (const sp of this.sparkles) {
      const glow = Math.max(0, Math.sin(t * sp.speed + sp.phase));
      if (glow < 0.55) continue;
      const alpha = ((glow - 0.55) / 0.45) * 0.85;
      const s = sp.size * (0.7 + glow * 0.5);

      ctx.fillStyle = `rgba(255, 253, 235, ${alpha.toFixed(3)})`;
      ctx.beginPath();
      ctx.arc(sp.x, sp.y, s, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  _renderGulls(ctx, t) {
    ctx.save();
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    for (const g of this.gulls) {
      const flap = Math.sin(t * 5.2 + g.phase) * 5.5 * g.scale;
      const w = 13 * g.scale;

      // Soft shadow cast on ocean below
      ctx.beginPath();
      ctx.moveTo(g.x - w + 18, g.y + 34 + flap * 0.4);
      ctx.quadraticCurveTo(g.x - w * 0.4 + 18, g.y + 28, g.x + 18, g.y + 34);
      ctx.quadraticCurveTo(g.x + w * 0.4 + 18, g.y + 28, g.x + w + 18, g.y + 34 + flap * 0.4);
      ctx.strokeStyle = "rgba(5, 26, 44, 0.16)";
      ctx.lineWidth = 2.6 * g.scale;
      ctx.stroke();

      // Gull wings
      ctx.beginPath();
      ctx.moveTo(g.x - w, g.y + flap);
      ctx.quadraticCurveTo(g.x - w * 0.45, g.y - 5 * g.scale, g.x, g.y);
      ctx.quadraticCurveTo(g.x + w * 0.45, g.y - 5 * g.scale, g.x + w, g.y + flap);
      ctx.strokeStyle = "rgba(255, 255, 255, 0.92)";
      ctx.lineWidth = 2.2 * g.scale;
      ctx.stroke();
    }
    ctx.restore();
  }

  _renderAtmosphere(ctx) {
    // Warm sunlit highlight drifting from top-left
    const sunGrad = ctx.createRadialGradient(120, 40, 20, 120, 40, 520);
    sunGrad.addColorStop(0, "rgba(255, 244, 210, 0.14)");
    sunGrad.addColorStop(1, "rgba(255, 244, 210, 0)");
    ctx.fillStyle = sunGrad;
    ctx.fillRect(0, 0, this.width, this.height);

    // Subtle dark edge vignette to frame the cove
    const vig = ctx.createRadialGradient(
      this.width / 2,
      this.height / 2,
      this.width * 0.36,
      this.width / 2,
      this.height / 2,
      this.width * 0.68
    );
    vig.addColorStop(0, "rgba(0,0,0,0)");
    vig.addColorStop(1, "rgba(4, 20, 36, 0.24)");
    ctx.fillStyle = vig;
    ctx.fillRect(0, 0, this.width, this.height);
  }
}
