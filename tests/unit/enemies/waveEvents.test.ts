import { describe, expect, it } from 'vitest';
import {
  crossDirection,
  eventCount,
  isEventDue,
  ringPoint,
  swarmMemberPoint,
  type SwarmLayout,
  type WaveEventDef,
} from '../../../src/enemies/rules/waveEvents';

// Slice 44b (docs/slices/44b-wave-events.md) AC-1: the pure wave event rules.

const EVENTS: readonly WaveEventDef[] = [
  { kind: 'swarm', atMs: 1000, role: 'swarmer', rows: 2, perRow: 6 },
  { kind: 'ring', atMs: 2000, role: 'walker', count: 20 },
];

const vec = () => ({ x: 0, y: 0 });

describe('eventCount', () => {
  it('AC-1: is count for a ring and rows x perRow for a swarm', () => {
    expect(eventCount(EVENTS[0]!)).toBe(12);
    expect(eventCount(EVENTS[1]!)).toBe(20);
  });
});

describe('isEventDue', () => {
  it('AC-1: is due when stageMs >= atMs (boundary included), not before', () => {
    expect(isEventDue(EVENTS, 0, 999)).toBe(false);
    expect(isEventDue(EVENTS, 0, 1000)).toBe(true);
    expect(isEventDue(EVENTS, 0, 5000)).toBe(true);
  });

  it('AC-1: only the event at the cursor counts (each fires once)', () => {
    expect(isEventDue(EVENTS, 1, 1500)).toBe(false);
    expect(isEventDue(EVENTS, 1, 2000)).toBe(true);
  });

  it('AC-1: is false past the end of the list and for an empty list', () => {
    expect(isEventDue(EVENTS, 2, 999999)).toBe(false);
    expect(isEventDue([], 0, 999999)).toBe(false);
  });
});

describe('ringPoint', () => {
  it('AC-1: the first point is at angle 0 (centre + radius on +x)', () => {
    const p = ringPoint(100, 50, 600, 0, 20, vec());
    expect(p.x).toBeCloseTo(700, 6);
    expect(p.y).toBeCloseTo(50, 6);
  });

  it('AC-1: points sit on the circle at k x 360/count degrees', () => {
    const count = 20;
    for (let k = 0; k < count; k++) {
      const p = ringPoint(-30, 80, 600, k, count, vec());
      expect(Math.hypot(p.x + 30, p.y - 80)).toBeCloseTo(600, 6);
      const angle = Math.atan2(p.y - 80, p.x + 30);
      const expected = (k * 2 * Math.PI) / count;
      expect(Math.cos(angle)).toBeCloseTo(Math.cos(expected), 6);
      expect(Math.sin(angle)).toBeCloseTo(Math.sin(expected), 6);
    }
  });

  it('AC-1: a quarter step of 4 points lands on +y', () => {
    const p = ringPoint(0, 0, 600, 1, 4, vec());
    expect(p.x).toBeCloseTo(0, 6);
    expect(p.y).toBeCloseTo(600, 6);
  });

  it('AC-1: writes into and returns the out vector', () => {
    const out = vec();
    expect(ringPoint(0, 0, 10, 0, 1, out)).toBe(out);
  });
});

describe('crossDirection', () => {
  it('AC-1: is -(cos a, sin a), a unit vector', () => {
    const d = crossDirection(0, vec());
    expect(d.x).toBeCloseTo(-1, 10);
    expect(d.y).toBeCloseTo(0, 10);
    const e = crossDirection(Math.PI / 2, vec());
    expect(e.x).toBeCloseTo(0, 10);
    expect(e.y).toBeCloseTo(-1, 10);
    const f = crossDirection(1.234, vec());
    expect(Math.hypot(f.x, f.y)).toBeCloseTo(1, 10);
    expect(f.x).toBeCloseTo(-Math.cos(1.234), 10);
    expect(f.y).toBeCloseTo(-Math.sin(1.234), 10);
  });
});

describe('swarmMemberPoint', () => {
  const layout: SwarmLayout = { startDistance: 600, spacing: 32, rows: 2, perRow: 6 };

  it('AC-1: at angle 0 the front row is at x = 600 centred on y, 32 px apart sideways', () => {
    const ys: number[] = [];
    for (let i = 0; i < 6; i++) {
      const p = swarmMemberPoint(0, 0, 0, layout, i, vec());
      expect(p.x).toBeCloseTo(600, 6);
      ys.push(p.y);
    }
    // Side axis p = (-sin a, cos a) = (0, 1): columns -2.5..+2.5 x 32.
    expect(ys[0]).toBeCloseTo(-80, 6);
    expect(ys[5]).toBeCloseTo(80, 6);
    for (let i = 1; i < 6; i++) expect(ys[i]! - ys[i - 1]!).toBeCloseTo(32, 6);
  });

  it('AC-1: the second row trails behind the front by one spacing (further from the player)', () => {
    const front = swarmMemberPoint(0, 0, 0, layout, 2, vec());
    const back = swarmMemberPoint(0, 0, 0, layout, 8, vec()); // row 1, column 2
    expect(back.y).toBeCloseTo(front.y, 6);
    expect(back.x).toBeCloseTo(front.x + 32, 6); // -d x 32, d = (-1, 0)
  });

  it('AC-1: the band is centred on the line through the centre, offset by the angle', () => {
    const angle = 0.7;
    const sum = vec();
    for (let i = 0; i < 6; i++) {
      const p = swarmMemberPoint(10, -20, angle, layout, i, vec());
      sum.x += p.x;
      sum.y += p.y;
    }
    // Front row mean is the band centre: centre + 600 (cos a, sin a).
    expect(sum.x / 6).toBeCloseTo(10 + 600 * Math.cos(angle), 6);
    expect(sum.y / 6).toBeCloseTo(-20 + 600 * Math.sin(angle), 6);
  });

  it('AC-1: members are 32 px from their row and column neighbours; all 12 distinct', () => {
    const points = Array.from({ length: 12 }, (_, i) =>
      swarmMemberPoint(0, 0, 2.1, layout, i, vec()),
    );
    for (let i = 0; i < 12; i++) {
      for (let j = i + 1; j < 12; j++) {
        expect(
          Math.hypot(points[i]!.x - points[j]!.x, points[i]!.y - points[j]!.y),
        ).toBeGreaterThan(31);
      }
    }
    expect(Math.hypot(points[0]!.x - points[1]!.x, points[0]!.y - points[1]!.y)).toBeCloseTo(32, 6);
    expect(Math.hypot(points[0]!.x - points[6]!.x, points[0]!.y - points[6]!.y)).toBeCloseTo(32, 6);
  });

  it('AC-1: a single member (1 row, 1 per row) sits exactly on the band centre', () => {
    const single: SwarmLayout = { startDistance: 600, spacing: 32, rows: 1, perRow: 1 };
    const p = swarmMemberPoint(0, 0, Math.PI, single, 0, vec());
    expect(p.x).toBeCloseTo(-600, 6);
    expect(p.y).toBeCloseTo(0, 6);
  });
});
