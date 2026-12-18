// Shared 24-unit line drawings. Keep controls distinguishable without hue.
const marks: Record<string, string> = {
  ways: 'M6 7h12M6 9l5 9M18 9l-5 9M8 6a3 3 0 1 1-6 0 3 3 0 1 1 6 0M22 6a3 3 0 1 1-6 0 3 3 0 1 1 6 0M15 19a3 3 0 1 1-6 0 3 3 0 1 1 6 0',
  power: 'M14 2 4 14h7l-1 8 10-13h-7z',
  // Fuse tab + body with pin dots + three connectors — Hardware stock.
  soft: 'M9 2.5h6v3.5H9zM4 6h16v9H4zM9.5 10.5a1.5 1.5 0 1 1-3 0 1.5 1.5 0 1 1 3 0M13.5 10.5a1.5 1.5 0 1 1-3 0 1.5 1.5 0 1 1 3 0M17.5 10.5a1.5 1.5 0 1 1-3 0 1.5 1.5 0 1 1 3 0M5.5 15h3.2v3.8a1.6 1.6 0 0 1-3.2 0zM10.4 15h3.2v3.8a1.6 1.6 0 0 1-3.2 0zM15.3 15h3.2v3.8a1.6 1.6 0 0 1-3.2 0z',
  neighbors: 'M12 8a4 4 0 1 1-8 0 4 4 0 1 1 8 0M1 20a7 6 0 0 1 14 0M16 5a3 3 0 1 1 0 6M17 14q5 0 5 6',
  span: 'M2 15q3-3 6 0t6 0t7 0M2 20q3-3 6 0t6 0t7 0M3 10V3q9 13 18 0v7',
  path: 'M10 7l3-3a5 5 0 0 1 7 7l-3 3M14 17l-3 3a5 5 0 0 1-7-7l3-3M8 16l8-8',
  junction: 'M12 3v5M12 16v5M3 12h5M16 12h5M16 12a4 4 0 1 1-8 0 4 4 0 1 1 8 0',
  depot: 'M3 21V8l9-5 9 5v13zM8 18l5-5a3 3 0 0 1 3-5l-2 2 2 2 2-2a3 3 0 0 1-4 4l-5 5z',
  signal: 'M4 20v-2M9 20v-6M14 20V9M19 20V4',
  storm: 'M7 15H6A4 4 0 1 1 7 7a6 6 0 0 1 11 2 3 3 0 1 1 0 6h-1M13 11l-4 6h6l-4 5',
  rain: 'M6 14A4 4 0 1 1 7 6a6 6 0 0 1 11 2 3 3 0 1 1 0 6M10 13l-2 4M15 14l-3 7M6 19l-1 2',
  heat: 'M17 12a5 5 0 1 1-10 0 5 5 0 1 1 10 0M12 2v2M12 20v2M2 12h2M20 12h2M5 5l2 2M17 17l2 2M5 19l2-2M17 7l2-2',
  fog: 'M3 6h12M8 10h13M3 14h16M6 18h12',
  alert: 'M12 3L2 21h20zM12 9v5M12 17v.1',
  cache: 'M3 21V9l9-6 9 6v12zM7 21V11h10v10M7 15h10M7 18h10',
  clear: 'M3 6h18M9 6V3h6v3M5 6l2 15h10l2-15M10 10v7M14 10v7',
  solarPanel: 'M5 12h14l3 7H2zM12 12v7M3 16h18M9 9a3 3 0 1 1 6 0M5 5l1 1M12 2v1M19 5l-1 1',
  batteryWorks: 'M6 5h12v16H6zM10 2h4M13 8l-3 5h4l-3 5',
  powerStation: 'M3 21V10l6 4v-4l6 4 1-11h4l1 18zM7 17v1M11 17v1M15 17v1',
  sifter: 'M2 6h20l-8 9h-4zM8 10h8M8 19h.1M12 21h.1M16 19h.1',
  glassworks: 'M5 3v18M19 3v18M5 5h14M5 19h14M5 6l14 6-14 6M19 6 5 12l14 6',
  workshop: 'M3 20l10-11M10 6l6-4 6 6-4 5zM4 5l15 15M3 3l4 1-3 3z',
  recorder: 'M9 6a3 3 0 1 1 6 0v5a3 3 0 0 1-6 0zM5 10a7 7 0 1 0 14 0M12 17v4M8 21h8',
  editor: 'M3 5h18M3 12h18M3 19h18M7 3v5M16 9v6M9 16v5',
  streamer: 'M9 7v10l8-5zM5 6q-5 6 0 12M19 6q5 6 0 12',
  hotspot: 'M3 21V11l9-8 9 8v10zM9 21v-7h6v7',
  diver: 'M3 21h18M5 21L10 3h4l5 18M8 10h8M12 10v8M10 13l4-1M10 16l4-1',
  cableYard: 'M19 11a8 8 0 1 1-16 0 8 8 0 1 1 16 0v6q0 3 3 3M14 11a3 3 0 1 1-6 0 3 3 0 1 1 6 0',
  cooler: 'M8 8h8q-1 8 4 13H4Q9 16 8 8M9 5q-3-1 0-3M15 5q-3-1 0-3M7 17h10',
  satellite: 'M3 10q4 14 16 8L5 4zM12 11l5-5M17 2q5 1 5 6M9 17l-2 5h9l-1-3',
  lab: 'M9 2h6M10 2v7L4 19q-1 2 2 2h12q3 0 2-2L14 9V2M8 13h8M11 17h.5',
  datacenter: 'M4 3h16v7H4zM4 14h16v7H4zM8 6h1M8 17h1M14 6h2M14 17h2',
  recycler: 'M8 8l4-6 5 8M12 9l5 1 1-5M19 13l3 6H11M14 16l-3 3 3 3M7 19H2l4-8M2 12l4-1 1 4',
  fiberworks: 'M5 3h14M5 21h14M7 3v18M17 3v18M7 9l10-3M7 13l10-3M7 17l10-3',
  pulse: 'M2 12h5l3-8 4 16 3-8h5',
  check: 'M5 12l5 5 9-10',
  next: 'M8 5l7 7-7 7',
  down: 'M5 9l7 7 7-7',
  close: 'M6 6l12 12M6 18 18 6',
  flag: 'M5 22V4q3-3 7 0t8 0v10q-4 3-8 0t-7 0',
};

export function icon(name: string, size = 20) {
  const ns = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(ns, 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('width', String(size));
  svg.setAttribute('height', String(size));
  svg.setAttribute('fill', 'none');
  svg.setAttribute('stroke', 'currentColor');
  svg.setAttribute('stroke-linecap', 'round');
  svg.setAttribute('stroke-linejoin', 'round');
  svg.setAttribute('stroke-width', '1.9');
  svg.setAttribute('aria-hidden', 'true');
  const path = document.createElementNS(ns, 'path');
  path.setAttribute('d', marks[name] ?? marks.soft);
  svg.append(path);
  return svg;
}

// Shorter pause bars so the glyph matches the other dock icons.
export const dockIcons = {
  pause: 'M9 7v10 M15 7v10',
  play: 'M8 6l11 6-11 6z',
  layers: 'M2 8l10-5 10 5-10 5z M3 12l9 5 9-5 M3 16l9 5 9-5',
  map: 'M3 6l6-3 6 3 6-3v15l-6 3-6-3-6 3z M9 3v15 M15 6v15',
  clear: marks.clear,
  // Tooth outline — hub drawn as a circle in the menu button SVG.
  menu: 'M12.22 2h-.44a2 2 0 0 0-2 2v.18a2 2 0 0 1-1 1.73l-.43.25a2 2 0 0 1-2 0l-.15-.08a2 2 0 0 0-2.73.73l-.22.38a2 2 0 0 0 .73 2.73l.15.1a2 2 0 0 1 1 1.72v.51a2 2 0 0 1-1 1.74l-.15.09a2 2 0 0 0-.73 2.73l.22.38a2 2 0 0 0 2.73.73l.15-.08a2 2 0 0 1 2 0l.43.25a2 2 0 0 1 1 1.73V20a2 2 0 0 0 2 2h.44a2 2 0 0 0 2-2v-.18a2 2 0 0 1 1-1.73l.43-.25a2 2 0 0 1 2 0l.15.08a2 2 0 0 0 2.73-.73l.22-.39a2 2 0 0 0-.73-2.73l-.15-.08a2 2 0 0 1-1-1.74v-.5a2 2 0 0 1 1-1.74l.15-.09a2 2 0 0 0 .73-2.73l-.22-.38a2 2 0 0 0-2.73-.73l-.15.08a2 2 0 0 1-2 0l-.43-.25a2 2 0 0 1-1-1.73V4a2 2 0 0 0-2-2z',
};

export const iconNames = Object.keys(marks);
