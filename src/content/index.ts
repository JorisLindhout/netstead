import * as simulation from './en/simulation';
import { storageText } from './en/storage';
import { galleryText } from './en/gallery';
import { copy } from '../copy';
import { lessons } from './en/onboarding';
import { clientStatus, buildingStatus } from './en/glossary';
import { layers, layerNames, modes } from './en/layers';
import { controlsText } from './en/controlsText';
import { diagnosticsText } from './en/diagnosticsText';
import { errorText } from './en/errorText';
import { guideText } from './en/guideText';
import { healthText } from './en/healthText';
import { hudText } from './en/hudText';
import { inspectorText } from './en/inspectorText';
import { islandMapText } from './en/islandMapText';
import { mainText } from './en/mainText';
import { networkReportText } from './en/networkReportText';
import { objectivesText } from './en/objectivesText';

/** Tooling entry point. Runtime modules import just their own domain. */
export const en = {
  simulation,
  storageText,
  galleryText,
  copy,
  lessons,
  clientStatus,
  buildingStatus,
  layers,
  layerNames,
  modes,
  controlsText,
  diagnosticsText,
  errorText,
  guideText,
  healthText,
  hudText,
  inspectorText,
  islandMapText,
  mainText,
  networkReportText,
  objectivesText,
};
