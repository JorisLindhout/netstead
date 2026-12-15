import { resourcesCopy } from './content/en/resources';
import { buildingsCopy } from './content/en/buildings';
import { interfaceCopy } from './content/en/interface';
import { messagesCopy } from './content/en/messages';
import { inspectorCopy } from './content/en/inspector';
import { hintsCopy } from './content/en/hints';

/** Stable facade for domain text consumed by definitions and UI. */
export const copy = {
  ...resourcesCopy,
  ...buildingsCopy,
  ...interfaceCopy,
  ...messagesCopy,
  ...inspectorCopy,
  ...hintsCopy,
};
