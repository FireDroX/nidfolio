const SAVE_LIMIT = 256000;
const SAVE_DELAY = 250;
const NO_ITEMS = "[]";

function readSave(key) {
  try {
    const text = key && localStorage.getItem(key);
    return text && text.length <= SAVE_LIMIT ? text : NO_ITEMS;
  } catch {
    return NO_ITEMS;
  }
}

function toPayload(value) {
  const bytes = new TextEncoder().encode(JSON.stringify(value));
  let binary = "";
  for (let start = 0; start < bytes.length; start += 32768) {
    binary += String.fromCharCode(...bytes.subarray(start, start + 32768));
  }
  return btoa(binary)
    .replaceAll("+", "-")
    .replaceAll("/", "_")
    .replaceAll("=", "");
}

function createSaves(publicId) {
  const key = publicId ? `pl-save:${publicId}` : null;
  const texts = { local: readSave(key), session: NO_ITEMS };
  let pending = 0;

  function flush() {
    if (!pending) {
      return;
    }
    clearTimeout(pending);
    pending = 0;
    try {
      localStorage.setItem(key, texts.local);
    } catch {
      return;
    }
  }

  window.addEventListener("pagehide", flush);
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "hidden") {
      flush();
    }
  });

  return {
    all: () => ({ ...texts }),
    refresh() {
      const text = readSave(key);
      if (!key || text === texts.local) {
        return false;
      }
      texts.local = text;
      return true;
    },
    store(area, text) {
      if (
        !Object.hasOwn(texts, area) ||
        typeof text !== "string" ||
        text.length > SAVE_LIMIT
      ) {
        return;
      }
      texts[area] = text;
      if (area === "local" && key) {
        pending ||= setTimeout(flush, SAVE_DELAY);
      }
    },
  };
}

function setUpPlayer(player) {
  let frame = player.querySelector("iframe");
  const address = frame.dataset.src;
  const saves = createSaves(frame.dataset.plSave);
  const button = (action) =>
    player.querySelector(`[data-pl-action="${action}"]`);
  const fullscreen = button("fullscreen");
  const phone = button("phone");
  const copy = button("copy");

  function load(target) {
    target.src = `${address}#pl-save=${toPayload({ ...saves.all(), hash: "" })}`;
  }

  window.addEventListener("message", ({ source, origin, data }) => {
    if (!source || source !== frame.contentWindow || origin !== "null") {
      return;
    }
    if (Object.prototype.toString.call(data) !== "[object Object]") {
      return;
    }
    if (data.type === "pl-storage-request") {
      source.postMessage({ type: "pl-storage-restore", ...saves.all() }, "*");
    } else if (data.type === "pl-storage-save") {
      saves.store(data.area, data.text);
    }
  });
  load(frame);

  function restart() {
    const fresh = frame.cloneNode();
    load(fresh);
    frame.replaceWith(fresh);
    frame = fresh;
  }

  button("reload").addEventListener("click", restart);
  window.addEventListener("pageshow", ({ persisted }) => {
    if (persisted && saves.refresh()) {
      restart();
    }
  });

  phone?.addEventListener("click", () => {
    const isPhone = player.classList.toggle("is-phone");
    phone.setAttribute("aria-pressed", String(isPhone));
  });

  if (copy && navigator.clipboard) {
    const link = player.querySelector("[data-pl-link]");
    const status = player.querySelector('[role="status"]');
    copy.addEventListener("click", () => {
      navigator.clipboard.writeText(link.href).then(
        () => {
          status.textContent = copy.dataset.plCopied;
        },
        () => {
          status.textContent = copy.dataset.plFailed;
        },
      );
    });
    copy.hidden = false;
  }

  if (document.fullscreenEnabled) {
    fullscreen.addEventListener("click", () => {
      if (document.fullscreenElement) {
        document.exitFullscreen();
      } else {
        player.requestFullscreen().catch(() => {});
      }
    });
    document.addEventListener("fullscreenchange", () => {
      fullscreen.setAttribute(
        "aria-pressed",
        String(document.fullscreenElement === player),
      );
    });
  } else {
    fullscreen.hidden = true;
  }

  window.addEventListener("blur", () => {
    player.classList.toggle("is-focused", document.activeElement === frame);
  });
  window.addEventListener("focus", () => {
    player.classList.remove("is-focused");
  });

  player.querySelector("[data-pl-actions]").hidden = false;
}

document.querySelectorAll("[data-pl-player]").forEach(setUpPlayer);
