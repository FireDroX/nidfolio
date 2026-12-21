const SYMBOLS = ["{ }", "</>", "&&", "=>", "[ ]", "::", "!=", "/*"];
const BEST_KEY = "paires.best";
const HIDE_DELAY = 750;

const element = (id) => document.getElementById(id);
const board = element("board");
const status = element("status");

let opened = [];
let found = 0;
let moves = 0;
let hideTimer = 0;

function readBest() {
  try {
    return Number(localStorage.getItem(BEST_KEY)) || 0;
  } catch {
    return 0;
  }
}

function saveBest(value) {
  try {
    localStorage.setItem(BEST_KEY, String(value));
  } catch {
    return;
  }
}

function shuffle(values) {
  const result = [...values];
  for (let index = result.length - 1; index > 0; index -= 1) {
    const other = Math.floor(Math.random() * (index + 1));
    [result[index], result[other]] = [result[other], result[index]];
  }
  return result;
}

function show(card, isOpen) {
  card.classList.toggle("is-open", isOpen);
  card.textContent = isOpen ? card.dataset.symbol : "";
  card.setAttribute(
    "aria-label",
    isOpen
      ? `Carte ${card.dataset.position} : ${card.dataset.symbol}`
      : `Carte ${card.dataset.position}, cachée`,
  );
}

function hideOpened() {
  clearTimeout(hideTimer);
  hideTimer = 0;
  opened.forEach((card) => show(card, false));
  opened = [];
}

function open(card) {
  if (card.classList.contains("is-open")) {
    return;
  }
  if (hideTimer) {
    hideOpened();
  }
  show(card, true);
  opened.push(card);
  if (opened.length < 2) {
    return;
  }

  moves += 1;
  element("moves").textContent = moves;
  const [first, second] = opened;
  if (first.dataset.symbol !== second.dataset.symbol) {
    hideTimer = setTimeout(hideOpened, HIDE_DELAY);
    return;
  }
  opened.forEach((opening) => opening.classList.add("is-found"));
  opened = [];
  found += 1;
  if (found === SYMBOLS.length) {
    finish();
  }
}

function finish() {
  const best = readBest();
  const isRecord = best === 0 || moves < best;
  if (isRecord) {
    saveBest(moves);
  }
  showBest();
  status.textContent = isRecord
    ? `Gagné en ${moves} coups, nouveau record !`
    : `Gagné en ${moves} coups. Votre record est de ${best}.`;
}

function showBest() {
  const best = readBest();
  element("best").textContent = best === 0 ? "aucun" : `${best} coups`;
}

function start() {
  clearTimeout(hideTimer);
  hideTimer = 0;
  opened = [];
  found = 0;
  moves = 0;
  element("moves").textContent = "0";
  status.textContent = "Retrouvez les huit paires en un minimum de coups.";
  board.replaceChildren(
    ...shuffle([...SYMBOLS, ...SYMBOLS]).map((symbol, index) => {
      const card = document.createElement("button");
      card.type = "button";
      card.className = "card";
      card.dataset.symbol = symbol;
      card.dataset.position = index + 1;
      show(card, false);
      card.addEventListener("click", () => open(card));
      return card;
    }),
  );
}

element("restart").addEventListener("click", start);
showBest();
start();
