function setUpTerminal(terminal) {
  const form = terminal.querySelector("[data-pl-runner]");
  const input = form.querySelector("input");
  const typed = form.querySelector("[data-pl-typed]");
  const completion = form.querySelector("[data-pl-completion]");
  const feedback = terminal.querySelector("[data-pl-feedback]");
  const rows = [...terminal.querySelectorAll("[data-pl-project]")];
  const names = rows.map((row) => row.dataset.plProject).sort();

  const missingPart = () => {
    const prefix = input.value.toLowerCase();
    const match = names.find((name) => name.startsWith(prefix));
    return match ? match.slice(prefix.length) : "";
  };

  const refresh = () => {
    typed.textContent = input.value;
    completion.textContent = missingPart();
    form.style.setProperty(
      "--pl-cursor",
      String(input.selectionStart ?? input.value.length),
    );
  };

  const say = (message, isError) => {
    feedback.textContent = message;
    feedback.toggleAttribute("data-error", isError);
    input.setAttribute("aria-invalid", String(isError));
  };

  input.addEventListener("input", () => {
    say(feedback.dataset.hint, false);
    refresh();
  });
  for (const type of ["keyup", "click", "select", "focus"]) {
    input.addEventListener(type, refresh);
  }

  input.addEventListener("keydown", (event) => {
    const isAtEnd = input.selectionStart === input.value.length;
    const rest = missingPart();
    const accepts =
      (event.key === "Tab" && !event.shiftKey && input.value !== "") ||
      (event.key === "ArrowRight" && isAtEnd);
    if (rest && accepts) {
      event.preventDefault();
      input.value += rest;
      say(feedback.dataset.hint, false);
      refresh();
    }
  });

  form.addEventListener("submit", (event) => {
    event.preventDefault();
    const name = input.value.trim().toLowerCase();
    const row = rows.find(({ dataset }) => dataset.plProject === name);
    if (row) {
      window.location.assign(row.href);
    } else if (name) {
      say(feedback.dataset.notFound.replace("%name%", () => name), true);
    } else {
      say(feedback.dataset.required, true);
    }
  });

  form.hidden = false;
  feedback.hidden = false;
  refresh();
}

document.querySelectorAll("[data-pl-terminal]").forEach(setUpTerminal);
