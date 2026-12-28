(() => {
  const LIMIT = 256000;
  const PREFIX = "#pl-save=";
  const script = document.currentScript;
  const pageAddress = script.dataset.plPage;
  script.remove();
  const framed = window.parent !== window;

  if (!framed && pageAddress) {
    window.stop();
    location.replace(pageAddress);
    return;
  }

  const changed = new Set();
  const areas = { local: createArea("local"), session: createArea("session") };

  function flush() {
    for (const name of changed) {
      window.parent.postMessage(
        { type: "pl-storage-save", area: name, text: areas[name].text() },
        "*",
      );
    }
    changed.clear();
  }

  function notify(name) {
    if (!framed) {
      return;
    }
    if (changed.size === 0) {
      queueMicrotask(flush);
    }
    changed.add(name);
  }

  function createArea(name) {
    const items = new Map();
    let used = 0;
    const cost = (key, value) => JSON.stringify([key, value]).length + 1;

    function write(key, value) {
      const previous = items.get(key);
      if (previous === value) {
        return;
      }
      const next =
        used -
        (previous === undefined ? 0 : cost(key, previous)) +
        cost(key, value);
      if (next + 1 > LIMIT) {
        throw new DOMException(
          "The storage quota has been exceeded.",
          "QuotaExceededError",
        );
      }
      items.set(key, value);
      used = next;
      notify(name);
    }

    function erase(key) {
      if (items.has(key)) {
        used -= cost(key, items.get(key));
        items.delete(key);
        notify(name);
      }
    }

    function load(text) {
      items.clear();
      used = 0;
      try {
        for (const [key, value] of JSON.parse(text)) {
          if (typeof key === "string" && typeof value === "string") {
            items.set(key, value);
            used += cost(key, value);
          }
        }
      } catch {
        items.clear();
        used = 0;
      }
    }

    const methods = {
      getItem: (key) => items.get(`${key}`) ?? null,
      setItem: (key, value) => write(`${key}`, `${value}`),
      removeItem: (key) => erase(`${key}`),
      clear: () => {
        if (items.size > 0) {
          items.clear();
          used = 0;
          notify(name);
        }
      },
      key: (index) => [...items.keys()][index >>> 0] ?? null,
    };

    const isName = (property) => typeof property === "string";
    const isItem = (target, property) =>
      isName(property) &&
      items.has(property) &&
      (property === "__proto__" || !(property in target));

    const storage = new Proxy(Object.create(Storage.prototype), {
      get(target, property) {
        if (property === "length") {
          return items.size;
        }
        if (Object.hasOwn(methods, property)) {
          return methods[property];
        }
        return isItem(target, property)
          ? items.get(property)
          : Reflect.get(target, property);
      },
      set(target, property, value) {
        if (!isName(property)) {
          return Reflect.set(target, property, value);
        }
        write(property, `${value}`);
        return true;
      },
      has: (target, property) =>
        (isName(property) && items.has(property)) ||
        Reflect.has(target, property),
      deleteProperty(target, property) {
        if (!isName(property)) {
          return Reflect.deleteProperty(target, property);
        }
        erase(property);
        return true;
      },
      ownKeys: (target) => [...items.keys(), ...Reflect.ownKeys(target)],
      getOwnPropertyDescriptor: (target, property) =>
        isName(property) && items.has(property)
          ? {
              value: items.get(property),
              writable: true,
              enumerable: true,
              configurable: true,
            }
          : Reflect.getOwnPropertyDescriptor(target, property),
      defineProperty(target, property, descriptor) {
        if (!isName(property)) {
          return Reflect.defineProperty(target, property, descriptor);
        }
        write(property, `${descriptor.value}`);
        return true;
      },
      preventExtensions: () => false,
    });

    return { storage, load, text: () => JSON.stringify([...items]) };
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

  function fromPayload(payload) {
    const binary = atob(payload.replaceAll("-", "+").replaceAll("_", "/"));
    const bytes = Uint8Array.from(binary, (character) =>
      character.charCodeAt(0),
    );
    return JSON.parse(new TextDecoder().decode(bytes));
  }

  function setFragment(fragment) {
    try {
      history.replaceState(
        history.state,
        "",
        location.href.split("#")[0] + fragment,
      );
    } catch {
      return false;
    }
    return true;
  }

  function restore() {
    let saved;
    try {
      saved = fromPayload(location.hash.slice(PREFIX.length));
    } catch {
      saved = null;
    }
    areas.local.load(saved?.local);
    areas.session.load(saved?.session);
    const hash = `${saved?.hash}`;
    setFragment(hash.startsWith("#") ? hash : "");
  }

  function reloadWithSaves({ source, data }) {
    if (source !== window.parent || data?.type !== "pl-storage-restore") {
      return;
    }
    window.removeEventListener("message", reloadWithSaves);
    const payload = toPayload({
      local: data.local,
      session: data.session,
      hash: location.hash,
    });
    if (setFragment(PREFIX + payload) && location.hash.startsWith(PREFIX)) {
      location.reload();
    }
  }

  if (framed && location.hash.startsWith(PREFIX)) {
    restore();
  } else if (framed) {
    window.stop();
    window.addEventListener("message", reloadWithSaves);
    window.parent.postMessage({ type: "pl-storage-request" }, "*");
  }

  for (const [property, area] of [
    ["localStorage", areas.local],
    ["sessionStorage", areas.session],
  ]) {
    Object.defineProperty(window, property, {
      configurable: true,
      enumerable: true,
      value: area.storage,
    });
  }
})();
