if (new URLSearchParams(location.search).has('gallery')) {
  await import('./gallery');
} else {
  await import('./main');
}
export {};
