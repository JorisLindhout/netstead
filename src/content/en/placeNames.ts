import type { Building, World } from '../../sim/world';
import type { Client, ClientKind } from '../../sim/living';
import { BUILDINGS, BUILDING_FAMILY, type Family } from '../../defs';
import { clientNames } from './simulation';

const CLIENT_PREFIXES: Record<ClientKind, readonly string[]> = {
  house: ['Localhost', 'Loopback', 'Subnet', 'Cookie', 'Bookmark', 'Patch', 'Pixel', 'Ping'],
  shop: ['Checkout', 'Token', 'Cache', 'Catalog', 'Packet', 'Ledger', 'Cart', 'Byte'],
  office: ['Mainframe', 'Kernel', 'Proxy', 'Firewall', 'Daemon', 'Stack', 'Cluster', 'Cron'],
  gaming: ['Low-Ping', 'Respawn', 'Tickrate', 'Overclock', 'Lobby', 'Lag-Free', 'Framerate', 'Arena'],
  studio: ['Keyframe', 'Bitrate', 'Shader', 'Chroma', 'Vector', 'Render', 'Synth', 'Codec'],
  hotel: ['Roaming', 'Handover', 'Beacon', 'Hotspot', 'Relay', 'Guest', 'Check-In', 'Captive'],
  hospital: ['Heartbeat', 'Failover', 'Uptime', 'Lifeline', 'Pulse', 'Redundant', 'Triage', 'Critical'],
  university: ['Protocol', 'Lambda', 'Compiler', 'Syntax', 'Archive', 'RFC', 'Turing', 'Tensor'],
};

const FAMILY_PREFIXES: Record<Family, readonly string[]> = {
  network: ['Core', 'Edge', 'Watchdog', 'Hotfix', 'Root', 'Backbone', 'Mesh', 'Mirror'],
  power: ['Grid', 'Volt', 'Phase', 'Surge', 'Watt', 'Amp', 'Rail', 'Dynamo'],
  hardware: ['Silicon', 'Logic', 'Clock', 'Bus', 'Chip', 'Wafer', 'Board', 'Socket'],
  users: ['Uplink', 'Access', 'Peer', 'Gateway', 'Beacon', 'Hotspot', 'Relay', 'Signal'],
  content: ['Stream', 'Bitrate', 'Codec', 'Broadcast', 'Feed', 'Channel', 'Render', 'Wave'],
  cable: ['Splicer', 'Subsea', 'Optical', 'Deep', 'Benthic', 'Trunk', 'Carrier', 'Trans-Key'],
};

const NODE_PREFIXES = [
  'Edge',
  'Core',
  'Spine',
  'Leaf',
  'Ingress',
  'Egress',
  'Switch',
  'Router',
  'Bridge',
  'Relay',
  'Proxy',
  'Peer',
  'Mux',
  'Gate',
  'Socket',
  'Port',
] as const;

const LINK_PREFIXES = [
  'Packet',
  'Fiber',
  'Backbone',
  'Relay',
  'Uplink',
  'Downlink',
  'Ping',
  'Socket',
  'Token',
  'Cache',
  'Frame',
  'Signal',
  'Pulse',
  'Bridge',
  'Mesh',
  'Carrier',
  'Vector',
  'Stream',
  'Sync',
  'Burst',
  'Hop',
  'Trace',
  'Duplex',
  'Serial',
] as const;

const LINK_TYPES = ['Run', 'Line', 'Bus', 'Lane', 'Way', 'Path', 'Trunk', 'Route'] as const;
const CROSSING_TYPES = ['Trunk', 'Cable', 'Span', 'Backbone'] as const;

function pick<T>(list: readonly T[], seed: number, id: number, salt: number): T {
  const hash = Math.imul(seed ^ Math.imul(id + 1, 2654435761), salt) >>> 0;
  return list[hash % list.length];
}

export function clientName(w: World, c: Pick<Client, 'id' | 'kind'>): string {
  return `${pick(CLIENT_PREFIXES[c.kind], w.seed, c.id, 0x9e3779b1)} ${clientNames[c.kind]}`;
}

export function buildingName(w: World, b: Pick<Building, 'id' | 'kind'>): string {
  const family = BUILDING_FAMILY[b.kind];
  return `${pick(FAMILY_PREFIXES[family], w.seed, b.id, 0x85ebca6b)} ${BUILDINGS[b.kind].name}`;
}

export function nodeName(w: World, id: number): string {
  return `${pick(NODE_PREFIXES, w.seed, id, 0xc2b2ae35)} Node`;
}

export function linkName(w: World, id: number): string {
  const seg = w.segments.get(id);
  if (seg?.span) {
    const a = w.junctions.get(seg.a);
    const b = w.junctions.get(seg.b);
    const landA = a ? w.tile(a)?.land : undefined;
    const landB = b ? w.tile(b)?.land : undefined;
    if (landA != null && landB != null && landA >= 0 && landB >= 0 && landA !== landB) {
      return `${w.lands[landA].name}–${w.lands[landB].name} Trunk`;
    }
    return `${pick(FAMILY_PREFIXES.cable, w.seed, id, 0x27d4eb2d)} ${pick(CROSSING_TYPES, w.seed, id, 0x165667b1)}`;
  }
  return `${pick(LINK_PREFIXES, w.seed, id, 0x27d4eb2d)} ${pick(LINK_TYPES, w.seed, id, 0x165667b1)}`;
}
