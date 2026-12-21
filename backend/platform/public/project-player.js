function setUpPlayer(player) {
  const frame = player.querySelector("iframe");
  const address = frame.src;
  const button = (action) =>
    player.querySelector(`[data-pl-action="${action}"]`);
  const fullscreen = button("fullscreen");
  const phone = button("phone");

  button("reload").addEventListener("click", () => {
    frame.src = address;
  });

  phone.addEventListener("click", () => {
    const isPhone = player.classList.toggle("is-phone");
    phone.setAttribute("aria-pressed", String(isPhone));
  });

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
