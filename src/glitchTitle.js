const GLITCH_CHARS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789#%&*';
const GLITCH_INTERVAL_MS = 140;

function randomGlitchString(len) {
  let out = '';
  for (let i = 0; i < len; i++) {
    out += GLITCH_CHARS[Math.floor(Math.random() * GLITCH_CHARS.length)];
  }
  return out;
}

export function createGlitchTitle(elId = 'hudTitle', name = 'alex') {
  const el = document.getElementById(elId);
  if (!el) return;
  let ticks = 0;
  const timer = setInterval(() => {
    const solved = Math.floor(++ticks / 2);
    el.textContent = name.slice(0, solved) + randomGlitchString(Math.max(0, name.length - solved));
    if (solved >= name.length) clearInterval(timer);
  }, GLITCH_INTERVAL_MS);
}
