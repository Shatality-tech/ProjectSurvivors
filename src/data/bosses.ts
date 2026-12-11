import type { BossDef, BossView } from '../enemies/rules/bossTypes';
import type { EnemyId } from './enemies';

/** The camera view (centred on the player) a boss must be fully inside to start a skill, px. */
export const BOSS_VIEW: BossView = { widthPx: 960, heightPx: 540 };

/**
 * Boss skills per boss enemy (docs/bosses.md). A boss with no entry (the MVP `boss`) is a plain
 * chaser. Skills are listed in priority order: in chase the first ready one is chosen.
 */
export const BOSSES: Partial<Record<EnemyId, BossDef>> = {
  goldenThiefBug: {
    phase2HpFraction: 0.5,
    phase2CooldownFactor: 0.7,
    skills: [
      {
        id: 'powerUp',
        kind: 'self',
        effect: 'powerUp',
        telegraphMs: 500,
        recoverMs: 0,
        cooldownMs: 0,
        firstUseMs: 0,
        minPhase: 2,
        once: true,
        damaging: false,
        walksDuringTelegraph: true,
        durationMs: 0,
        magicDamageFactor: 1,
        speedFactor: 1.25,
      },
      {
        id: 'goldenShell',
        kind: 'self',
        effect: 'shell',
        telegraphMs: 500,
        recoverMs: 0,
        cooldownMs: 15000,
        firstUseMs: 8000,
        minPhase: 1,
        once: false,
        damaging: false,
        walksDuringTelegraph: true,
        durationMs: 3000,
        magicDamageFactor: 0.25,
        speedFactor: 1,
      },
      {
        id: 'fireWall',
        kind: 'wall',
        aheadPx: 120,
        lengthPx: 200,
        thicknessPx: 24,
        lifetimeMs: 3000,
        burnMs: 3000,
        burnPerTick: 4,
        telegraphMs: 900,
        recoverMs: 300,
        cooldownMs: 10000,
        firstUseMs: 0,
        minPhase: 2,
        once: false,
        damaging: true,
        walksDuringTelegraph: false,
      },
      {
        id: 'summonBrood',
        kind: 'summon',
        enemyId: 'thiefBug',
        count: 6,
        circleRadiusPx: 90,
        maxSummonedAlive: 18,
        telegraphMs: 500,
        recoverMs: 300,
        cooldownMs: 12000,
        firstUseMs: 5000,
        minPhase: 1,
        once: false,
        damaging: false,
        walksDuringTelegraph: false,
      },
      {
        id: 'goldenRush',
        kind: 'charge',
        minRangePx: 120,
        maxRangePx: 450,
        dashPx: 300,
        dashMs: 500,
        widthPx: 80,
        damage: 25,
        telegraphMs: 900,
        recoverMs: 600,
        cooldownMs: 6000,
        firstUseMs: 3000,
        minPhase: 1,
        once: false,
        damaging: true,
        walksDuringTelegraph: false,
      },
    ],
  },
};

/** Display name of each boss enemy, shown under the boss HUD bar. */
export const BOSS_NAMES: Readonly<Record<string, string>> = {
  goldenThiefBug: 'Golden Thief Bug',
  boss: 'Stage 2 Boss',
};
