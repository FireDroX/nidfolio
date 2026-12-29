const PREFIX = '/_example/';

const find = (selector, root = document) => root.querySelector(selector);
const all = (selector, root = document) => [...root.querySelectorAll(selector)];
const press = (buttons, chosen) =>
  buttons.forEach((button) =>
    button.setAttribute('aria-pressed', String(button === chosen)),
  );

all('[data-script]').forEach((node) => {
  node.hidden = false;
});

const pseudo = find('#pseudo');
const placeholder = pseudo.placeholder;

pseudo.addEventListener('input', () => {
  pseudo.value = pseudo.value
    .toLowerCase()
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .replace(/[^a-z0-9-]+/g, '-')
    .replace(/^-/, '');
  all('.who').forEach((node) => {
    node.textContent = pseudo.value || placeholder;
  });
});

pseudo.addEventListener('keydown', (event) => {
  if (event.key === 'Enter') {
    find('#create').click();
  }
});

const stage = find('.stage');

if (stage) {
  const frame = find('iframe', stage);
  const address = find('.url', stage);
  const picks = all('.pick a', stage);
  const devices = all('.devices button', stage);

  const show = (template) => {
    stage.dataset.template = template;
    picks.forEach((link) => {
      if (link.dataset.template === template) {
        link.setAttribute('aria-current', 'true');
      } else {
        link.removeAttribute('aria-current');
      }
    });
  };

  const framed = () => {
    const page = frame.contentDocument;
    return page?.location.pathname.startsWith(PREFIX) ? page : null;
  };

  const sync = () => {
    const page = framed();
    if (!page) {
      return;
    }
    const [, , template, ...rest] = page.location.pathname.split('/');
    show(template);
    address.textContent = [stage.dataset.address, ...rest].join('/');
    all('a[href]', page).forEach((link) => {
      const url = new URL(link.href);
      const stays =
        url.origin === location.origin && url.pathname.startsWith(PREFIX);
      if (url.protocol.startsWith('http') && !stays) {
        link.target = '_blank';
        link.rel = 'noopener noreferrer';
      }
    });
  };

  frame.addEventListener('load', sync);
  if (frame.contentDocument?.readyState === 'complete') {
    sync();
  }

  picks.forEach((link) =>
    link.addEventListener('click', (event) => {
      const page = framed();
      if (!page || event.metaKey || event.ctrlKey || event.shiftKey) {
        return;
      }
      event.preventDefault();
      const url = new URL(link.href);
      url.pathname = [
        url.pathname,
        ...page.location.pathname.split('/').slice(3),
      ].join('/');
      url.searchParams.set('lang', page.documentElement.lang);
      show(link.dataset.template);
      frame.contentWindow.location.replace(url);
    }),
  );

  devices.forEach((button) =>
    button.addEventListener('click', () => {
      press(devices, button);
      find('.browser', stage).classList.toggle(
        'is-phone',
        button.dataset.device === 'phone',
      );
    }),
  );
}

const boxes = all('.repos input');
const importButton = find('#import');
const shelf = find('.shelf');
const picked = () => boxes.filter((box) => box.checked).map((box) => box.value);

boxes.forEach((box) =>
  box.addEventListener('change', () => {
    const count = picked().length;
    const { none, one, many } = importButton.dataset;
    importButton.disabled = count === 0;
    importButton.textContent =
      count === 0 ? none : count === 1 ? one : many.replace('{count}', count);
  }),
);

importButton.addEventListener('click', () => {
  shelf.replaceChildren(
    ...picked().map((name) => {
      const card = document.createElement('article');
      const title = document.createElement('h3');
      const note = document.createElement('p');
      title.textContent = name;
      note.textContent = shelf.dataset.created;
      card.append(title, note);
      return card;
    }),
  );
});

const languages = all('.lang-switch button');

languages.forEach((button) =>
  button.addEventListener('click', () => {
    press(languages, button);
    all('.sample').forEach((sample) => {
      sample.toggleAttribute('data-other', sample.lang !== button.dataset.lang);
    });
  }),
);

const player = find('.player');
const canvas = find('canvas', player);
const pen = canvas.getContext('2d');
const score = find('.score', player);
const start = find('.start', player);
const game = {
  nest: 320,
  eggs: [
    { x: 210, y: 90 },
    { x: 430, y: 200 },
  ],
  caught: 0,
  running: false,
  last: 0,
  next: 0,
};

const draw = () => {
  pen.fillStyle = '#152325';
  pen.fillRect(0, 0, 640, 400);
  pen.fillStyle = '#f0b35a';
  game.eggs.forEach((egg) => {
    pen.beginPath();
    pen.ellipse(egg.x, egg.y, 13, 17, 0, 0, Math.PI * 2);
    pen.fill();
  });
  pen.strokeStyle = '#f1ede0';
  pen.lineWidth = 6;
  pen.lineCap = 'round';
  [
    [0, 62],
    [10, 52],
    [19, 38],
  ].forEach(([lift, spread]) => {
    pen.beginPath();
    pen.moveTo(game.nest - spread, 348 + lift);
    pen.quadraticCurveTo(game.nest, 376 + lift, game.nest + spread, 344 + lift);
    pen.stroke();
  });
};

const tick = (time) => {
  if (!game.running) {
    return;
  }
  const step = Math.max(0, Math.min(time - game.last, 40));
  game.last = time;
  game.next -= step;
  if (game.next <= 0) {
    game.eggs.push({ x: 60 + Math.random() * 520, y: -20 });
    game.next = 900;
  }
  game.eggs.forEach((egg) => {
    egg.y += step * 0.18;
  });
  const before = game.eggs.length;
  game.eggs = game.eggs.filter(
    (egg) => !(egg.y > 330 && egg.y < 370 && Math.abs(egg.x - game.nest) < 65),
  );
  game.caught += before - game.eggs.length;
  game.eggs = game.eggs.filter((egg) => egg.y < 430);
  score.textContent = score.dataset.text.replace('{count}', game.caught);
  draw();
  requestAnimationFrame(tick);
};

const toggle = (running) => {
  game.running = running;
  start.textContent = running ? start.dataset.pause : start.dataset.play;
  if (running) {
    game.last = performance.now();
    requestAnimationFrame(tick);
    canvas.focus({ preventScroll: true });
  }
};

const move = (x) => {
  game.nest = Math.max(65, Math.min(575, x));
  if (!game.running) {
    draw();
  }
};

canvas.addEventListener('pointermove', (event) => {
  const box = canvas.getBoundingClientRect();
  move(((event.clientX - box.left) * 640) / box.width);
});

canvas.addEventListener('keydown', (event) => {
  if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
    event.preventDefault();
    move(game.nest + (event.key === 'ArrowLeft' ? -40 : 40));
  }
});

start.addEventListener('click', () => toggle(!game.running));
find('.full', player).addEventListener('click', () =>
  player.requestFullscreen?.(),
);
new IntersectionObserver(([entry]) => {
  if (!entry.isIntersecting && game.running) {
    toggle(false);
  }
}).observe(canvas);
draw();
