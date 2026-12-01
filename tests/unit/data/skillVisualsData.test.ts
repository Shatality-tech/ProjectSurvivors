import { describe, expect, it } from 'vitest';
import { BUFF_ICON_ART, STRIKE_LOOK_ART } from '../../../src/data/art';
import { FEEL } from '../../../src/data/feel';
import {
  BUFF_AURA,
  PROVOKE_RING,
  SKILLS,
  STRIKE_FLASH_MS,
  STRIKE_SLASH_MS,
  STRIKE_SWING_MS,
  STRIKE_SWING_OFFSET_PX,
  STRIKE_SWING_SWEEP_DEG,
  TIMED_BONUS_LOOK,
} from '../../../src/data/skills';

// Slice 17b data (docs/slices/17b-skill-visuals.md, section 2). Looks only: gameplay numbers stay.

describe('AC-1: Bash look data', () => {
  it('AC-1: swing 150 ms over 120 degrees at 18 px, slash 250 ms, impact flash stays 150 ms', () => {
    expect(STRIKE_SWING_MS).toBe(150);
    expect(STRIKE_SWING_SWEEP_DEG).toBe(120);
    expect(STRIKE_SWING_OFFSET_PX).toBe(18);
    expect(STRIKE_SLASH_MS).toBe(250);
    expect(STRIKE_FLASH_MS).toBe(150);
  });

  it('AC-1: sword frame 104 and slash frame 62, both 32 px, slash tinted yellow 0xffe600', () => {
    expect(STRIKE_LOOK_ART).toEqual({
      swordFrame: 104,
      swordSize: 32,
      slashFrame: 62,
      slashSize: 32,
      slashTint: 0xffe600,
    });
  });
});

describe('AC-2: fire bonus look data', () => {
  it('AC-2: glow radius 36, alphas 0.30 / 0.45 / 0.60, additive overlay 0xff8a2a at 0.6, no player tint', () => {
    expect(TIMED_BONUS_LOOK.glowRadius).toBe(36);
    expect([...TIMED_BONUS_LOOK.alphas]).toEqual([0.3, 0.45, 0.6]);
    expect(TIMED_BONUS_LOOK.overlayColor).toBe(0xff8a2a);
    expect(TIMED_BONUS_LOOK.overlayAlpha).toBe(0.6);
    expect('playerTint' in TIMED_BONUS_LOOK).toBe(false);
  });
});

describe('AC-3: Provoke look data', () => {
  it('AC-3: Provoke is a filledRing in Provoke red, the status flash lasts 200 ms, the hit flash stays 80 ms', () => {
    expect((SKILLS.provoke as { look?: string }).look).toBe('filledRing');
    expect(SKILLS.provoke.color).toBe(0xe02a2a);
    expect((FEEL as { statusFlashMs?: number }).statusFlashMs).toBe(200);
    expect(FEEL.flashMs).toBe(80);
  });
});

describe('AC-4: Endure look data', () => {
  it('AC-4: aura 4 px ring, radius 28, pulse 0.9 to 1.1 over 400 ms, icon 6 px above the head', () => {
    expect(BUFF_AURA).toEqual({
      strokePx: 4,
      radius: 28,
      pulseMs: 400,
      minScale: 0.9,
      maxScale: 1.1,
      iconGapPx: 6,
    });
  });

  it('AC-4: the shield icon is sheet frame 102 at 24 px', () => {
    expect(BUFF_ICON_ART.endure).toEqual({ frame: 102, size: 24 });
  });
});

describe('AC-3: Provoke ring numbers', () => {
  it('AC-3: PROVOKE_RING is a 5 px stroke with a 0.2 fill', () => {
    expect(PROVOKE_RING).toEqual({ strokePx: 5, fillAlpha: 0.2 });
  });
});

describe('AC-4: every buff skill has an icon', () => {
  it('AC-4: each skill of kind buff has a BUFF_ICON_ART entry', () => {
    const buffIds = Object.values(SKILLS)
      .filter((skill) => skill.kind === 'buff')
      .map((skill) => skill.id);
    expect(buffIds.length).toBeGreaterThan(0);
    for (const id of buffIds) {
      expect(BUFF_ICON_ART[id as keyof typeof BUFF_ICON_ART], id).toBeDefined();
    }
  });
});
