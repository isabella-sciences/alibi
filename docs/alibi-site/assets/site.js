const legacyReplayQuery = new URLSearchParams(location.hash.slice(1));
if (legacyReplayQuery.has("case")) {
  location.replace(new URL("replay/" + location.hash, location.href));
}

const previewSwitch = document.querySelector(".preview-switch");
const previewImage = document.querySelector("#preview-image");
const previewFile = document.querySelector("#preview-file");
const previewKind = document.querySelector("#preview-kind");
const previewLink = document.querySelector("#preview-link");

previewSwitch.hidden = false;
previewSwitch.addEventListener("click", (event) => {
  const button = event.target.closest("[data-preview]");
  if (!button || button.getAttribute("aria-pressed") === "true") return;

  const { preview, alt, file, kind, link, action } = button.dataset;
  previewImage.src = preview;
  previewImage.alt = alt;
  previewFile.textContent = file;
  previewKind.textContent = kind;
  const previewOpen = document.querySelector("#preview-open");
  previewOpen.href = link;
  previewOpen.setAttribute("aria-label", action);
  previewLink.href = link;
  previewLink.firstElementChild.textContent = action;
  previewSwitch.querySelector('[aria-pressed="true"]').setAttribute("aria-pressed", "false");
  button.setAttribute("aria-pressed", "true");
});

document.querySelector("#try-demo").addEventListener("click", () => {
  const demo = document.querySelector("#install-uvx");
  demo.checked = true;
  demo.focus({ preventScroll: true });
});

const ask = document.querySelector("#ask");
const questionStatus = ask.querySelector(".ask-note");
const instructions = questionStatus.textContent;
for (const link of document.querySelectorAll("[data-assistant]")) {
  link.addEventListener("click", event => {
    if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey || !ask.showModal) return;
    event.preventDefault();
    const name = link.dataset.assistant;
    ask.querySelector("h2").textContent = "Ask " + name;
    const destination = ask.querySelector("#ask-link");
    destination.href = link.href;
    destination.firstElementChild.textContent = "Open " + name;
    questionStatus.textContent = instructions;
    ask.showModal();
  });
}

for (const button of document.querySelectorAll("[data-copy]")) {
  button.hidden = false;
  const initialText = button.textContent;
  const prompt = button.dataset.copy === "question";
  const copyStatus = prompt ? questionStatus : document.querySelector("#copy-status");
  let reset;

  button.addEventListener("click", async () => {
    const code = document.getElementById(button.dataset.copy);
    try {
      await navigator.clipboard.writeText(code.textContent);
      copyStatus.textContent = prompt ? "Prompt copied. Paste it in a new chat." : "Command copied.";
      button.textContent = "Copied";
    } catch {
      const range = document.createRange();
      range.selectNodeContents(code);
      const selection = window.getSelection();
      selection.removeAllRanges();
      selection.addRange(range);
      copyStatus.textContent = "Text selected. Use your copy shortcut.";
      button.textContent = "Selected";
    }
    clearTimeout(reset);
    reset = setTimeout(() => { button.textContent = initialText; }, 2000);
  });
}

const film = document.querySelector("#film");
const filmTitle = film.querySelector("h2");
const video = film.querySelector("video");

for (const link of document.querySelectorAll("[data-film]")) {
  link.addEventListener("click", (event) => {
    const modifiedClick = event.ctrlKey || event.metaKey || event.shiftKey || event.altKey;
    if (event.defaultPrevented || modifiedClick || typeof film.showModal !== "function") return;

    event.preventDefault();
    filmTitle.textContent = link.dataset.film;
    video.src = link.href;
    film.showModal();
    video.play().catch(() => {});
  });
}

film.addEventListener("close", () => {
  video.pause();
  video.removeAttribute("src");
  video.load();
});


// The curves use display samples. Fit and tail scores come from the full recording.
async function setupDelayBench() {
  const response = await fetch("assets/delay.json");
  if (!response.ok) throw new Error("Delay data unavailable");
  const { onset, split, time, observed, delays } = await response.json();
  const bench = document.querySelector("#delay-bench");
  const slider = bench.querySelector("#delay");
  const best = bench.querySelector("#best-delay");
  const match = delays.reduce((best, row) => row.fit < best.fit ? row : best);
  const startValue = slider.defaultValue;
  const x = seconds => 250 * seconds;
  const y = radians => 7 - 102.5 * radians;

  function path(angles, times) {
    const interval = 2 / (angles.length - 1);
    return "M" + angles.map((angle, i) => {
      const t = times ? times[i] : i * interval;
      return x(t).toFixed(2) + "," + y(angle).toFixed(2);
    }).join(" ");
  }

  const trajectories = delays.map(row => path(row.angle, time));
  const alternatives = bench.querySelector("#alternatives");
  for (const d of trajectories) {
    const curve = document.createElementNS("http://www.w3.org/2000/svg", "path");
    curve.setAttribute("d", d);
    alternatives.append(curve);
  }
  bench.querySelector("#observed").setAttribute("d", path(observed));
  const line = bench.querySelector("#onset");
  line.setAttribute("x1", x(onset));
  line.setAttribute("x2", x(onset));
  const dot = bench.querySelector("#start-dot");
  dot.setAttribute("cx", x(onset));
  dot.setAttribute("cy", y(observed[Math.round(onset * (observed.length - 1) / 2)]));
  bench.querySelector("#onset-label").style.left = (onset * 50) + "%";
  const shade = bench.querySelector("#holdout");
  shade.setAttribute("x", x(split));
  shade.setAttribute("width", 500 - x(split));

  function compare() {
    const index = delays.findIndex(d => d.ms === slider.valueAsNumber);
    const trial = delays[index];
    const label = trial.ms + " ms";
    slider.setAttribute("aria-valuetext", label);
    slider.style.setProperty("--progress", (index * 100 / (delays.length - 1)) + "%");
    bench.querySelector("#delay-ms").textContent = label;
    bench.querySelector("#predicted").setAttribute("d", trajectories[index]);
    // The four-by-four sheet shows the arm at 900 ms, ordered by increasing delay.
    const pose = bench.querySelector(".pose-frame");
    const column = (index % 4) * 100 / 3;
    const row = Math.floor(index / 4) * 100 / 3;
    pose.style.backgroundPosition = `${column}% ${row}%`;
    bench.querySelector("#fit").textContent = trial.fit.toFixed(2);
    bench.querySelector("#tail").textContent = trial.tail.toFixed(2);
    bench.querySelector("#verdict").textContent = trial.passed ? "Compatible" : "Rejected";
    bench.classList.toggle("passing", trial.passed);
    best.textContent = trial === match ? "Reset delay" : "Show best fit";
  }

  slider.addEventListener("input", compare);
  best.addEventListener("click", () => {
    slider.value = slider.valueAsNumber === match.ms ? startValue : match.ms;
    compare();
  });
  compare();
  bench.hidden = false;
  document.querySelector("#hint").hidden = false;
}

// The explanation and full replay link also work without the interactive panel.
setupDelayBench().catch(error => console.warn("Alibi preview:", error));
