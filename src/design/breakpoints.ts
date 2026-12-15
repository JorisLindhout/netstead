// CSS custom properties aren't valid media-query operands. The CSS stays
// native and the breakpoint check verifies that the two sets are identical.
export const breakpoints = {
  compact: '(max-width: 800px)',
  compactPortrait: '(max-width: 800px) and (min-height: 501px)',
  short: '(max-height: 500px)',
  shortLandscape: '(max-height: 500px) and (min-width: 600px)',
  compactLandscape: '(max-height: 500px) and (min-width: 600px) and (max-width: 800px)',
  shortPanel: '(max-height: 520px)',
  shortDialog: '(max-height: 550px)',
  smallDialog: '(max-width: 550px)',
  narrow: '(max-width: 490px)',
  phone: '(max-width: 440px)',
  smallReport: '(max-width: 420px)',
  smallGuide: '(max-width: 370px), (max-height: 500px)',
  minimumHeader: '(max-width: 355px)',
  compactHeader: '(max-width: 630px)',
  compactGallery: '(max-width: 640px)',
  compactInspector: '(max-width: 590px)',
  compactService: '(max-width: 1400px)',
} as const;
