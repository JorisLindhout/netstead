import { TUNING } from '../config/economy';
import { storageText } from '../content/en/storage';
import { mainText } from '../content/en/mainText';
import type { openIsland } from '../persistence';
export function installAutosave(island: ReturnType<typeof openIsland>, toast: (text: string) => void) {
  const { world } = island;
  let saveWarning = island.failed;
  if (island.failed) toast(mainText.localSaveError);
  else if (island.recovered) toast(storageText.recovered);
  function autosave() {
    if (world.lost || island.demo || saveWarning) return;
    if (!island.save()) {
      saveWarning = true;
      toast(mainText.autosaveError);
    }
  }
  setInterval(autosave, TUNING.autosaveSeconds * 1000);
  window.addEventListener('pagehide', autosave);
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) autosave();
  });
}
