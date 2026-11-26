import type { Profile } from '@vekt/shared';
import { OPEN_MASTERY } from './fixtures';
import { SENDS_PER_LEVEL, STYLE_SPECS, deriveEdges, type HelixMastery, type StyleNode } from './model';

/**
 * The only styles the server reports. Each maps to one real node; every other node stays locked
 * until the server reports a bucket for it.
 */
const SERVER_BUCKET_NODE = {
  SLAB: 'terrain-slab',
  CRIMP: 'holds-crimp',
  OVERHANG: 'terrain-overhang',
  COMPRESSION: 'movement-compression',
  DYNAMIC: 'movement-dyno',
} as const satisfies Record<keyof Profile['styles'], string>;

/** Level from a send count: one level per 5 sends, at least 1 once there is a send, 10 at most. */
const levelForSends = (sends: number): number => (sends <= 0 ? 0 : Math.min(10, Math.max(1, Math.floor(sends / SENDS_PER_LEVEL))));

/** A node built only from a real send count. Grades, flash rate and climbs are not in the payload, so they stay empty. */
function nodeFromSends(spec: (typeof STYLE_SPECS)[number], sends: number): StyleNode {
  const level = levelForSends(sends);
  return {
    ...spec,
    // Mid-level value so floor(mastery * 10) lands on `level` without float edge cases; level 10 caps at 1.
    mastery: level >= 10 ? 1 : level === 0 ? 0 : (level + 0.5) / 10,
    sends: Math.max(0, sends),
    flashRate: null,
    hardest: null,
    pyramid: Array.from({ length: 11 }, () => 0),
    climbs: [],
  };
}

/**
 * Derive a 30-node MasteryHelix from a server Profile payload. When `styleSends` is present it
 * drives every node (locked scout styles, the sender's own vote before lock, and tag buckets).
 * Older payloads without it fall back to the five buckets (`SLAB, CRIMP, OVERHANG, COMPRESSION,
 * DYNAMIC`), one node each; everything else stays locked. Returns the empty scaffold (`OPEN_MASTERY`) when no sends are logged yet.
 */
export function helixFromProfile(profile: Pick<Profile, 'styles' | 'level' | 'xp'> & Partial<Pick<Profile, 'styleSends'>>): HelixMastery {
  const sendsByNode = new Map<string, number>();
  if (profile.styleSends) {
    for (const [nodeId, sends] of Object.entries(profile.styleSends)) if (sends > 0) sendsByNode.set(nodeId, sends);
  } else {
    for (const [bucket, nodeId] of Object.entries(SERVER_BUCKET_NODE)) {
      const sends = profile.styles[bucket as keyof Profile['styles']] ?? 0;
      if (sends > 0) sendsByNode.set(nodeId, sends);
    }
  }
  if (sendsByNode.size === 0) return OPEN_MASTERY;

  const nodes = STYLE_SPECS.map((spec) => nodeFromSends(spec, sendsByNode.get(spec.id) ?? 0));
  return { nodes, edges: deriveEdges(nodes) };
}
