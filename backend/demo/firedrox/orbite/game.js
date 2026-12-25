const TEXTS = {
  fr: {
    score: "Score",
    best: "Record",
    rules:
      "Changez d’orbite pour attraper les éclats et éviter les débris rouges. Un clic, une touche ou la barre d’espace suffit.",
    start: "Jouer",
    again: "Rejouer",
    over: "Collision",
    record: "Nouveau record",
  },
  en: {
    score: "Score",
    best: "Best",
    rules:
      "Switch orbits to catch the sparks and avoid the red debris. A click, a tap or the space bar is all you need.",
    start: "Play",
    again: "Play again",
    over: "Collision",
    record: "New best score",
  },
};
const BEST_KEY = "orbite.best";
const TURN = Math.PI * 2;
const LANES = [0.27, 0.4];
const START_SPEED = 1.35;
const MAX_SPEED = 3;
const HIT_ANGLE = 0.13;
const CATCH_ANGLE = 0.16;

const language = navigator.language.startsWith("fr") ? "fr" : "en";
const texts = TEXTS[language];
const element = (id) => document.getElementById(id);
const canvas = element("space");
const context = canvas.getContext("2d");
const panel = element("panel");

const stars = Array.from({ length: 90 }, () => ({
  x: Math.random(),
  y: Math.random(),
  size: 0.4 + Math.random() * 1.2,
  glow: 0.2 + Math.random() * 0.6,
}));

let best = readBest();
let state = "ready";
let ship = newShip();
let items = [];
let particles = [];
let score = 0;
let travelled = 0;
let nextItemAt = 0;
let endedAt = 0;
let previousTime = 0;

function readBest() {
  try {
    return Number(localStorage.getItem(BEST_KEY)) || 0;
  } catch {
    return 0;
  }
}

function saveBest(value) {
  best = value;
  try {
    localStorage.setItem(BEST_KEY, String(value));
  } catch {
    return;
  }
}

function newShip() {
  return { angle: -Math.PI / 2, lane: 1, radius: LANES[1], trail: [] };
}

function angleAhead(from, to) {
  return (((to - from) % TURN) + TURN) % TURN;
}

function start() {
  state = "playing";
  ship = newShip();
  items = [];
  particles = [];
  score = 0;
  travelled = 0;
  nextItemAt = 0.6;
  panel.hidden = true;
  showScores();
}

function finish() {
  state = "over";
  endedAt = performance.now();
  burst(ship.angle, ship.radius, "#ff6b5e", 26);
  const isRecord = score > best;
  if (isRecord) {
    saveBest(score);
  }
  element("title").textContent = isRecord ? texts.record : texts.over;
  element("rules").textContent = `${texts.score} ${score} · ${texts.best} ${best}`;
  element("action").textContent = texts.again;
  panel.hidden = false;
  showScores();
}

function showScores() {
  element("score").textContent = score;
  element("best").textContent = best;
}

function press() {
  if (state === "playing") {
    ship.lane = 1 - ship.lane;
  } else if (performance.now() - endedAt > 450) {
    start();
  }
}

function addItems() {
  const angle = ship.angle + 2.1 + Math.random() * 0.8;
  const lane = Math.random() < 0.5 ? 0 : 1;
  const isDebris = Math.random() < 0.62;
  if (isDebris) {
    items.push({ kind: "debris", angle, lane, age: 0 });
    if (Math.random() < 0.55) {
      items.push({ kind: "spark", angle, lane: 1 - lane, age: 0 });
    }
  } else {
    items.push({ kind: "spark", angle, lane, age: 0 });
  }
}

function burst(angle, radius, color, count) {
  for (let index = 0; index < count; index += 1) {
    const direction = Math.random() * TURN;
    const speed = 0.05 + Math.random() * 0.22;
    particles.push({
      x: Math.cos(angle) * radius,
      y: Math.sin(angle) * radius,
      dx: Math.cos(direction) * speed,
      dy: Math.sin(direction) * speed,
      life: 1,
      color,
    });
  }
}

function update(delta) {
  for (const particle of particles) {
    particle.x += particle.dx * delta;
    particle.y += particle.dy * delta;
    particle.life -= delta * 1.8;
  }
  particles = particles.filter(({ life }) => life > 0);

  if (state !== "playing") {
    ship.angle += delta * 0.5;
    return;
  }

  const speed = Math.min(MAX_SPEED, START_SPEED + travelled * 0.018);
  const step = speed * delta;
  ship.angle += step;
  travelled += step;
  ship.radius += (LANES[ship.lane] - ship.radius) * Math.min(1, delta * 16);

  if (travelled >= nextItemAt) {
    addItems();
    nextItemAt = travelled + 0.85 + Math.random() * 0.5;
  }

  const remaining = [];
  for (const item of items) {
    item.age += delta;
    const ahead = angleAhead(ship.angle, item.angle);
    const distance = Math.min(ahead, TURN - ahead);
    const sameLane = Math.abs(ship.radius - LANES[item.lane]) < 0.045;
    if (item.kind === "debris" && sameLane && distance < HIT_ANGLE) {
      finish();
      return;
    }
    if (item.kind === "spark" && sameLane && distance < CATCH_ANGLE) {
      score += 1;
      burst(item.angle, LANES[item.lane], "#ffc46b", 9);
      showScores();
      continue;
    }
    if (ahead < Math.PI * 1.2 || TURN - ahead < 0.5) {
      remaining.push(item);
    }
  }
  items = remaining;
}

function draw() {
  const ratio = Math.min(2, window.devicePixelRatio || 1);
  const width = window.innerWidth;
  const height = window.innerHeight;
  if (
    canvas.width !== Math.round(width * ratio) ||
    canvas.height !== Math.round(height * ratio)
  ) {
    canvas.width = Math.round(width * ratio);
    canvas.height = Math.round(height * ratio);
  }
  context.setTransform(ratio, 0, 0, ratio, 0, 0);
  context.fillStyle = "#0d1020";
  context.fillRect(0, 0, width, height);
  for (const star of stars) {
    context.globalAlpha = star.glow;
    context.fillStyle = "#f3ecdf";
    context.fillRect(star.x * width, star.y * height, star.size, star.size);
  }
  context.globalAlpha = 1;

  const size = Math.min(width, height);
  context.translate(width / 2, height / 2);
  drawPlanet(size);
  drawLanes(size);
  for (const item of items) {
    drawItem(item, size);
  }
  if (state !== "over") {
    drawShip(size);
  }
  for (const particle of particles) {
    context.globalAlpha = particle.life;
    context.fillStyle = particle.color;
    context.beginPath();
    context.arc(particle.x * size, particle.y * size, size * 0.006, 0, TURN);
    context.fill();
  }
  context.globalAlpha = 1;
}

function drawPlanet(size) {
  const radius = size * 0.15;
  const light = context.createRadialGradient(
    -radius * 0.45,
    -radius * 0.45,
    radius * 0.1,
    0,
    0,
    radius,
  );
  light.addColorStop(0, "#f7a977");
  light.addColorStop(0.55, "#c65a5c");
  light.addColorStop(1, "#4c2650");
  context.fillStyle = light;
  context.beginPath();
  context.arc(0, 0, radius, 0, TURN);
  context.fill();
}

function drawLanes(size) {
  context.lineWidth = 1.5;
  LANES.forEach((lane, index) => {
    context.strokeStyle =
      index === ship.lane ? "rgb(243 236 223 / 0.42)" : "rgb(243 236 223 / 0.16)";
    context.beginPath();
    context.arc(0, 0, lane * size, 0, TURN);
    context.stroke();
  });
}

function drawItem(item, size) {
  const x = Math.cos(item.angle) * LANES[item.lane] * size;
  const y = Math.sin(item.angle) * LANES[item.lane] * size;
  const scale = Math.min(1, item.age * 4) * size;
  context.save();
  context.translate(x, y);
  context.rotate(item.angle + item.age * (item.kind === "spark" ? 1.5 : 0.6));
  context.beginPath();
  if (item.kind === "spark") {
    for (let point = 0; point < 8; point += 1) {
      const reach = scale * (point % 2 === 0 ? 0.024 : 0.009);
      const angle = (point / 8) * TURN;
      context.lineTo(Math.cos(angle) * reach, Math.sin(angle) * reach);
    }
    context.fillStyle = "#ffc46b";
  } else {
    for (let point = 0; point < 6; point += 1) {
      const reach = scale * (point % 2 === 0 ? 0.03 : 0.023);
      const angle = (point / 6) * TURN;
      context.lineTo(Math.cos(angle) * reach, Math.sin(angle) * reach);
    }
    context.fillStyle = "#ff6b5e";
  }
  context.closePath();
  context.fill();
  context.restore();
}

function drawShip(size) {
  const x = Math.cos(ship.angle) * ship.radius * size;
  const y = Math.sin(ship.angle) * ship.radius * size;
  for (let index = 1; index <= 9; index += 1) {
    const angle = ship.angle - index * 0.045;
    context.globalAlpha = 0.34 * (1 - index / 10);
    context.fillStyle = "#8fd3ff";
    context.beginPath();
    context.arc(
      Math.cos(angle) * ship.radius * size,
      Math.sin(angle) * ship.radius * size,
      size * 0.011 * (1 - index / 12),
      0,
      TURN,
    );
    context.fill();
  }
  context.globalAlpha = 1;
  context.save();
  context.translate(x, y);
  context.rotate(ship.angle + Math.PI / 2);
  context.fillStyle = "#f3ecdf";
  context.beginPath();
  context.moveTo(size * 0.03, 0);
  context.lineTo(-size * 0.017, size * 0.019);
  context.lineTo(-size * 0.008, 0);
  context.lineTo(-size * 0.017, -size * 0.019);
  context.closePath();
  context.fill();
  context.restore();
}

function loop(time) {
  const delta = Math.min(0.05, (time - previousTime) / 1000);
  previousTime = time;
  update(delta);
  draw();
  requestAnimationFrame(loop);
}

document.documentElement.lang = language;
for (const node of document.querySelectorAll("[data-t]")) {
  node.textContent = texts[node.dataset.t];
}
showScores();
document.body.classList.add("ready");

window.addEventListener("pointerdown", (event) => {
  event.preventDefault();
  window.focus();
  press();
});
window.addEventListener("keydown", (event) => {
  if (event.repeat || !["Space", "Enter", "ArrowUp", "ArrowDown"].includes(event.code)) {
    return;
  }
  event.preventDefault();
  press();
});
requestAnimationFrame(loop);
