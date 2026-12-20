(trials) => {
  const frame = document.createElement("canvas");
  frame.width = 1920;
  frame.height = 1080;
  const h = frame.getContext("2d");
  const { state, canvas, drawTrial, D } = window.replay;
  const [W, H] = replay.size(),
    scale = 960 / W;
  const white = "#f3f2ec",
    soft = "#b9b8ae",
    red = "#df8a79",
    green = "#a8cdb0";
  const ease = (n, a, b) => {
    const x = Math.min(1, Math.max(0, (n - a) / (b - a)));
    return x * x * (3 - 2 * x);
  };
  function text(s, x, y, size, color = white, align = "left", weight = 600) {
    h.font = weight + " " + size + "px 'Segoe UI', sans-serif";
    h.fillStyle = color;
    h.textAlign = align;
    h.fillText(s, x, y);
  }
  function rect(x, y, w, d, color) {
    h.fillStyle = color;
    h.fillRect(x, y, w, d);
  }
  function line(x, y, u, v, color, width = 2) {
    h.beginPath();
    h.moveTo(x, y);
    h.lineTo(u, v);
    h.strokeStyle = color;
    h.lineWidth = width;
    h.stroke();
  }
  for (const t of trials) {
    t.j = D.run.sweep.rows.findIndex((row) => row.parameter === t.ms);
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
    // The replay uses every physics sample. Each final pose is its own exact maximum.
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
      const i = Math.min(t.row.index, sample),
        q = t.path[i * t.factor],
        peak = t.peak[i * t.factor],
        depth = (0.198 - q[11]) * 1000,
        end = sample >= t.row.index,
        result = t.row.reach ? green : red;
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
      const top = h.createLinearGradient(0, 64, 0, 250);
      top.addColorStop(0, "#111110e8");
      top.addColorStop(1, "#11111000");
      rect(0, 64, 960, 186, top);
      const [u, v] = project([q[9], q[10], 0.168]).map((x) => scale * x);
      if (v < 890 && v > 260) {
        h.setLineDash([8, 8]);
        line(u - 140, v, u + 140, v, "#dddcd2", 2);
        h.setLineDash([]);
        text("30 mm", u + 154, v + 7, 23, soft);
      }
      text(t.ms + " ms delay", 40, 127, 40);
      if (peak > 2) {
        text(Math.round(peak) + " N", 920, 127, 40, white, "right");
        text("peak normal load", 920, 158, 20, soft, "right", 400);
      }
      rect(0, 930, 960, 150, "#111110ed");
      line(0, 930, 960, 930, "#4b4b46", 1);
      if (end) {
        text(depth.toFixed(2) + " mm", 40, 1017, 62, white);
        text(t.row.reach ? "Reached" : "Short", 920, 1013, 38, result, "right");
      } else {
        text("Target depth", 40, 1012, 30, soft, "left", 400);
        text("30 mm", 920, 1012, 38, white, "right");
      }
      h.restore();
    });
    rect(959, 64, 2, 1016, "#4b4b46");
    rect(0, 0, 1920, 64, "#111110");
    text("Alibi", 40, 44, 30);
    text(
      "Integration step  ·  " + (fine ? 1 : 2) + " ms",
      960,
      43,
      24,
      white,
      "center",
    );
    text("Panda  /  simulation", 1880, 43, 22, soft, "right", 500);
    return frame.toDataURL("image/jpeg", 0.96);
  };
};
