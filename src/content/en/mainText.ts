import { GROWTH } from '../../config/clients';
export const mainText = {
  online: (island: string) => `✦  ${island} online  ✦`,
  confirmClear: 'Clear this structure and its connections?',
  confirmVacancy: 'Clear this vacant plot?',
  relocate: (cost: number) =>
    `Relocate for ${cost} credits? Nearby satisfaction will fall by ${Math.round(GROWTH.relocationPenalty * 100)} points.`,
  autosaveError: 'Autosave failed. Check browser storage.',
  localSaveError: 'Local save unavailable. Playing without autosave.',
  undoComplete: 'Rewound to before your order',
  orderRestored: 'Order restored',
  nothingToUndo: 'Nothing to undo',
  nothingToRedo: 'Nothing to redo',
  saveUnavailable: 'Save unavailable',
  demosAreTemporary: 'Demos are temporary',
  islandSaved: 'Island saved',
  confirmRemoveLink: 'Remove this Link? Its Nodes will stay in place.',
  followingCargo: 'Following cargo · pan to stop',
  alreadyDelivered: 'Already delivered',
};
