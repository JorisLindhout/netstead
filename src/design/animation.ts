// Keep simulation time authoritative. Only interpolate actors that need it.
// A frozen decorative layer must never stop clocks driving game state or input.
export function sceneFrame(simulation: number, ending: number, substep: number, delta: number, reduced: boolean) {
  const time = simulation + ending;
  return { time, actors: time + substep, decoration: reduced ? 0 : time, decorationDelta: reduced ? 0 : delta };
}

export function smoothStepWeight(seconds: number, response: number) {
  return 1 - Math.exp(-seconds * response);
}

// For independent previews integrate just the current frame at the chosen rate.
// Changing speed or pausing cannot rescale the phase already accumulated.
export function advancePreview(elapsed: number, delta: number, playing: boolean, speed: number) {
  return playing ? elapsed + delta * speed : elapsed;
}
