// NetLedger motion settings: how long things take and how they move.
// The values come from MASTER.md. Screens use these instead of typing numbers.
// Times are in seconds, because that is what the Motion library expects.

export const ease = [0.2, 0, 0, 1] as const; // fast start, gentle stop

export const duration = {
  hover: 0.12, // a thin edge lights up
  base: 0.18, // menus, expands, colour changes
  decode: 0.24, // IPs and figures settling into place
  draw: 0.32, // lines drawing themselves
  scan: 0.26, // the carving scan line
  appear: 0.22, // the lookup appearing out of a blur
  reduced: 0.1, // the only motion when Reduce motion is on
};

export const stagger = {
  rows: 0.024, // new rows arrive one after another
  decodeChar: 0.012, // characters settle left to right
  pathStep: 0.03, // lookup path steps
};

// The firm spring used when a block is carved: settles in about 220 ms, no visible bounce.
export const carveSpring = { type: "spring", stiffness: 420, damping: 36, mass: 1 } as const;

export const lookupBlurPx = 8;
export const tiltMaxDegrees = 1.5;
