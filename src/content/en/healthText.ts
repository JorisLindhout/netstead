export const healthText = {
  settlementHealth: (uptime: number) => `${uptime}% settlement Health`,
  supplyStats: (
    generated: number,
    demand: number,
    staffed: number,
    jobs: number,
    neighbors: number,
    capacity: number,
  ) => `Power ${generated} generated / ${demand} drawn · ${staffed}/${jobs} jobs · ${neighbors}/${capacity} crew bunks`,
  requestEmergencySupplies: 'Request emergency supplies',
  cooldown: (seconds: number) => `Supplies in ${seconds}s`,
};
