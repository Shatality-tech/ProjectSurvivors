export interface Health {
  readonly hp: number;
  readonly maxHp: number;
  readonly dead: boolean;
  damage(amount: number): void;
  heal(amount: number): void;
}

function checkAmount(amount: number): void {
  if (!Number.isFinite(amount) || amount < 0) {
    throw new RangeError(`Invalid amount: ${amount}`);
  }
}

export function createHealth(maxHp: number): Health {
  if (!Number.isFinite(maxHp) || maxHp <= 0) {
    throw new RangeError(`Invalid maxHp: ${maxHp}`);
  }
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
  };
}
