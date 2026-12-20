(trials) => {
  // Every pose uses the same kinematics and shader as the offline replay.
  const frame = document.createElement("canvas");
  frame.width = 1920;
  frame.height = 1080;
  const h = frame.getContext("2d");
  const { state, canvas, drawTrial, D } = window.replay;
  const [W, H] = replay.size(),
    scale = 960 / W;
  const white = "#f8fbff",
    soft = "#a2bacb",
    amber = "#ff903e",
    mint = "#42ffc0",
    red = "#ff425e",
    cyan = "#73ddff";
  const ease = (n, a, b) => {
    const k = Math.min(1, Math.max(0, (n - a) / (b - a)));
    return k * k * (3 - 2 * k);
  };
  function type(s, x, y, px, c = white, align = "left", sans = false) {
    h.font =
      (sans ? "bold " : "600 ") +
      px +
      "px " +
      (sans ? "Arial" : "Consolas, monospace");
    h.fillStyle = c;
    h.textAlign = align;
    h.fillText(s, x, y);
  }
  function block(x, y, w, d, c) {
    h.fillStyle = c;
    h.fillRect(x, y, w, d);
  }
  function fade(a, b) {
    const g = h.createLinearGradient(0, a, 0, b);
    g.addColorStop(0, "#040910");
    g.addColorStop(1, "#050b1200");
    block(0, a, 960, b - a, g);
  }
  function line(x, y, v, w, c, l = 2) {
    h.beginPath();
    h.moveTo(x, y);
    h.lineTo(v, w);
    h.strokeStyle = c;
    h.lineWidth = l;
    h.stroke();
  }
  for (const t of trials) {
    t.j = D.run.sweep.rows.findIndex((r) => r.parameter === t.ms);
    t.row = (t.factor === 1 ? D.run.sweep : D.run.fine_sweep).rows[t.j];
    if (
      Math.abs(t.row.peak_n - t.peak.at(-1)) > 1e-4 ||
      Math.abs(
        t.row.depth_mm - (0.198 - t.path[t.row.index * t.factor][11]) * 1000,
      ) > 1e-4
    )
      throw Error("Rebuild the gallery for this model");
  }
  window.pair = (n) => {
    // One 2 ms simulation interval per moving frame. Freeze at the shared
    // load maximum for the orbit, then hold each depth maximum.
    const fine = n >= 450;
    const sample = fine
      ? 698 + n - 450
      : Math.min(800, 502 + n - Math.min(60, Math.max(0, n - 108)));
    const zoom = ease(n, 0, 111),
      turn = ease(n, 99, 206),
      close = fine ? 0.32 + 0.68 * ease(n, 450, 584) : ease(n, 212, 395);
    trials.slice(fine ? 2 : 0, fine ? 4 : 2).forEach((t, k) => {
      h.save();
      h.translate(k * 960, 0);
      const i = Math.min(t.row.index, sample);
      const q = t.path[i * t.factor],
        peak = t.peak[i * t.factor],
        depth = (0.198 - q[11]) * 1000;
      const end = sample >= t.row.index,
        result = t.row.reach ? mint : red;
      const color = end ? result : depth >= 30 ? mint : amber;
      state.distance =
        (0.565 - 0.29 * zoom - 0.153 * close) / Math.max(1.15, (1.28 * H) / W);
      state.az = 0.6 + 0.47 * zoom + 0.57 * turn - 0.07 * close;
      state.el = 0.46 - 0.19 * zoom - 0.125 * turn - 0.07 * close;
      state.center = [
        0.441 + 0.055 * zoom - 0.012 * close,
        -0.052 + 0.045 * zoom + 0.006 * close,
        0.322 - 0.095 * zoom - 0.055 * close,
      ];
      const { project } = drawTrial(t.j, i, q);
      h.drawImage(canvas, 0, 0);
      fade(0, 352);
      fade(1080, 728);
      const pt = (p) => project(p).map((v) => scale * v);
      const [x, y] = pt(q.slice(9, 12)),
        [u, v] = pt([q[9], q[10], 0.168]);
      if (v < 811 && v > 250) {
        h.setLineDash([11, 9]);
        line(u - 190, v, u + 190, v, "#081828", 7);
        line(u - 190, v, u + 190, v, cyan, 3);
        h.setLineDash([]);
        block(u + 192, v - 22, 112, 44, "#08121cef");
        type("30 mm", u + 248, v + 9, 27, cyan, "center");
      }
      if (y > 218 && y < 824) {
        line(x - 23, y, x + 23, y, "#08111b", 8);
        line(x, y - 23, x, y + 23, "#08111b", 8);
        line(x - 23, y, x + 23, y, color, 3);
        line(x, y - 23, x, y + 23, color, 3);
        h.beginPath();
        h.arc(x, y, 11, 0, 2 * Math.PI);
        h.strokeStyle = color;
        h.lineWidth = 3;
        h.stroke();
      }
      type("J1 DELAY", 44, 119, 23, soft);
      type(t.ms + " ms", 40, 185, 68);
      type("PEAK NORMAL", 913, 119, 23, soft, "right");
      type(
        Math.round(peak) + " N",
        915,
        185,
        68,
        peak > 2 ? amber : white,
        "right",
      );
      if (n >= 108 && n < 168) {
        block(0, 64, 960, 6, amber);
        type("HOLD", 913, 228, 22, amber, "right");
      }
      block(0, 860, 960, 220, "#070e16f5");
      block(0, 860, 960, 2, "#344858");
      type(end ? "MAX TIP DEPTH" : "TIP DEPTH", 44, 914, 24, soft);
      type(depth.toFixed(2) + " mm", 38, 1004, 80, end ? color : white);
      type(2 * i + " ms", 913, 914, 24, soft, "right");
      type(
        end ? (t.row.reach ? "REACHED" : "SHORT") : "30 mm TARGET",
        916,
        1002,
        end ? 52 : 35,
        end ? color : cyan,
        "right",
      );
      block(44, 1038, 870, 9, "#283847");
      block(44, 1038, (870 * Math.max(0, depth)) / 36, 9, color);
      block(44 + (870 * 30) / 36, 1029, 4, 27, cyan);
      h.restore();
    });
    block(958, 63, 4, 1017, "#253644");
    block(0, 0, 1920, 64, "#080e16");
    type("phys-bisect", 43, 43, 32, white, "left", true);
    type("FRANKA PANDA    /    500 Hz", 260, 42, 23, soft);
    if (fine) block(720, 0, 480, 63, "#194868");
    type(
      "INTEGRATION STEP   " + (fine ? 1 : 2) + " ms",
      960,
      43,
      30,
      cyan,
      "center",
    );
    type("MUJOCO    /    SIMULATION", 1870, 42, 23, soft, "right");
    return frame.toDataURL("image/jpeg", 0.96);
  };
};
