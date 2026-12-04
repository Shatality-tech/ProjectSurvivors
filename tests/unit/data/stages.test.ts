import { describe, expect, it } from 'vitest';
import { ENEMIES, type EnemyId } from '../../../src/data/enemies';
import { STAGES, STAGE_TIMING } from '../../../src/data/stages';
import { BOSS_SPAWN_MS, ENRAGE_AT_MS, WAVES } from '../../../src/data/waves';
import { stageAt } from '../../../src/run/rules/stageFlow';

// Slice 15 (docs/slices/15-stage-engine-prontera-culvert.md) AC-1: the stage table.

const ROLES = ['walker', 'swarmer', 'brute'] as const;

describe('AC-1: stage table', () => {
  it('AC-1: has 2 stages, ids unique and in order', () => {
    expect(STAGES).toHaveLength(2);
    expect(STAGES.map((stage) => stage.id)).toEqual(['pronteraCulvert', 'placeholderField']);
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

  it('AC-1: stage 2 is the placeholder: the MVP walker, swarmer, brute on the field ground', () => {
    const stage = stageAt(STAGES, 2);
    expect(stage.roster).toEqual({ walker: 'walker', swarmer: 'swarmer', brute: 'brute' });
    expect(stage.ground).toBe('field');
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

  it('AC-2: each stage boss is the MVP boss, due at 240000 ms and enraged at 300000 ms', () => {
    for (const stage of STAGES) {
      expect(stage.bossId, stage.id).toBe('boss');
      expect(ENEMIES[stage.bossId].role, stage.id).toBe('boss');
      expect(stage.bossAtMs, stage.id).toBe(240000);
      expect(stage.enrageAtMs, stage.id).toBe(300000);
      expect(stage.bossAtMs).toBe(BOSS_SPAWN_MS);
      expect(stage.enrageAtMs).toBe(ENRAGE_AT_MS);
      expect(stage.bossAtMs).toBeLessThan(stage.enrageAtMs);
    }
  });

  it('AC-5: the last stage exists and is stage 2', () => {
    expect(stageAt(STAGES, STAGES.length).id).toBe('placeholderField');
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
  };

  it('AC-1: every enemy has the expected role', () => {
    for (const id of Object.keys(expected) as EnemyId[]) {
      expect(ENEMIES[id].role, id).toBe(expected[id]);
    }
  });

  it('AC-1: ENEMIES has exactly the 7 ids', () => {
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

  it('AC-2: Prontera Culvert pays 1x and the placeholder stage 2 pays 3x', () => {
    expect(stageAt(STAGES, 1).gemXpScale).toBe(1);
    expect(stageAt(STAGES, 2).gemXpScale).toBe(3);
  });

  it('AC-2: scaled gem values are integers (walker 3, brute 12 on stage 2)', () => {
    const stage = stageAt(STAGES, 2);
    expect(ENEMIES[stage.roster.walker].xp * stage.gemXpScale).toBe(3);
    expect(ENEMIES[stage.roster.brute].xp * stage.gemXpScale).toBe(12);
  });
});
