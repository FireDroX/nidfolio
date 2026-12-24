import { imported } from './lib.js';

async function read(path, options) {
  return (await (await fetch(path, options)).json()).name;
}

function once(target, ...events) {
  return new Promise((resolve) => {
    for (const event of events) {
      target.addEventListener(event, () => resolve(event), { once: true });
    }
  });
}

const audio = new Audio('beep.wav');
const audioLoaded = once(audio, 'canplaythrough', 'error');

const results = {
  staticImport: imported,
  dynamicImport: (await import('./lazy.js')).imported,
  json: await read('data.json'),
  customHeader: await read('data.json', { headers: { 'X-Game': '1' } }),
  ownPage: await (await fetch('index.html')).text(),
  font: (await document.fonts.load('16px Fancy')).map((face) => face.status),
  wasm: (
    await WebAssembly.instantiateStreaming(fetch('add.wasm'))
  ).instance.exports.add(20, 22),
  worker: await new Promise((resolve) => {
    const worker = new Worker(
      URL.createObjectURL(new Blob(['postMessage(6 * 7)'])),
    );
    worker.addEventListener('message', ({ data }) => resolve(data));
  }),
  audio: await audioLoaded,
  savedInHead: window.savedInHead,
  fullscreenEnabled: document.fullscreenEnabled,
};

window.keys = [];
addEventListener('keydown', (event) => window.keys.push(event.key));

document.getElementById('play').addEventListener('click', async () => {
  const context = new AudioContext();
  await context.resume();
  await audio.play();
  await document.documentElement.requestFullscreen();
  window.played = {
    context: context.state,
    audio: audio.paused ? 'paused' : 'playing',
    fullscreen: document.fullscreenElement === document.documentElement,
  };
});

window.results = results;
