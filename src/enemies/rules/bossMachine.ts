import type {
  BossDef,
  BossInput,
  BossSkillDef,
  BossView,
  ChargeSkill,
  SelfSkill,
} from './bossTypes';

/** The phase a boss skill is in. */
export type BossState = 'chase' | 'telegraph' | 'act' | 'recover';

/** What one `stepBoss` call did: the transition it made (the last one when several), or none. */
export type BossEvent = 'none' | 'telegraph' | 'act' | 'recover' | 'chase' | 'cancel';

/** Most skills one boss can have (the size of the brain's per-skill arrays). */
export const MAX_BOSS_SKILLS = 8;

/** Mask value that allows every skill. */
const ALL_SKILLS_MASK = 0xff;

/**
 * Per-boss state of the skill machine. Preallocated once per boss slot and reset on every spawn,
 * so a fight allocates nothing. Fields are read by the Phaser side and by `state()`.
 */
export class BossBrain {
  /** The boss's skills, or null for a plain chaser (the machine does nothing). */
  def: BossDef | null = null;
  state: BossState = 'chase';
  /** Index of the running skill in `def.skills`, -1 in chase. */
  skillIndex = -1;
  /** Boss phase: 2 once HP fell to the def's fraction (permanent). */
  phase: 1 | 2 = 1;
  /** Run ms the brain was reset at (the spawn). */
  startedAtMs = 0;
  /** Run ms the last act started. */
  actStartedAtMs = 0;
  /** Run ms the current telegraph, act or recover ends. */
  phaseEndMs = 0;
  /** Run ms each skill (by index) is ready again. */
  readonly readyAtMs = new Float64Array(MAX_BOSS_SKILLS);
  /** 1 once a `once` skill (by index) took effect. */
  readonly usedOnce = new Uint8Array(MAX_BOSS_SKILLS);
  /** Bit i set = skill i may be chosen. Survives `resetBrain` (a test switch, all on by default). */
  skillMask = ALL_SKILLS_MASK;
  /** True once Power Up took effect. */
  poweredUp = false;
  /** Boss speed factor from Power Up (1 before it). */
  speedFactor = 1;
  /** Run ms the shell ends (0 = never up). */
  shellEndMs = 0;
  /** Damage factor against magic skills while the shell is up. */
  shellMagicFactor = 1;
  /** Locked unit direction of a charge. */
  dirX = 0;
  dirY = 0;
  /** Boss centre when a charge telegraph started (the swept path starts here). */
  originX = 0;
  originY = 0;
  /** True once this rush hit (at most one hit per rush). */
  rushHitLanded = false;
  /** True for the one `stepBoss` call in which the rush hit the player. */
  rushHitThisStep = false;
  /** Set by `cancelSkill`: the next `stepBoss` reports 'cancel' once. */
  cancelPending = false;
  /** True once the running skill's cooldown started (at its act, or at a cancel). */
  cooldownStarted = false;
}

/**
 * Puts `brain` back to chase, phase 1, with each skill ready at `nowMs + firstUseMs`. `def` null
 * makes the brain inert (a plain chaser). Call on every boss spawn and on a stage jump or restart.
 */
export function resetBrain(brain: BossBrain, def: BossDef | null, nowMs: number): void {
  brain.def = def;
  brain.state = 'chase';
  brain.skillIndex = -1;
  brain.phase = 1;
  brain.startedAtMs = nowMs;
  brain.actStartedAtMs = nowMs;
  brain.phaseEndMs = nowMs;
  brain.poweredUp = false;
  brain.speedFactor = 1;
  brain.shellEndMs = 0;
  brain.shellMagicFactor = 1;
  brain.rushHitLanded = false;
  brain.rushHitThisStep = false;
  brain.cancelPending = false;
  brain.cooldownStarted = false;
  for (let index = 0; index < MAX_BOSS_SKILLS; index++) {
    brain.usedOnce[index] = 0;
    const skill = def?.skills[index];
    brain.readyAtMs[index] = skill === undefined ? nowMs : nowMs + skill.firstUseMs;
  }
}

/**
 * Advances the machine to `nowMs` and reports the transition it made. At most one transition per
 * call, except that a recover of 0 ms goes straight on to chase. An act lasts at least one call, so
 * the caller sees every act. Order inside a call: phase 2 latch, hold cancel, rush hit test, time
 * transitions, then (in chase) the skill pick. Deterministic: a fixed priority, no RNG. No allocation.
 */
export function stepBoss(brain: BossBrain, input: BossInput, nowMs: number): BossEvent {
  brain.rushHitThisStep = false;
  const def = brain.def;
  if (def === null) return 'none';
  if (brain.phase === 1 && input.hpFraction <= def.phase2HpFraction) brain.phase = 2;
  if (brain.cancelPending) {
    brain.cancelPending = false;
    return 'cancel';
  }
  if (input.held && isArmoured(brain)) {
    cancelRunningSkill(brain, def, nowMs);
    return 'cancel';
  }
  if (brain.state === 'act') testRushHit(brain, def, input);
  switch (brain.state) {
    case 'chase':
      return pickSkill(brain, def, input, nowMs);
    case 'telegraph':
      return nowMs >= brain.phaseEndMs ? startAct(brain, def) : 'none';
    case 'act':
      return nowMs >= brain.phaseEndMs ? startRecover(brain, def, nowMs) : 'none';
    case 'recover':
      return nowMs >= brain.phaseEndMs ? backToChase(brain) : 'none';
  }
}

/**
 * Cancels the running skill like a hold would, for callers outside `stepBoss` (the boss was moved
 * back to the spawn ring). The next `stepBoss` reports 'cancel' once. No-op outside telegraph and act.
 */
export function cancelSkill(brain: BossBrain, nowMs: number): void {
  const def = brain.def;
  if (def === null || !isArmoured(brain)) return;
  cancelRunningSkill(brain, def, nowMs);
  brain.cancelPending = true;
}

/** True during a telegraph or act: pushes and pulls are ignored (super armour). */
export function isArmoured(brain: BossBrain): boolean {
  return brain.state === 'telegraph' || brain.state === 'act';
}

/** True during the act of a charge skill. */
export function isDashing(brain: BossBrain): boolean {
  return brain.state === 'act' && runningSkill(brain)?.kind === 'charge';
}

/** The running skill, or null in chase and for an inert brain. */
export function runningSkill(brain: BossBrain): BossSkillDef | null {
  if (brain.def === null || brain.skillIndex < 0) return null;
  return brain.def.skills[brain.skillIndex] ?? null;
}

/** True while the golden shell is up at `nowMs`. */
export function shellActive(brain: BossBrain, nowMs: number): boolean {
  return nowMs < brain.shellEndMs;
}

/** Multiplier on the boss's walking speed: Power Up's factor once used, else 1. */
export function bossSpeedFactor(brain: BossBrain): number {
  return brain.speedFactor;
}

/** Multiplier on damage the boss takes: the shell's factor for magic skills while it is up, else 1. */
export function bossDamageTakenFactor(brain: BossBrain, nowMs: number, isMagic: boolean): number {
  return isMagic && shellActive(brain, nowMs) ? brain.shellMagicFactor : 1;
}

/** True if a circle of `radius` at (bx, by) lies fully inside the `view` centred on (px, py). */
export function isFullyOnScreen(
  bx: number,
  by: number,
  radius: number,
  px: number,
  py: number,
  view: BossView,
): boolean {
  return (
    Math.abs(bx - px) + radius <= view.widthPx / 2 &&
    Math.abs(by - py) + radius <= view.heightPx / 2
  );
}

/**
 * True if the player centre (px, py) is within `radius` of the path the boss swept: the segment
 * from its locked origin to its current centre. A point ahead of the boss is hit only once it is
 * within `radius` of the boss itself.
 */
export function rushHits(
  originX: number,
  originY: number,
  bossX: number,
  bossY: number,
  px: number,
  py: number,
  radius: number,
): boolean {
  const pathX = bossX - originX;
  const pathY = bossY - originY;
  const pathLengthSquared = pathX * pathX + pathY * pathY;
  let along = 0;
  if (pathLengthSquared > 0) {
    along = ((px - originX) * pathX + (py - originY) * pathY) / pathLengthSquared;
    along = Math.min(1, Math.max(0, along));
  }
  const offsetX = px - (originX + pathX * along);
  const offsetY = py - (originY + pathY * along);
  return offsetX * offsetX + offsetY * offsetY <= radius * radius;
}

/** Writes point `index` of `count` evenly spaced on a circle around (cx, cy) into `out`; index 0 is at angle 0. */
export function summonPoint(
  cx: number,
  cy: number,
  count: number,
  radius: number,
  index: number,
  out: { x: number; y: number },
): void {
  const angle = (index * 2 * Math.PI) / count;
  out.x = cx + Math.cos(angle) * radius;
  out.y = cy + Math.sin(angle) * radius;
}

/** Ends the running skill early: recover, with the cooldown started now if it had not started. */
function cancelRunningSkill(brain: BossBrain, def: BossDef, nowMs: number): void {
  const skill = def.skills[brain.skillIndex];
  if (skill !== undefined && !brain.cooldownStarted) {
    startCooldown(brain, brain.skillIndex, nowMs, scaledCooldownMs(brain, def, skill));
  }
  brain.state = 'recover';
  brain.phaseEndMs = nowMs + (skill?.recoverMs ?? 0);
}

/** Marks skill `index` ready again `cooldownMs` after `atMs`. */
function startCooldown(brain: BossBrain, index: number, atMs: number, cooldownMs: number): void {
  brain.readyAtMs[index] = atMs + cooldownMs;
  brain.cooldownStarted = true;
}

/** A skill's cooldown in the boss's current phase, in whole ms. */
function scaledCooldownMs(brain: BossBrain, def: BossDef, skill: BossSkillDef): number {
  if (brain.phase === 2) return Math.round(skill.cooldownMs * def.phase2CooldownFactor);
  return skill.cooldownMs;
}

/** Latches the one hit of a rush when the player is within the boss radius of the swept path. */
function testRushHit(brain: BossBrain, def: BossDef, input: BossInput): void {
  const skill = def.skills[brain.skillIndex];
  if (skill === undefined || skill.kind !== 'charge' || brain.rushHitLanded) return;
  const playerX = input.bossX + input.dx;
  const playerY = input.bossY + input.dy;
  const hit = rushHits(
    brain.originX,
    brain.originY,
    input.bossX,
    input.bossY,
    playerX,
    playerY,
    input.bossRadius,
  );
  if (!hit) return;
  brain.rushHitLanded = true;
  brain.rushHitThisStep = true;
}

/** In chase: starts the first skill in priority order that is ready and allowed. */
function pickSkill(brain: BossBrain, def: BossDef, input: BossInput, nowMs: number): BossEvent {
  if (input.held || input.pushed || !input.onScreen) return 'none';
  const distanceSquared = input.dx * input.dx + input.dy * input.dy;
  for (let index = 0; index < def.skills.length; index++) {
    const skill = def.skills[index]!;
    if ((brain.skillMask & (1 << index)) === 0) continue;
    if (nowMs < brain.readyAtMs[index]! || brain.phase < skill.minPhase) continue;
    if (skill.once && brain.usedOnce[index] === 1) continue;
    if (skill.kind === 'charge' && !inChargeRange(skill, distanceSquared)) continue;
    beginTelegraph(brain, skill, index, input, distanceSquared, nowMs);
    return 'telegraph';
  }
  return 'none';
}

function inChargeRange(skill: ChargeSkill, distanceSquared: number): boolean {
  return (
    distanceSquared >= skill.minRangePx * skill.minRangePx &&
    distanceSquared <= skill.maxRangePx * skill.maxRangePx
  );
}

/** Enters the telegraph of skill `index`; a charge locks its direction and origin here. */
function beginTelegraph(
  brain: BossBrain,
  skill: BossSkillDef,
  index: number,
  input: BossInput,
  distanceSquared: number,
  nowMs: number,
): void {
  brain.state = 'telegraph';
  brain.skillIndex = index;
  brain.phaseEndMs = nowMs + skill.telegraphMs;
  brain.cooldownStarted = false;
  if (skill.kind !== 'charge') return;
  const distance = Math.sqrt(distanceSquared);
  brain.dirX = input.dx / distance;
  brain.dirY = input.dy / distance;
  brain.originX = input.bossX;
  brain.originY = input.bossY;
}

/** Telegraph over: the act starts, the cooldown starts and a self skill takes effect. */
function startAct(brain: BossBrain, def: BossDef): BossEvent {
  const index = brain.skillIndex;
  const skill = def.skills[index]!;
  const actStartMs = brain.phaseEndMs;
  brain.state = 'act';
  brain.actStartedAtMs = actStartMs;
  startCooldown(brain, index, actStartMs, scaledCooldownMs(brain, def, skill));
  if (skill.once) brain.usedOnce[index] = 1;
  brain.rushHitLanded = false;
  brain.phaseEndMs = actStartMs + (skill.kind === 'charge' ? skill.dashMs : 0);
  if (skill.kind === 'self') applySelfEffect(brain, skill, actStartMs);
  return 'act';
}

function applySelfEffect(brain: BossBrain, skill: SelfSkill, actStartMs: number): void {
  if (skill.effect === 'shell') {
    brain.shellEndMs = actStartMs + skill.durationMs;
    brain.shellMagicFactor = skill.magicDamageFactor;
    return;
  }
  brain.poweredUp = true;
  brain.speedFactor = skill.speedFactor;
}

/** Act over: recover; a recover of 0 ms goes straight back to chase. */
function startRecover(brain: BossBrain, def: BossDef, nowMs: number): BossEvent {
  const skill = def.skills[brain.skillIndex]!;
  brain.state = 'recover';
  brain.phaseEndMs += skill.recoverMs;
  if (nowMs >= brain.phaseEndMs) return backToChase(brain);
  return 'recover';
}

function backToChase(brain: BossBrain): BossEvent {
  brain.state = 'chase';
  brain.skillIndex = -1;
  return 'chase';
}
