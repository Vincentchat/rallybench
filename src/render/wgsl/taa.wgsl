// Temporal anti-aliasing of the world layer, with upscaling: the history has the size of the output.
//
// Things thinner than a pixel (stems, posts, wires) are hit by the samples of one picture and missed by those of the next. Two things keep them whole, both after ideas of TSR in the Unreal Engine:
//  - Every pixel remembers how its brightness goes up and down. Where it does so again and again, something thin is there, and the history may differ from the picture of this moment by as much as it has learned (relax).
//  - It remembers the depth of the nearest thing too. When all samples miss it, its own depth tells where it was one picture ago; the depth of the wood behind it would lead to the wrong place while driving (tracked).
struct FsOut { @builtin(position) pos: vec4f, @location(0) uv: vec2f }
@group(1) @binding(0) var color: texture_2d<f32>;
@group(1) @binding(1) var depth: texture_depth_2d;
@group(1) @binding(2) var history: texture_2d<f32>;
@group(1) @binding(5) var ways: texture_2d<f32>;                             // the new wind: how far the plants have moved since the last picture, m, and the depth of what did (weather/bend.wgsl)
@group(1) @binding(4) var guide: texture_2d<f32>;                            // brightness, how often it has turned lately (-1 - as often: the nearest thing belongs to the own car, like its aerial; 32 more: the wind moves it), by how much (its sign: up or down last time), depth of the nearest thing (negative: it is wider than a pixel)
struct T { reset: f32, sharp: f32, outSize: vec2f, /** share of the new picture; strength of the two memories */ weight: f32, relax: f32, track: f32, /** share of the new picture while everything moves by `fast` pixels or more */ moving: f32, fast: f32, edge: f32, /** 1 = there are ways of plants */ blown: f32, pad: f32, carStep: mat4x4f, steps: array<mat4x4f, 8> }       // carStep: position relative to the camera now -> relative to the camera of the last frame, for things that move with the car; steps: the same for the other cars of a race and, the last one, for the car of the best run (his_tag() in frame.wgsl)
@group(1) @binding(3) var<uniform> P: T;

fn squash(c: vec3f) -> vec3f { return c / (1 + 6 * max(c.r, max(c.g, c.b))); }
fn unsquash(c: vec3f) -> vec3f { return c / max(1 - 6 * max(c.r, max(c.g, c.b)), 1e-4); }
fn ycc(c: vec3f) -> vec3f { return vec3f(dot(c, vec3f(.25, .5, .25)), c.r - c.b, dot(c, vec3f(-.5, 1, -.5))); }
fn rgb(c: vec3f) -> vec3f { let t = c.x - c.z * .5; return vec3f(t + c.y * .5, c.x + c.z * .5, t - c.y * .5); }

/** Catmull-Rom with five bilinear reads. */
fn history_at(uv: vec2f, size: vec2f) -> vec4f {
  let p = uv * size; let c = floor(p - .5) + .5; let f = p - c; let w0 = f * (-.5 + f * (1 - .5 * f)); let w1 = 1 + f * f * (-2.5 + 1.5 * f); let w2 = f * (.5 + f * (2 - 1.5 * f)); let w3 = f * f * (-.5 + .5 * f);
  let w12 = w1 + w2; let t0 = (c - 1) / size; let t3 = (c + 2) / size; let t12 = (c + w2 / w12) / size;
  var s = textureSampleLevel(history, linearClamp, vec2f(t12.x, t0.y), 0) * (w12.x * w0.y); s += textureSampleLevel(history, linearClamp, vec2f(t0.x, t12.y), 0) * (w0.x * w12.y); s += textureSampleLevel(history, linearClamp, vec2f(t12.x, t12.y), 0) * (w12.x * w12.y); s += textureSampleLevel(history, linearClamp, vec2f(t3.x, t12.y), 0) * (w3.x * w12.y); s += textureSampleLevel(history, linearClamp, vec2f(t12.x, t3.y), 0) * (w12.x * w3.y);
  return s / (w12.x * w0.y + w0.x * w12.y + w12.x * w12.y + w3.x * w12.y + w12.x * w3.y);
}

/** The sharp history has rims of its own around thin things. Where the picture of this moment does not limit it, its four nearest pixels do, or the rims would grow from picture to picture. */
fn no_rims(q: vec3f, uv: vec2f) -> vec3f {
  let b = vec2i(floor(uv * P.outSize - .5)); let hi = vec2i(P.outSize) - 1; var lo = vec3f(1e9); var up = vec3f(-1e9);
  for (var k = 0; k < 4; k++) { let c = textureLoad(history, clamp(b + vec2i(k & 1, k >> 1), vec2i(0), hi), 0); let y = ycc(squash(max(c.rgb / max(c.a, .02), vec3f(0)))); lo = min(lo, y); up = max(up, y); } return clamp(q, lo, up);
}

struct Out { @location(0) color: vec4f, @location(1) motion: vec4f, @location(2) guide: vec4f }        // motion: way of the pixel since the last frame in uv, distance, kind (1 = world, between .75 and .9 = another car, up to .5 = car, 0 = nothing)
/** How far the wind has moved what is seen in a pixel at the depth z, m; 0 = it stands still, or something else is there. */
fn way_of(p: vec2i, z: f32) -> vec3f { if (P.blown > 0) { let w = textureLoad(ways, p, 0); if (abs(w.a - z) < z * .003) { return w.xyz; } } return vec3f(0); }
/** Where a thing that is seen at rel, and that the wind has moved by `way`, was in the last picture; z = its depth there. */
fn before(rel: vec3f, way: vec3f) -> vec3f { let c = V.prevViewProj * vec4f(rel + V.camStep - way, 1); return vec3f(vec2f(c.x, -c.y) / max(c.w, 1e-4) * .5 + .5, c.w); }
fn guide_at(uv: vec2f) -> vec4f { return textureLoad(guide, clamp(vec2i(uv * P.outSize), vec2i(0), vec2i(P.outSize) - 1), 0); }

/** The new rain: water that boils and runs on the ground is another one in every picture, a long memory would iron it flat. Share of the new picture on what lies level near the camera; z = depth of this pixel, of the one to the right, of the one below. */
fn boiling(p: vec2i, size: vec2f, z: f32, zx: f32, zy: f32) -> f32 {
  if (min(z, min(zx, zy)) <= 0) { return 0; } let q = (vec2f(p) + .5) / size; let a = rel_from_depth(q, z); let l = length(a); if (l > 40) { return 0; } let n = cross(rel_from_depth(q + vec2f(1 / size.x, 0), zx) - a, rel_from_depth(q + vec2f(0, 1 / size.y), zy) - a);
  return .46 * F.pour.y * smoothstep(.90, .97, abs(n.z) / max(length(n), 1e-9)) * smoothstep(40.0, 14.0, l);
}
@fragment fn taa(i: FsOut) -> Out {
  let size = V.size.xy; let at = (i.uv + V.jitter.xy) * size; let base = vec2i(floor(at)); let hi = vec2i(size) - 1;
  var sum = vec3f(0); var ws = 0.0; var m1 = vec3f(0); var m2 = vec3f(0); var n = 0.0; var zn = -1.0; var zp = base; var kind = 0.0; var lo = vec3f(1e9); var up = vec3f(-1e9); var zf = 9.0; var fp = base; var soft = 0.0; var softs = 0.0; var zs: array<f32, 9>;
  for (var y = -1; y <= 1; y++) { for (var x = -1; x <= 1; x++) {
    let p = clamp(base + vec2i(x, y), vec2i(0), hi); let c = textureLoad(color, p, 0); if (c.a <= 0) { continue; }
    let q = ycc(squash(max(c.rgb, vec3f(0)))); let d = vec2f(p) + .5 - at; let w = exp(-dot(d, d) * (P.sharp + P.edge)); let v = exp(-.9 * dot(d, d)); soft += q.x * v; softs += v; sum += q * w; ws += w; m1 += q; m2 += q * q; n += 1; lo = min(lo, q); up = max(up, q);
    let z = textureLoad(depth, p, 0); zs[u32(y * 3 + x + 4)] = z; if (z < zf) { zf = z; fp = p; } if (z > zn) { zn = z; zp = p; kind = c.a; }
  } }
  var o: Out; if (n < .5) { o.color = vec4f(0); o.motion = vec4f(0); o.guide = vec4f(0); return o; }
  let now = sum / max(ws, 1e-5); let mean = m1 / n; let dev = sqrt(max(m2 / n - mean * mean, vec3f(0)));
  // where was this point one frame ago
  let quv = (vec2f(zp) + .5) / size; var rel = rel_from_depth(quv, max(zn, 1e-7)); var prev: vec3f; var swept = false; var way = vec3f(0); if (kind < .75) { prev = (P.carStep * vec4f(rel, 1)).xyz; } else if (kind < .95) { prev = (P.steps[clamp(u32((kind - .75) * 64 + .5), 1u, 8u) - 1u] * vec4f(rel, 1)).xyz; } else { way = way_of(zp, zn); prev = rel + V.camStep - way; let l = length(rel); swept = l < 45 && dot(way, way) > sq(.0004 * l); /* farther away stand pictures of trees, mixed out of dots: they need the long memory */ }
  let c0 = V.viewProjStill * vec4f(rel, 1); let c1 = V.prevViewProj * vec4f(prev, 1); let u0 = vec2f(c0.x, -c0.y) / c0.w * .5 + .5; let u1 = vec2f(c1.x, -c1.y) / max(c1.w, 1e-4) * .5 + .5; let step = u0 - u1;
  var back = i.uv - step; var own = kind < .75; var away = length(rel); var a = 1.0; var h = now; let light = soft / max(softs, 1e-5); var tracked = 0.0; var near = 0.0; for (var k = 0; k < 9; k++) { near += select(0.0, 1.0, abs(zs[k] - zn) <= zn * .02); } var keepZ = select(-zn, zn, near < 3.5 && !swept);     /* what the wind moves is not where it was: nobody looks for it there */ var score = 0.0; var amp = 0.0; var turn = 1.0;
  if (P.reset < .5 && all(back > vec2f(0)) && all(back < vec2f(1)) && c1.w > 0) {
    let still = kind >= .95; var g0 = guide_at(back);
    if (g0.y > 16) { g0.y -= 32; if (abs(g0.w) > zn * 1.03) { g0.y = 0; g0.z = sign(g0.z) * 1e-6; } }       // the wind has blown it away from here, and so has everything learned from it
    if (still && abs(g0.w) > zn * 1.03) {                                      // something nearer was here
      let r = rel_from_depth(i.uv + V.jitter.xy, abs(g0.w)); let w0 = (V.viewProjStill * vec4f(r, 1)).w; let ahead = (V.prevViewProj * vec4f(V.camStep, 1)).w; let k = (w0 - ahead) / max(before(r, way).z - ahead, 1e-3); let b = before(r * k, way);
      if (P.track > 0 && k > 0 && g0.w > 0 && g0.y > .5 && !own && all(b.xy > vec2f(0)) && all(b.xy < vec2f(1))) { let g1 = guide_at(b.xy); if (abs(g1.w - g0.w) < g0.w * .03) { tracked = 1; back = b.xy; g0 = g1; keepZ = g0.w / k; away = length(r * k); } }
      if (tracked < .5 && length((b.xy - back) * P.outSize) > .3) { g0.y = 0; g0.z = sign(g0.z) * 1e-6; }      // it has gone on, and so has everything learned from it
    }
    if (P.track > 0 && tracked < .5) {                                         // thin things on the own car: they stay where they are in the picture while the world rushes past behind them
      let c = guide_at(i.uv); if (c.y < -1.2 && c.w > zn * 1.03) {
        let r = rel_from_depth(i.uv + V.jitter.xy, c.w); let w0 = (V.viewProjStill * vec4f(r, 1)).w; let q = V.prevViewProj * (P.carStep * vec4f(r, 1)); let b = vec2f(q.x, -q.y) / max(q.w, 1e-4) * .5 + .5; let g1 = guide_at(b);
        if (all(b > vec2f(0)) && all(b < vec2f(1)) && g1.y < -1.2 && abs(g1.w * q.w - c.w * w0) < c.w * w0 * .03) { tracked = 1; own = true; back = b; g0 = g1; keepZ = g1.w * q.w / w0; away = length(r); }
      }
    }
    if (g0.y < 0) { g0.y = -1 - g0.y; }
    let old = history_at(back, P.outSize);
    if (old.a > .02) {
      let px = length((i.uv - back) * P.outSize);
      /** what moves quickly is new in every picture, and blurred by the shutter anyway */ let slow = 1 - smoothstep(2.0, 8.0, px);
      // ---- does the brightness go up and down here?
      let dl = light - g0.x; let dead = .0007 + light * .03; let dir = select(select(0.0, -1.0, dl < -dead), 1.0, dl > dead); turn = select(-1.0, 1.0, g0.z >= 0); let flip = dir * turn < 0; let mine = tracked > 0 && own; score = g0.y * select(.88, .6, tracked > 0 && !own) + select(0.0, 1.0, flip);   // missed too often: it is not here any more
       amp = abs(g0.z) * .97; if (flip && g0.y > .7) { amp = max(amp, abs(dl)); } if (dir != 0) { turn = dir; }
      // Where near and far move differently, what was here a moment ago has gone somewhere else, unless the thing itself is thin and where it should be.
      var strict = 0.0; if (still && zf < zn * .98) { let far = i.uv - before(rel_from_depth(quv, max(zf, 1e-7)), way_of(fp, zf)).xy; let z1 = V.prevViewProj * vec4f(prev, 1); let same = near < 3.5 && abs(abs(g0.w) * z1.w - zn * c0.w) < zn * c0.w * .03; strict = smoothstep(.15, .4, length((far - step) * P.outSize)) * (1 - max(tracked, select(0.0, 1.0, same))); }
      let relax = P.relax * smoothstep(.5, 1.2, score) * amp * slow * (1 - strict); let more = vec3f(relax, relax * .25, relax * .25); let g = mix(1.35, 1.0, sat(px / 24)); var q = ycc(squash(max(old.rgb / old.a, vec3f(0)))); if (tracked > 0 || relax > 1e-4) { q = no_rims(q, back); } let e = max(dev * g, vec3f(1e-4)) + more; let r = (q - mean) / e; let k = max(abs(r.x), max(abs(r.y), abs(r.z))); h = select(q, mean + (q - mean) / k, k > 1); h = clamp(h, lo - more, up + more); h = mix(h, q, tracked * P.track * slow * select(smoothstep(.5, 1.2, score), 1.0, mine));
      a = mix(P.weight, max(P.weight, P.moving), sat(px / P.fast)); if (F.pour.w > 0 && still) { a = max(a, boiling(base, size, zs[4], zs[5], zs[7])); } if (swept) { a = max(a, .2); }                       // what the wind moves gets soft from being read again and again
    }
  }
  o.motion = vec4f(i.uv - select(i.uv - step, back, tracked > 0), away, select(kind, .5, tracked > 0 && own && kind > .75)); o.guide = vec4f(light, select(score + select(0.0, 32.0, swept), -1 - score, own), max(amp, 1e-6) * turn, keepZ);
  o.color = vec4f(max(unsquash(rgb(mix(h, now, a))), vec3f(0)), 1); return o;
}
