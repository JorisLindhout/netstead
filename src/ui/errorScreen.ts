import '../design/tokens.css';
import '../design/ending.css';
import { errorText } from '../content/en/errorText';

type ErrorKind = keyof typeof errorText;

export class WebGLError extends Error {
  constructor(message = 'WebGL unavailable') {
    super(message);
    this.name = 'WebGLError';
  }
}

let shown = false;

export function showErrorScreen(kind: ErrorKind) {
  if (shown) return;
  shown = true;

  const copy = errorText[kind];
  let overlay = document.getElementById('error-screen');
  if (!overlay) {
    overlay = document.createElement('div');
    overlay.id = 'error-screen';
    overlay.className = 'end';
    overlay.setAttribute('role', 'alertdialog');
    overlay.setAttribute('aria-modal', 'true');
    document.body.append(overlay);
  }
  overlay.classList.remove('hidden');

  const card = document.createElement('div');
  card.className = 'end-card';

  const kicker = document.createElement('p');
  kicker.className = 'end-kicker';
  kicker.textContent = copy.kicker;

  const title = document.createElement('h2');
  title.className = 'end-title';
  title.textContent = copy.title;

  const blurb = document.createElement('p');
  blurb.className = 'end-blurb';
  blurb.textContent = copy.blurb;

  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'end-retry';
  button.textContent = copy.action;
  button.addEventListener('click', () => location.reload());

  card.append(kicker, title, blurb, button);
  overlay.replaceChildren(card);
  button.focus();
}

export function installErrorHandlers() {
  window.addEventListener('error', (event) => {
    if (event.message?.includes('ResizeObserver loop')) return;
    showErrorScreen(event.error instanceof WebGLError ? 'webgl' : 'crash');
  });
  window.addEventListener('unhandledrejection', (event) => {
    showErrorScreen(event.reason instanceof WebGLError ? 'webgl' : 'crash');
  });
}
