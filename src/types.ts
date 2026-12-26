/** Types that several modules share. Units: metres, seconds, radians, newtons. Signs as in docs/ARCHITECTURE.md (right turn, right side, nose up, roll to the right = positive). */

/** What the driver does. Pedals 0…1. */
export interface DriveInput {
  /** −1 full left … +1 full right */
  steer: number;
  throttle: number;
  brake: number;
  handbrake: number;
  /** the button for nitro and exit boost, 0 or 1; the normal mode and the simulation have no use for it */
  nitro: number;
  clutch: number;
  /** true for one physics step after the key was pressed */
  shiftUp: boolean;
  shiftDown: boolean;
  reset: boolean;
}

/** One road wheel. Order everywhere: front left, front right, rear left, rear right. */
export interface WheelState {
  /** turned angle, rad, and its speed */
  spin: number; spinVel: number;
  /** steering angle, rad */
  steer: number;
  /** hub above its rest place, car frame */
  heave: number;
  /** contact patch in the world */
  x: number; y: number; z: number;
  contact: boolean;
  load: number;
  /** speed of the rubber against the ground, m/s: along and across the wheel */
  slipLong: number; slipLat: number;
  /** ground below: standing water in metres, loose dirt 0…1, 0 = tarmac … 1 = soft ground */
  water: number; dirt: number; soft: number;
}

/** Everything the picture and the sound need to know about the car, written by the physics 60+ times a second and interpolated for the frame. */
export interface CarState {
  /** seconds since the car was put on the road */
  t: number;
  /** position on the stage */
  s: number; d: number;
  /** origin of the car space in the world (z = "zb" of the film) */
  x: number; y: number; z: number;
  yaw: number; pitch: number; roll: number;
  /** velocity in the world */
  vx: number; vy: number; vz: number;
  yawRate: number; pitchRate: number; rollRate: number;
  /** forward speed, m/s */
  speed: number;
  /** acceleration felt in the car: forward, to the right, up (without gravity) */
  ax: number; ay: number; az: number;
  /** steering wheel in degrees, −108 … +108 */
  steerWheel: number;
  throttle: number; brake: number; handbrake: number; clutch: number;
  /** −1 reverse, 0 neutral, 1 … 6 */
  gear: number;
  rpm: number;
  /** 0 … 1; 1 … 2 while the nitro of Ultra arcade or the exit boost burns */
  boost: number;
  limiter: boolean;
  shifting: boolean;
  wheels: [WheelState, WheelState, WheelState, WheelState];
  /** helmet, rad: turned right, nods up, leans right */
  headYaw: number; headPitch: number; headRoll: number;
  /** gear lever, rad forward / back */
  shifter: number;
}

export type CarEventType = 'shiftUp' | 'shiftDown' | 'splash' | 'bang' | 'land' | 'hit' | 'scrape' | 'backfire' | 'liftOff'
  /** the damage (src/damage): metal gives way, glass breaks, a part gets loose or comes off */ | 'crunch' | 'shatter' | 'torn';
export interface CarEvent {
  type: CarEventType; t: number; /** 0 … 1 */ strength: number; /** −1 left … +1 right */ side: number; /** wheel index or −1 */ wheel: number;
  /** 'hit' and 'scrape': what was hit, index in the solids of track.pack (the same as in Game.broken); missing when it was the ground */
  solid?: number;
  /** 'shatter' and 'torn': which part, number in PARTS of src/damage/types.ts */
  part?: number;
  /** 'crunch': the roof or a pillar gives way */ top?: boolean;
  /** only 'hit': velocity of the car just before, world, m/s */
  vx?: number; vy?: number; vz?: number;
}

/** Weather at the car, from the script of the stage. */
export interface Weather {
  /** 0 dry … 1 downpour */
  rain: number;
  /** 0 = closed clouds … 1 = the sun of the film */
  sun: number;
  /** direction to the sun: heading and height, rad */
  sunAzimuth: number; sunElevation: number;
  /** 1 = fog of the film */
  fog: number;
  /** brightness of the sky, 1 = film */
  sky: number;
  /** haze in front of the first sun; missing = as the place on the stage has it */
  haze?: number;
  /** a thunderstorm: 1 = all of it, with its gale and its cloudburst (THUNDERSTORM in src/render/weather/tuned.ts). Missing = none, unless F10 wants one */
  storm?: number;
}

export type CameraMode = 'cockpit' | 'bonnet' | 'chase' | 'trackside' | 'free';
export type Phase = 'loading' | 'menu' | 'countdown' | 'drive' | 'pause' | 'finish' | 'replay';
/** The cars of the game. simulation: SIM_CAR in src/physics/params.ts, and nobody who helps; arcade: ARCADE_CAR, weight on the nose or on the driven wheels (src/physics/arcade.ts), and boost: the same with the exit boost; ultra: ULTRA_CAR, drifts and nitro (src/physics/ultra.ts).
 * Each has times, a ghost and a world table of its own. */
export type Driving = 'normal' | 'simulation' | 'arcade' | 'boost' | 'ultra';
/** All of them. The order is part of what the computers of an online race tell each other (src/game/rival.ts): new ones at the end. */
export const DRIVINGS: readonly Driving[] = ['normal', 'simulation', 'arcade', 'boost', 'ultra'];
/** The same as marks on a run; none = normal. boost only together with arcade. */
export interface Marks { sim?: boolean; arcade?: boolean; boost?: boolean; ultra?: boolean }
export const drivingOf = (r: Marks): Driving => r.ultra ? 'ultra' : r.arcade ? r.boost ? 'boost' : 'arcade' : r.sim ? 'simulation' : 'normal';
export const marksOf = (d: Driving): { sim?: true; arcade?: true; boost?: true; ultra?: true } => d === 'ultra' ? { ultra: true } : d === 'boost' ? { arcade: true, boost: true } : d === 'arcade' ? { arcade: true } : d === 'simulation' ? { sim: true } : {};
/** The car that the settings ask for. */
export const carFor = (s: { driving: Driving; exitBoost: boolean }): Driving => s.driving === 'arcade' && s.exitBoost ? 'boost' : s.driving;
/** … and the settings that ask for a car. */
export const askFor = (d: Driving): Pick<Settings, 'driving' | 'exitBoost'> => ({ driving: d === 'boost' ? 'arcade' : d, exitBoost: d === 'boost' });
/** The key for the nitro means something only in these. */
export const hasNitro = (d: Driving) => d === 'boost' || d === 'ultra';
/** Only these know hands on a steering wheel, so only here the speed of the stick counts. */
export const hasHands = (d: Driving) => d === 'normal' || d === 'simulation';
export type Quality = 'low' | 'medium' | 'high' | 'very' | 'ultra';

export interface Settings {
  quality: Quality;
  /** single parts that shall be finer or coarser than `quality` says; null = as it says */
  forest: Quality | null; shadows: Quality | null; reflections: Quality | null; beams: Quality | null; contacts: Quality | null; occlusion: Quality | null; smoothing: Quality | null; spray: Quality | null; rain: Quality | null; lens: Quality | null; focus: Quality | null;
  /** effects that can be left out, however fine they are. Contact shadows and ambient occlusion: null = as `quality` says, only Low does without */
  contactsOn: boolean | null; occlusionOn: boolean | null; beamsOn: boolean; /** depth of field in replays, at the finish and in the view over the hood */ focusOn: boolean; glow: boolean; flare: boolean; fringes: boolean; vignette: boolean;
  /** size of the drawn picture against the output, .5 ... 2 (src/core/size.ts); 0 = as fine as the machine allows, from place to place, never above 1 */
  renderScale: number;
  /** flashes of a thunderstorm: as they are, one slow glow without flicker, or none */
  lightning: 'full' | 'soft' | 'off';
  /** pictures per second in the corner */
  fps: boolean;
  /** best runs go to the table of the world */
  share: boolean;
  /** the longer side of the picture is no longer than this; 0 = all pixels of the window */
  maxPixels: number;
  /** 0 = off, 1 = shutter of the film */
  motionBlur: number;
  grain: number;
  fov: number;
  cameraShake: number;
  /** Which car, and how it is driven; from the next start on. Players have Arcade. The others are chosen in the F10 menu (src/dev), which a release does not have, and none of it is kept between visits. */
  driving: Driving;
  /** only in the arcade mode: a push out of the bend for whoever has braked into it */
  exitBoost: boolean;
  gearbox: 'auto' | 'manual';
  /** 0 = raw … 1 = strong help with counter steering and line; only the normal mode has it */
  steeringHelp: number;
  units: 'km/h' | 'mph';
  /** the car of the best run drives along */
  ghost: boolean;
  hud: boolean;
  /** throttle and brake in per cent, part of the instruments */
  pedals: boolean;
  volume: number;
  engineVolume: number;
  effectsVolume: number;
}

export const DEFAULT_SETTINGS: Settings = {
  quality: 'high', forest: null, shadows: null, reflections: null, beams: null, contacts: null, occlusion: null, smoothing: null, spray: null, rain: null, lens: null, focus: null, contactsOn: null, occlusionOn: null, beamsOn: true, focusOn: true, glow: true, flare: true, fringes: true, vignette: true, lightning: 'full', renderScale: 0, fps: false, share: true, maxPixels: 2560, motionBlur: 1, grain: 1, fov: 66, cameraShake: 1, driving: 'arcade', exitBoost: false, gearbox: 'auto', steeringHelp: .5, units: 'km/h', ghost: true, hud: true, pedals: true, volume: .8, engineVolume: 1, effectsVolume: 1,
};

/** Times of a run, seconds. */
/** driver: who drove, missing = the player; a run of the computer (demo, tests) or with other numbers of the car (src/dev) never is a best time and has no previousBest */
export interface RunResult { time: number; splits: number[]; penalties: number; best: boolean; previousBest: number | null; topSpeed: number; driver?: 'player' | 'computer' | 'tuned'; /** driven with one of the other cars: times of their own */ sim?: boolean; arcade?: boolean; boost?: boolean; ultra?: boolean; /** ultra: points for drifts, jumps and trees */ points?: number; /** the run as inputs of the driver, a text of 2 to 20 kB; src/game/check.ts drives it again and finds the time by itself */ record?: string }

/** What the interface shows; passed every frame. */
export interface HudState {
  phase: Phase;
  /** only in an online race: the player has opened the menu, the race goes on */
  held?: boolean;
  /** 3, 2, 1, 0 = go; only in the countdown */
  countdown: number;
  time: number;
  /** penalties so far, seconds, not part of `time` */
  penalties: number;
  speed: number;
  gear: number;
  rpm: number;
  /** how far the driver presses the pedals, 0 … 1: what the person asks for, before any help */
  throttle: number; brake: number;
  /** progress over the stage 0 … 1 and metres to go */
  progress: number; toGo: number;
  splits: { at: number; time: number; delta: number | null }[];
  best: number | null;
  /** next corner for the pace note: metres to it, 1 = hairpin … 6 = flat out, side −1 / +1 */
  note: { distance: number; grade: number; side: number; text: string } | null;
  wrongWay: boolean; offRoad: boolean;
  /** only in Ultra arcade: tank of the nitro and how hard it burns, 0 … 1; the running drift: points, angle in rad (+ = nose to the right, 0 = none), how many hang together; all points; what was done well last, n counts */
  /** only in the arcade mode, 0 … 1 each: weight on the nose, driven wheels that dig in, too fast for the bend, dirt on the tyres, thrown round by the handbrake in a tight bend; grip = side force of the full stick against that of a clean car that only rolls. boost = the exit boost: saved by the brakes, how hard it pushes, how many so far; null = switched off */
  arcade: { nose: number; dig: number; wide: number; dirt: number; whip: number; grip: number; boost: { charge: number; kick: number; n: number } | null } | null;
  ultra: { tank: number; fire: number; points: number; angle: number; combo: number; total: number; call: { n: number; text: string; points: number; time: number } } | null;
  /** in a race against others: place, how many drive, seconds to the one in front and to the one behind (null = nobody, or not known yet), and where the others are on the stage, 0 … 1 */
  race?: { place: number; of: number; ahead: number | null; behind: number | null; at: number[]; /** seats of the others, in the order of `at` */ cars: number[]; /** online: nothing is heard from the referee */ silent?: boolean; /** online: the first one is at the finish, and the own car has so many seconds left to get there; null = nobody is there yet, or the own car is */ left?: number | null } | null;
  /** only on a circuit: which lap it is, and how many there are */
  lap?: { now: number; of: number } | null;
  result: RunResult | null;
  fps: number;
}
