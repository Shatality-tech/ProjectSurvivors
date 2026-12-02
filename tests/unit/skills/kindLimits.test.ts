import { describe, expect, it } from 'vitest';
import { MAX_SKILLS_OF_KIND } from '../../../src/data/skills';
import { hasRoomForKind, type KindLimits } from '../../../src/skills/rules/kindLimits';

// Phase 9 K6: some kind modules preallocate per skill, so a kind can be full.

const LIMITS: KindLimits = { orbit: 1, nova: 2 };

describe('hasRoomForKind', () => {
  it('a kind without a limit always has room', () => {
    expect(hasRoomForKind(['projectile', 'projectile', 'projectile'], 'projectile', LIMITS)).toBe(
      true,
    );
  });

  it('a kind has room while fewer than its limit are owned', () => {
    expect(hasRoomForKind([], 'orbit', LIMITS)).toBe(true);
    expect(hasRoomForKind(['nova'], 'nova', LIMITS)).toBe(true);
  });

  it('a kind is full once its limit is owned', () => {
    expect(hasRoomForKind(['orbit'], 'orbit', LIMITS)).toBe(false);
    expect(hasRoomForKind(['nova', 'projectile', 'nova'], 'nova', LIMITS)).toBe(false);
  });

  it('only skills of the same kind count', () => {
    expect(hasRoomForKind(['nova', 'nova', 'projectile'], 'orbit', LIMITS)).toBe(true);
  });
});

describe('MAX_SKILLS_OF_KIND data', () => {
  it('one orbit skill (one blade pool), six nova skills (one ring each), six buff skills, projectiles unlimited', () => {
    expect(MAX_SKILLS_OF_KIND).toEqual({
      orbit: 1,
      nova: 6,
      strike: 6,
      buff: 6,
      line: 6,
      cone: 6,
      bounce: 2,
      proc: 2,
    });
  });
});
