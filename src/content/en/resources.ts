import type { Good, PatchGrade, PatchKind } from '../../defs';
export const resourcesCopy = {
  goods: {
    charge: 'Charge',
    battery: 'Battery',
    silica: 'Silica',
    fiber: 'Fiber',
    hardware: 'Hardware',
    bits: 'Bits',
    content: 'Content',
    streams: 'Streams',
    copper: 'Copper',
  } satisfies Record<Good, string>,

  patches: {
    spring: 'Sunspot',
    grove: 'Sand Dune',
    wellspring: 'Idea Pool',
    shell: 'Copper Reef',
  } satisfies Record<PatchKind, string>,

  patchGrades: {
    rich: 'Rich',
    okay: 'Okay',
    thin: 'Thin',
  } satisfies Record<PatchGrade, string>,

  patchFlows: {
    rich: 'stream',
    okay: 'flow',
    thin: 'trickle',
  } satisfies Record<PatchGrade, string>,
};
