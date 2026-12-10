/**
 * Windows 98 3D Pipes Screensaver (WebGL)
 * Triggers full-window after 60 seconds of user inactivity.
 */
(function () {
  const IDLE_TIMEOUT_MS = 60000;
  const DISMISS_GRACE_MS = 400;
  const MOUSE_MOVE_THRESHOLD_PX = 8;

  // Grid dimensions (cubic lattice)
  const GRID_X = 16;
  const GRID_Y = 12;
  const GRID_Z = 16;
  const PIPE_RADIUS = 0.22;
  const BALL_JOINT_RADIUS = PIPE_RADIUS * 1.38;
  const SEGMENT_GROW_MS = 95;
  const MAX_SEGMENTS_PER_PIPE = 55;
  const MAX_PIPES_PER_CYCLE = 6;
  const MAX_TOTAL_SEGMENTS = 220;
  const RESET_PAUSE_MS = 1400;

  // Classic Windows 98 glossy pipe palette (RGB 0..1)
  const PIPE_COLORS = [
    [0.85, 0.14, 0.14], // Crimson Red
    [0.14, 0.42, 0.90], // Cobalt Blue
    [0.14, 0.74, 0.28], // Emerald Green
    [0.94, 0.78, 0.12], // Golden Yellow
    [0.10, 0.76, 0.78], // Cyan / Teal
    [0.76, 0.20, 0.84], // Magenta / Purple
    [0.95, 0.45, 0.10], // Bright Orange
    [0.78, 0.80, 0.84], // Metallic Silver
    [0.48, 0.86, 0.18], // Lime Green
    [0.92, 0.26, 0.58]  // Hot Pink
  ];

  // 6 cardinal directions: +X, -X, +Y, -Y, +Z, -Z
  const DIRS = [
    [1, 0, 0],
    [-1, 0, 0],
    [0, 1, 0],
    [0, -1, 0],
    [0, 0, 1],
    [0, 0, -1]
  ];

  // --- Minimal 4x4 Matrix Math (Column-Major for WebGL) ---
  function mat4Identity() {
    return new Float32Array([
      1, 0, 0, 0,
      0, 1, 0, 0,
      0, 0, 1, 0,
      0, 0, 0, 1
    ]);
  }

  function mat4Multiply(a, b) {
    const out = new Float32Array(16);
    for (let c = 0; c < 4; c++) {
      const b0 = b[c * 4], b1 = b[c * 4 + 1], b2 = b[c * 4 + 2], b3 = b[c * 4 + 3];
      out[c * 4]     = a[0] * b0 + a[4] * b1 + a[8]  * b2 + a[12] * b3;
      out[c * 4 + 1] = a[1] * b0 + a[5] * b1 + a[9]  * b2 + a[13] * b3;
      out[c * 4 + 2] = a[2] * b0 + a[6] * b1 + a[10] * b2 + a[14] * b3;
      out[c * 4 + 3] = a[3] * b0 + a[7] * b1 + a[11] * b2 + a[15] * b3;
    }
    return out;
  }

  function mat4Perspective(fovyRad, aspect, near, far) {
    const f = 1.0 / Math.tan(fovyRad / 2);
    const nf = 1 / (near - far);
    const out = new Float32Array(16);
    out[0] = f / aspect;
    out[5] = f;
    out[10] = (far + near) * nf;
    out[11] = -1;
    out[14] = (2 * far * near) * nf;
    return out;
  }

  function vec3Sub(a, b) { return [a[0] - b[0], a[1] - b[1], a[2] - b[2]]; }
  function vec3Cross(a, b) {
    return [
      a[1] * b[2] - a[2] * b[1],
      a[2] * b[0] - a[0] * b[2],
      a[0] * b[1] - a[1] * b[0]
    ];
  }
  function vec3Dot(a, b) { return a[0] * b[0] + a[1] * b[1] + a[2] * b[2]; }
  function vec3Normalize(v) {
    const len = Math.hypot(v[0], v[1], v[2]) || 1;
    return [v[0] / len, v[1] / len, v[2] / len];
  }

  function mat4LookAt(eye, center, up) {
    const z = vec3Normalize(vec3Sub(eye, center));
    const x = vec3Normalize(vec3Cross(up, z));
    const y = vec3Cross(z, x);
    return new Float32Array([
      x[0], y[0], z[0], 0,
      x[1], y[1], z[1], 0,
      x[2], y[2], z[2], 0,
      -vec3Dot(x, eye), -vec3Dot(y, eye), -vec3Dot(z, eye), 1
    ]);
  }

  function mat4FromBasisAndPos(xAxis, yAxis, zAxis, pos, sx = 1, sy = 1, sz = 1) {
    return new Float32Array([
      xAxis[0] * sx, xAxis[1] * sx, xAxis[2] * sx, 0,
      yAxis[0] * sy, yAxis[1] * sy, yAxis[2] * sy, 0,
      zAxis[0] * sz, zAxis[1] * sz, zAxis[2] * sz, 0,
      pos[0],        pos[1],        pos[2],        1
    ]);
  }

  function mat4TranslateScale(pos, sx, sy, sz) {
    return new Float32Array([
      sx, 0,  0,  0,
      0,  sy, 0,  0,
      0,  0,  sz, 0,
      pos[0], pos[1], pos[2], 1
    ]);
  }

  // --- Procedural Geometry Builders ---
  // Cylinder along +Y from y=0 to y=1, radius=1
  function buildCylinderGeometry(radialSegs = 22) {
    const positions = [];
    const normals = [];
    const indices = [];

    for (let i = 0; i <= radialSegs; i++) {
      const theta = (i / radialSegs) * Math.PI * 2;
      const cos = Math.cos(theta);
      const sin = Math.sin(theta);

      // Bottom ring (y = 0)
      positions.push(cos, 0, sin);
      normals.push(cos, 0, sin);

      // Top ring (y = 1)
      positions.push(cos, 1, sin);
      normals.push(cos, 0, sin);
    }

    for (let i = 0; i < radialSegs; i++) {
      const a = i * 2;
      const b = a + 1;
      const c = a + 2;
      const d = a + 3;
      indices.push(a, c, b, b, c, d);
    }

    return { positions, normals, indices };
  }

  // Unit Sphere centered at origin, radius=1
  function buildSphereGeometry(latSegs = 14, lonSegs = 20) {
    const positions = [];
    const normals = [];
    const indices = [];

    for (let lat = 0; lat <= latSegs; lat++) {
      const theta = (lat / latSegs) * Math.PI;
      const sinT = Math.sin(theta);
      const cosT = Math.cos(theta);

      for (let lon = 0; lon <= lonSegs; lon++) {
        const phi = (lon / lonSegs) * Math.PI * 2;
        const x = Math.cos(phi) * sinT;
        const y = cosT;
        const z = Math.sin(phi) * sinT;
        positions.push(x, y, z);
        normals.push(x, y, z);
      }
    }

    for (let lat = 0; lat < latSegs; lat++) {
      for (let lon = 0; lon < lonSegs; lon++) {
        const first = lat * (lonSegs + 1) + lon;
        const second = first + lonSegs + 1;
        indices.push(first, second, first + 1);
        indices.push(second, second + 1, first + 1);
      }
    }

    return { positions, normals, indices };
  }

  // Quarter-torus elbow connecting (-0.5, 0, 0) entering along +X to (0, 0.5, 0) exiting along +Y.
  // Center of bend arc is at (-0.5, 0.5, 0) with major radius R = 0.5 and tube radius r = PIPE_RADIUS.
  function buildElbowGeometry(arcSegs = 12, tubeSegs = 20, majorR = 0.5, tubeR = PIPE_RADIUS) {
    const positions = [];
    const normals = [];
    const indices = [];

    for (let i = 0; i <= arcSegs; i++) {
      // Angle around arc center (-0.5, 0.5, 0): from -PI/2 (at -0.5, 0) to 0 (at 0, 0.5)
      const u = -Math.PI / 2 + (i / arcSegs) * (Math.PI / 2);
      const cosU = Math.cos(u);
      const sinU = Math.sin(u);
      const cx = -majorR + majorR * cosU;
      const cy = majorR + majorR * sinU;

      for (let j = 0; j <= tubeSegs; j++) {
        const v = (j / tubeSegs) * Math.PI * 2;
        const cosV = Math.cos(v);
        const sinV = Math.sin(v);

        const nx = cosU * cosV;
        const ny = sinU * cosV;
        const nz = sinV;

        positions.push(cx + tubeR * nx, cy + tubeR * ny, tubeR * nz);
        normals.push(nx, ny, nz);
      }
    }

    for (let i = 0; i < arcSegs; i++) {
      for (let j = 0; j < tubeSegs; j++) {
        const a = i * (tubeSegs + 1) + j;
        const b = a + tubeSegs + 1;
        indices.push(a, b, a + 1);
        indices.push(b, b + 1, a + 1);
      }
    }

    return { positions, normals, indices };
  }

  // Iconic Windows 98 Easter Egg: Stylized 3D Teapot mesh (lathed body + lid + spout + handle)
  function buildTeapotGeometry() {
    const positions = [];
    const normals = [];
    const indices = [];

    function appendLathe(profile, segs = 18) {
      const baseIndex = positions.length / 3;
      for (let i = 0; i < profile.length; i++) {
        const [r, y] = profile[i];
        // Compute profile tangent for smooth normals
        const prev = profile[Math.max(0, i - 1)];
        const next = profile[Math.min(profile.length - 1, i + 1)];
        const dr = next[0] - prev[0];
        const dy = next[1] - prev[1];
        let nr = dy;
        let ny = -dr;
        const len = Math.hypot(nr, ny) || 1;
        nr /= len;
        ny /= len;

        for (let j = 0; j <= segs; j++) {
          const phi = (j / segs) * Math.PI * 2;
          const cosP = Math.cos(phi);
          const sinP = Math.sin(phi);
          positions.push(r * cosP, y, r * sinP);
          normals.push(nr * cosP, ny, nr * sinP);
        }
      }
      for (let i = 0; i < profile.length - 1; i++) {
        for (let j = 0; j < segs; j++) {
          const a = baseIndex + i * (segs + 1) + j;
          const b = a + segs + 1;
          indices.push(a, a + 1, b);
          indices.push(b, a + 1, b + 1);
        }
      }
    }

    function appendTube(pathPoints, radii, tubeSegs = 12) {
      const baseIndex = positions.length / 3;
      for (let i = 0; i < pathPoints.length; i++) {
        const p = pathPoints[i];
        const prev = pathPoints[Math.max(0, i - 1)];
        const next = pathPoints[Math.min(pathPoints.length - 1, i + 1)];
        const tang = vec3Normalize(vec3Sub(next, prev));
        // Path lies in XY plane, so Z is always perpendicular
        const binorm = [0, 0, 1];
        const norm = vec3Normalize(vec3Cross(binorm, tang));
        const r = radii[i];

        for (let j = 0; j <= tubeSegs; j++) {
          const v = (j / tubeSegs) * Math.PI * 2;
          const cosV = Math.cos(v);
          const sinV = Math.sin(v);
          const nx = norm[0] * cosV + binorm[0] * sinV;
          const ny = norm[1] * cosV + binorm[1] * sinV;
          const nz = norm[2] * cosV + binorm[2] * sinV;
          positions.push(p[0] + r * nx, p[1] + r * ny, p[2] + r * nz);
          normals.push(nx, ny, nz);
        }
      }
      for (let i = 0; i < pathPoints.length - 1; i++) {
        for (let j = 0; j < tubeSegs; j++) {
          const a = baseIndex + i * (tubeSegs + 1) + j;
          const b = a + tubeSegs + 1;
          indices.push(a, b, a + 1);
          indices.push(b, b + 1, a + 1);
        }
      }
    }

    // Body + lid + knob profile [radius, y]
    appendLathe([
      [0.001, -0.34],
      [0.28, -0.34],
      [0.42, -0.20],
      [0.46, -0.02],
      [0.40, 0.16],
      [0.27, 0.26],
      [0.30, 0.30],
      [0.24, 0.32],
      [0.14, 0.36],
      [0.05, 0.38],
      [0.09, 0.43],
      [0.06, 0.48],
      [0.001, 0.49]
    ], 18);

    // Spout (+X side)
    appendTube(
      [
        [0.35, -0.08, 0],
        [0.52, -0.02, 0],
        [0.64, 0.12, 0],
        [0.72, 0.25, 0]
      ],
      [0.11, 0.085, 0.06, 0.045],
      10
    );

    // Handle (-X side)
    appendTube(
      [
        [-0.32, 0.18, 0],
        [-0.56, 0.22, 0],
        [-0.64, 0.06, 0],
        [-0.56, -0.14, 0],
        [-0.36, -0.18, 0]
      ],
      [0.055, 0.055, 0.055, 0.055, 0.055],
      10
    );

    return { positions, normals, indices };
  }

  // --- WebGL Shaders (Blinn-Phong glossy shading) ---
  const VERT_SRC = `
    attribute vec3 aPosition;
    attribute vec3 aNormal;
    uniform mat4 uProjection;
    uniform mat4 uView;
    uniform mat4 uModel;
    varying vec3 vNormal;
    varying vec3 vWorldPos;
    void main() {
      vec4 worldPos = uModel * vec4(aPosition, 1.0);
      vWorldPos = worldPos.xyz;
      vNormal = normalize(mat3(uModel) * aNormal);
      gl_Position = uProjection * uView * worldPos;
    }
  `;

  const FRAG_SRC = `
    precision mediump float;
    uniform vec3 uColor;
    uniform vec3 uCameraPos;
    varying vec3 vNormal;
    varying vec3 vWorldPos;
    void main() {
      vec3 N = normalize(vNormal);
      vec3 V = normalize(uCameraPos - vWorldPos);

      // Key light (upper-left-front)
      vec3 L1 = normalize(vec3(0.55, 0.75, 0.85));
      float diff1 = max(dot(N, L1), 0.0);
      vec3 H1 = normalize(L1 + V);
      float spec1 = pow(max(dot(N, H1), 0.0), 56.0);

      // Fill light (lower-right-back, cool tint)
      vec3 L2 = normalize(vec3(-0.65, -0.45, -0.50));
      float diff2 = max(dot(N, L2), 0.0) * 0.28;

      // Ambient
      vec3 ambient = uColor * 0.22;
      vec3 diffuse = uColor * (diff1 * 0.85 + diff2);
      vec3 specular = vec3(1.0, 1.0, 1.0) * (spec1 * 0.72);

      vec3 color = ambient + diffuse + specular;
      gl_FragColor = vec4(color, 1.0);
    }
  `;

  class PipesScreensaver {
    constructor() {
      this.idleTimeoutMs = IDLE_TIMEOUT_MS;
      this.idleTimer = null;
      this.active = false;
      this.activatedAt = 0;
      this.lastMousePos = null;

      this.overlay = null;
      this.canvas = null;
      this.gl = null;
      this.program = null;
      this.locations = null;
      this.meshes = null;
      this.rafId = null;

      // Simulation state
      this.occupied = null;
      this.drawItems = [];
      this.activePipe = null;
      this.pipeCount = 0;
      this.totalSegments = 0;
      this.colorIndex = 0;
      this.lastFrameTime = 0;
      this.resetAt = 0;

      // Camera state
      this.cameraPos = [0, 0, 22];
      this.viewMatrix = mat4Identity();
      this.projMatrix = mat4Identity();

      this._onActivity = this._onActivity.bind(this);
      this._onDismissKey = this._onDismissKey.bind(this);
      this._onDismissPointer = this._onDismissPointer.bind(this);
      this._onDismissMouseMove = this._onDismissMouseMove.bind(this);
      this._onResize = this._onResize.bind(this);
      this._onVisibilityChange = this._onVisibilityChange.bind(this);
      this._tick = this._tick.bind(this);

      this._bindIdleListeners();
      this.resetTimer();
    }

    _bindIdleListeners() {
      const activityEvents = [
        "mousemove",
        "mousedown",
        "keydown",
        "wheel",
        "touchstart",
        "touchmove",
        "pointerdown"
      ];
      activityEvents.forEach((evt) => {
        window.addEventListener(evt, this._onActivity, { passive: true, capture: true });
      });
      document.addEventListener("visibilitychange", this._onVisibilityChange);
    }

    _onActivity() {
      if (!this.active) {
        this.resetTimer();
      }
    }

    resetTimer() {
      if (this.idleTimer) {
        clearTimeout(this.idleTimer);
        this.idleTimer = null;
      }
      if (!this.active && !document.hidden) {
        this.idleTimer = setTimeout(() => {
          this.start();
        }, this.idleTimeoutMs);
      }
    }

    setIdleTimeout(ms) {
      this.idleTimeoutMs = Math.max(1000, Number(ms) || IDLE_TIMEOUT_MS);
      this.resetTimer();
    }

    isActive() {
      return this.active;
    }

    _ensureOverlay() {
      if (this.overlay) return;

      const overlay = document.createElement("div");
      overlay.id = "win98-screensaver-overlay";
      overlay.className = "win98-screensaver-overlay";
      overlay.setAttribute("aria-hidden", "true");

      const canvas = document.createElement("canvas");
      canvas.id = "win98-pipes-canvas";
      canvas.className = "win98-screensaver-canvas";
      overlay.appendChild(canvas);

      document.body.appendChild(overlay);
      this.overlay = overlay;
      this.canvas = canvas;

      this._initWebGL();
    }

    _compileShader(gl, type, source) {
      const shader = gl.createShader(type);
      gl.shaderSource(shader, source);
      gl.compileShader(shader);
      if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
        console.error("Screensaver shader compile error:", gl.getShaderInfoLog(shader));
        gl.deleteShader(shader);
        return null;
      }
      return shader;
    }

    _createMesh(gl, geo) {
      const posBuf = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, posBuf);
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(geo.positions), gl.STATIC_DRAW);

      const normBuf = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, normBuf);
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(geo.normals), gl.STATIC_DRAW);

      const idxBuf = gl.createBuffer();
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, idxBuf);
      gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint16Array(geo.indices), gl.STATIC_DRAW);

      return {
        posBuf,
        normBuf,
        idxBuf,
        count: geo.indices.length
      };
    }

    _initWebGL() {
      const gl = this.canvas.getContext("webgl", {
        antialias: true,
        alpha: false,
        depth: true,
        preserveDrawingBuffer: false
      }) || this.canvas.getContext("experimental-webgl");

      if (!gl) {
        console.warn("WebGL unavailable for 3D Pipes screensaver.");
        return;
      }

      const vs = this._compileShader(gl, gl.VERTEX_SHADER, VERT_SRC);
      const fs = this._compileShader(gl, gl.FRAGMENT_SHADER, FRAG_SRC);
      if (!vs || !fs) return;

      const program = gl.createProgram();
      gl.attachShader(program, vs);
      gl.attachShader(program, fs);
      gl.linkProgram(program);
      if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
        console.error("Screensaver shader link error:", gl.getProgramInfoLog(program));
        return;
      }

      this.gl = gl;
      this.program = program;
      this.locations = {
        aPosition: gl.getAttribLocation(program, "aPosition"),
        aNormal: gl.getAttribLocation(program, "aNormal"),
        uProjection: gl.getUniformLocation(program, "uProjection"),
        uView: gl.getUniformLocation(program, "uView"),
        uModel: gl.getUniformLocation(program, "uModel"),
        uColor: gl.getUniformLocation(program, "uColor"),
        uCameraPos: gl.getUniformLocation(program, "uCameraPos")
      };

      this.meshes = {
        cylinder: this._createMesh(gl, buildCylinderGeometry(22)),
        sphere: this._createMesh(gl, buildSphereGeometry(14, 20)),
        elbow: this._createMesh(gl, buildElbowGeometry(12, 20, 0.5, PIPE_RADIUS)),
        teapot: this._createMesh(gl, buildTeapotGeometry())
      };

      gl.enable(gl.DEPTH_TEST);
      gl.depthFunc(gl.LEQUAL);
      gl.clearColor(0, 0, 0, 1);
    }

    _onResize() {
      if (!this.canvas) return;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const width = Math.max(1, window.innerWidth);
      const height = Math.max(1, window.innerHeight);
      this.canvas.width = Math.floor(width * dpr);
      this.canvas.height = Math.floor(height * dpr);

      if (this.gl) {
        this.gl.viewport(0, 0, this.canvas.width, this.canvas.height);
        this.projMatrix = mat4Perspective(
          (48 * Math.PI) / 180,
          width / height,
          0.5,
          120
        );
      }
    }

    _onVisibilityChange() {
      if (document.hidden) {
        if (this.rafId) {
          cancelAnimationFrame(this.rafId);
          this.rafId = null;
        }
        if (this.idleTimer) {
          clearTimeout(this.idleTimer);
          this.idleTimer = null;
        }
      } else {
        if (this.active) {
          this.lastFrameTime = performance.now();
          this.rafId = requestAnimationFrame(this._tick);
        } else {
          this.resetTimer();
        }
      }
    }

    start() {
      if (this.active) return;
      if (this.idleTimer) {
        clearTimeout(this.idleTimer);
        this.idleTimer = null;
      }

      this._ensureOverlay();
      this.active = true;
      this.activatedAt = performance.now();
      this.lastMousePos = null;

      this.overlay.classList.add("active");
      this._onResize();
      this._resetCycle();

      window.addEventListener("resize", this._onResize);
      window.addEventListener("mousemove", this._onDismissMouseMove, true);
      window.addEventListener("mousedown", this._onDismissPointer, true);
      window.addEventListener("touchstart", this._onDismissPointer, { capture: true, passive: false });
      window.addEventListener("wheel", this._onDismissPointer, { capture: true, passive: false });
      window.addEventListener("keydown", this._onDismissKey, true);

      this.lastFrameTime = performance.now();
      this.rafId = requestAnimationFrame(this._tick);
    }

    stop() {
      if (!this.active) return;
      this.active = false;

      if (this.rafId) {
        cancelAnimationFrame(this.rafId);
        this.rafId = null;
      }

      if (this.overlay) {
        this.overlay.classList.remove("active");
      }

      window.removeEventListener("resize", this._onResize);
      window.removeEventListener("mousemove", this._onDismissMouseMove, true);
      window.removeEventListener("mousedown", this._onDismissPointer, true);
      window.removeEventListener("touchstart", this._onDismissPointer, true);
      window.removeEventListener("wheel", this._onDismissPointer, true);
      window.removeEventListener("keydown", this._onDismissKey, true);

      this.resetTimer();
    }

    _canDismiss() {
      return performance.now() - this.activatedAt >= DISMISS_GRACE_MS;
    }

    _onDismissMouseMove(e) {
      if (!this.active || !this._canDismiss()) return;
      if (!this.lastMousePos) {
        this.lastMousePos = { x: e.clientX, y: e.clientY };
        return;
      }
      const dx = e.clientX - this.lastMousePos.x;
      const dy = e.clientY - this.lastMousePos.y;
      if (Math.hypot(dx, dy) >= MOUSE_MOVE_THRESHOLD_PX) {
        this.stop();
      }
    }

    _onDismissPointer(e) {
      if (!this.active || !this._canDismiss()) return;
      if (e.cancelable) e.preventDefault();
      e.stopPropagation();
      this.stop();
    }

    _onDismissKey(e) {
      if (!this.active || !this._canDismiss()) return;
      e.preventDefault();
      e.stopPropagation();
      this.stop();
    }

    // --- 3D Grid & Pipe Simulation ---
    _gridIndex(x, y, z) {
      return x + y * GRID_X + z * GRID_X * GRID_Y;
    }

    _inBounds(x, y, z) {
      return x >= 0 && x < GRID_X && y >= 0 && y < GRID_Y && z >= 0 && z < GRID_Z;
    }

    _isFree(x, y, z) {
      return this._inBounds(x, y, z) && !this.occupied[this._gridIndex(x, y, z)];
    }

    _gridToWorld(x, y, z) {
      return [
        x - (GRID_X - 1) / 2,
        y - (GRID_Y - 1) / 2,
        z - (GRID_Z - 1) / 2
      ];
    }

    _resetCycle() {
      this.occupied = new Uint8Array(GRID_X * GRID_Y * GRID_Z);
      this.drawItems = [];
      this.activePipe = null;
      this.pipeCount = 0;
      this.totalSegments = 0;
      this.resetAt = 0;
      this.colorIndex = Math.floor(Math.random() * PIPE_COLORS.length);

      // Pick a classic angled perspective camera for this round
      const yaw = (Math.random() * 0.7 - 0.35) + (Math.random() < 0.5 ? 0.55 : -0.55);
      const pitch = (Math.random() * 0.4 - 0.2) + 0.25;
      const dist = 21.5;
      this.cameraPos = [
        Math.sin(yaw) * Math.cos(pitch) * dist,
        Math.sin(pitch) * dist,
        Math.cos(yaw) * Math.cos(pitch) * dist
      ];
      this.viewMatrix = mat4LookAt(this.cameraPos, [0, 0, 0], [0, 1, 0]);

      this._spawnNewPipe();
    }

    _nextColor() {
      const c = PIPE_COLORS[this.colorIndex % PIPE_COLORS.length];
      this.colorIndex = (this.colorIndex + 1 + Math.floor(Math.random() * 2)) % PIPE_COLORS.length;
      return c;
    }

    _spawnNewPipe() {
      if (this.pipeCount >= MAX_PIPES_PER_CYCLE || this.totalSegments >= MAX_TOTAL_SEGMENTS) {
        this.activePipe = null;
        this.resetAt = performance.now() + RESET_PAUSE_MS;
        return;
      }

      // Try up to 60 random grid positions for a free starting cell with at least 1 free neighbor
      let start = null;
      let startDirs = [];
      for (let attempt = 0; attempt < 60; attempt++) {
        const x = 1 + Math.floor(Math.random() * (GRID_X - 2));
        const y = 1 + Math.floor(Math.random() * (GRID_Y - 2));
        const z = 1 + Math.floor(Math.random() * (GRID_Z - 2));
        if (!this._isFree(x, y, z)) continue;

        const freeDirs = DIRS.filter((d) => this._isFree(x + d[0], y + d[1], z + d[2]));
        if (freeDirs.length > 0) {
          start = [x, y, z];
          startDirs = freeDirs;
          break;
        }
      }

      if (!start) {
        this.activePipe = null;
        this.resetAt = performance.now() + RESET_PAUSE_MS;
        return;
      }

      const color = this._nextColor();
      const dir = startDirs[Math.floor(Math.random() * startDirs.length)];
      const nextCell = [start[0] + dir[0], start[1] + dir[1], start[2] + dir[2]];

      this.occupied[this._gridIndex(start[0], start[1], start[2])] = 1;
      this.occupied[this._gridIndex(nextCell[0], nextCell[1], nextCell[2])] = 1;

      // Start cap sphere
      const startWorld = this._gridToWorld(start[0], start[1], start[2]);
      this.drawItems.push({
        mesh: "sphere",
        color,
        matrix: mat4TranslateScale(startWorld, BALL_JOINT_RADIUS, BALL_JOINT_RADIUS, BALL_JOINT_RADIUS)
      });

      this.pipeCount++;
      this.totalSegments++;

      this.activePipe = {
        color,
        from: start,
        to: nextCell,
        dir,
        progress: 0,
        segments: 1,
        // Start straight cylinder from cell center (0) to halfway or full cell
        startOffset: 0.0,
        endOffset: 1.0
      };
    }

    _makeCylinderMatrix(fromWorld, dir, startOffset, length) {
      const origin = [
        fromWorld[0] + dir[0] * startOffset,
        fromWorld[1] + dir[1] * startOffset,
        fromWorld[2] + dir[2] * startOffset
      ];
      // Build orthonormal basis where +Y = dir
      const yAxis = dir;
      const ref = Math.abs(yAxis[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0];
      const xAxis = vec3Normalize(vec3Cross(ref, yAxis));
      const zAxis = vec3Cross(xAxis, yAxis);
      return mat4FromBasisAndPos(xAxis, yAxis, zAxis, origin, PIPE_RADIUS, length, PIPE_RADIUS);
    }

    _makeElbowMatrix(cornerWorld, inDir, outDir) {
      // Elbow geometry enters from (-0.5, 0, 0) along +X and exits to (0, 0.5, 0) along +Y
      const xAxis = inDir;
      const yAxis = outDir;
      const zAxis = vec3Cross(xAxis, yAxis);
      return mat4FromBasisAndPos(xAxis, yAxis, zAxis, cornerWorld, 1, 1, 1);
    }

    _advanceActivePipe() {
      const pipe = this.activePipe;
      if (!pipe) return;

      const cur = pipe.to;
      const curWorld = this._gridToWorld(cur[0], cur[1], cur[2]);
      const fromWorld = this._gridToWorld(pipe.from[0], pipe.from[1], pipe.from[2]);

      // Determine available next directions
      const canContinue = pipe.segments < MAX_SEGMENTS_PER_PIPE && this.totalSegments < MAX_TOTAL_SEGMENTS;
      let nextDir = null;

      if (canContinue) {
        const freeDirs = DIRS.filter((d) => {
          // Never reverse directly
          if (d[0] === -pipe.dir[0] && d[1] === -pipe.dir[1] && d[2] === -pipe.dir[2]) {
            return false;
          }
          return this._isFree(cur[0] + d[0], cur[1] + d[1], cur[2] + d[2]);
        });

        if (freeDirs.length > 0) {
          const straight = freeDirs.find(
            (d) => d[0] === pipe.dir[0] && d[1] === pipe.dir[1] && d[2] === pipe.dir[2]
          );
          const turns = freeDirs.filter((d) => d !== straight);

          // ~48% chance to go straight if available, otherwise turn
          if (straight && (turns.length === 0 || Math.random() < 0.48)) {
            nextDir = straight;
          } else {
            nextDir = turns[Math.floor(Math.random() * turns.length)];
          }
        }
      }

      if (!nextDir) {
        // Commit full final cylinder and end cap
        const fullLen = pipe.endOffset - pipe.startOffset;
        this.drawItems.push({
          mesh: "cylinder",
          color: pipe.color,
          matrix: this._makeCylinderMatrix(fromWorld, pipe.dir, pipe.startOffset, fullLen)
        });
        this.drawItems.push({
          mesh: "sphere",
          color: pipe.color,
          matrix: mat4TranslateScale(curWorld, BALL_JOINT_RADIUS, BALL_JOINT_RADIUS, BALL_JOINT_RADIUS)
        });
        this._spawnNewPipe();
        return;
      }

      const isTurn = nextDir[0] !== pipe.dir[0] || nextDir[1] !== pipe.dir[1] || nextDir[2] !== pipe.dir[2];
      let nextStartOffset = 0.0;

      if (!isTurn) {
        // Straight continuation: commit full segment
        const fullLen = pipe.endOffset - pipe.startOffset;
        this.drawItems.push({
          mesh: "cylinder",
          color: pipe.color,
          matrix: this._makeCylinderMatrix(fromWorld, pipe.dir, pipe.startOffset, fullLen)
        });
        nextStartOffset = 0.0;
      } else {
        // Turn! Choose classic mixed joint: smooth elbow (~55%), ball joint (~44.99%), or rare teapot (0.01%)
        const roll = Math.random();
        if (roll < 0.55) {
          // Smooth elbow: trim incoming segment at 0.5, place elbow, start outgoing at 0.5
          const trimmedLen = 0.5 - pipe.startOffset;
          if (trimmedLen > 0.001) {
            this.drawItems.push({
              mesh: "cylinder",
              color: pipe.color,
              matrix: this._makeCylinderMatrix(fromWorld, pipe.dir, pipe.startOffset, trimmedLen)
            });
          }
          this.drawItems.push({
            mesh: "elbow",
            color: pipe.color,
            matrix: this._makeElbowMatrix(curWorld, pipe.dir, nextDir)
          });
          nextStartOffset = 0.5;
        } else if (roll < 0.9999) {
          // Classic ball joint
          const fullLen = pipe.endOffset - pipe.startOffset;
          this.drawItems.push({
            mesh: "cylinder",
            color: pipe.color,
            matrix: this._makeCylinderMatrix(fromWorld, pipe.dir, pipe.startOffset, fullLen)
          });
          this.drawItems.push({
            mesh: "sphere",
            color: pipe.color,
            matrix: mat4TranslateScale(curWorld, BALL_JOINT_RADIUS, BALL_JOINT_RADIUS, BALL_JOINT_RADIUS)
          });
          nextStartOffset = 0.0;
        } else {
          // Rare Windows 98 Utah Teapot Easter Egg!
          const fullLen = pipe.endOffset - pipe.startOffset;
          this.drawItems.push({
            mesh: "cylinder",
            color: pipe.color,
            matrix: this._makeCylinderMatrix(fromWorld, pipe.dir, pipe.startOffset, fullLen)
          });
          const s = 0.92;
          this.drawItems.push({
            mesh: "teapot",
            color: pipe.color,
            matrix: mat4TranslateScale(curWorld, s, s, s)
          });
          nextStartOffset = 0.0;
        }
      }

      const nextCell = [cur[0] + nextDir[0], cur[1] + nextDir[1], cur[2] + nextDir[2]];
      this.occupied[this._gridIndex(nextCell[0], nextCell[1], nextCell[2])] = 1;
      pipe.from = cur;
      pipe.to = nextCell;
      pipe.dir = nextDir;
      pipe.startOffset = nextStartOffset;
      pipe.endOffset = 1.0;
      pipe.progress = 0;
      pipe.segments++;
      this.totalSegments++;
    }

    _drawMesh(mesh, color, modelMatrix) {
      const gl = this.gl;
      const loc = this.locations;

      gl.uniformMatrix4fv(loc.uModel, false, modelMatrix);
      gl.uniform3fv(loc.uColor, color);

      gl.bindBuffer(gl.ARRAY_BUFFER, mesh.posBuf);
      gl.enableVertexAttribArray(loc.aPosition);
      gl.vertexAttribPointer(loc.aPosition, 3, gl.FLOAT, false, 0, 0);

      gl.bindBuffer(gl.ARRAY_BUFFER, mesh.normBuf);
      gl.enableVertexAttribArray(loc.aNormal);
      gl.vertexAttribPointer(loc.aNormal, 3, gl.FLOAT, false, 0, 0);

      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, mesh.idxBuf);
      gl.drawElements(gl.TRIANGLES, mesh.count, gl.UNSIGNED_SHORT, 0);
    }

    _render() {
      const gl = this.gl;
      if (!gl || !this.program || !this.meshes) return;

      gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
      gl.useProgram(this.program);

      gl.uniformMatrix4fv(this.locations.uProjection, false, this.projMatrix);
      gl.uniformMatrix4fv(this.locations.uView, false, this.viewMatrix);
      gl.uniform3fv(this.locations.uCameraPos, this.cameraPos);

      // Draw all committed pipe pieces
      for (let i = 0; i < this.drawItems.length; i++) {
        const item = this.drawItems[i];
        this._drawMesh(this.meshes[item.mesh], item.color, item.matrix);
      }

      // Draw currently growing segment
      if (this.activePipe) {
        const pipe = this.activePipe;
        const fromWorld = this._gridToWorld(pipe.from[0], pipe.from[1], pipe.from[2]);
        const targetLen = pipe.endOffset - pipe.startOffset;
        const curLen = Math.max(0.01, targetLen * pipe.progress);
        const mat = this._makeCylinderMatrix(fromWorld, pipe.dir, pipe.startOffset, curLen);
        this._drawMesh(this.meshes.cylinder, pipe.color, mat);
      }
    }

    _tick(now) {
      if (!this.active) return;

      const dt = Math.min(100, Math.max(0, now - this.lastFrameTime));
      this.lastFrameTime = now;

      if (this.resetAt > 0) {
        if (now >= this.resetAt) {
          this._resetCycle();
        }
      } else if (this.activePipe) {
        this.activePipe.progress += dt / SEGMENT_GROW_MS;
        if (this.activePipe.progress >= 1) {
          this._advanceActivePipe();
        }
      }

      this._render();
      this.rafId = requestAnimationFrame(this._tick);
    }
  }

  document.addEventListener("DOMContentLoaded", () => {
    window.PipesScreensaver = new PipesScreensaver();
  });
})();
