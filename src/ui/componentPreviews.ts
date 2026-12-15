import hudStyles from '../style.css?inline';
import controlStyles from '../controls.css?inline';
import { copy } from '../copy';
import { hudText } from '../content/en/hudText';
import { controlsText as controls } from '../content/en/controlsText';
import { networkReportText as report } from '../content/en/networkReportText';
import { objectivesText as goals } from '../content/en/objectivesText';
import { dockIcons } from './icons';
import {
  el,
  button,
  control,
  iconButton,
  resourceCounter,
  statusChip,
  objectiveCard,
  progressBar,
  emptyState,
  tabButton,
  warningBanner,
  stat,
  showDialog,
  dialogSurface,
  meter,
  selectField,
  rangeField,
  toastSurface,
  landBanner,
  endOverlay,
} from './components';

// Keep live component styles scoped so they cannot affect the studio navigation.
export function componentPreviews(): [string, HTMLElement][] {
  const samples: [string, HTMLElement][] = [];
  const styles = new CSSStyleSheet();
  styles.replaceSync(
    hudStyles.replaceAll(':root', ':host') +
      controlStyles +
      `
 :host{display:block;margin-bottom:var(--space-10)}
 #hud,.dock,.goal-list,.desk.sample,.toast,.land-banner,.end{position:static;inset:auto;width:auto;height:auto;visibility:visible;opacity:1;transform:none;pointer-events:auto;padding:var(--space-8)}
 .desk.sample{margin:0;max-height:none}
 #hud{align-items:flex-start}
 .dock{width:fit-content}
 .toast,.land-banner,.end{max-width:24rem}
 `,
  );
  function add(name: string, cls: string, body: string | HTMLElement) {
    const host = el('div');
    const root = host.attachShadow({ mode: 'open' });
    root.adoptedStyleSheets = [styles];
    const frame = el('div', cls);
    if (!cls) frame.id = 'hud';
    if (typeof body === 'string') frame.innerHTML = body;
    else frame.append(body);
    root.append(frame);
    samples.push([name, host]);
    return frame;
  }
  const sound = add('Button', 'desk sample', button('audio', controls.soundOff)).querySelector('button')!;
  sound.ariaPressed = 'false';
  sound.onclick = () => {
    const active = sound.classList.toggle('active');
    sound.ariaPressed = String(active);
    sound.textContent = active ? controls.soundOn : controls.soundOff;
  };
  const live = add('Live control', 'desk sample', control('row', controls.soundOn, { pressed: true }));
  live.querySelector('button')!.onclick = (e) => {
    const btn = e.currentTarget as HTMLButtonElement;
    const on = btn.getAttribute('aria-pressed') !== 'true';
    btn.setAttribute('aria-pressed', String(on));
    btn.textContent = on ? controls.soundOn : controls.soundOff;
  };
  const dock = add(
    'Icon button and tooltip',
    'dock',
    iconButton('pause', controls.pauseSpace, dockIcons.pause),
  ).querySelector('button')!;
  dock.onclick = () => {
    const paused = dock.classList.toggle('active');
    dock.ariaLabel = dock.title = paused ? controls.resumeSpace : controls.pauseSpace;
    dock.querySelector('path')!.setAttribute('d', paused ? dockIcons.play : dockIcons.pause);
  };
  const chip = statusChip('health-warn-chip', 'pulse', hudText.joyLow, hudText.healthAlert);
  add('Status chip', '', chip);
  add(
    'Resource counter',
    '',
    resourceCounter(
      'hardware',
      'soft',
      hudText.hardware,
      copy.hud.hardwareTitle,
      el('span', 'hw-label', copy.hud.hardwareCount(24)),
    ),
  );
  const warning = add('Warning banner', 'desk sample', warningBanner(report.incidents, true));
  chip.onclick = () => warning.firstElementChild!.classList.toggle('warning');
  add('Repair progress', 'desk sample', progressBar(6, 10, report.repairProgress));
  add('Health meter', 'desk sample', meter(report.service, 72, false) + meter(report.credits, 18, true));
  add(
    'Select and range',
    'desk sample',
    (() => {
      const wrap = el('div');
      wrap.innerHTML = selectField(controls.graphicsHigh, '<option>High</option><option>Low</option>');
      wrap.append(rangeField(controls.soundOn, { min: 0, max: 100, step: 1, value: 70, unit: '%' }, () => {}));
      return wrap;
    })(),
  );
  add(
    'Information cards',
    'desk sample',
    '<div class="report-stats">' +
      stat(8, report.residentsOnline) +
      stat('97%', report.service) +
      stat(24, report.credits) +
      '</div>',
  );
  const list = el('div', 'goal-list');
  for (const done of [false, true]) {
    const goal = objectiveCard(
      { id: 'firstLink', label: goals.makeYourFirstLink, tip: goals.firstLinkTip, tool: 'path', done },
      !done,
      '1',
    );
    goal.onclick = () => goal.classList.toggle('next-goal');
    list.append(goal);
  }
  add('Objective and completed state', '', list);
  const tabs = add(
    'Tabs',
    'desk sample',
    '<nav class="report-tabs">' +
      tabButton('report', report.island, true) +
      tabButton('customers', report.clients, false) +
      '</nav>',
  );
  for (const tab of tabs.querySelectorAll('button'))
    tab.onclick = () => {
      for (const other of tabs.querySelectorAll('button')) other.ariaPressed = String(other === tab);
    };
  add('Empty state', 'desk sample', emptyState(report.historyEmpty));
  const toast = toastSurface();
  toast.textContent = report.allClear;
  toast.classList.add('show');
  add('Toast', '', toast);
  add('Land banner', '', landBanner(report.island));
  const end = endOverlay(copy.end.title);
  end.classList.remove('hidden');
  const card = el('div', 'end-card');
  card.append(el('p', 'end-kicker', copy.end.kicker), el('h2', 'end-title', copy.end.title));
  end.append(card);
  add('End overlay', '', end);
  const frame = add('Dialog', 'desk sample', button('saves', controls.savedIslands));
  const dialog = dialogSurface();
  frame.append(dialog);
  frame.querySelector('button')!.onclick = () =>
    showDialog(dialog, controls.savedIslands, emptyState(controls.emptySaves), controls.close);
  dialog.onclick = (e) => {
    if (e.target instanceof Element && e.target.closest('[data-id=close]')) dialog.close();
  };
  return samples;
}
