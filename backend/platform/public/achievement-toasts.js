const UNLOCK_EVENT = "portfolio:achievement";
const CHEATER_EVENT = "portfolio:cheater";
const QUIET_MS = 3000;
const TOAST_MS = 5000;

export function startAchievementToasts(window, label) {
  const { document } = window;
  const container = document.createElement("div");
  container.className = "pl-toasts";
  container.setAttribute("role", "status");
  container.setAttribute("aria-live", "polite");
  document.body.append(container);

  let queue = [];
  let isQuiet = true;
  let isShowing = false;

  const element = (tag, name, text) => {
    const node = document.createElement(tag);
    node.className = `pl-toast__${name}`;
    node.textContent = text;
    return node;
  };

  const toToast = ({ emoji, name, description, unlocked, total }) => {
    const toast = document.createElement("div");
    toast.className = "pl-toast";
    const icon = element("span", "emoji", emoji);
    icon.setAttribute("aria-hidden", "true");
    toast.append(
      icon,
      element("span", "label", label),
      element("strong", "name", name),
      element("span", "text", description),
      element("span", "count", `${unlocked} / ${total}`),
    );
    return toast;
  };

  const showNext = () => {
    if (
      isQuiet ||
      isShowing ||
      queue.length === 0 ||
      document.visibilityState === "hidden"
    ) {
      return;
    }
    const toast = toToast(queue.shift());
    isShowing = true;
    container.append(toast);
    window.setTimeout(() => {
      toast.remove();
      isShowing = false;
      showNext();
    }, TOAST_MS);
  };

  window.addEventListener(UNLOCK_EVENT, ({ detail }) => {
    queue.push(detail);
    showNext();
  });
  window.addEventListener(CHEATER_EVENT, () => {
    queue = queue.filter(({ key }) => key === "cheater");
  });
  document.addEventListener("visibilitychange", showNext);
  window.setTimeout(() => {
    isQuiet = false;
    showNext();
  }, QUIET_MS);
}

function readLabel(document) {
  try {
    const { notification_label: label } = JSON.parse(
      document.querySelector('meta[name="pl-achievements"]').content,
    );
    return typeof label === "string" ? label : null;
  } catch {
    return null;
  }
}

if (typeof document !== "undefined") {
  const label = readLabel(document);
  if (label !== null) {
    startAchievementToasts(window, label);
  }
}
