import { installErrorHandlers, showErrorScreen, WebGLError } from './ui/errorScreen';

installErrorHandlers();

const query = new URLSearchParams(location.search);
try {
  if (query.has('gallery') || (import.meta.env.DEV && query.has('animations'))) {
    await import('./gallery');
  } else if (import.meta.env.DEV && query.has('studio')) {
    await import('./dev/studio');
  } else if (import.meta.env.DEV && ['design', 'icons', 'copy', 'balance', 'scenarios'].some((key) => query.has(key))) {
    await import('./dev/studio');
  } else {
    await import('./main');
  }
} catch (error) {
  showErrorScreen(error instanceof WebGLError ? 'webgl' : 'crash');
}
export {};
