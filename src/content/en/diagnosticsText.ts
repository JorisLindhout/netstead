export const diagnosticsText = {
  connectDoor: 'Connect door',
  inTransit: (item: string, stock: number, incoming: number) => `${item} ${stock} · ${incoming} in transit`,
  checkSupply: 'Check supply',
  inStock: 'In stock',
  disconnected: 'Disconnected',
  awaitingARoute: (name: string) => `${name} awaiting a route`,
  follow: (name: string, destination: string) => `Follow ${name} → ${destination}`,
  build: (building: string) => `Build ${building}`,
};
