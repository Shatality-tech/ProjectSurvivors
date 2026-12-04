import type { SkillStats, SkillUpgrade } from './skillStats';
import type {
  ConeAim,
  HitsBySize,
  SkillBlockBurst,
  SkillFinisher,
  SkillFreeThrow,
  SkillInnerBurst,
  SkillKind,
  SkillLaunch,
  SkillProc,
  SkillReflectWindow,
  SkillSelfBuff,
  SkillStatusOnHit,
  SkillTags,
  SkillTaunt,
  SkillTimedBonus,
  TargetRule,
} from './skillTypes';

/** The parts of a skill definition that `skillDataProblems` checks. `SkillDef` satisfies it. */
export interface SkillShape {
  readonly id: string;
  readonly tags: SkillTags;
  /** Skills that must be owned before this one is offered. */
  readonly requires: readonly string[];
  /** The checks that need these are skipped when they are absent. */
  readonly kind?: SkillKind;
  readonly base?: Pick<SkillStats, 'area' | 'damage' | 'range'> &
    Partial<Pick<SkillStats, 'cooldownMs' | 'count' | 'speed'>>;
  readonly upgrades?: readonly Pick<
    SkillUpgrade,
    'damageAdd' | 'effectDurationAdd' | 'effectStrengthAdd' | 'launchAdd'
  >[];
  readonly statusOnHit?:
    (Omit<SkillStatusOnHit, 'strength'> & { readonly strength?: number }) | null;
  readonly selfBuff?: SkillSelfBuff | null;
  readonly knockbackPx?: number;
  readonly timedBonus?: SkillTimedBonus | null;
  /** Hits per enemy size; strikes only. */
  readonly hitsBySize?: HitsBySize | null;
  /** Launch data; strikes only. */
  readonly launch?: SkillLaunch | null;
  /** What a proc skill answers; exactly the `proc` kind has it. */
  readonly proc?: SkillProc | null;
  /** Which enemy a strike targets; only a strike may say anything but `nearest`. */
  readonly targetRule?: TargetRule;
  /** Burst after a strike's hits; strikes only. */
  readonly finisher?: SkillFinisher | null;
  /** Free weapon thrown by a strike's hits; strikes only, resolved against the whole table. */
  readonly freeThrow?: SkillFreeThrow | null;
  /** Pull-to distance of a line's hits; lines only, with no knockback. */
  readonly pullToPx?: number | null;
  /** Extra damage in the middle of a nova; novas only, inside the nova's range. */
  readonly innerBurst?: SkillInnerBurst | null;
  /** A nova that also fires on proc blocks; novas only. */
  readonly blockBurst?: SkillBlockBurst | null;
  /** A timed reflect window; procs only. */
  readonly reflectWindow?: SkillReflectWindow | null;
  /** Where a cone aims; exactly the `cone` kind has one (null for others). */
  readonly coneAim?: ConeAim | null;
  /** Nova hits per enemy per cast, an integer >= 1; above 1 only on novas. */
  readonly hitsPerCast?: number;
  /** Pull toward the player; novas only (buff pulses carry their own inside `selfBuff`). */
  readonly taunt?: SkillTaunt | null;
  /** Lines per cast, a positive integer; exactly the `line` kind has it (null for others). */
  readonly lineTargets?: number | null;
}

/** Caps on line skills, passed in because `rules/` cannot import `data/`. */
export interface LineLimits {
  /** Most lines one cast may have. */
  readonly maxLineTargets: number;
  /** Most thrusts per line a line skill's base count may have. */
  readonly maxLineThrusts: number;
}

/**
 * Skills with an `activeBonus` a player can own at once: the loadout precomputes one buffed stat
 * set, which assumes a single source, so the table may have only this many.
 */
const MAX_ACTIVE_BONUS_SKILLS = 1;

/**
 * Checks the links between skills and the shape of their effects: tags, prerequisites
 * (`requires`), damage type against damage, strike area, launch, cone, bounce and proc data,
 * cooldown, on-hit status, self buff, knockback and timed bonus. Returns one message per problem, prefixed with the skill id, or an
 * empty list when the data is sound. Pure and allocating; meant for unit tests of the skill
 * table, not for runtime.
 */
export function skillDataProblems(skills: readonly SkillShape[], limits?: LineLimits): string[] {
  const problems: string[] = [];
  const byId = new Map<string, SkillShape>();
  for (const skill of skills) {
    if (byId.has(skill.id)) problems.push(`${skill.id}: duplicate skill id`);
    byId.set(skill.id, skill);
  }
  for (const skill of skills) {
    problems.push(...familyProblems(skill));
    problems.push(...requiresProblems(skill, byId));
    problems.push(...effectProblems(skill), ...strikeExtraProblems(skill, byId));
    problems.push(...pullProblems(skill), ...lineProblems(skill, limits));
  }
  problems.push(...timedBonusSourceProblems(skills), ...activeBonusSourceProblems(skills));
  return problems;
}

/**
 * The loadout precomputes one boosted stat set, which assumes a single timed-bonus source owned at
 * once. Several skills may carry a bonus only as one line of evolution (an evolution copies its
 * base's bonus, kind and tags and replaces it, so they are never owned together); the class
 * recipes say which skills are bases and evolutions, and their own data test checks the chain.
 */
function timedBonusSourceProblems(skills: readonly SkillShape[]): string[] {
  const sources = skills.filter((skill) => skill.timedBonus != null);
  const first = sources[0];
  if (first === undefined) return [];
  const problems: string[] = [];
  for (const other of sources.slice(1)) {
    const sameLine =
      other.kind === first.kind &&
      JSON.stringify(other.tags) === JSON.stringify(first.tags) &&
      JSON.stringify(other.timedBonus) === JSON.stringify(first.timedBonus);
    if (!sameLine) problems.push(`${other.id}: only one skill line may have a timedBonus`);
  }
  return problems;
}

/** At most `MAX_ACTIVE_BONUS_SKILLS` skills in the table grant an active bonus. */
function activeBonusSourceProblems(skills: readonly SkillShape[]): string[] {
  const sources = skills.filter((skill) => skill.selfBuff?.activeBonus != null);
  if (sources.length <= MAX_ACTIVE_BONUS_SKILLS) return [];
  return [`${sources[MAX_ACTIVE_BONUS_SKILLS]!.id}: only one skill may have an activeBonus`];
}

/** Damage-type, strike, status, buff, knockback and timed-bonus checks of one skill. */
function effectProblems(skill: SkillShape): string[] {
  return [
    ...damageTypeProblems(skill),
    ...strikeAreaProblems(skill),
    ...launchProblems(skill),
    ...coneAndBounceProblems(skill),
    ...procProblems(skill),
    ...novaExtraProblems(skill),
    ...reflectWindowProblems(skill),
    ...coneAimProblems(skill),
    ...hitsPerCastProblems(skill),
    ...tauntProblems(skill),
    ...cooldownProblems(skill),
    ...statusProblems(skill),
    ...selfBuffProblems(skill),
    ...effectUpgradeProblems(skill),
    ...knockbackProblems(skill),
    ...timedBonusProblems(skill),
  ];
}

/** A skill with no damage type deals no damage, and a skill with one deals some. */
function damageTypeProblems(skill: SkillShape): string[] {
  if (skill.base === undefined) return [];
  const addsDamage = (skill.upgrades ?? []).some((upgrade) => upgrade.damageAdd !== undefined);
  if (skill.tags.damageType === null && (skill.base.damage > 0 || addsDamage)) {
    return [`${skill.id}: a skill with no damage type must deal no damage`];
  }
  if (skill.tags.damageType !== null && skill.base.damage <= 0) {
    return [`${skill.id}: a skill with a damage type needs base damage > 0`];
  }
  return [];
}

/**
 * A strike needs splash area > 0 unless it hits by enemy size or launches; a line needs a length and a width;
 * hits by size belong to strikes only, each count an integer >= 1.
 */
function strikeAreaProblems(skill: SkillShape): string[] {
  const problems: string[] = [];
  const hitsBySize = skill.hitsBySize ?? null;
  if (
    skill.kind === 'strike' &&
    hitsBySize === null &&
    skill.launch == null &&
    !(skill.base !== undefined && skill.base.area > 0)
  ) {
    problems.push(`${skill.id}: strike skill needs base area > 0, hitsBySize or launch`);
  }
  if (skill.kind === 'line' && skill.base !== undefined) {
    if (!(skill.base.range > 0))
      problems.push(`${skill.id}: line skill needs base range (length) > 0`);
    if (!(skill.base.area > 0))
      problems.push(`${skill.id}: line skill needs base area (width) > 0`);
  }
  if (hitsBySize !== null) {
    if (skill.kind !== undefined && skill.kind !== 'strike') {
      problems.push(`${skill.id}: only a strike skill may have hitsBySize`);
    }
    for (const count of Object.values(hitsBySize)) {
      if (!(Number.isInteger(count) && count >= 1)) {
        problems.push(`${skill.id}: hitsBySize counts must be integers >= 1`);
        break;
      }
    }
  }
  return problems;
}

/**
 * Launch data belongs to strikes, `launchAdd` needs it, its numbers must be sane, and a launch
 * strike has no splash, hits by size or on-hit status.
 */
function launchProblems(skill: SkillShape): string[] {
  const launch = skill.launch ?? null;
  const problems: string[] = [];
  const addsLaunch = (skill.upgrades ?? []).some((upgrade) => upgrade.launchAdd !== undefined);
  if (launch === null) {
    if (addsLaunch) problems.push(`${skill.id}: launchAdd needs a launch`);
    return problems;
  }
  if (skill.kind !== undefined && skill.kind !== 'strike') {
    problems.push(`${skill.id}: only a strike skill may have a launch`);
  }
  if (!(launch.distancePx > 0)) problems.push(`${skill.id}: launch distance must be > 0`);
  if (!(launch.pathPushPx >= 0)) problems.push(`${skill.id}: launch pathPushPx must be >= 0`);
  const blast = launch.landingBlast ?? null;
  if (blast !== null) {
    if (!(blast.radiusPx > 0)) problems.push(`${skill.id}: landingBlast radiusPx must be > 0`);
    if (!(blast.pushPx > 0)) problems.push(`${skill.id}: landingBlast pushPx must be > 0`);
    if (!(blast.damageFraction > 0 && blast.damageFraction <= 1)) {
      problems.push(`${skill.id}: landingBlast damageFraction must be in (0, 1]`);
    }
  }
  // A launch replaces the splash, the hits by size and the on-hit status (StrikeLaunch has none).
  if (skill.base !== undefined && skill.base.area > 0) {
    problems.push(`${skill.id}: a launch strike must have base area 0`);
  }
  if (skill.hitsBySize != null)
    problems.push(`${skill.id}: a launch strike cannot have hitsBySize`);
  if (skill.statusOnHit != null)
    problems.push(`${skill.id}: a launch strike cannot have statusOnHit`);
  return problems;
}

/**
 * A cone keeps its angle in `area`, in degrees: range > 0 and angle in (0, 360]. A bounce needs a
 * range, a speed and a count above 0.
 */
function coneAndBounceProblems(skill: SkillShape): string[] {
  const base = skill.base;
  if (base === undefined) return [];
  const problems: string[] = [];
  if (skill.kind === 'cone') {
    if (!(base.range > 0)) problems.push(`${skill.id}: cone skill needs base range > 0`);
    if (!(base.area > 0 && base.area <= 360)) {
      problems.push(`${skill.id}: cone skill needs base area (angle) in (0, 360]`);
    }
  }
  if (skill.kind === 'bounce') {
    if (!(base.range > 0)) problems.push(`${skill.id}: bounce skill needs base range > 0`);
    if (!((base.speed ?? 0) > 0)) problems.push(`${skill.id}: bounce skill needs base speed > 0`);
    if (!((base.count ?? 0) > 0)) problems.push(`${skill.id}: bounce skill needs base count > 0`);
  }
  return problems;
}

/**
 * A proc skill has proc data with a chance in (0, 1] at level 1 and at its last level, and deals
 * damage; no other kind has proc data.
 */
function procProblems(skill: SkillShape): string[] {
  const proc = skill.proc ?? null;
  const problems: string[] = [];
  if (skill.kind === 'proc' && proc === null) problems.push(`${skill.id}: proc skill needs proc`);
  if (skill.kind !== undefined && skill.kind !== 'proc' && proc !== null) {
    problems.push(`${skill.id}: only a proc skill may have proc`);
  }
  if (proc === null) return problems;
  if (!(proc.chance > 0 && proc.chance <= 1)) {
    problems.push(`${skill.id}: proc chance must be in (0, 1]`);
  }
  // A sure crit is the answer to a contact hit; no other trigger has an answer hit to crit.
  if (proc.sureCrit === true && (proc.trigger as string) !== 'contactHit') {
    problems.push(`${skill.id}: sureCrit needs a contactHit proc`);
  }
  const maxChance = proc.chance + totalStrengthAdd(skill);
  if (!(maxChance > 0 && maxChance <= 1 + 1e-9)) {
    problems.push(`${skill.id}: proc chance at max level must be in (0, 1]`);
  }
  if (skill.base !== undefined && !(skill.base.damage > 0)) {
    problems.push(`${skill.id}: proc skill needs base damage > 0`);
  }
  return problems;
}

/** Inner burst and block burst belong to novas; the inner radius is inside the range. */
function novaExtraProblems(skill: SkillShape): string[] {
  const problems: string[] = [];
  const innerBurst = skill.innerBurst ?? null;
  const blockBurst = skill.blockBurst ?? null;
  const isNova = skill.kind === undefined || skill.kind === 'nova';
  if (innerBurst !== null) {
    if (!isNova) problems.push(`${skill.id}: only a nova skill may have innerBurst`);
    if (!(innerBurst.radiusPx > 0)) problems.push(`${skill.id}: innerBurst radiusPx must be > 0`);
    if (!(innerBurst.damageMultiplier > 1)) {
      problems.push(`${skill.id}: innerBurst damageMultiplier must be > 1`);
    }
    if (skill.base !== undefined && !(innerBurst.radiusPx < skill.base.range)) {
      problems.push(`${skill.id}: innerBurst radiusPx must be below the nova range`);
    }
  }
  if (blockBurst !== null) {
    if (!isNova) problems.push(`${skill.id}: only a nova skill may have blockBurst`);
    if (!(blockBurst.minGapMs > 0)) problems.push(`${skill.id}: blockBurst minGapMs must be > 0`);
  }
  return problems;
}

/** A cone has an aim rule and no other kind does (a shape without the field is not checked). */
function coneAimProblems(skill: SkillShape): string[] {
  if (skill.coneAim === undefined || skill.kind === undefined) return [];
  const isCone = skill.kind === 'cone';
  if (isCone && skill.coneAim === null) return [`${skill.id}: a cone skill needs a coneAim`];
  if (!isCone && skill.coneAim !== null) {
    return [`${skill.id}: only a cone skill may have a coneAim`];
  }
  return [];
}

/**
 * A taunt belongs to a nova (with no knockback of its own, since the pull is its push) or to a
 * buff pulse; its pull is above 0 and its stop distance is not negative.
 */
function tauntProblems(skill: SkillShape): string[] {
  const problems: string[] = [];
  const taunt = skill.taunt ?? null;
  if (taunt !== null) {
    if (skill.kind !== undefined && skill.kind !== 'nova') {
      problems.push(`${skill.id}: only a nova skill may have a taunt`);
    }
    problems.push(...tauntValueProblems(skill.id, taunt));
    if (skill.kind === 'nova' && (skill.knockbackPx ?? 0) !== 0) {
      problems.push(`${skill.id}: a nova with a taunt must have knockbackPx 0`);
    }
  }
  const pulseTaunt = skill.selfBuff?.pulse?.taunt ?? null;
  if (pulseTaunt !== null) problems.push(...tauntValueProblems(skill.id, pulseTaunt));
  return problems;
}

function tauntValueProblems(skillId: string, taunt: SkillTaunt): string[] {
  const problems: string[] = [];
  if (!(taunt.pullPx > 0)) problems.push(`${skillId}: taunt pullPx must be > 0`);
  if (!(taunt.stopAtPx >= 0)) problems.push(`${skillId}: taunt stopAtPx must be >= 0`);
  return problems;
}

/** A nova may hit more than once per cast; everything else hits once. */
function hitsPerCastProblems(skill: SkillShape): string[] {
  if (skill.hitsPerCast === undefined) return [];
  if (!Number.isInteger(skill.hitsPerCast) || skill.hitsPerCast < 1) {
    return [`${skill.id}: hitsPerCast must be an integer >= 1`];
  }
  if (skill.hitsPerCast > 1 && skill.kind !== undefined && skill.kind !== 'nova') {
    return [`${skill.id}: only a nova skill may have hitsPerCast above 1`];
  }
  return [];
}

/** A reflect window belongs to procs and its numbers must be sane. */
function reflectWindowProblems(skill: SkillShape): string[] {
  const reflect = skill.reflectWindow ?? null;
  if (reflect === null) return [];
  const problems: string[] = [];
  if (skill.kind !== undefined && skill.kind !== 'proc') {
    problems.push(`${skill.id}: only a proc skill may have reflectWindow`);
  }
  if (!(reflect.periodMs > 0)) problems.push(`${skill.id}: reflectWindow periodMs must be > 0`);
  if (!(reflect.openMs > 0 && reflect.openMs <= reflect.periodMs)) {
    problems.push(`${skill.id}: reflectWindow openMs must be in (0, periodMs]`);
  }
  if (!(reflect.contactDamageCut > 0 && reflect.contactDamageCut < 1)) {
    problems.push(`${skill.id}: reflectWindow contactDamageCut must be in (0, 1)`);
  }
  if (!(reflect.reflectMultiplier > 0)) {
    problems.push(`${skill.id}: reflectWindow reflectMultiplier must be > 0`);
  }
  if (!(reflect.radiusPx > 0)) problems.push(`${skill.id}: reflectWindow radiusPx must be > 0`);
  return problems;
}

/** Target rule, finisher and free throw belong to strikes and their numbers must be sane. */
function strikeExtraProblems(skill: SkillShape, byId: ReadonlyMap<string, SkillShape>): string[] {
  const problems: string[] = [];
  const isStrike = skill.kind === undefined || skill.kind === 'strike';
  if (!isStrike && skill.targetRule !== undefined && skill.targetRule !== 'nearest') {
    problems.push(`${skill.id}: only a strike skill may have a non-nearest targetRule`);
  }
  if (skill.launch != null) {
    // StrikeHitter's launch path ignores these, so data that sets them is a mistake.
    const ignored =
      (skill.targetRule ?? 'nearest') !== 'nearest' ||
      (skill.finisher ?? null) !== null ||
      (skill.freeThrow ?? null) !== null;
    if (ignored) {
      problems.push(`${skill.id}: a launch strike ignores targetRule, finisher and freeThrow`);
    }
  }
  const finisher = skill.finisher ?? null;
  if (finisher !== null) {
    if (!isStrike) problems.push(`${skill.id}: only a strike skill may have a finisher`);
    if (!(finisher.radiusPx > 0)) problems.push(`${skill.id}: finisher radiusPx must be > 0`);
    if (!(finisher.damageScale > 0)) problems.push(`${skill.id}: finisher damageScale must be > 0`);
    if (!(finisher.pushPx >= 0)) problems.push(`${skill.id}: finisher pushPx must be >= 0`);
  }
  const freeThrow = skill.freeThrow ?? null;
  if (freeThrow === null) return problems;
  if (!isStrike) problems.push(`${skill.id}: only a strike skill may have a freeThrow`);
  const thrown = byId.get(freeThrow.skill);
  if (thrown === undefined) {
    problems.push(`${skill.id}: freeThrow skill ${freeThrow.skill} does not exist`);
  } else {
    if (thrown.kind !== 'bounce') {
      problems.push(`${skill.id}: freeThrow skill ${freeThrow.skill} must be a bounce skill`);
    }
    const maxLevel = maxLevelOf(thrown);
    const level = freeThrow.level;
    if (!(Number.isInteger(level) && level >= 1 && level <= maxLevel)) {
      problems.push(`${skill.id}: freeThrow level must be in 1..${maxLevel}`);
    }
  }
  if (!(freeThrow.chancePercent > 0 && freeThrow.chancePercent <= 100)) {
    problems.push(`${skill.id}: freeThrow chancePercent must be in (0, 100]`);
  }
  return problems;
}

/** A pull belongs to lines, is not negative, and replaces the knockback. */
function pullProblems(skill: SkillShape): string[] {
  const pullToPx = skill.pullToPx ?? null;
  if (pullToPx === null) return [];
  const problems: string[] = [];
  if (skill.kind !== undefined && skill.kind !== 'line') {
    problems.push(`${skill.id}: only a line skill may have pullToPx`);
  }
  if (!(pullToPx >= 0)) problems.push(`${skill.id}: pullToPx must be >= 0`);
  if ((skill.knockbackPx ?? 0) !== 0) {
    problems.push(`${skill.id}: a pulling line must have knockbackPx 0`);
  }
  return problems;
}

/** A cooldown is never negative, and is 0 only for a proc skill (it has none). */
function cooldownProblems(skill: SkillShape): string[] {
  const cooldownMs = skill.base?.cooldownMs;
  if (cooldownMs === undefined) return [];
  if (cooldownMs < 0 || (cooldownMs === 0 && skill.kind !== 'proc')) {
    return [`${skill.id}: cooldown must be > 0 (0 only for a proc skill)`];
  }
  return [];
}

/** An on-hit status needs a sane chance, duration, strength and level. */
function statusProblems(skill: SkillShape): string[] {
  const status = skill.statusOnHit;
  if (status === undefined || status === null) return [];
  const problems: string[] = [];
  if (!(status.chancePercent > 0 && status.chancePercent <= 100)) {
    problems.push(`${skill.id}: statusOnHit chance must be in (0, 100]`);
  }
  if (!(status.durationMs > 0)) problems.push(`${skill.id}: statusOnHit duration must be > 0`);
  if (status.strength !== undefined && !(status.strength >= 0)) {
    problems.push(`${skill.id}: statusOnHit strength must be >= 0`);
  }
  const maxLevel = maxLevelOf(skill);
  if (!(
    Number.isInteger(status.fromLevel) &&
    status.fromLevel >= 1 &&
    status.fromLevel <= maxLevel
  )) {
    problems.push(`${skill.id}: statusOnHit fromLevel must be in 1..${maxLevel}`);
  }
  return problems;
}

/** A buff skill has buff data and no on-hit status; no other kind has buff data. */
function selfBuffProblems(skill: SkillShape): string[] {
  const buff = skill.selfBuff ?? null;
  const problems: string[] = [];
  if (skill.kind === 'buff' && buff === null) {
    problems.push(`${skill.id}: buff skill needs selfBuff`);
  }
  if (skill.kind !== undefined && skill.kind !== 'buff' && buff !== null) {
    problems.push(`${skill.id}: only a buff skill may have selfBuff`);
  }
  if (buff === null) return problems;
  if (skill.statusOnHit != null) {
    problems.push(`${skill.id}: a skill cannot have both statusOnHit and selfBuff`);
  }
  if (!(buff.durationMs > 0)) problems.push(`${skill.id}: selfBuff duration must be > 0`);
  if (!(buff.contactDamageCut > 0 && buff.contactDamageCut <= 1)) {
    problems.push(`${skill.id}: selfBuff contactDamageCut must be in (0, 1]`);
  }
  if (!(buff.invulnerabilityAddMs >= 0)) {
    problems.push(`${skill.id}: selfBuff invulnerabilityAddMs must be >= 0`);
  }
  const maxCut = buff.contactDamageCut + totalStrengthAdd(skill);
  if (!(maxCut > 0 && maxCut <= 1 + 1e-9)) {
    problems.push(`${skill.id}: selfBuff contactDamageCut at max level must be in (0, 1]`);
  }
  problems.push(...timerBuffProblems(skill.id, buff));
  const maxLevel = maxLevelOf(skill);
  const fromLevel = buff.invulnerabilityFromLevel;
  if (!(Number.isInteger(fromLevel) && fromLevel >= 1 && fromLevel <= maxLevel)) {
    problems.push(`${skill.id}: selfBuff invulnerabilityFromLevel must be in 1..${maxLevel}`);
  }
  return problems;
}

/** An active bonus and a pulse belong to timer buffs, and their numbers must be sane. */
function timerBuffProblems(id: string, buff: SkillSelfBuff): string[] {
  const problems: string[] = [];
  const bonus = buff.activeBonus;
  const pulse = buff.pulse;
  if (buff.trigger !== 'timer' && (bonus !== null || pulse !== null)) {
    problems.push(`${id}: only a timer buff may have activeBonus or pulse`);
  }
  if (bonus !== null) {
    if (!(bonus.damageBonus > 0)) problems.push(`${id}: activeBonus damageBonus must be > 0`);
    if (!(bonus.cooldownReduction > 0 && bonus.cooldownReduction < 1)) {
      problems.push(`${id}: activeBonus cooldownReduction must be in (0, 1)`);
    }
  }
  if (pulse !== null) {
    if (!(pulse.rangePx > 0)) problems.push(`${id}: pulse rangePx must be > 0`);
    if (!(pulse.everyMs > 0)) problems.push(`${id}: pulse everyMs must be > 0`);
    if (!(pulse.durationMs > 0)) problems.push(`${id}: pulse durationMs must be > 0`);
  }
  return problems;
}

/** Sum of every upgrade's `effectStrengthAdd` (what the strength gains by the last level). */
function totalStrengthAdd(skill: SkillShape): number {
  let total = 0;
  for (const upgrade of skill.upgrades ?? []) total += upgrade.effectStrengthAdd ?? 0;
  return total;
}

/** Effect upgrades only make sense on a skill that has a status or a buff to change. */
function effectUpgradeProblems(skill: SkillShape): string[] {
  const hasEffect = skill.statusOnHit != null || skill.selfBuff != null || skill.proc != null;
  const changesEffect = (skill.upgrades ?? []).some(
    (upgrade) => upgrade.effectDurationAdd !== undefined || upgrade.effectStrengthAdd !== undefined,
  );
  if (changesEffect && !hasEffect) {
    return [`${skill.id}: effect upgrades need a statusOnHit, a selfBuff or a proc`];
  }
  return [];
}

function knockbackProblems(skill: SkillShape): string[] {
  const knockback = skill.knockbackPx;
  if (knockback === undefined || (Number.isFinite(knockback) && knockback >= 0)) return [];
  return [`${skill.id}: knockbackPx must be a finite number >= 0`];
}

function timedBonusProblems(skill: SkillShape): string[] {
  const bonus = skill.timedBonus;
  if (bonus === undefined || bonus === null) return [];
  const problems: string[] = [];
  if (!(bonus.bonus > 0)) problems.push(`${skill.id}: timedBonus bonus must be > 0`);
  if (!(bonus.cooldownFraction > 0 && bonus.cooldownFraction < 1)) {
    problems.push(`${skill.id}: timedBonus cooldownFraction must be in (0, 1)`);
  }
  return problems;
}

/** Highest level of the skill (one more than its upgrades); unbounded when upgrades are unknown. */
function maxLevelOf(skill: SkillShape): number {
  return skill.upgrades === undefined ? Infinity : skill.upgrades.length + 1;
}

function familyProblems(skill: SkillShape): string[] {
  const families = skill.tags.families;
  return new Set(families).size === families.length ? [] : [`${skill.id}: duplicate family tag`];
}

function requiresProblems(skill: SkillShape, byId: ReadonlyMap<string, SkillShape>): string[] {
  const problems: string[] = [];
  if (new Set(skill.requires).size !== skill.requires.length) {
    problems.push(`${skill.id}: duplicate entry in requires`);
  }
  for (const required of skill.requires) {
    if (required === skill.id) problems.push(`${skill.id}: requires itself`);
    else if (!byId.has(required)) problems.push(`${skill.id}: requires unknown skill ${required}`);
  }
  if (requiresCycleBack(skill, byId)) problems.push(`${skill.id}: requires cycle`);
  return problems;
}

/** True if following `requires` from `skill` (not counting a direct self-reference) leads back to it. */
function requiresCycleBack(skill: SkillShape, byId: ReadonlyMap<string, SkillShape>): boolean {
  const visited = new Set<string>();
  const toVisit = skill.requires.filter((required) => required !== skill.id);
  while (toVisit.length > 0) {
    const id = toVisit.pop()!;
    if (id === skill.id) return true;
    if (visited.has(id)) continue;
    visited.add(id);
    const next = byId.get(id);
    if (next !== undefined) toVisit.push(...next.requires);
  }
  return false;
}

/**
 * Line skills: `lineTargets` is a positive integer for the `line` kind and absent or null for every
 * other kind; a line's base count (thrusts) is a positive integer. With `limits`, lines and thrusts
 * are also capped.
 */
function lineProblems(skill: SkillShape, limits: LineLimits | undefined): string[] {
  const targets = skill.lineTargets;
  if (skill.kind !== undefined && skill.kind !== 'line') {
    return targets == null ? [] : [`${skill.id}: only a line skill may have lineTargets`];
  }
  if (skill.kind !== 'line') return [];
  const problems: string[] = [];
  if (targets == null || !Number.isInteger(targets) || targets < 1) {
    problems.push(`${skill.id}: a line skill needs lineTargets, an integer >= 1`);
  } else if (limits !== undefined && targets > limits.maxLineTargets) {
    problems.push(
      `${skill.id}: lineTargets ${targets} is above the limit ${limits.maxLineTargets}`,
    );
  }
  const thrusts = skill.base?.count;
  if (thrusts !== undefined) {
    if (!Number.isInteger(thrusts) || thrusts < 1) {
      problems.push(`${skill.id}: a line's base count must be an integer >= 1`);
    } else if (limits !== undefined && thrusts > limits.maxLineThrusts) {
      problems.push(
        `${skill.id}: base count ${thrusts} is above the limit ${limits.maxLineThrusts}`,
      );
    }
  }
  return problems;
}
