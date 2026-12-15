import { countWord } from './numbers';
import { GOALS } from '../../config/progression';
export const objectivesText = {
  joyTip: 'Supply Streams or call for a delivery.',
  joyIsLow: 'Joy is low',
  riotCountdown: (seconds: number) => `Riot in ${seconds}s`,
  healthTip: `Bring ${GOALS.finalOnline} residents online. Keep settlement Health and Service at ${GOALS.finalHealth}% or higher.`,
  healthGoal: `Reach ${GOALS.finalHealth}% Health and Service`,
  satelliteTip: 'Long crossings foul more. A Satellite Station steadies them.',
  satelliteEffect: 'A powered Satellite Station steadies long Sea Cables against fouls.',
  connectEveryIsland: (reached: number, islands: number) => `Connect every island · ${reached}/${islands}`,
  regionalTip: `Leave open lots near Nodes and keep spare bandwidth so clients settle on ${countWord(GOALS.islands)} islands.`,
  regionalGoal: `Serve ${countWord(GOALS.islands)} islands`,
  backupTip: 'Join two connected Nodes by a second path so a cut can be bypassed.',
  buildABackupRoute: 'Build a backup route',
  shoreTip: 'Drag from a shore Node across open water.',
  connectASecondIsland: 'Connect a second island',
  connectTip: 'Drag from its door to your Hub network.',
  firstLinkTip: 'Drag from the Hub’s Node (lower-right) onto open ground.',
  makeYourFirstLink: 'Make your first Link',
};
