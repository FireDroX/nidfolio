const STORAGE_PREFIX = "pl-achievements:";

export function startAchievementsPage(window, data) {
  const { document } = window;
  const storageKey = `${STORAGE_PREFIX}${data.portfolio}`;
  const progress = document.querySelector("[data-pl-progress]");
  const list = document.querySelector("[data-pl-achievements]");
  const findCard = (key) =>
    list.querySelector(`[data-pl-achievement="${key}"]`);
  const hints = new Map(
    [...(list?.querySelectorAll("[data-pl-achievement]") ?? [])].map((card) => [
      card.getAttribute("data-pl-achievement"),
      card.querySelector("[data-pl-text]").textContent,
    ]),
  );

  const readUnlocked = () => {
    try {
      const { unlocked } =
        JSON.parse(window.localStorage.getItem(storageKey)) ?? {};
      return Array.isArray(unlocked) ? unlocked : [];
    } catch {
      return [];
    }
  };

  const addCheater = () => {
    const index = data.items.findIndex(({ key }) => key === "cheater");
    const model = list.querySelector("[data-pl-achievement]");
    if (index < 0 || !model) {
      return;
    }
    const { key, emoji, name } = data.items[index];
    const card = model.cloneNode(true);
    card.setAttribute("data-pl-achievement", key);
    card.querySelector("[data-pl-emoji]").textContent = emoji;
    card.querySelector("[data-pl-name]").textContent = name;
    const next = data.items
      .slice(index + 1)
      .map((item) => findCard(item.key))
      .find(Boolean);
    list.insertBefore(card, next ?? null);
  };

  const renderCards = (unlocked) => {
    const cheater = findCard("cheater");
    if (!unlocked.includes("cheater")) {
      cheater?.remove();
    } else if (!cheater) {
      addCheater();
    }
    for (const { key, description } of data.items) {
      const card = findCard(key);
      if (!card) {
        continue;
      }
      const isUnlocked = unlocked.includes(key);
      card.classList.toggle("is-unlocked", isUnlocked);
      card.querySelector("[data-pl-text]").textContent = isUnlocked
        ? description
        : hints.get(key);
      card.querySelector("[data-pl-state]").textContent = list.getAttribute(
        isUnlocked ? "data-pl-label-unlocked" : "data-pl-label-locked",
      );
    }
  };

  const renderProgress = (unlocked) => {
    const counted = data.items.filter(
      ({ key }) => key !== "cheater" || unlocked.includes(key),
    );
    const done = counted.filter(({ key }) => unlocked.includes(key)).length;
    progress.querySelector("[data-pl-count]").textContent = String(done);
    progress.querySelector("[data-pl-total]").textContent = String(
      counted.length,
    );
    const bar = progress.querySelector("progress");
    bar.max = counted.length;
    bar.value = done;
    progress.querySelector("[data-pl-status]").textContent =
      progress.getAttribute(
        done === counted.length
          ? "data-pl-label-complete"
          : "data-pl-label-in-progress",
      );
  };

  const render = () => {
    const unlocked = readUnlocked();
    if (list) {
      renderCards(unlocked);
    }
    if (progress) {
      renderProgress(unlocked);
    }
  };

  window.addEventListener("portfolio:achievement", render);
  window.addEventListener("portfolio:cheater", render);
  window.addEventListener("storage", ({ key }) => {
    if (key === storageKey || key === null) {
      render();
    }
  });
  window.addEventListener("pageshow", ({ persisted }) => {
    if (persisted) {
      render();
    }
  });
  render();
}

function readData(document) {
  try {
    const data = JSON.parse(
      document.querySelector('meta[name="pl-achievements"]').content,
    );
    return typeof data.portfolio === "string" && Array.isArray(data.items)
      ? data
      : null;
  } catch {
    return null;
  }
}

if (typeof document !== "undefined") {
  const data = readData(document);
  if (data) {
    startAchievementsPage(window, data);
  }
}
