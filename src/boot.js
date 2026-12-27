import { carURL, garageURL } from './models.js';

// Image errors do not bubble. Capture them for dynamically created articles too.
function hideBrokenImage(img) {
  if (img instanceof HTMLImageElement && img.hasAttribute('data-hide-on-error')) {
    (img.closest('figure') || img).style.display = 'none';
  }
}
document.addEventListener('error', event => hideBrokenImage(event.target), true);
for (const img of document.querySelectorAll('img[data-hide-on-error]')) {
  if (img.complete && img.currentSrc && !img.naturalWidth) hideBrokenImage(img);
}

// Loads the 3D site, and falls back to plain links if it can't run.
window.showSimple = (canRetry) => {
  document.getElementById('simple').hidden = false;
  document.getElementById('simpleRetry').hidden = !canRetry;
};

if (new URLSearchParams(location.search).has('simple')) {
  window.showSimple(true);
} else {
  for (const href of [carURL, garageURL]) {
    const link = document.createElement('link');
    Object.assign(link, { rel: 'preload', as: 'fetch', crossOrigin: 'anonymous', href });
    document.head.append(link);
  }
  import('./main.js').catch((err) => {
    console.error('[boot] 3D site failed to start:', err);
    window.showSimple(true);
  });

  // The dynamic import waits for its CSS. Load remote typography independently.
  const fonts = document.createElement('link');
  fonts.rel = 'stylesheet';
  fonts.href = 'https://fonts.googleapis.com/css2?family=Bebas+Neue&family=Space+Mono:wght@400;700&family=Rajdhani:wght@500;600;700&display=swap';
  document.head.append(fonts);
}
