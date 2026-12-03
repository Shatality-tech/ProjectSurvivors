/** A hit point pool with a changeable maximum. */
export interface Health {
  readonly hp: number;
  readonly maxHp: number;
  readonly dead: boolean;
  damage(amount: number): void;
  heal(amount: number): void;
  /**
   * Sets the maximum. Raising it raises current HP by the same amount; lowering it only clamps
   * current HP. A dead player stays at 0 HP. RangeError unless finite and > 0 (nothing changes).
   */
  setMaxHp(newMaxHp: number): void;
}

function checkAmount(amount: number): void {
  if (!Number.isFinite(amount) || amount < 0) {
    throw new RangeError(`Invalid amount: ${amount}`);
  }
}

function checkMaxHp(maxHp: number): void {
  if (!Number.isFinite(maxHp) || maxHp <= 0) {
    throw new RangeError(`Invalid maxHp: ${maxHp}`);
  }
}

export function createHealth(initialMaxHp: number): Health {
  checkMaxHp(initialMaxHp);
  let maxHp = initialMaxHp;
  let hp = maxHp;
  return {
    get hp() {
      return hp;
    },
    get maxHp() {
      return maxHp;
    },
    get dead() {
      return hp === 0;
    },
    damage(amount: number): void {
      checkAmount(amount);
      hp = Math.max(0, hp - amount);
    },
    heal(amount: number): void {
      checkAmount(amount);
      if (hp === 0) return;
      hp = Math.min(maxHp, hp + amount);
    },
    setMaxHp(newMaxHp: number): void {
      checkMaxHp(newMaxHp);
      if (hp > 0) hp = Math.min(newMaxHp, hp + Math.max(0, newMaxHp - maxHp));
      maxHp = newMaxHp;
    },
  };
}
