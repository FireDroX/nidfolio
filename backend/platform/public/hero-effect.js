import fx from "./effects/fx.js";

const PARAMS = { calm: 0.7, calmX: 0.28, calmY: 0.5, grain: 0 };
const scheme = window.matchMedia("(prefers-color-scheme: light)");

for (const element of document.querySelectorAll("[data-pl-effect]")) {
  try {
    const effect = await fx.mount(element, element.dataset.plEffect, {
      params: PARAMS,
    });
    scheme.addEventListener("change", () => {
      effect.setPalette(fx.readPalette(element));
    });
  } catch {
    continue;
  }
}
