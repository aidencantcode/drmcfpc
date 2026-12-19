// Tiny spring physics with react-spring semantics (tension / friction / mass), no React needed.
// A Spring chases `target`; `value` is what you read each frame.

export const SPRING = {
  default:  { tension: 170, friction: 26, mass: 1 },
  gentle:   { tension: 120, friction: 14, mass: 1 },
  smooth:   { tension: 140, friction: 24, mass: 1 },
  slow:     { tension: 280, friction: 60, mass: 1 },
  molasses: { tension: 280, friction: 120, mass: 1 },
  focus:    { tension: 90,  friction: 20, mass: 1 },   // a focus pull: eases in, settles softly
  snappy:   { tension: 380, friction: 32, mass: 1 },
};

export class Spring {
  constructor(value, config = SPRING.default, precision = 1e-4) {
    this.value = value;
    this.target = value;
    this.velocity = 0;
    this.config = config;
    this.precision = precision;
    this.idle = true;
  }
  set(target) { this.target = target; this.idle = false; }
  jump(v) { this.value = this.target = v; this.velocity = 0; this.idle = true; }
  // returns true if still moving
  update(dt) {
    if (this.idle) return false;
    const { tension, friction, mass } = this.config;
    // fixed sub-steps for stability (react-spring steps at 1ms)
    const steps = Math.max(1, Math.ceil(dt * 1000 / 4));
    const h = dt / steps;
    for (let i = 0; i < steps; i++) {
      const force = -tension * (this.value - this.target);
      const damping = -friction * this.velocity;
      this.velocity += ((force + damping) / mass) * h;
      this.value += this.velocity * h;
    }
    if (Math.abs(this.velocity) < this.precision * 10 && Math.abs(this.value - this.target) < this.precision) {
      this.value = this.target; this.velocity = 0; this.idle = true;
    }
    return true;
  }
}
