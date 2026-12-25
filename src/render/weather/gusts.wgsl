// How strong the new wind blows at every place, for one picture: 512 x 512 m that repeat themselves, a number for every 4 m. The same formulas as Gale.at() in wind.ts, which also explains them.
// red: speed as light things feel it (down at once, up slowly), green: as trees feel it (they need some seconds), m/s; blue, alpha: the same one picture ago, for the anti-aliasing.
struct Gusts { now: vec4f /* way of the air, clock of the shape, seconds since "One gust now" or -1 */, before: vec4f, dir: vec2f, speed: f32, cells: f32, most: f32, lull: f32, edge: f32, rough: f32, origin: vec2f, long: f32, arrives: f32, eye: vec2f, stronger: f32, spare: f32 }
@group(0) @binding(0) var<uniform> G: Gusts;
@group(0) @binding(1) var field: texture_storage_2d<rgba16float, write>;

fn hash3(x: i32, y: i32, z: i32) -> f32 { var h = u32(x) + u32(y) * 0x9E3779B1u + u32(z) * 0x85EBCA6Bu; h = (h ^ (h >> 16u)) * 0x21F0AAADu; h = (h ^ (h >> 15u)) * 0x735A2D97u; return f32(h ^ (h >> 15u)) / 4294967295.0; }
fn ease(x: vec3f) -> vec3f { return x * x * (3 - 2 * x); }
fn round_the(x: i32, n: i32) -> i32 { return ((x % n) + n) % n; }
fn cells(p: vec3f, n: i32, seed: i32) -> f32 {
  let c = vec3i(floor(p)); let w = ease(fract(p)); let x0 = round_the(c.x, n); let x1 = round_the(c.x + 1, n); let y0 = round_the(c.y, n) + seed * 64; let y1 = round_the(c.y + 1, n) + seed * 64;
  let a = mix(mix(hash3(x0, y0, c.z), hash3(x1, y0, c.z), w.x), mix(hash3(x0, y1, c.z), hash3(x1, y1, c.z), w.x), w.y); let b = mix(mix(hash3(x0, y0, c.z + 1), hash3(x1, y0, c.z + 1), w.x), mix(hash3(x0, y1, c.z + 1), hash3(x1, y1, c.z + 1), w.x), w.y); return mix(a, b, w.z);
}
fn pattern(p: vec3f, n: i32) -> f32 { return .62 * cells(p, n, 1) + .38 * cells(p * vec3f(2.5, 2.5, 1.7), i32(floor(f32(n) * 2.5 + .5)), 2); }

/** Light things, heavy things. */
fn gusts(at: vec2f, t: vec4f) -> vec2f {
  let k = G.cells / TILE; var light = 0.0; var heavy = 0.0;
  for (var i = 0; i < 5; i++) { let g = smoothstep(G.edge - .07, G.edge + .07, pattern(vec3f((at - t.xy + G.dir * G.speed * PAST[i]) * k, (t.z - PAST[i]) / LIFE), i32(G.cells))); light = max(light, LEFT[i] * g); }
  for (var i = 0; i < 6; i++) { heavy += HEAVY[i] * smoothstep(G.edge - .11, G.edge + .11, pattern(vec3f((at - t.xy + G.dir * G.speed * SLOW[i]) * k, (t.z - SLOW[i]) / LIFE), i32(G.cells))); }
  let small = cells(vec3f((at - t.xy) * f32(SMALL) / TILE, t.z / SHORT), SMALL, 3) - .5; var q = G.lull + (G.most - G.lull) * vec2f(light, heavy) + G.rough * small * vec2f(2.2, 1.1);
  if (t.w >= 0) {
    let near = G.eye + (fract((at - G.eye) / TILE + .5) - .5) * TILE; let s = dot(near - G.origin, G.dir); let v = max(G.speed, 5.0); let head = (t.w - G.arrives) * v;
    let slow = head - v * .9; q = max(q, G.most * G.stronger * vec2f((1 - smoothstep(head - 5, head, s)) * smoothstep(head - G.long - 14, head - G.long, s), (1 - smoothstep(slow - v * 1.6, slow + 5, s)) * smoothstep(slow - G.long - v * 2.4, slow - G.long, s)));
  }
  return G.speed * max(q, vec2f(.05));
}

@compute @workgroup_size(8, 8) fn blow(@builtin(global_invocation_id) g: vec3u) {
  let size = vec2f(textureDimensions(field)); let at = (vec2f(g.xy) + .5) / size * TILE; textureStore(field, g.xy, vec4f(gusts(at, G.now), gusts(at, G.before)));
}
