export class Keyboard {
  private readonly pressed = new Set<string>()

  constructor(private readonly active: () => boolean) {
    window.addEventListener('keydown', this.onKeyDown)
    window.addEventListener('keyup', this.onKeyUp)
    window.addEventListener('blur', this.clear)
  }

  get forward(): number { return Number(this.has('KeyW')) - Number(this.has('KeyS')) }
  get strafe(): number { return Number(this.has('KeyD')) - Number(this.has('KeyA')) }
  get sprint(): boolean { return this.has('ShiftLeft') || this.has('ShiftRight') }
  get jump(): boolean { return this.has('Space') }

  clear = (): void => { this.pressed.clear() }

  dispose(): void {
    window.removeEventListener('keydown', this.onKeyDown)
    window.removeEventListener('keyup', this.onKeyUp)
    window.removeEventListener('blur', this.clear)
  }

  private has(code: string): boolean { return this.pressed.has(code) }

  private readonly onKeyDown = (event: KeyboardEvent): void => {
    if (!this.active()) return
    if (['Space', 'KeyW', 'KeyA', 'KeyS', 'KeyD', 'ShiftLeft', 'ShiftRight'].includes(event.code)) {
      event.preventDefault()
      this.pressed.add(event.code)
    }
  }

  private readonly onKeyUp = (event: KeyboardEvent): void => {
    this.pressed.delete(event.code)
  }
}
