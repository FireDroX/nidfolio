const STORAGE_PREFIX = "pl-achievements:";
const UNLOCK_EVENT = "portfolio:achievement";
const CHEATER_EVENT = "portfolio:cheater";
const KEYS = [
  "hidden-page",
  "very-interesting-portfolio",
  "burning-eyes",
  "explorer",
  "copyright",
  "thats-me",
  "project-hopper",
  "the-curator",
  "back-for-more",
  "regular-visitor",
  "portfolio-enjoyer",
  "recruiter",
  "nerd",
  "konami-code",
  "lost-page",
  "cheater",
  "achievement-hunter",
];
const PAGES = ["home", "about", "projects", "contact"];
const DAY = /^\d{4}-\d{1,2}-\d{1,2}$/;
const FORM_FIELDS =
  "input, textarea, select, [contenteditable]:not([contenteditable=false])";
const KONAMI =
  "arrowup arrowup arrowdown arrowdown arrowleft arrowright arrowleft arrowright b a";
const COPYRIGHT_CLICKS = 3;
const SECONDS_ON_SITE = 60;
const PROJECTS_TO_HOP = 3;
const DAYS_TO_BE_REGULAR = 3;
const VISITS_TO_ENJOY = 42;

function readObject(text) {
  try {
    const value = JSON.parse(text);
    return value !== null && typeof value === "object" ? value : {};
  } catch {
    return {};
  }
}

function readStrings(value, isValid) {
  return Array.isArray(value)
    ? [
        ...new Set(
          value.filter((item) => typeof item === "string" && isValid(item)),
        ),
      ]
    : [];
}

function readCount(value, max) {
  return Number.isInteger(value) && value >= 0 && value <= max ? value : 0;
}

function readProgressFrom(text) {
  const stored = readObject(text);
  return {
    unlocked: readStrings(stored.unlocked, (key) => KEYS.includes(key)),
    pages: readStrings(stored.pages, (page) => PAGES.includes(page)),
    projects: readStrings(stored.projects, Boolean),
    days: readStrings(stored.days, (day) => DAY.test(day)).slice(
      0,
      DAYS_TO_BE_REGULAR,
    ),
    visits: readCount(stored.visits, VISITS_TO_ENJOY),
  };
}

function toTypedCharacter(key) {
  const character = key.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
  return /^[a-z0-9]$/.test(character) ? character : "";
}

export function startAchievements(window, data) {
  const storageKey = `${STORAGE_PREFIX}${data.portfolio}`;
  const items = new Map(
    data.items
      .filter((item) => KEYS.includes(item?.key))
      .map((item) => [item.key, item]),
  );
  let elapsed = 0;
  let timer = null;
  let clicks = 0;
  let typed = "";
  let recentKeys = [];

  const load = (area) => {
    try {
      return { text: window[area].getItem(storageKey) };
    } catch {
      return null;
    }
  };

  const save = (area, value) => {
    try {
      window[area].setItem(storageKey, JSON.stringify(value));
      return true;
    } catch {
      return false;
    }
  };

  const readProgress = () => {
    const entry = load("localStorage");
    return entry && readProgressFrom(entry.text);
  };

  const readElapsed = () =>
    readCount(
      readObject(load("sessionStorage")?.text).elapsed,
      SECONDS_ON_SITE,
    );

  const change = (apply) => {
    const progress = readProgress();
    if (!progress) {
      return null;
    }
    apply(progress);
    return save("localStorage", progress) ? progress : null;
  };

  const isLocked = (key) =>
    items.has(key) && readProgress()?.unlocked.includes(key) === false;

  const emit = (key, unlocked) => {
    const counted = [...items.keys()].filter(
      (id) => id !== "cheater" || unlocked.includes(id),
    );
    const { emoji, name, description } = items.get(key);
    window.dispatchEvent(
      new window.CustomEvent(UNLOCK_EVENT, {
        detail: {
          key,
          emoji,
          name,
          description,
          unlocked: counted.filter((id) => unlocked.includes(id)).length,
          total: counted.length,
        },
      }),
    );
  };

  const unlock = (key) => {
    if (!isLocked(key)) {
      return;
    }
    const progress = change(({ unlocked }) => unlocked.push(key));
    if (progress) {
      emit(key, progress.unlocked);
      checkHunter();
    }
  };

  const checkHunter = () => {
    const unlocked = readProgress()?.unlocked;
    const isComplete = [...items.keys()].every(
      (key) =>
        key === "cheater" ||
        key === "achievement-hunter" ||
        unlocked?.includes(key),
    );
    if (isComplete) {
      unlock("achievement-hunter");
    }
  };

  const tick = () => {
    if (window.document.visibilityState === "visible") {
      elapsed = Math.min(
        Math.max(readElapsed(), elapsed) + 1,
        SECONDS_ON_SITE,
      );
      save("sessionStorage", { elapsed });
      if (elapsed === SECONDS_ON_SITE) {
        unlock("very-interesting-portfolio");
      }
    }
    if (
      elapsed === SECONDS_ON_SITE ||
      !isLocked("very-interesting-portfolio")
    ) {
      window.clearInterval(timer);
      timer = null;
    }
  };

  const startTimer = () => {
    if (timer === null && isLocked("very-interesting-portfolio")) {
      timer = window.setInterval(tick, 1000);
    }
  };

  const cheat = () => {
    const previous = readProgress();
    const progress = { ...readProgressFrom(null), unlocked: ["cheater"] };
    if (
      !items.has("cheater") ||
      !previous ||
      !save("localStorage", progress)
    ) {
      return;
    }
    elapsed = 0;
    clicks = 0;
    typed = "";
    recentKeys = [];
    save("sessionStorage", { elapsed });
    if (!previous.unlocked.includes("cheater")) {
      emit("cheater", progress.unlocked);
    }
    startTimer();
  };

  const recordPageLoad = () => {
    const session = load("sessionStorage");
    const isNewVisit =
      session !== null &&
      session.text === null &&
      save("sessionStorage", { elapsed: 0 });
    const now = new window.Date();
    const today = `${now.getFullYear()}-${now.getMonth() + 1}-${now.getDate()}`;
    change((progress) => {
      const add = (list, value) => {
        if (!list.includes(value)) {
          list.push(value);
        }
      };
      if (isNewVisit) {
        progress.visits = Math.min(progress.visits + 1, VISITS_TO_ENJOY);
      }
      if (progress.days.length < DAYS_TO_BE_REGULAR) {
        add(progress.days, today);
      }
      if (data.pages.includes(data.page)) {
        add(progress.pages, data.page);
      }
      if (data.page === "project" && data.projects.includes(data.project)) {
        add(progress.projects, data.project);
      }
    });
  };

  const unlockReached = () => {
    const progress = readProgress();
    if (!progress) {
      return;
    }
    const source = new window.URLSearchParams(window.location.search)
      .get("utm_source")
      ?.toLowerCase();
    const reached = {
      "hidden-page": data.page === "achievements",
      "lost-page": data.page === "not_found",
      explorer: data.pages.every((page) => progress.pages.includes(page)),
      "project-hopper": progress.projects.length >= PROJECTS_TO_HOP,
      "the-curator": data.projects.every((slug) =>
        progress.projects.includes(slug),
      ),
      "back-for-more": progress.days.length >= 2,
      "regular-visitor": progress.days.length >= DAYS_TO_BE_REGULAR,
      "portfolio-enjoyer": progress.visits >= VISITS_TO_ENJOY,
      recruiter: source === "linkedin",
      nerd: source === "github",
    };
    for (const [key, isReached] of Object.entries(reached)) {
      if (isReached) {
        unlock(key);
      }
    }
  };

  const watchColorScheme = () => {
    const light = window.matchMedia("(prefers-color-scheme: light)");
    const check = () => {
      if (light.matches) {
        unlock("burning-eyes");
      }
    };
    light.addEventListener("change", check);
    check();
  };

  window.addEventListener(CHEATER_EVENT, cheat);

  window.document.addEventListener("click", (event) => {
    if (event.target.closest?.("[data-pl-copyright]")) {
      clicks += 1;
      if (clicks >= COPYRIGHT_CLICKS) {
        unlock("copyright");
      }
    }
  });

  window.addEventListener("keydown", (event) => {
    if (
      event.composedPath()[0].closest?.(FORM_FIELDS) ||
      event.ctrlKey ||
      event.metaKey ||
      event.altKey ||
      event.isComposing ||
      event.repeat ||
      typeof event.key !== "string" ||
      event.key === "Shift"
    ) {
      return;
    }
    recentKeys = [...recentKeys, event.key.toLowerCase()].slice(-10);
    if (recentKeys.join(" ") === KONAMI) {
      unlock("konami-code");
    }
    const character = toTypedCharacter(event.key);
    if (data.first_name && character) {
      typed = (typed + character).slice(-data.first_name.length);
      if (typed === data.first_name) {
        unlock("thats-me");
      }
    }
  });

  recordPageLoad();
  unlockReached();
  if (items.has("burning-eyes")) {
    watchColorScheme();
  }
  if (readElapsed() >= SECONDS_ON_SITE) {
    unlock("very-interesting-portfolio");
  } else {
    startTimer();
  }
  checkHunter();
}

function readData(document) {
  try {
    const data = JSON.parse(
      document.querySelector('meta[name="pl-achievements"]').content,
    );
    const lists = [data.pages, data.projects, data.items];
    return typeof data.portfolio === "string" && lists.every(Array.isArray)
      ? data
      : null;
  } catch {
    return null;
  }
}

if (typeof document !== "undefined") {
  const data = readData(document);
  if (data) {
    startAchievements(window, data);
  }
}
