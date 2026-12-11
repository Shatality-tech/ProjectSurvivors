import { describe, expect, it } from 'vitest';
import { ENEMIES, type EnemyId } from '../../../src/data/enemies';
import { STAGES, STAGE_TIMING } from '../../../src/data/stages';
import { WORLD } from '../../../src/data/world';
import { eventCount } from '../../../src/enemies/rules/waveEvents';
import { BOSS_SPAWN_MS, ENRAGE_AT_MS, WAVES } from '../../../src/data/waves';
import { WAVE_EVENTS } from '../../../src/data/waveEvents';
import { stageAt } from '../../../src/run/rules/stageFlow';

// Slice 15 (docs/slices/15-stage-engine-prontera-culvert.md) AC-1: the stage table.

const ROLES = ['walker', 'swarmer', 'brute'] as const;

describe('AC-1: stage table', () => {
  it('AC-1: has 2 stages, ids unique and in order', () => {
    expect(STAGES).toHaveLength(2);
    expect(STAGES.map((stage) => stage.id)).toEqual(['pronteraCulvert', 'payonForest']);
    expect(new Set(STAGES.map((stage) => stage.id)).size).toBe(STAGES.length);
  });

  it('AC-1: stage 1 is Prontera Culvert on the culvert ground', () => {
    const stage = stageAt(STAGES, 1);
    expect(stage.id).toBe('pronteraCulvert');
    expect(stage.name).toBe('Prontera Culvert');
    expect(stage.ground).toBe('culvert');
  });

  it('AC-1: stage 1 roster is Tarou, Thief Bug, Thief Bug Male', () => {
    expect(stageAt(STAGES, 1).roster).toEqual({
      walker: 'tarou',
      swarmer: 'thiefBug',
      brute: 'thiefBugMale',
    });
  });

  it('AC-1: stage 2 is Payon Forest: Spore, Wolf, Bigfoot on the forest ground with the forest music', () => {
    const stage = stageAt(STAGES, 2);
    expect(stage.id).toBe('payonForest');
    expect(stage.name).toBe('Payon Forest');
    expect(stage.roster).toEqual({ walker: 'spore', swarmer: 'wolf', brute: 'bigfoot' });
    expect(stage.ground).toBe('forest');
    expect(stage.music).toBe('forest');
    expect(stage.bossId).toBe('boss');
    expect(stage.gemXpScale).toBe(3);
    expect(stage.mvpCard).toBeNull();
    expect(stage.waves).toBe(WAVES);
    expect(stage.events).toBe(WAVE_EVENTS);
  });

  it('AC-1: every roster id exists in ENEMIES and has the role of its roster slot', () => {
    for (const stage of STAGES) {
      for (const role of ROLES) {
        const id = stage.roster[role];
        expect(ENEMIES[id], `${stage.id}.${role}`).toBeDefined();
        expect(ENEMIES[id].role, `${stage.id}.${role}`).toBe(role);
      }
    }
  });

  it('AC-1: every stage has names, music and a non-empty wave table starting at 0, strictly increasing', () => {
    for (const stage of STAGES) {
      expect(stage.name.length, stage.id).toBeGreaterThan(0);
      expect(stage.music, stage.id).toBeTruthy();
      expect(stage.waves.length, stage.id).toBeGreaterThan(0);
      expect(stage.waves[0]!.startMs, stage.id).toBe(0);
      for (let i = 1; i < stage.waves.length; i++) {
        expect(stage.waves[i]!.startMs, stage.id).toBeGreaterThan(stage.waves[i - 1]!.startMs);
      }
    }
  });

  it('AC-1: stages keep the same wave rows as today (rates, caps, mix)', () => {
    for (const stage of STAGES) expect(stage.waves).toEqual(WAVES);
  });

  it('AC-2: stage 1 boss is the Golden Thief Bug, stage 2 keeps the MVP boss; both due at 240000 ms and enraged at 300000 ms', () => {
    expect(STAGES.map((stage) => stage.bossId)).toEqual(['goldenThiefBug', 'boss']);
    for (const stage of STAGES) {
      expect(ENEMIES[stage.bossId].role, stage.id).toBe('boss');
      expect(stage.bossAtMs, stage.id).toBe(240000);
      expect(stage.enrageAtMs, stage.id).toBe(300000);
      expect(stage.bossAtMs).toBe(BOSS_SPAWN_MS);
      expect(stage.enrageAtMs).toBe(ENRAGE_AT_MS);
      expect(stage.bossAtMs).toBeLessThan(stage.enrageAtMs);
    }
  });

  it('AC-5: the last stage exists and is stage 2', () => {
    expect(stageAt(STAGES, STAGES.length).id).toBe('payonForest');
    expect(() => stageAt(STAGES, STAGES.length + 1)).toThrow(RangeError);
  });
});

describe('AC-4: transition and enrage timing', () => {
  it('AC-4: Stage clear banner 2000 ms, stage name banner 1500 ms', () => {
    expect(STAGE_TIMING.clearBannerMs).toBe(2000);
    expect(STAGE_TIMING.nameBannerMs).toBe(1500);
  });

  it('AC-3: enrage multiplies boss speed and contact damage by 1.3 and spawns per second by 1.5', () => {
    expect(STAGE_TIMING.enrageBossFactor).toBe(1.3);
    expect(STAGE_TIMING.enrageSpawnFactor).toBe(1.5);
  });
});

describe('AC-1: EnemyDef.role', () => {
  const expected: Record<EnemyId, string> = {
    walker: 'walker',
    swarmer: 'swarmer',
    brute: 'brute',
    boss: 'boss',
    tarou: 'walker',
    thiefBug: 'swarmer',
    thiefBugMale: 'brute',
    goldenThiefBug: 'boss',
    spore: 'walker',
    wolf: 'swarmer',
    bigfoot: 'brute',
  };

  it('AC-1: every enemy has the expected role', () => {
    for (const id of Object.keys(expected) as EnemyId[]) {
      expect(ENEMIES[id].role, id).toBe(expected[id]);
    }
  });

  it('AC-1: ENEMIES has exactly the 11 ids', () => {
    expect(Object.keys(ENEMIES).sort()).toEqual(Object.keys(expected).sort());
  });

  it('AC-1: the stage 1 enemies copy the walker, swarmer and brute numbers', () => {
    const pairs: [EnemyId, EnemyId][] = [
      ['tarou', 'walker'],
      ['thiefBug', 'swarmer'],
      ['thiefBugMale', 'brute'],
    ];
    for (const [stage1, mvp] of pairs) {
      const a = ENEMIES[stage1];
      const b = ENEMIES[mvp];
      expect([a.hp, a.speed, a.contactDamage, a.xp, a.radius, a.size], stage1).toEqual([
        b.hp,
        b.speed,
        b.contactDamage,
        b.xp,
        b.radius,
        b.size,
      ]);
    }
  });
});

describe('Slice 15b AC-2: StageDef.gemXpScale', () => {
  it('AC-2: every stage has a positive integer gemXpScale', () => {
    for (const stage of STAGES) {
      expect(Number.isInteger(stage.gemXpScale), stage.id).toBe(true);
      expect(stage.gemXpScale, stage.id).toBeGreaterThan(0);
    }
  });

  it('AC-2: Prontera Culvert pays 1x and Payon Forest pays 3x', () => {
    expect(stageAt(STAGES, 1).gemXpScale).toBe(1);
    expect(stageAt(STAGES, 2).gemXpScale).toBe(3);
  });

  it('AC-2: scaled gem values are integers (spore 3, bigfoot 12 on stage 2)', () => {
    const stage = stageAt(STAGES, 2);
    expect(ENEMIES[stage.roster.walker].xp * stage.gemXpScale).toBe(3);
    expect(ENEMIES[stage.roster.brute].xp * stage.gemXpScale).toBe(12);
  });
});

describe('Slice 44b AC-1: StageDef.events (wave events)', () => {
  it('AC-1: stage 1 events are the culvert table (swarm 12, ring 20, swarm 20, ring 24)', () => {
    const events = STAGES[0]!.events;
    expect(events).toHaveLength(4);
    expect(events[0]).toMatchObject({
      atMs: 60000,
      kind: 'swarm',
      role: 'swarmer',
      rows: 2,
      perRow: 6,
    });
    expect(events[1]).toMatchObject({ atMs: 105000, kind: 'ring', role: 'walker', count: 20 });
    expect(events[2]).toMatchObject({
      atMs: 165000,
      kind: 'swarm',
      role: 'swarmer',
      rows: 2,
      perRow: 10,
    });
    expect(events[3]).toMatchObject({ atMs: 210000, kind: 'ring', role: 'walker', count: 24 });
    expect(events.map((event) => eventCount(event))).toEqual([12, 20, 20, 24]);
  });

  it('AC-1: every stage has events sorted by atMs, each in (0, bossAtMs)', () => {
    for (const stage of STAGES) {
      expect(stage.events.length, stage.id).toBeGreaterThan(0);
      for (let i = 0; i < stage.events.length; i++) {
        const event = stage.events[i]!;
        expect(event.atMs, `${stage.id}[${i}]`).toBeGreaterThan(0);
        expect(event.atMs, `${stage.id}[${i}]`).toBeLessThan(stage.bossAtMs);
        if (i > 0)
          expect(event.atMs, `${stage.id}[${i}]`).toBeGreaterThanOrEqual(stage.events[i - 1]!.atMs);
      }
    }
  });

  it('AC-1: every event count is >= 1 and <= the pool size', () => {
    for (const stage of STAGES) {
      for (const event of stage.events) {
        const count = eventCount(event);
        expect(count, stage.id).toBeGreaterThanOrEqual(1);
        expect(count, stage.id).toBeLessThanOrEqual(WORLD.enemyPoolSize);
      }
    }
  });

  // Slice 17: stage 2's swarmer is the Wolf, which leaps (behaviour 'charge'). Crossing swarm
  // members never charge (EnemyMotion skips the charge for them; payonForest.spec AC-4 checks it).
  it('AC-1: every swarm role resolves to a roster enemy that is a chaser or has a charge tuning (crossing members never charge), on every stage', () => {
    for (const stage of STAGES) {
      for (const event of stage.events) {
        const id = stage.roster[event.role];
        expect(ENEMIES[id], stage.id).toBeDefined();
        if (event.kind === 'swarm') {
          const def = ENEMIES[id];
          expect(def.behaviour === 'chase' || def.charge !== null, `${stage.id} ${id}`).toBe(true);
        }
      }
    }
  });
});
