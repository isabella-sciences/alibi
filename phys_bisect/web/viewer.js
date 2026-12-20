const $ = (id) => document.getElementById(id);
const store = JSON.parse($("data").textContent),
  deck = store.cases;
const query = new URLSearchParams(location.hash.slice(1));
const chosen = deck?.find((a) => a.id === query.get("case")) || deck?.[0];
const D = chosen || store,
  R = D.run,
  pin = R.rig === "pin-v1";
let blind = Boolean(
  !D.mechanism && deck && query.has("blind") && chosen.answer,
);
function gallery() {
  if (!deck) return;
  $("file").hidden = true;
  function openCase(id, test = false) {
    location.hash = "case=" + id + (test ? "&blind=1" : "");
    location.reload();
  }
  $("cases").hidden = blind;
  deck.forEach((a) => option("cases", a.title, a.id));
  $("cases").value = chosen.id;
  $("cases").onchange = (e) => openCase(e.target.value);
  $("blind").hidden = false;
  $("blind").onclick = () => {
    if (blind) return openCase(chosen.id);
    const pool = deck.filter(
      (a) => a.answer && a.id !== chosen.id && !a.mechanism,
    );
    openCase(pool[Math.floor(Math.random() * pool.length)].id, true);
  };
  if (!blind) return;
  text("blind", "Reveal result");
  $("analysis").hidden = true;
  $("quiz").hidden = false;
  $("key").hidden = true;
  text("scene", "BLIND TEST   /   SIMULATION");
  const h = document.createElement("h2");
  h.textContent = "What changed?";
  const p = document.createElement("p");
  p.textContent =
    "Compare the nominal path with the observed motion. One setting changed in this simulated run. Pick a family to see the evidence.";
  $("quiz").append(h, p);
  for (const guess of [
    "X delay",
    "Moving mass",
    "X stiffness",
    "Socket shift",
  ]) {
    const b = document.createElement("button");
    b.textContent = guess;
    $("quiz").append(b);
    b.onclick = () => {
      blind = false;
      $("analysis").hidden = false;
      $("quiz").hidden = true;
      $("key").hidden = false;
      $("cases").hidden = false;
      text("blind", "Blind test");
      text(
        "kind",
        guess === chosen.answer
          ? "Correct   /   synthetic"
          : "Injected   /   " + chosen.answer,
      );
      text("scene", "PIN INSERTION");
      frame(index);
    };
  }
}
const time = D.time,
  last = time.length - 1,
  end = time[last],
  rows = R.branches;
const fmt = (t) => Number((t * 1000).toFixed(1)) + " ms";
const text = (id, s) => ($(id).textContent = s);
const option = (id, s, v) => $(id).add(new Option(s, v));
const at = (a, t) => {
  let l = 0,
    h = a.length - 1;
  while (l < h) {
    let m = (l + h) >> 1;
    if (a[m] < t) l = m + 1;
    else h = m;
  }
  return l && a[l] - t > t - a[l - 1] ? l - 1 : l;
};
const pos = (q) => [q[0] * 1000 - 44, q[1] * 1000 + 54];
let index = at(time, pin ? 1.08 : R.time_s || 0),
  branch = 0,
  channel = pin ? 2 : Math.max(0, R.channels.indexOf(R.channel));
let ghost = pin && R.index !== null ? 6 : 0,
  playing = false,
  draw = null,
  mode = 0;
let yaw = 0.38,
  pitch = 0.28,
  span = 184;
const view = $("view"),
  flat = $("flat"),
  chart = $("chart");
function resize(c) {
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  const w = Math.round(c.clientWidth * dpr),
    h = Math.round(c.clientHeight * dpr);
  if (c.width !== w || c.height !== h) {
    c.width = w;
    c.height = h;
  }
}
function resize2D(c) {
  resize(c);
  const ctx = c.getContext("2d");
  ctx.setTransform(
    c.width / c.clientWidth,
    0,
    0,
    c.height / c.clientHeight,
    0,
    0,
  );
  ctx.clearRect(0, 0, c.clientWidth, c.clientHeight);
  return ctx;
}
function line(ctx, x, y, X, Y, color) {
  ctx.beginPath();
  ctx.moveTo(x, y);
  ctx.lineTo(X, Y);
  ctx.strokeStyle = color;
  ctx.lineWidth = 1;
  ctx.stroke();
}
function plot(ctx, x, y, w, h, k, all = false) {
  const vals = [
    ...D.nominal.map((q) => q[k]),
    ...D.observed.map((q) => q[k]),
    ...(D.paths[branch] || []).map((q) => q[k]),
  ];
  const lo = Math.min(...vals),
    hi = Math.max(...vals),
    range = hi - lo || 1;
  const xx = (t) => x + (w * t) / end,
    yy = (v) => y + h - ((v - lo) * h) / range;
  ctx.font = "11px Consolas, monospace";
  if (!all) {
    for (let i = 0; i <= 4; i++)
      line(ctx, x, y + (h * i) / 4, x + w, y + (h * i) / 4, "#27323c");
    if (R.split !== null) {
      const mark = xx(time[D.ids.indexOf(R.split)]);
      ctx.fillStyle = "#8badcc0d";
      ctx.fillRect(mark, y, x + w - mark, h);
      ctx.fillStyle = "#93a3b3";
      if (w > 440 && mark < x + w - 64)
        ctx.fillText("HOLDOUT", mark + 6, y - 6);
    }
    if (R.index !== null) {
      const mark = xx(R.time_s);
      line(ctx, mark, y - 2, mark, y + h, "#ff8a4d");
      ctx.fillStyle = "#ff8a4d";
      ctx.fillText(
        "t* " + fmt(R.time_s),
        Math.min(mark + 5, x + w - 74),
        y - 6,
      );
    }
  } else line(ctx, x, y + h, x + w, y + h, "#53677a");
  function path(t, points, color, width, style = []) {
    ctx.setLineDash(style);
    ctx.beginPath();
    points.forEach((q, i) => ctx.lineTo(xx(t[i]), yy(q[k])));
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.lineJoin = "round";
    ctx.stroke();
    ctx.setLineDash([]);
  }
  path(time, D.nominal, "#ff6079", 1.6, [5, 3]);
  if (rows.length && !blind) path(D.branchTime, D.paths[branch], "#58e5b6", 3);
  path(time, D.observed, "#ff853d", 1.5);
  const tx = xx(time[index]);
  line(ctx, tx, y - 1, tx, y + h, "#f2f7fdaf");
  ctx.fillStyle = "#fff";
  ctx.beginPath();
  ctx.arc(tx, yy(D.observed[index][k]), 3.3, 0, 7);
  ctx.fill();
}
function signals() {
  const ctx = resize2D(flat),
    w = flat.clientWidth,
    h = flat.clientHeight;
  const count = Math.min(R.channels.length, 6);
  const top = 90,
    step = (h - top - 26) / count;
  for (let i = 0; i < count; i++) {
    const k = (channel + i) % R.channels.length;
    ctx.font = "12px Consolas, monospace";
    ctx.fillStyle = "#d8e2ed";
    ctx.fillText(R.channels[k], 18, top + i * step + 12);
    plot(
      ctx,
      Math.min(w * 0.23, 120),
      top + i * step,
      w - Math.min(w * 0.23, 120) - 20,
      step * 0.72,
      k,
      true,
    );
  }
}
function scene() {
  if (!draw) {
    signals();
    return;
  }
  resize(view);
  const p = pos(D.observed[index]);
  const ref =
    ghost === 5 && rows.length
      ? D.paths[branch][at(D.branchTime, time[index])]
      : D.nominal[index];
  const target = pos(ref);
  draw({
    yaw,
    pitch,
    cx: p[0] * 0.57,
    cz: 33 + p[1] * 0.65,
    span: Math.max(span, (139 * view.height) / view.width),
    aspect: view.width / view.height,
    socket: R.source === "Synthetic / shifted-socket" ? -5 : 0,
    pos: p,
    ghost: target,
    mode,
    mark: Math.hypot(p[0] - target[0], p[1] - target[1]) > 0.45 ? ghost : 0,
  });
}
function frame(i) {
  index = Math.max(0, Math.min(last, i));
  $("timeline").value = index;
  text("clock", time[index].toFixed(3) + " s");
  text("cursor", Number(D.observed[index][channel].toPrecision(5)).toString());
  plot(
    resize2D(chart),
    2,
    26,
    chart.clientWidth - 4,
    chart.clientHeight - 38,
    channel,
  );
  scene();
}
function toggle(play) {
  playing = play;
  text("play", playing ? "Ⅱ" : "▶");
  if (!play) return;
  let start = performance.now(),
    t = time[index === last ? 0 : index];
  const tick = (now) => {
    if (!playing) return;
    t += (now - start) * 0.001 * Number($("speed").value);
    start = now;
    frame(at(time, t));
    if (t >= end) toggle(false);
    else requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);
}
function seek(i) {
  toggle(false);
  frame(i);
}
function setGhost(g) {
  ghost = g;
  text("ghost", g === 6 ? "Nominal" : g === 5 ? "Branch" : "Ghost off");
  $("ghost").className = g === 5 ? "branch on" : g ? "on" : "";
  scene();
}
function pick(i, change = true) {
  branch = i;
  $("branch").value = i;
  const b = rows[i];
  text(
    "readout",
    "Fit " +
      b.fit.toFixed(3) +
      "  /  Tail " +
      b.test.toFixed(3) +
      "  ·  " +
      (b.passed ? "Pass" : "Reject"),
  );
  if (change && draw) setGhost(5);
  frame(index);
}
function modeSwitch(i) {
  mode = i;
  [...$("modes").children].forEach((b, k) => b.classList.toggle("on", k === i));
  scene();
}
function actions() {
  $("timeline").max = last;
  $("timeline").oninput = (e) => seek(+e.target.value);
  $("play").onclick = () => toggle(!playing);
  $("prev").onclick = () => seek(index - 1);
  $("next").onclick = () => seek(index + 1);
  $("jump").onclick = () => seek(at(time, R.time_s || 0));
  $("channel").onchange = (e) => {
    channel = +e.target.value;
    frame(index);
  };
  $("branch").onchange = (e) => pick(+e.target.value);
  $("ghost").onclick = () =>
    setGhost(ghost === 6 && rows.length && !blind ? 5 : ghost ? 0 : 6);
  $("reset").onclick = () => {
    yaw = 0.38;
    pitch = 0.28;
    span = 184;
    scene();
  };
  window.onkeydown = (e) => {
    if (["SELECT", "INPUT", "BUTTON"].includes(e.target.tagName)) return;
    if (e.code === "Space") {
      e.preventDefault();
      toggle(!playing);
    }
    if (e.key === "ArrowRight") seek(index + 1);
    if (e.key === "ArrowLeft") seek(index - 1);
  };
  const drag = (c, move, click) => {
    let pt;
    c.onpointerdown = (e) => {
      c.setPointerCapture(e.pointerId);
      pt = [e.clientX, e.clientY];
      if (click) click(e);
    };
    c.onpointermove = (e) => {
      if (!pt) return;
      move(e, e.clientX - pt[0], e.clientY - pt[1]);
      pt = [e.clientX, e.clientY];
    };
    c.onlostpointercapture =
      c.onpointerup =
      c.onpointercancel =
        () => (pt = null);
  };
  drag(view, (e, dx, dy) => {
    yaw -= dx * 0.009;
    pitch = Math.min(1.45, Math.max(-0.45, pitch + dy * 0.007));
    scene();
  });
  view.onwheel = (e) => {
    e.preventDefault();
    span = Math.max(68, Math.min(330, span * Math.exp(e.deltaY * 0.001)));
    scene();
  };
  const goto = (e) =>
    seek(
      at(
        time,
        ((e.clientX - chart.getBoundingClientRect().left) / chart.clientWidth) *
          end,
      ),
    );
  drag(chart, goto, goto);
  window.addEventListener("resize", () => frame(index));
}
async function init() {
  text("file", R.source);
  text(
    "kind",
    pin || D.mechanism || R.rig === "custom"
      ? "MuJoCo  /  " + R.status.toUpperCase()
      : "Tracking  /  " + R.status.toUpperCase(),
  );
  const only = rows.find((b) => b.passed);
  text(
    "status",
    R.survivors === 1
      ? only.family + " " + only.label
      : R.survivors > 1
        ? R.survivors + " plausible fits"
        : R.index === null
          ? "Within tolerance"
          : !rows.length
            ? "Short tail"
            : "No fit",
  );
  text(
    "result",
    rows.length
      ? R.survivors === 1
        ? "One branch passed both windows. Check the timing against an independent signal."
        : R.survivors > 1
          ? "Multiple branches fit. A second measurement could separate them."
          : "Every candidate missed at least one gate. Check the model and the logged clocks."
      : R.index === null
        ? "No sustained mismatch at this threshold."
        : "The run ends too close to the first mismatch.",
  );
  text(
    "jump",
    R.index === null
      ? "↤   Return to start"
      : "↤   First mismatch  ·  " + fmt(R.time_s),
  );
  text("total", rows.length + " branches");
  text(
    "note",
    R.samples.toLocaleString("en-US") +
      " SAMPLES   /   " +
      R.probes.length +
      " PREFIX PROBES",
  );
  text(
    "scene",
    pin
      ? "PIN INSERTION"
      : R.rig === "video"
        ? "MARKER TRACKS"
        : "SIGNAL COMPARISON",
  );
  text(
    "detail",
    "First run of " +
      R.sustain +
      " samples above " +
      R.threshold +
      " channel scales. A branch must reduce fit error by more than 20% and stay at or below " +
      R.gate +
      " scaled RMS in the fit and holdout windows. " +
      (pin
        ? "The red ghost shows the nominal path. Drag to orbit, scroll to zoom and click Nominal to cycle overlays. The jaws and housing are illustrative."
        : D.mechanism
          ? "Predictions use the bundled robot simulation."
          : R.rig === "custom"
            ? "Predictions use your MJCF at reset."
            : "Paired signals only. Timing offsets can reflect clock skew or controller response.") +
      " Scores use every sample. The display may thin paths. Compatible models do not establish causality.",
  );
  R.channels.forEach((s, i) => option("channel", s, i));
  $("channel").value = channel;
  if (rows.length) {
    const seen = new Set(),
      max = Math.max(...rows.map((b) => Math.log1p(b.fit)));
    rows.forEach((r, i) => {
      option("branch", i + 1 + "   " + r.family + "  " + r.label, i);
      if (seen.has(r.family)) return;
      seen.add(r.family);
      const b = document.createElement("button");
      b.className = "row" + (r.passed ? " pass" : "");
      const first = document.createElement("span"),
        small = document.createElement("small"),
        score = document.createElement("span");
      first.textContent = r.family + " ";
      small.textContent = r.label;
      first.append(small);
      score.textContent = r.fit.toFixed(2);
      const bar = document.createElement("i"),
        em = document.createElement("em");
      em.style.width = Math.max(2, (Math.log1p(r.fit) / max) * 100) + "%";
      bar.append(em);
      b.title = "Best fit in family · bar length uses log(1 + RMS)";
      b.append(first, score, bar);
      b.onclick = () => pick(i);
      $("rows").append(b);
    });
  } else for (const id of ["branch", "key", "readout"]) $(id).hidden = true;
  if (pin) {
    const mesh = tooling();
    if (navigator.gpu && location.hash !== "#gl") {
      try {
        draw = await gpuRenderer(view, mesh);
        text("engine", "WEBGPU");
      } catch (e) {
        console.warn("WebGPU", e);
      }
    }
    if (!draw)
      try {
        draw = glRenderer(view, mesh);
        text("engine", "WEBGL 2");
      } catch (e) {
        console.warn("WebGL", e);
      }
  }
  if (!draw) {
    view.hidden = true;
    flat.hidden = false;
    $("modes").hidden = true;
    document.querySelector(".views").hidden = true;
    text("engine", "SIGNALS");
  } else {
    ["Camera", "Wireframe", "Segments", "Depth", "Points"].forEach((s, i) => {
      const b = document.createElement("button");
      b.textContent = s;
      b.onclick = () => modeSwitch(i);
      $("modes").append(b);
    });
    modeSwitch(0);
  }
  gallery();
  actions();
  if (rows.length) pick(0, false);
  frame(index);
  window.ready = true;
  if (deck) window.onhashchange = () => location.reload();
}
init();
