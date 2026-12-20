// Deterministic browser choreography. Every view is the instrument on the published page.
// The terminal replays stdout recorded by film.py. Timing is edited for legibility.
const film = document.createElement("canvas"),
  ink = film.getContext("2d", { alpha: false });
const white = "#f6fafc",
  gray = "#a2b1bf",
  red = "#ff405d",
  green = "#42ffc1",
  gold = "#ff973e";
const clampFilm = (t) => Math.min(1, Math.max(0, t));
const rampFilm = (t) => clampFilm(t) ** 2 * (3 - 2 * clampFilm(t));
const tween = (a, b, k) => a + (b - a) * k;
function writeFilm(
  s,
  x,
  y,
  size = 16,
  color = white,
  weight = 500,
  align = "left",
) {
  ink.fillStyle = color;
  ink.font = weight + " " + size + "px Consolas, monospace";
  ink.textAlign = align;
  ink.fillText(s, x, y);
}
function boxFilm(x, y, w, h, c) {
  ink.fillStyle = c;
  ink.fillRect(x, y, w, h);
}
function pointerFilm(x, y, down) {
  ink.save();
  ink.translate(x, y);
  ink.shadowBlur = 5;
  ink.shadowColor = "#000000dc";
  if (down) {
    ink.beginPath();
    ink.arc(0, 0, 17, 0, Math.PI * 2);
    ink.strokeStyle = gold;
    ink.lineWidth = 2;
    ink.stroke();
  }
  ink.beginPath();
  ink.moveTo(0, 0);
  for (const [x, y] of [
    [4, 23],
    [9, 17],
    [14, 26],
    [18, 24],
    [13, 15],
    [22, 15],
  ])
    ink.lineTo(x, y);
  ink.closePath();
  ink.fillStyle = white;
  ink.fill();
  ink.strokeStyle = "#0d1720";
  ink.lineWidth = 1.5;
  ink.stroke();
  ink.restore();
}
function terminalFilm(t, W, H, port) {
  const f = port ? 14 : 16,
    w = port ? W - 26 : 473,
    line = f + 6;
  const [a, b] = [
    window.transcript.indexOf("prefix"),
    window.transcript.indexOf("64 alternatives"),
  ];
  if (a < 0 || b < 0) throw Error("Missing captured output");
  const rows = window.transcript
    .split("\n")
    .map((q) => q.trimEnd())
    .filter(
      (q) =>
        (q.includes("prefix ") && !q.includes("probes")) ||
        q.includes("First mismatch") ||
        q.includes("First contact"),
    );
  const command = window.command;
  const shown = command.slice(
    0,
    Math.round(command.length * clampFilm(t / 0.83)),
  );
  const n = Math.min(rows.length, Math.floor(Math.max(0, t - 0.83) * 10));
  const height = (port ? 9 : 15) * line + 20;
  const y = port ? H - height - 211 : Math.min(202, H - height - 176),
    x = port ? 13 : 28;
  ink.save();
  ink.globalAlpha = rampFilm(t / 0.19) * rampFilm((3.45 - t) / 0.35);
  boxFilm(x, y, w, height, "#060b11f3");
  boxFilm(x, y, w, 2, "#7e94a7");
  writeFilm(">_  CLI REPLAY", x + 15, y + line, 13, gray, 600);
  writeFilm(
    "1,001 SAMPLES    10 PROBES",
    x + w - 14,
    y + line,
    13,
    gray,
    600,
    "right",
  );
  writeFilm(
    "$ " + shown + (n === 0 ? "▌" : ""),
    x + 15,
    y + line * 2 + 6,
    f,
    white,
    700,
  );
  const start = port ? Math.max(0, n - 6) : 0;
  for (let j = start; j < n; j++) {
    const c = rows[j].includes("CROSSED")
      ? red
      : rows[j].includes("First")
        ? gold
        : green;
    writeFilm(
      rows[j],
      x + 12,
      y + line * (3 + j - start) + 10,
      f,
      c,
      j >= 10 ? 700 : 400,
    );
  }
  ink.restore();
}
function recordFrame({ time, variant, still = false }) {
  const { state: S, render, canvas, hud, D, reset, boxes } = window.replay;
  const [W, H] = replay.size(),
    port = variant === "tall",
    go = D.run.rig === "go2";
  const t = variant === "loop" ? time * 1.5 : time;
  const r = (a, b) => rampFilm((t - a) / (b - a));
  const slide = (a, b, x, y) => tween(x, y, r(a, b));
  const move = (a, b, x, y) => x.map((u, i) => slide(a, b, u, y[i]));

  let point = null,
    down = false;
  Object.assign(S, reset, {
    swarm: 0,
    mode: 0,
    index: 610,
    drawer: false,
    pick: -1,
    controls: true,
    quiz: false,
  });
  if (go) {
    S.index = Math.round(slide(0, 3.1, 66, 524) + slide(4.9, 8.9, 0, 476));
    S.az = slide(0, 4, -0.56, 0.77) + slide(4, 9, 0, -0.85);
    S.distance = slide(0, 3.3, 1.02, 1.68) - slide(4.2, 7.1, 0, 0.46);
    S.el = slide(0, 4, 0.19, 0.58) - slide(4.1, 8.9, 0, 0.4);
    S.swarm = t < 1.13 ? 0 : Math.max(1, Math.round(64 - 63 * r(3.5, 5.63)));
    S.mode = t < 1.13 || t > 6.72 ? 2 : 0;
    S.channel = 0;
  } else if (t < 3.2) {
    const zoom = r(0.05, 1.19);
    S.index = Math.round(499 + 111 * r(0.0, 0.86) - 436 * r(2.15, 3.16));
    S.az = 0.05 + 1.1 * r(0, 2.15) - 1.66 * r(2.15, 3.2);
    S.el = 0.33 + 0.14 * r(0.68, 2.11) + 0.09 * r(2.15, 3.2);
    S.distance = 1.08 - 0.69 * zoom + 0.97 * r(2.15, 3.2);
    S.center = move(0, 1.19, [0.319, -0.144, 0.453], [0.499, -0.018, 0.278]);
    if (t > 2.15)
      S.center = move(2.15, 3.2, [0.499, -0.018, 0.278], [0.03, -0.2, 0.431]);
    S.mode = t > 0.67 && t < 2.36 ? 2 : 0;
    if (t > 1.78) {
      const x = 24 + ((W - 48) * S.index) / 1000;
      const y = H - 101;
      point = [
        tween(W * 0.86, x, r(1.78, 2.14)),
        tween(H * 0.58, y, r(1.78, 2.14)),
      ];
      down = t > 2.14;
    }
  } else if (t < 6.65) {
    S.index = Math.round(174 + 170 * r(4.65, 6.65));
    S.az = -0.56 + 0.57 * r(3.2, 6.65);
    S.el = 0.56;
    S.distance = 1.36 - 0.26 * r(3.5, 4.7) + 0.13 * r(5.5, 6.65);
    S.center = [-0.16 * r(3.2, 4.1) + 0.29 * r(5.38, 6.65) + 0.03, -0.2, 0.43];
    if (port) {
      S.center = [0.0, -0.2, 0.28];
      S.distance = 1.31;
    }
    S.channel = 0;
    if (t > 5.72)
      point = [
        tween(W * 0.52, port ? 299 : 302, r(5.72, 6.62)),
        tween(H * 0.66, H - 24, r(5.72, 6.62)),
      ];
  } else if (t < 13.75) {
    S.index = Math.round(
      344 + 202 * r(6.65, 8.82) + 64 * r(8.82, 11.95) + 118 * r(12.25, 13.75),
    );
    S.az = 0.01 + 1.21 * r(6.65, 10.45) - 1.5 * r(10.45, 13.75);
    S.el = 0.56 + 0.48 * r(6.65, 9.73) - 0.65 * r(9.73, 13.45);
    S.center = move(6.65, 8.4, [0.16, -0.2, 0.43], [0.226, -0.15, 0.427]);
    if (t > 10.42)
      S.center = move(
        10.42,
        13.65,
        [0.226, -0.15, 0.427],
        [0.296, -0.03, 0.431],
      );
    S.distance =
      1.23 -
      0.135 * r(7.58, 10.1) +
      0.207 * r(10.1, 12.05) -
      0.13 * r(12.05, 13.65);
    S.swarm = Math.max(1, Math.round(64 - 63 * r(9.94, 12.21)));
    S.channel = t < 9.8 ? 0 : 12;
    if (t < 7.32) {
      point = [
        302 + tween(0, 202, r(6.88, 7.32)),
        H - 24 - 140 * r(6.88, 7.32),
      ];
      down = t < 6.83;
    }
    if (t > 9.47 && t < 10.37) {
      point = [
        tween(W * 0.63, port ? 381 : 382, r(9.47, 9.93)),
        tween(H * 0.54, H - 26, r(9.47, 9.93)),
      ];
      down = t > 9.92 && t < 10.17;
    }
  } else {
    S.index = Math.round(
      728 + 182 * r(13.75, 14.86) - 365 * r(14.86, 15.61) + 65 * r(15.61, 18),
    );
    S.swarm = t < 15.76 ? 1 : 0;
    S.mode = t < 14.52 ? 1 : t < 15.15 ? 3 : 0;
    S.az = -0.29 + 0.96 * r(13.75, 18);
    S.el = 0.39 + 0.245 * r(13.75, 18);
    S.distance = 1.17 + 0.19 * r(13.75, 18);
    S.center = [0.296, -0.03, 0.431];
    S.quiz = t > 15.76 && t < 17.21;
    if (t >= 17.21) {
      S.swarm = 1;
      S.answer = "MATCH   J1 delay";
    }
  }
  if (port && !go) S.distance *= 0.88;
  if (variant === "card") {
    Object.assign(S, {
      index: 610,
      swarm: 64,
      az: 0.57,
      el: 0.44,
      distance: 0.89,
      center: [0.338, -0.088, 0.399],
      mode: 0,
      controls: false,
    });
  }
  if (variant === "portrait") {
    Object.assign(S, {
      index: 549,
      swarm: 64,
      az: 0.8,
      el: 0.77,
      distance: 1.18,
      center: [0.225, -0.138, 0.37],
      mode: 0,
      controls: false,
    });
  }
  if (variant === "dog") {
    Object.assign(S, {
      index: 536,
      swarm: 64,
      az: 0.08,
      el: 0.25,
      distance: 1.23,
      mode: 2,
      controls: false,
    });
  }
  render();
  if (!go && t >= 14.92 && variant !== "card") {
    const a = boxes().find((b) => b.key === "Blind test" || b.key === "Reveal");
    const x = a ? a.x + a.w / 2 : W - 68,
      y = 27;
    if (t < 15.99) {
      point = [
        tween(W * 0.66, x, r(14.92, 15.71)),
        tween(H * 0.63, y, r(14.92, 15.71)),
      ];
      down = t >= 15.7;
    } else if (t < 17.5) {
      const tx = port ? W * 0.5 : W - 186,
        ty = port ? H - 262 : 240;
      point = [tween(x, tx, r(15.99, 17.12)), tween(y, ty, r(15.99, 17.12))];
      down = t >= 17.13;
    }
  }
  if (film.width !== canvas.width || film.height !== canvas.height) {
    film.width = canvas.width;
    film.height = canvas.height;
  }
  ink.setTransform(1, 0, 0, 1, 0, 0);
  ink.drawImage(canvas, 0, 0);
  ink.drawImage(hud, 0, 0);
  ink.setTransform(film.width / W, 0, 0, film.height / H, 0, 0);
  if (variant === "card" || variant === "portrait" || variant === "dog") {
    const y = H - 74;
    const fade = ink.createLinearGradient(0, H, 0, H - 150);
    fade.addColorStop(0, "#060b12ed");
    fade.addColorStop(1, "#060b1200");
    boxFilm(0, H - 150, W, 150, fade);
    writeFilm("phys-bisect", 42, 63, 36, white, 700);
    writeFilm(
      go ? "GO2   /   20° INCLINE" : "PANDA   /   INSERTION",
      W - 40,
      57,
      20,
      white,
      500,
      "right",
    );
    writeFilm("MUJOCO   /   SIMULATION", W - 40, 83, 16, gray, 500, "right");
    writeFilm("63 REJECTED", 41, y, 23, red, 700);
    writeFilm(
      "01 FIT    " + (go ? "μ 0.14" : "J1 +240 ms"),
      41,
      y + 35,
      24,
      green,
      700,
    );
    writeFilm(
      String(S.index * 2) + " ms",
      W - 43,
      y + 31,
      30,
      white,
      600,
      "right",
    );
  } else {
    if (!go && t >= 3.2 && t < 6.65) terminalFilm(t - 3.2, W, H, port);
    if (point) pointerFilm(...point, down);
    if (!port && !go && t > 12.22 && t < 14.92) {
      writeFilm(
        "TAIL RMSE   " + D.run.branches[0].rmse[12].toFixed(3) + " N",
        W - 25,
        208,
        15,
        white,
        500,
        "right",
      );
    }
    if (!go && t > 13.75 && t < 15.36)
      writeFilm(
        t < 14.52 ? "[2] WIREFRAME" : "[4] POINT CLOUD",
        26,
        184,
        17,
        white,
        600,
      );
  }
  return film.toDataURL(still ? "image/png" : "image/jpeg", 0.956);
}
