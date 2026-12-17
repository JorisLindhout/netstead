export const errorText = {
  webgl: {
    kicker: 'Graphics unavailable',
    title: 'WebGL is required',
    blurb:
      'Netstead needs WebGL to render the islands. Enable hardware acceleration in your browser settings or try a modern browser.',
    action: 'Reload',
  },
  contextLost: {
    kicker: 'Graphics interrupted',
    title: 'WebGL context lost',
    blurb: 'Your browser paused the 3D view. Reload to return to your island.',
    action: 'Reload',
  },
  crash: {
    kicker: 'Something went wrong',
    title: 'The island hit a snag',
    blurb: 'Netstead ran into an unexpected error. Reload to return to your last saved state.',
    action: 'Reload',
  },
} as const;
