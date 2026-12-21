// The camera moves over the same simulated poses as the interactive replay.
// Each caption describes the experiment. No terminal output is staged.
const film = document.createElement("canvas"),
  ink = film.getContext("2d", { alpha: false });
const ease = (t) => {
  const u = Math.max(0, Math.min(1, t));
  return u * u * (3 - 2 * u);
};
const blend = (a, b, t) => a + (b - a) * t;
function recordFrame({ time, variant, still = false }) {
  const { state: s, reset, render, canvas, hud, D } = window.replay;
  const [W, H] = replay.size();
  const portrait = variant === "tall";
  const dog = D.run.rig === "go2";
  const t = variant === "loop" ? time * 1.5 : time;
  const phase = (a, b) => ease((t - a) / (b - a));
  const move = (a, b, p, q) => p.map((v, i) => blend(v, q[i], phase(a, b)));
  Object.assign(s, reset, {
    controls: false,
    drawer: false,
    menu: false,
    quiz: false,
    pick: -1,
    mode: 0,
    swarm: 0,
  });
  let title, subtitle;
  if (dog) {
    s.index = Math.round(
      80 + 224 * phase(0, 2.3) + 240 * phase(2.3, 5) + 68 * phase(5, 9),
    );
    s.az = -0.5 + 0.9 * phase(0, 5) - 0.55 * phase(5, 9);
    s.el = 0.24 + 0.24 * phase(0, 4) - 0.13 * phase(4, 9);
    s.distance = 1.2 + 0.24 * phase(0, 4) - 0.12 * phase(4, 9);
    s.mode = t < 2.5 ? 2 : 0;
    s.swarm = t < 2.5 ? 0 : Math.max(1, Math.round(64 - 63 * phase(5.2, 7.4)));
    title =
      t < 2.5
        ? "A foot starts to slip"
        : t < 7.4
          ? "64 surfaces tested"
          : "One compatible surface";
    subtitle =
      t < 2.5
        ? "20° incline"
        : t < 7.4
          ? "Friction varied in simulation"
          : "Ground friction  ·  μ 0.14";
  } else {
    if (t < 2.6) {
      s.index = Math.round(500 + 110 * phase(0, 0.9));
      s.az = 0.05 + 0.94 * phase(0, 2.6);
      s.el = 0.32 + 0.12 * phase(0.6, 2.3);
      s.distance = 1.06 - 0.62 * phase(0, 1.25);
      s.center = move(0, 1.2, [0.319, -0.144, 0.453], [0.499, -0.018, 0.278]);
      s.mode = t > 0.7 ? 2 : 0;
    } else if (t < 5.1) {
      s.index = Math.round(610 - 436 * phase(2.6, 4.55));
      s.az = 0.99 - 1.5 * phase(2.6, 5.1);
      s.el = 0.44 + 0.12 * phase(2.6, 5.1);
      s.distance = 0.44 + 0.87 * phase(2.6, 5.1);
      s.center = move(2.6, 5.1, [0.499, -0.018, 0.278], [0.07, -0.2, 0.43]);
    } else {
      s.index = Math.round(174 + 436 * phase(5.1, 11.4));
      s.az = -0.51 + 1.4 * phase(5.1, 11.5) - 0.32 * phase(11.5, 15);
      s.el = 0.56 + 0.22 * phase(5.1, 8) - 0.32 * phase(8, 15);
      s.distance = 1.31 - 0.14 * phase(5.1, 8) - 0.12 * phase(10, 15);
      s.center = move(5.1, 10, [0.07, -0.2, 0.43], [0.3, -0.08, 0.43]);
      s.swarm = Math.max(1, Math.round(64 - 63 * phase(9, 11.7)));
    }
    if (portrait) s.distance *= t < 2.6 ? 0.88 : 0.7;
    title =
      t < 2.6
        ? "The pin hits the rim"
        : t < 5.1
          ? "The first mismatch"
          : t < 9
            ? "64 alternatives"
            : t < 11.7
              ? "Filtering alternatives"
              : "One compatible explanation";
    subtitle =
      t < 2.6
        ? "Contact  ·  1,220 ms"
        : t < 5.1
          ? "Joint 1  ·  348 ms"
          : t < 11.7
            ? "Simulated from the same state"
            : "Joint 1 command delay  ·  240 ms";
  }
  if (variant === "card" || variant === "portrait" || variant === "dog") {
    s.index = dog ? 536 : 560;
    s.swarm = 64;
    s.az = dog ? 0.08 : 0.63;
    s.el = dog ? 0.25 : 0.5;
    s.distance = dog ? 1.4 : 1.05;
    if (!dog) s.center = [0.25, -0.13, 0.42];
    s.mode = 0;
    title = dog ? "What caused the slip?" : "Find where it went wrong.";
    subtitle = dog ? "Go2  ·  simulation" : "Robot failure analysis";
  }
  render();
  if (film.width !== canvas.width || film.height !== canvas.height) {
    film.width = canvas.width;
    film.height = canvas.height;
  }
  ink.setTransform(1, 0, 0, 1, 0, 0);
  ink.drawImage(canvas, 0, 0);
  if (!dog && s.mode === 2) ink.drawImage(hud, 0, 0);
  ink.setTransform(film.width / W, 0, 0, film.height / H, 0, 0);
  const top = ink.createLinearGradient(0, 0, 0, 110);
  top.addColorStop(0, "#0e0e0dd9");
  top.addColorStop(1, "#0e0e0d00");
  ink.fillStyle = top;
  ink.fillRect(0, 0, W, 110);
  const bottom = ink.createLinearGradient(0, H, 0, H - 180);
  bottom.addColorStop(0, "#0e0e0df2");
  bottom.addColorStop(1, "#0e0e0d00");
  ink.fillStyle = bottom;
  ink.fillRect(0, H - 180, W, 180);
  ink.fillStyle = "#f1f0ea";
  ink.textAlign = "left";
  ink.font = "650 26px 'Segoe UI', sans-serif";
  ink.fillText("Alibi", 34, 47);
  ink.textAlign = "right";
  ink.fillStyle = "#bdbcb3";
  ink.font = "500 14px 'Segoe UI', sans-serif";
  ink.fillText((dog ? "GO2" : "PANDA") + "  /  SIMULATION", W - 34, 44);
  ink.textAlign = "left";
  ink.fillStyle = "#f3f2ec";
  ink.font = "600 " + (portrait ? 30 : 35) + "px 'Segoe UI', sans-serif";
  ink.fillText(title, 34, H - 65);
  ink.fillStyle = "#bcbab0";
  ink.font = "500 17px 'Segoe UI', sans-serif";
  ink.fillText(subtitle, 35, H - 35);
  return film.toDataURL(still ? "image/png" : "image/jpeg", 0.96);
}
