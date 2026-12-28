const UNLOCK_EVENT = "portfolio:achievement";
const CHEATER_EVENT = "portfolio:cheater";
const QUIET_MS = 3000;
const TOAST_MS = 5000;

export function startAchievementToasts(window, { label, lockedLabel }) {
  const { document } = window;
  const container = document.createElement("div");
  container.className = "pl-toasts";
  container.setAttribute("role", "status");
  container.setAttribute("aria-live", "polite");
  document.body.append(container);

  let queue = [];
  let isQuiet = true;
  let isShowing = false;

  const element = (tag, className, text = "") => {
    const node = document.createElement(tag);
    node.className = className;
    node.textContent = text;
    return node;
  };

  const group = (className, ...children) => {
    const node = element("div", className);
    node.append(...children);
    return node;
  };

  const decorative = (node) => {
    node.setAttribute("aria-hidden", "true");
    return node;
  };

  const toToast = ({ emoji, name, description, unlocked, total }) =>
    group(
      "pl-toast",
      group(
        "pl-toast__flip",
        decorative(
          group(
            "pl-toast__locked",
            element("span", "pl-toast__locked-emoji", emoji),
            element("span", "pl-toast__locked-label", lockedLabel),
          ),
        ),
        group(
          "pl-toast__unlocked",
          decorative(element("span", "pl-toast__emoji", emoji)),
          element("span", "pl-toast__label", label),
          element("strong", "pl-toast__name", name),
          element("span", "pl-toast__text", description),
          element("span", "pl-toast__count", `${unlocked} / ${total}`),
        ),
      ),
    );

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

function readLabels(document) {
  try {
    const { notification_label: label, locked_label: lockedLabel } = JSON.parse(
      document.querySelector('meta[name="pl-achievements"]').content,
    );
    return typeof label === "string"
      ? {
          label,
          lockedLabel: typeof lockedLabel === "string" ? lockedLabel : "",
        }
      : null;
  } catch {
    return null;
  }
}

if (typeof document !== "undefined") {
  const labels = readLabels(document);
  if (labels) {
    startAchievementToasts(window, labels);
  }
}
