export type SavedSurvival = { health: number; hunger: number; sprintExhaustion: number; starvationTime: number }

export function fallDamageFromDistance(distance: number): number {
  if (!Number.isFinite(distance) || distance <= 3) return 0
  return Math.min(20, Math.floor(distance - 3))
}

export function validSurvival(value: unknown): value is SavedSurvival {
  if (!value || typeof value !== 'object') return false
  const data = value as Record<string, unknown>
  return typeof data.health === 'number' && Number.isInteger(data.health) && data.health >= 1 && data.health <= 20 &&
    typeof data.hunger === 'number' && Number.isInteger(data.hunger) && data.hunger >= 0 && data.hunger <= 20 &&
    typeof data.sprintExhaustion === 'number' && Number.isFinite(data.sprintExhaustion) && data.sprintExhaustion >= 0 && data.sprintExhaustion < 60 &&
    typeof data.starvationTime === 'number' && Number.isFinite(data.starvationTime) && data.starvationTime >= 0 && data.starvationTime < 10
}

export class SurvivalStats {
  health = 20
  hunger = 20
  private sprintExhaustion = 0
  private starvationTime = 0

  constructor(saved?: SavedSurvival) {
    if (saved) Object.assign(this, saved)
  }

  get snapshot(): SavedSurvival {
    return { health: this.health, hunger: this.hunger, sprintExhaustion: this.sprintExhaustion, starvationTime: this.starvationTime }
  }

  update(dt: number, sprintMoving: boolean): boolean {
    if (dt <= 0 || dt > 0.1) return false
    let changed = false
    if (sprintMoving && this.hunger > 0) {
      this.sprintExhaustion += dt
      if (this.sprintExhaustion >= 60) {
        this.sprintExhaustion -= 60
        this.hunger--
        changed = true
      }
    }
    if (this.hunger === 0 && this.health > 1) {
      this.starvationTime += dt
      if (this.starvationTime >= 10) {
        this.starvationTime -= 10
        this.health--
        changed = true
      }
    } else this.starvationTime = 0
    return changed
  }

  damage(amount: number): boolean {
    if (!Number.isInteger(amount) || amount <= 0) return false
    this.health = Math.max(0, this.health - amount)
    return true
  }

  eat(amount: number): boolean {
    if (!Number.isInteger(amount) || amount <= 0 || this.hunger >= 20) return false
    this.hunger = Math.min(20, this.hunger + amount)
    return true
  }

  heal(amount: number): boolean {
    if (!Number.isInteger(amount) || amount <= 0 || this.health >= 20) return false
    this.health = Math.min(20, this.health + amount)
    return true
  }

  respawn(): void {
    this.health = 20
    this.hunger = 20
    this.sprintExhaustion = 0
    this.starvationTime = 0
  }
}
