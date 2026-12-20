// Column-major rigid body transforms. Menagerie joints are at their body origins.
function robotPose(q, tree, bones, row, opacity) {
  const base = row * 256;
  for (let b = 0; b < tree.length; b++) {
    const [parent, pos, quat, type, adr, axis] = tree[b],
      i = base + b * 16,
      j = base + parent * 16;
    let [s, x, y, z] = quat,
      [a, e, h] = pos;
    if (type === 0) {
      a = q[0];
      e = q[1];
      h = q[2];
      s = q[3];
      x = q[4];
      y = q[5];
      z = q[6];
      const n = Math.hypot(s, x, y, z);
      s /= n;
      x /= n;
      y /= n;
      z /= n;
    }
    if (type === 3) {
      const t = q[adr] / 2,
        c = Math.cos(t),
        k = Math.sin(t);
      const [u, v, w] = axis.map((l) => l * k);
      [s, x, y, z] = [
        s * c - x * u - y * v - z * w,
        s * u + x * c + y * w - z * v,
        s * v + y * c + z * u - x * w,
        s * w + z * c + x * v - y * u,
      ];
    }
    const l = [
      1 - 2 * y * y - 2 * z * z,
      2 * x * y + 2 * z * s,
      2 * x * z - 2 * y * s,
      2 * x * y - 2 * z * s,
      1 - 2 * x * x - 2 * z * z,
      2 * y * z + 2 * x * s,
      2 * x * z + 2 * y * s,
      2 * y * z - 2 * x * s,
      1 - 2 * x * x - 2 * y * y,
    ];
    if (type === 2)
      for (let k = 0; k < 3; k++) {
        const u = axis[k] * q[adr];
        a += l[k * 3] * u;
        e += l[k * 3 + 1] * u;
        h += l[k * 3 + 2] * u;
      }
    for (let r = 0; r < 3; r++) {
      for (let k = 0; k < 3; k++)
        bones[i + 4 * k + r] = b
          ? bones[j + r] * l[k * 3] +
            bones[j + 4 + r] * l[k * 3 + 1] +
            bones[j + 8 + r] * l[k * 3 + 2]
          : l[k * 3 + r];
      bones[i + 12 + r] = b
        ? bones[j + 12 + r] +
          bones[j + r] * a +
          bones[j + r + 4] * e +
          bones[j + r + 8] * h
        : 0;
    }
    bones[i + 15] = opacity;
  }
}
function robotShadow(bones, go) {
  const out = 65 * 256;
  for (let k = 0; k < 256; k += 4) {
    const a = bones[k],
      b = bones[k + 1],
      c = bones[k + 2],
      offset = k % 16 === 12;
    const z = go ? -0.364 * a : offset ? -0.043 : 0;
    bones[out + k] = a - (c - z) * 0.26;
    bones[out + k + 1] = b + (c - z) * 0.21;
    bones[out + k + 2] = go
      ? -0.36397 * bones[out + k] + (offset ? 0.001 : 0)
      : z;
    bones[out + k + 3] = bones[k + 3];
  }
}
async function robotPlayer(D, deck, query) {
  const R = D.run,
    rows = R.branches,
    go = R.rig === "go2",
    mech = D.mechanism;
  const canvas = document.createElement("canvas"),
    hud = document.createElement("canvas");
  const h = hud.getContext("2d"),
    bones = new Float32Array(256 * 66);
  document.body.innerHTML = "";
  document.body.style.cssText =
    "margin:0;padding:0;background:#10100f;overflow:hidden;max-width:none;";
  document.title = "Alibi · " + (go ? "Go2 slip" : "Panda insertion");
  for (const el of [canvas, hud]) {
    el.style.cssText =
      "position:fixed;inset:0;width:100%;height:100%;touch-action:none";
    document.body.append(el);
  }
  hud.id = "instrument";
  hud.tabIndex = 0;
  hud.setAttribute(
    "aria-label",
    "Robot replay. Space to play, drag to orbit, arrow keys to scrub, number keys to switch views.",
  );
  let W,
    H,
    mobile,
    ratio,
    boxes = [],
    drag = null,
    active = false,
    since = 0;
  const mesh = await unpack(mech.mesh);
  const lab = mech.sweep;
  const base = lab ? new Float32Array(await inflateBuffer(lab.poses)) : null;
  const fine = mech.fine_sweep
    ? new Float32Array(await inflateBuffer(mech.fine_sweep.poses))
    : null;
  let sweep = R.sweep,
    buffer = base;
  let draw, engine;
  if (navigator.gpu && !query.has("gl"))
    try {
      draw = await robotGPU(canvas, mesh);
      engine = "WebGPU";
    } catch (e) {
      console.warn("WebGPU", e.message);
    }
  if (!draw) {
    draw = robotGL(canvas, mesh);
    engine = "WebGL 2";
  }
  const clamp = (x, l = 0, u = 1) => Math.max(l, Math.min(u, x));
  const mix = (a, b, k) => a + (b - a) * k;
  const dot = (a, b) => a.reduce((x, v, i) => x + v * b[i], 0);
  const N = D.time.length - 1;
  const state = {
    index: go ? 518 : 564,
    mode: 0,
    az: go ? 0.18 : 0.63,
    el: go ? 0.345 : 0.53,
    distance: go ? 1.38 : 1.292,
    center: go ? [0, 0, 0] : [0.247, -0.141, 0.426],
    swarm: 0,
    channel: go ? 20 : 12,
    detail: false,
    pick: -1,
    drawer: false,
    menu: false,
    quiz: query.has("blind"),
    answer: "",
    speed: 0.25,
    sweep: false,
    fine: false,
    trial: go ? 13 : 120,
    controls: true,
  };
  const rates = [0.1, 0.25, 0.5, 1];
  const reset = { ...state };
  const white = "#f4f7fa",
    dim = "#a8a8a1",
    red = "#d56c5d",
    mint = "#94c1a0",
    amber = "#d49a73",
    cyan = "#d4d2c7";
  const modes = ["RGB", "Wire", "Force", "Points", "Depth"];
  const alive = rows.filter((r) => r.passed).length;
  const best = rows.findIndex((r) => r.passed);
  const canGuess = alive === 1;
  if (!canGuess) state.quiz = reset.quiz = false;
  const order = rows
    .map((_, i) => i)
    .sort((a, b) => Number(rows[b].passed) - Number(rows[a].passed) || a - b);
  let animation = 0;
  function filter() {
    if (state.quiz) return;
    state.pick = -1;
    state.drawer = false;
    const start = performance.now(),
      epoch = ++animation;
    if (
      query.has("capture") ||
      matchMedia("(prefers-reduced-motion: reduce)").matches
    ) {
      state.swarm = alive;
      return;
    }
    function tick(now) {
      if (epoch !== animation) return;
      const u = clamp((now - start) / 1850);
      state.swarm = Math.round(
        rows.length - (rows.length - alive) * u * u * (3 - 2 * u),
      );
      render();
      if (u < 1) requestAnimationFrame(tick);
    }
    tick(start);
  }
  const branchAt = (i, t) => {
    const times = D.branchTime,
      values = D.paths[i];
    let l = 0,
      r = times.length - 1;
    while (l + 1 < r) {
      const k = (l + r) >> 1;
      if (times[k] > t) r = k;
      else l = k;
    }
    const u = clamp((t - times[l]) / (times[r] - times[l]));
    return values[l].map((v, j) => mix(v, values[r][j], u));
  };
  const camera = (i, pose) => {
    const q = pose || D.observed[i],
      p = go ? q.slice(0, 3) : q.slice(9, 12);
    const dist =
        state.distance *
        (mobile
          ? Math.max(
              1.15,
              ((lab && !state.sweep ? (go ? 1 : 0.82) : 1.28) * H) / W,
            )
          : 1),
      f = 1.94;
    const center = go
      ? [p[0] - 0.12, p[1], p[2] - (state.sweep ? 0.165 : 0.105)]
      : state.center;
    const a = state.az,
      b = state.el;
    const dir = [
      -Math.sin(a) * Math.cos(b),
      Math.cos(a) * Math.cos(b),
      -Math.sin(b),
    ];
    const right = [Math.cos(a), Math.sin(a), 0],
      up = [-Math.sin(a) * Math.sin(b), Math.cos(a) * Math.sin(b), Math.cos(b)];
    const cam = center.map((x, k) => x - dir[k] * dist);
    const params = new Float32Array([
      ...cam,
      0,
      ...dir,
      go ? 1 : 0,
      ...right,
      (f * H) / W,
      ...up,
      f,
      ...p,
      0,
    ]);
    function project(point) {
      const rel = point.map((v, i) => v - cam[i]);
      const z = dot(rel, dir);
      return [
        W / 2 + (dot(rel, right) * f * H) / (2 * z),
        H / 2 - (dot(rel, up) * f * H) / (2 * z),
        z,
      ];
    }
    return { params, project };
  };
  function text(
    s,
    x,
    y,
    size = 14,
    color = white,
    bold = 500,
    align = "left",
    mono = true,
  ) {
    h.font =
      bold +
      " " +
      size +
      "px " +
      (mono ? "Consolas, monospace" : '"Segoe UI", Arial, sans-serif');
    h.textAlign = align;
    h.fillStyle = color;
    h.fillText(s, x, y);
  }
  function line(x, y, u, v, c, w = 1) {
    h.strokeStyle = c;
    h.lineWidth = w;
    h.beginPath();
    h.moveTo(x, y);
    h.lineTo(u, v);
    h.stroke();
  }
  function rect(x, y, w, d, color) {
    h.fillStyle = color;
    h.fillRect(x, y, w, d);
  }
  function fade(y, t, color) {
    const g = h.createLinearGradient(0, y, 0, t);
    g.addColorStop(0, color);
    g.addColorStop(1, "#10100f00");
    rect(0, Math.min(t, y), W, Math.abs(t - y), g);
  }
  function button(s, x, y, w, action, on = false, col = white, height = 32) {
    rect(x, y, w, height, on ? "#363634f5" : "#171716dd");
    h.strokeStyle = on ? "#b0afa6" : "#50504b";
    h.lineWidth = 1;
    h.strokeRect(x + 0.5, y + 0.5, w - 1, height - 1);
    text(
      s,
      x + w / 2,
      y + height / 2 + 5,
      14,
      on ? white : col,
      on ? 700 : 400,
      "center",
    );
    boxes.push({ x, y, w, h: height, action, key: s });
  }
  function paths(project, i, n) {
    if (!n || state.quiz) return;
    h.save();
    h.lineJoin = "round";
    h.globalCompositeOperation = "source-over";
    const k = go ? 0 : 9;
    for (let j = n - 1; j >= 0; j--) {
      const a = state.pick >= 0 ? state.pick : order[j];
      const pass = rows[a]?.passed;
      const end = D.time[i],
        start = Math.max(0.3, end - 0.57);
      h.beginPath();
      for (let l = 0; l < D.branchTime.length; l++) {
        if (D.branchTime[l] < start || D.branchTime[l] > end) continue;
        const p = project(D.paths[a][l].slice(k, k + 3));
        if (p[2] > 0) h.lineTo(p[0], p[1]);
      }
      const tip = project(branchAt(a, end).slice(k, k + 3));
      h.lineTo(tip[0], tip[1]);
      h.strokeStyle = pass ? "#94c1a0cf" : n > 16 ? "#c85f4e1f" : "#c85f4e6b";
      h.lineWidth = pass ? 2.6 : 1.2;
      h.stroke();
      h.fillStyle = pass ? mint : "#c85f4e88";
      h.beginPath();
      h.arc(tip[0], tip[1], pass ? 4 : 2.2, 0, 7);
      h.fill();
    }
    h.restore();
  }
  function forces(project, i) {
    if (
      state.quiz ||
      state.mode !== 2 ||
      (state.pick >= 0 && state.pick !== best)
    )
      return;
    const contacts = mech.vectors[i] || [];
    for (const row of contacts) {
      const [id, x, y, z, a, b, c, force] = row;
      const length = Math.hypot(a, b, c);
      const start = project([x, y, z]),
        k =
          (go ? 0.0032 : 0.00036) *
          Math.min(1, go ? 76 / length : 524 / length);
      const end = project([x + k * a, y + k * b, z + k * c]);
      const theta = Math.atan2(end[1] - start[1], end[0] - start[0]);
      const tint = force > 110 ? red : amber;
      h.save();
      h.shadowColor = tint;
      h.shadowBlur = 2;
      line(start[0], start[1], end[0], end[1], tint, 5);
      h.beginPath();
      h.arc(start[0], start[1], 8, 0, 7);
      h.fillStyle = tint;
      h.fill();
      for (let s of [-1, 1])
        line(
          end[0],
          end[1],
          end[0] - Math.cos(theta + 0.48 * s) * 16,
          end[1] - Math.sin(theta + 0.48 * s) * 16,
          tint,
          4,
        );
      h.restore();
      if (!go || !mobile) {
        const dx = go ? end[0] - 36 : clamp(end[0] - 182, 12, W - 172),
          dy = end[1] - 42;
        rect(dx, dy, go ? 89 : 167, 30, "#181817ed");
        text(
          (go ? ["FL", "FR", "RL", "RR"][id] + " " : "NORMAL  ") +
            force.toFixed(go ? 0 : 1) +
            " N",
          dx + 8,
          dy + 20,
          15,
          tint,
          700,
        );
      }
    }
  }
  function graph(i) {
    if (!state.detail) {
      const x0 = 24,
        w = W - 48,
        y = H - 74,
        x = (t) => x0 + (w * t) / 2;
      line(x0, y, x0 + w, y, "#5a5a53", 1.4);
      if (R.index !== null) {
        const a = x(R.time_s);
        line(a, y - 5, a, y + 5, amber, 2);
      }
      if (R.event_index !== null) {
        const a = x(D.time[R.event_index]);
        line(a, y - 5, a, y + 5, red, 2);
      }
      const at = x(D.time[i]);
      h.beginPath();
      h.arc(at, y, 4, 0, Math.PI * 2);
      h.fillStyle = white;
      h.fill();
      text("0 s", x0, y - 11, 12, dim);
      text("2 s", x0 + w, y - 11, 12, dim, 400, "right");
      boxes.push({
        x: 0,
        y: y - 16,
        w: W,
        h: 32,
        action: "seek",
        key: "timeline",
      });
      return;
    }
    const base = H - 65,
      x0 = 24,
      w = W - 48,
      k = state.channel,
      height = mobile ? 60 : 71;
    const curves = [D.observed, D.nominal];
    if (!state.quiz && rows.length)
      curves.push(D.paths[state.pick >= 0 ? state.pick : Math.max(0, best)]);
    const all = curves.flatMap((c) => c.map((p) => p[k])),
      lo = Math.min(...all),
      hi = Math.max(...all),
      span = hi - lo || 1;
    const x = (t) => x0 + (w * t) / 2,
      y = (v) => base - 5 - ((v - lo) * (height - 8)) / span;
    for (let j = 0; j < 21; j++) {
      line(x(j * 0.1), base, x(j * 0.1), base - height, "#383833");
      if (j % 5 === 0)
        text(
          (j * 0.1).toFixed(1) + "s",
          x(j * 0.1),
          base + 15,
          12,
          dim,
          400,
          j === 0 ? "left" : j === 20 ? "right" : "center",
        );
    }
    const t = D.time[i],
      sx = x(t);
    if (R.index !== null) {
      line(x(R.time_s), base - height - 4, x(R.time_s), base, "#d49a73", 1.3);
      text(
        (R.time_s * 1000).toFixed(0) + " ms",
        x(R.time_s) + 6,
        base - height + 13,
        13,
        amber,
      );
    }
    if (R.event_index != null) {
      const ex = x(D.time[R.event_index]);
      line(ex, base - height, ex, base, red, 1.2);
    }
    for (let j = curves.length - 1; j >= 0; j--) {
      const c = curves[j],
        times = j === 2 ? D.branchTime : D.time;
      h.beginPath();
      for (let l = 0; l < c.length; l++) h.lineTo(x(times[l]), y(c[l][k]));
      h.strokeStyle = [white, "#ce786d", mint][j];
      h.lineWidth = [1.65, 1.4, 3.4][j];
      h.setLineDash(j === 1 ? [6, 4] : []);
      h.stroke();
      h.setLineDash([]);
    }
    line(sx, base - height - 5, sx, base + 3, white, 1.5);
    h.beginPath();
    h.arc(sx, y(D.observed[i][k]), 4, 0, 7);
    h.fillStyle = white;
    h.fill();
    const title =
      R.channels[k] + "   " + D.observed[i][k].toFixed(k >= 12 ? 1 : 4);
    text(title, x0, base - height - 12, 14, white, 600);
    if (!mobile)
      text(
        "OBSERVED   ┄ NOMINAL    /   " +
          (state.quiz
            ? "BLIND"
            : state.pick >= 0
              ? "BRANCH " + (state.pick + 1)
              : "BEST FIT"),
        W - 24,
        base - height - 12,
        13,
        dim,
        500,
        "right",
      );
    boxes.push({
      x: 0,
      y: base - height - 3,
      w: W,
      h: height + 15,
      action: "seek",
      key: "timeline",
    });
    boxes.push({
      x: x0,
      y: base - height - 36,
      w: 230,
      h: 32,
      action: () => {
        state.channel = (k + 1) % R.channels.length;
      },
      key: "channel",
    });
  }
  function panel() {
    const w = mobile ? W - 32 : 368,
      x = W - w - 16,
      y = 78;
    rect(x, y, w, 304, "#171716f2");
    line(x, y, x + w, y, "#88887f");
    text("SCALED RMS    /    GATE " + R.gate, x + 16, y + 28, 14, dim);
    text("FIT    TAIL", x + w - 17, y + 28, 14, dim, 500, "right");
    const page = state.pick < 0 ? 0 : Math.floor(state.pick / 7);
    for (let n = 0; n < 7; n++) {
      const a = page * 7 + n,
        r = rows[a];
      if (!r) break;
      const cy = y + 53 + n * 30;
      if (a === state.pick) rect(x, cy - 17, w, 26, "#30302d");
      text(
        r.family
          .replace("Ground friction", "Friction")
          .replace("time constant", "lag") +
          " " +
          r.label,
        x + 13,
        cy,
        14,
        r.passed ? mint : white,
      );
      text(
        r.fit.toFixed(1).padStart(6) + " " + r.test.toFixed(1).padStart(6),
        x + w - 14,
        cy,
        14,
        r.passed ? mint : red,
        500,
        "right",
      );
      boxes.push({
        x,
        y: cy - 17,
        w,
        h: 27,
        action: () => {
          state.pick = a;
          state.swarm = 1;
        },
        key: "row" + a,
      });
    }
    button("Prev", x + 12, y + 258, 66, () => {
      state.pick = Math.max(0, page * 7 - 7);
      state.swarm = 1;
    });
    button("Next", x + 85, y + 258, 66, () => {
      state.pick = Math.min(rows.length - 1, page * 7 + 7);
      state.swarm = 1;
    });
    button("All", x + w - 77, y + 258, 65, showAll);
  }
  function showAll() {
    state.pick = -1;
    state.swarm = rows.length;
  }
  function changeCase(id) {
    location.hash = "case=" + id;
    location.reload();
  }
  function quiz() {
    const x = mobile ? 15 : W - 351,
      w = mobile ? W - 30 : 329,
      y = mobile ? H - 405 : 97;
    rect(x, y, w, 218, "#191917f7");
    text(
      go ? "WHICH SURFACE?" : "WHICH J1 FAULT?",
      x + 17,
      y + 29,
      16,
      white,
      700,
    );
    const opts = go
      ? ["μ 0.08", "μ 0.14", "μ 0.22", "μ 0.36"]
      : ["J1 time constant", "J1 rate limit", "J1 delay", "J1 travel"];
    if (go && best >= 0 && !opts.includes(rows[best].label))
      opts[2] = rows[best].label;
    opts.forEach((s, k) =>
      button(s, x + 15, y + 43 + k * 42, w - 30, () => {
        const actual = go ? rows[best]?.label : rows[best]?.family;
        state.answer = (s === actual ? "MATCH   " : "BEST FIT   ") + actual;
        state.quiz = false;
        state.swarm = 1;
        state.pick = best;
      }),
    );
  }
  function drawHUD(i, n) {
    const s = state,
      entered = rows.length;
    fade(0, 177, "#10100fea");
    fade(H, H - (s.detail ? 248 : 120), "#10100fff");
    rect(0, H - (s.detail ? 150 : 94), W, s.detail ? 150 : 94, "#171716de");
    rect(0, 0, W, 55, "#171716da");
    line(0, 54, W, 54, "#45453f");
    text("Alibi", 24, 34, 20, white, 650, "left", false);
    if (!mobile)
      text(
        " /   " + (go ? "UNITREE GO2" : "FRANKA PANDA") + "     SIM  •  500 Hz",
        148,
        33,
        14,
        dim,
      );
    button(
      "Data",
      W - (deck ? 405 : 285),
      11,
      72,
      () => (s.detail = !s.detail),
      s.detail,
    );
    if (lab && !s.quiz)
      button("Sweep", W - (deck ? 323 : 203), 11, 75, toggleSweep, false, cyan);
    if (deck)
      button("Cases  ▾", W - 118, 11, 100, () => (s.menu = !s.menu), s.menu);
    if (canGuess)
      button(
        s.quiz ? "Reveal" : "Blind test",
        W - (deck ? 240 : 120),
        11,
        112,
        () => {
          s.quiz = !s.quiz;
          s.drawer = false;
          s.answer = "";
        },
        s.quiz,
      );
    text(
      go ? "GO2     /     20° RAMP" : "PANDA     /     RIM STRIKE",
      23,
      85,
      14,
      dim,
    );
    text((i * 2).toString().padStart(4, "0") + " ms", 20, 127, 39, white, 600);
    if (
      !s.quiz &&
      !s.drawer &&
      (n > 0 || s.answer || (entered && alive === 0))
    ) {
      const y = mobile ? 194 : 89,
        x = mobile ? 23 : W - 24,
        align = mobile ? "left" : "right";
      if (mobile)
        rect(17, y - 17, 285, n === 1 ? 101 : n > 0 ? 68 : 24, "#171716bd");
      text(
        s.answer ||
          (s.pick >= 0
            ? "BRANCH  " + (s.pick + 1) + " / " + entered
            : n === 1 && alive === 1
              ? "GATE PASSED"
              : n > 0
                ? "COUNTERFACTUALS"
                : entered && alive === 0
                  ? "NO FIT"
                  : "OBSERVED"),
        x,
        y,
        14,
        dim,
        600,
        align,
      );
      if (n === 1) {
        const candidate = rows[s.pick >= 0 ? s.pick : order[0]];
        text(
          candidate.family + "  " + candidate.label,
          x,
          y + 32,
          mobile ? 18 : 23,
          candidate.passed ? mint : red,
          650,
          align,
        );
        text(
          "FIT " +
            candidate.fit.toFixed(3) +
            "  /  TAIL " +
            candidate.test.toFixed(3),
          x,
          y + 55,
          14,
          dim,
          500,
          align,
        );
      } else if (n > 0) {
        text(
          String(n).padStart(2, "0") + " / " + entered,
          x,
          y + 40,
          36,
          n > alive ? red : mint,
          700,
          align,
        );
      }
    }
    graph(i);
    const y = H - 41;
    button(active ? "Ⅱ" : "▶", 20, y, 43, play);
    button(s.speed + "×", 69, y, 65, () => {
      s.speed = rates[(rates.indexOf(s.speed) + 1) % 4];
      since = performance.now() - (s.index * 2) / s.speed;
    });
    button("Mismatch", 139, y, 76, () => {
      s.index = R.index || 0;
      s.channel = Math.max(0, R.channels.indexOf(R.channel));
      stop();
    });
    button(go ? "Slip" : "Contact", 221, y, 64, () => {
      s.index = R.event_index || 0;
      s.channel = go ? 20 : 12;
      s.mode = 2;
      stop();
    });
    if (!s.quiz && rows.length) {
      button(
        "Swarm",
        292,
        y,
        72,
        () => {
          if (s.swarm === entered) {
            s.swarm = 0;
            s.pick = -1;
          } else showAll();
        },
        s.swarm === entered,
      );
      if (mobile) {
        button("Filter", 371, y, 70, filter, s.swarm === alive);
        button("Scores", 448, y, 62, () => (s.drawer = !s.drawer), s.drawer);
      }
      if (!mobile) {
        button("Filter", 371, y, 70, filter, s.swarm === alive);
        button("Scores", 448, y, 62, () => (s.drawer = !s.drawer), s.drawer);
      }
    }
    const bw = mobile ? (W - 30) / 5 : 91;
    modes.forEach((name, k) =>
      button(
        (mobile ? "" : k + 1 + " ") + name,
        mobile ? 15 + bw * k : W - 16 - bw * (5 - k),
        mobile ? H - 194 : y,
        bw - 4,
        () => (s.mode = k),
        s.mode === k,
      ),
    );
    if (
      !s.quiz &&
      n === 1 &&
      !s.drawer &&
      entered > 1 &&
      s.pick < 0 &&
      alive === 1
    ) {
      const x = mobile ? 23 : W - 24,
        y = mobile ? 265 : 175;
      text(
        entered - alive + " REJECTED   /   " + alive + " FIT",
        x,
        y,
        16,
        mint,
        700,
        mobile ? "left" : "right",
      );
    }
    if (s.drawer && !s.quiz) panel();
    if (s.quiz) quiz();
    if (s.menu && deck) {
      const x = W - 264;
      rect(x, 57, 250, deck.length * 35 + 10, "#090f17");
      deck.forEach((a, k) =>
        button(
          a.title,
          x + 5,
          62 + 35 * k,
          240,
          () => changeCase(a.id),
          a.id === D.id,
        ),
      );
    }
  }
  // Each trial is a separate MuJoCo rollout, with its exact extremum stored last.
  let previous = null,
    trialTick = 0,
    sweepTime = null;
  function toggleSweep() {
    animation++;
    trialTick++;
    stop();
    sweepTime = null;
    if (state.sweep) {
      Object.assign(state, previous, {
        trial: state.trial,
        sweep: false,
        fine: false,
      });
      buffer = base;
      sweep = R.sweep;
      return;
    }
    previous = { ...state, drawer: false, menu: false, quiz: false };
    Object.assign(state, {
      sweep: true,
      az: go ? 0.24 : 1.655,
      el: go ? 0.31 : 0.235,
      distance: go ? 1.44 : 0.271,
      center: [0.485, -0.006, mobile ? 0.238 : 0.187],
    });
  }
  function timestep(isFine) {
    if (!fine) return;
    state.fine = isFine;
    buffer = isFine ? fine : base;
    sweep = isFine ? R.fine_sweep : R.sweep;
    setTrial(state.trial);
  }
  function setTrial(j) {
    trialTick++;
    sweepTime = null;
    state.trial = clamp(Math.round(j), 0, sweep.samples - 1);
    render();
  }
  function playTrial() {
    const token = ++trialTick;
    const begin = performance.now(),
      start = go ? 150 : 551;
    function tick(now) {
      if (token !== trialTick || !state.sweep) return;
      const f = clamp((now - begin) / (go ? 2500 : 2100));
      sweepTime = f >= 1 ? null : start + f * ((go ? 1000 : 825) - start);
      render();
      if (f < 1) requestAnimationFrame(tick);
    }
    tick(begin);
  }
  function trialPose(j, i) {
    const [, samples, dim] = lab.shape;
    const u =
      i === null
        ? samples - 1
        : clamp((i - lab.start) / lab.stride, 0, samples - 2);
    const a = Math.floor(u),
      b = Math.ceil(u);
    const f = u - a,
      offset = (j * samples + a) * dim;
    const first = buffer.subarray(offset, offset + dim);
    return a === b
      ? first
      : first.map((v, k) => mix(v, buffer[offset + dim + k], f));
  }
  function drawTrial(j, time, pose = trialPose(j, time)) {
    const i = time === null ? sweep.rows[j].index : Math.round(time);
    const { params, project } = camera(i, pose);
    robotPose(pose, mesh.tree, bones, 0, 1);
    robotShadow(bones, go);
    draw(params, bones, batches(mesh, 0, 0, true));
    return { pose, project, i };
  }
  function sweepRender() {
    boxes = [];
    const j = state.trial,
      r = sweep.rows[j],
      count = sweep.samples;
    const { pose, project, i } = drawTrial(j, sweepTime);
    h.setTransform(ratio, 0, 0, ratio, 0, 0);
    h.clearRect(0, 0, W, H);
    const accent = (t) =>
      go
        ? t.displacement_m > 0.1
          ? red
          : mint
        : !t.reach
          ? red
          : t.contact
            ? amber
            : mint;
    const color = accent(r);
    const format = (t) =>
      go ? "μ " + t.parameter.toFixed(2) : t.parameter + " ms";
    const metric = (t) => (go ? t.displacement_m : t.depth_mm);
    const y0 = H - (mobile ? 260 : 216);
    fade(0, mobile ? 287 : 232, "#10100ff9");
    fade(y0, y0 - 100, "#10100f99");
    rect(0, 0, W, 56, "#171716e8");
    line(0, 55, W, 55, "#41413d");
    text("Alibi", 24, 35, 20, white, 700, "left", false);
    text((go ? "GO2" : "PANDA") + "  /  SWEEP", 164, 34, 15, dim, 600);
    if (!mobile)
      text(
        count + " RUNS    •    MUJOCO    /    SIMULATION",
        W - 170,
        33,
        14,
        dim,
        500,
        "right",
      );
    button("Back", W - 133, 11, 109, toggleSweep, false, white, 33);
    if (mobile) text(count + " RUNS    /    SIM", 24, 80, 14, dim, 600);
    const top = mobile ? 110 : 97;
    const margin = 26;
    rect(margin - 8, top - 19, mobile ? 200 : 245, 108, "#191917b2");
    text(
      go ? "GROUND FRICTION" : "J1 COMMAND DELAY",
      margin,
      top,
      15,
      dim,
      600,
    );
    text(format(r), margin - 2, top + 46, mobile ? 36 : 41, white, 700);
    text(r.outcome, margin, top + 76, 18, color, 700);
    const edge = W - margin;
    const read = go
      ? r.displacement_m.toFixed(3) + " m"
      : r.depth_mm.toFixed(2) + " mm";
    rect(
      edge - (mobile ? 218 : 256),
      top - 19,
      mobile ? 228 : 266,
      108,
      "#191917b2",
    );
    text(
      go ? "MAX DOWNHILL Δ" : "MAX TIP DEPTH",
      edge,
      top,
      15,
      dim,
      600,
      "right",
    );
    text(read, edge, top + 46, mobile ? 31 : 38, color, 650, "right");
    text(
      go ? "LIMIT   0.100 m" : "TARGET   30 mm",
      edge,
      top + 76,
      15,
      white,
      500,
      "right",
    );
    if (!go) {
      const [px, py, z] = project(pose.slice(9, 12));
      if (z > 0 && px > 0 && px < W && py > top + 70 && py < y0) {
        line(px - 14, py, px + 14, py, color, 2);
        line(px, py - 14, px, py + 14, color, 2);
        h.beginPath();
        h.arc(px, py, 6, 0, Math.PI * 2);
        h.strokeStyle = color;
        h.lineWidth = 2;
        h.stroke();
        const [x1, y1] = project([pose[9], -0.021, 0.168]),
          [x2, y2] = project([pose[9], 0.021, 0.168]);
        h.setLineDash([6, 5]);
        line(x1, y1, x2, y2, cyan, 2);
        h.setLineDash([]);
        if (y1 < y0 - 45 && y1 > top + 95) {
          text(
            "30 mm",
            Math.min(W - 74, Math.max(x1, x2) + 11),
            y2 + 4,
            15,
            cyan,
            600,
          );
        }
      }
    }
    const leftNote = go
      ? "20° INCLINE"
      : "PEAK NORMAL   " + r.peak_n.toFixed(1) + " N";
    rect(19, y0 - 45, go ? 132 : 248, 30, "#171716d9");
    text(leftNote, 30, y0 - 25, 15, white, 600);
    text(
      (sweepTime === null ? "AT MAX    " : "") + i * 2 + " ms",
      edge,
      y0 - 25,
      15,
      white,
      600,
      "right",
    );
    rect(0, y0, W, H - y0, "#171716f5");
    line(0, y0, W, y0, "#4a4a45");
    text(
      go ? "DOWNHILL Δ   /   m" : "MAX TIP DEPTH   /   mm",
      30,
      y0 + 28,
      15,
      white,
      600,
    );
    if (fine) {
      if (!mobile)
        text(
          "DRAG TO TEST    /    ←  →  TO STEP",
          W - 329,
          y0 + 28,
          14,
          dim,
          500,
          "right",
        );
      button(
        "2 ms step",
        W - 232,
        y0 + 5,
        98,
        () => timestep(false),
        !state.fine,
        cyan,
        30,
      );
      button(
        "1 ms step",
        W - 127,
        y0 + 5,
        98,
        () => timestep(true),
        state.fine,
        cyan,
        30,
      );
    } else
      text(
        mobile ? "DRAG TO TEST" : "DRAG TO TEST    /    ←  →  TO STEP",
        W - 30,
        y0 + 28,
        14,
        cyan,
        500,
        "right",
      );
    const left = 30,
      pitch = (W - 60) / (count - 1),
      base = y0 + 131;
    const max = go
      ? Math.max(0.15, ...sweep.rows.map(metric))
      : Math.max(40, ...sweep.rows.map(metric));
    const height = (v) => 78 * clamp(v / max);
    for (let n = 0; n < count; n++) {
      const a = sweep.rows[n],
        x = left + pitch * n,
        bar = Math.max(3, height(metric(a)));
      rect(
        x - pitch * 0.38,
        base - bar,
        Math.max(1, pitch * 0.76),
        bar,
        accent(a) + (j === n ? "ff" : "93"),
      );
    }
    const goal = base - height(go ? 0.1 : 30);
    h.setLineDash([4, 5]);
    line(left, goal, W - left, goal, cyan, 1.4);
    h.setLineDash([]);
    const x = left + pitch * j;
    line(x, y0 + 42, x, base + 3, white, 2);
    h.beginPath();
    h.arc(x, base - height(metric(r)), 6, 0, Math.PI * 2);
    h.fillStyle = white;
    h.fill();
    text(format(sweep.rows[0]), left, base + 21, 14, dim);
    text(format(sweep.rows.at(-1)), W - left, base + 21, 14, dim, 500, "right");
    boxes.push({
      key: "trial",
      action: "sweep",
      x: 10,
      y: y0 + 34,
      w: W - 20,
      h: 119,
    });
    const picks = go ? [13, 35, 36, 63] : [38, 39, 49, 50, 120];
    const bw = mobile ? (W - 60) / picks.length : 88;
    picks.forEach((k, l) =>
      button(
        format(sweep.rows[k]),
        30 + bw * l,
        y0 + 165,
        bw - 5,
        () => setTrial(k),
        k === j,
        accent(sweep.rows[k]),
        33,
      ),
    );
    button(
      "Replay motion",
      mobile ? 30 : W - 193,
      mobile ? y0 + 208 : y0 + 165,
      mobile ? W - 65 : 163,
      playTrial,
      false,
      white,
      33,
    );
  }
  function render() {
    if (state.sweep) {
      sweepRender();
      return;
    }
    const s = state,
      i = clamp(Math.round(s.index), 0, N);
    boxes = [];
    robotPose(
      D.observed[i],
      mesh.tree,
      bones,
      0,
      s.swarm === 1 && rows[s.pick >= 0 ? s.pick : order[0]]?.passed && !s.quiz
        ? -1
        : 1,
    );
    bones[15] = 1;
    robotShadow(bones, go);
    const n = s.quiz
      ? 0
      : Math.min(rows.length, Math.max(0, Math.round(s.swarm)));

    let opacity = go ? 0.057 : 0.118;
    for (let j = 0; j < n; j++) {
      const ix = s.pick >= 0 ? s.pick : order[j],
        row = rows[ix];
      if (!row) break;
      const gain = row.passed
        ? -1
        : n > 13
          ? j % 9 === 0
            ? opacity * 4
            : opacity
          : 0.48;
      robotPose(branchAt(ix, D.time[i]), mesh.tree, bones, j + 1, gain);
    }
    const { params, project } = camera(i);
    draw(params, bones, batches(mesh, s.mode, n, true));
    h.setTransform(ratio, 0, 0, ratio, 0, 0);
    h.clearRect(0, 0, W, H);
    paths(project, i, n);
    forces(project, i);
    if (s.controls) drawHUD(i, n);
  }
  function resize() {
    const w = innerWidth,
      d = innerHeight;
    mobile = w / d < 1.24;
    const zoom = mobile
      ? Math.max(0.56, w / 530)
      : Math.max(0.7, Math.min(1.75, w / 1430));
    for (const c of [canvas, hud]) {
      c.width = Math.round(w * Math.min(devicePixelRatio, 2));
      c.height = Math.round(d * Math.min(devicePixelRatio, 2));
    }
    W = w / zoom;
    H = d / zoom;
    if (state.sweep && !go) state.center[2] = mobile ? 0.238 : 0.187;
    ratio = canvas.width / W;
    render();
  }
  function stop() {
    active = false;
  }
  function play() {
    if (active) {
      stop();
      render();
      return;
    }
    active = true;
    since =
      performance.now() -
      ((state.index >= N ? 0 : state.index) * 2) / state.speed;
    const tick = (now) => {
      if (!active) return;
      state.index = clamp(Math.round(((now - since) * state.speed) / 2), 0, N);
      if (state.index === N) active = false;
      render();
      if (active) requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  }
  const coords = (e) => [
    (e.clientX * W) / innerWidth,
    (e.clientY * H) / innerHeight,
  ];
  function find(x, y) {
    return [...boxes]
      .reverse()
      .find((b) => x >= b.x && x < b.x + b.w && y >= b.y && y < b.y + b.h);
  }
  function seek(x) {
    stop();
    state.index = Math.round(clamp((x - 24) / (W - 48)) * N);
    render();
  }
  hud.onpointerdown = (e) => {
    const [x, y] = coords(e),
      b = find(x, y);
    hud.setPointerCapture(e.pointerId);
    if (!b) {
      drag = { x, y };
      return;
    }
    if (b.action === "sweep") {
      drag = { sweep: true };
      setTrial(Math.round(clamp((x - 30) / (W - 60)) * (sweep.samples - 1)));
      return;
    }
    if (b.action === "seek") {
      drag = { seek: true };
      seek(x);
      return;
    }
    animation++;
    b.action();
    render();
  };
  hud.onpointermove = (e) => {
    const [x, y] = coords(e);
    hud.style.cursor = find(x, y) ? "pointer" : "grab";
    if (!drag) return;
    if (drag.sweep) {
      setTrial(Math.round(clamp((x - 30) / (W - 60)) * (sweep.samples - 1)));
      return;
    }
    if (drag.seek) {
      seek(x);
      return;
    }
    state.az -= (x - drag.x) * 0.007;
    state.el = clamp(state.el + (y - drag.y) * 0.006, 0.025, 1.53);
    drag = { x, y };
    render();
  };
  hud.onpointerup =
    hud.onlostpointercapture =
    hud.onpointercancel =
      () => {
        drag = null;
      };
  hud.onwheel = (e) => {
    e.preventDefault();
    state.distance = clamp(
      state.distance * Math.exp(e.deltaY * 0.001),
      0.19,
      4.7,
    );
    render();
  };
  window.onkeydown = (e) => {
    if (e.key.toLowerCase() === "d" && lab && !state.quiz) {
      toggleSweep();
      render();
      return;
    }
    if (state.sweep) {
      if (e.key.toLowerCase() === "t") timestep(!state.fine);
      if (e.key === "Escape") {
        toggleSweep();
        render();
      }
      if (e.key === "ArrowLeft" || e.key === "ArrowRight") {
        e.preventDefault();
        setTrial(state.trial + (e.key === "ArrowRight" ? 1 : -1));
      }
      if (e.key === "r") {
        state.az = go ? 0.24 : 1.655;
        state.el = go ? 0.31 : 0.235;
        state.distance = go ? 1.44 : 0.271;
        render();
      }
      return;
    }
    if (e.code === "Space") {
      e.preventDefault();
      play();
      return;
    }
    if (/^[1-5]$/.test(e.key)) state.mode = Number(e.key) - 1;
    if (e.key.startsWith("Arrow")) {
      stop();
      state.index = clamp(
        state.index + (e.key === "ArrowRight" ? 1 : -1),
        0,
        N,
      );
    }
    if (["s", "r", "b"].includes(e.key)) animation++;
    if (e.key === "r") {
      stop();
      Object.assign(state, reset);
    }
    if (e.key.toLowerCase() === "g") state.detail = !state.detail;
    if (e.key === "s") showAll();
    if (e.key === "f") filter();
    if (e.key === "b" && canGuess) state.quiz = !state.quiz;
    render();
  };
  window.onresize = resize;
  window.replay = {
    state,
    render,
    canvas,
    hud,
    engine,
    mesh,
    D,
    reset,
    stop,
    pose: robotPose,
    bones,
    boxes: () => boxes,
    size: () => [W, H],
    toggleSweep,
    setTrial,
    drawTrial,
    project: (point) => camera(state.index).project(point),
  };
  if (lab && query.has("sweep") && !state.quiz) {
    toggleSweep();
    const v = Number(query.get("sweep"));
    const j = sweep.rows.findIndex((t) => t.parameter === v);
    if (j !== -1) state.trial = j;
    if (query.get("step") === "1" && fine) {
      state.fine = true;
      sweep = R.fine_sweep;
      buffer = fine;
    }
  }
  resize();
  window.ready = true;
}
