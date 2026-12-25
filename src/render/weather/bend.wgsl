// How plants move in the new wind (docs/weather.md, step 6). Comes before scatter.wgsl, whose place() calls blown().
// Three movements lie on top of each other, each faster and smaller than the one before: the whole plant leans and sways around its lean, branches swing, leaves and blades tremble. The phases of the first two are smooth in the place inside of the plant, so nothing tears. A leaf hangs on its stalk alone and has a beat of its own: were that smooth too, waves would run through the crown.
// The anti-aliasing has to know where every point was one picture ago. Both moments are worked out together: only the clocks and the gust differ, everything else is shared.
@group(0) @binding(18) var gustField: texture_2d<f32>;

/** Place now and one picture ago (only when it is asked for), normal. */
struct Blown { p: vec3f, was: vec3f, n: vec3f }
/** One plant: height and reach in metres, how easily it gives way (GIVE in scatter.ts), its own number 0..1, metres from the camera; the leaf that this corner belongs to and metres from its stalk (leaves.ts), 0 = none. */
struct Stem { height: f32, reach: f32, give: f32, own: f32, away: f32, tree: bool, leaf: vec2f }

/** The gusts at a foot, m/s: for light things and for trees now, the same one picture ago. */
fn gust_at(foot: vec2f) -> vec4f { return textureSampleLevel(gustField, linearRepeat, foot / 512, 0); }
fn across(d: vec2f) -> vec2f { return vec2f(-d.y, d.x); }

/** 1 = broad leaves, 0 = needles. */
fn broad(give: f32) -> f32 { return smoothstep(.96, 1.1, give); }
/** One leaf: x = angle by which it flaps, y = how far the wind has turned it over. It has a pace of its own, two beats that never meet again, and rests now and then, in more wind less often. */
fn flap(leaf: f32, g: f32, quick: f32, slow: f32) -> vec2f {
  let h = fract(leaf * vec3f(57.31, 113.7, 311.9)); let q = g / 11; let push = 1 - exp(-q * sqrt(sqrt(q))); let w = 15 + 16 * h.z; let rest = smoothstep(-.5 - push, .8 - push, sin(slow * (.6 + 1.2 * h.x) + h.y * 6.2832));
  return vec2f((.06 + .80 * push) * (.25 + .75 * rest) * (.68 * sin(quick * w + h.x * 6.2832) + .32 * sin(quick * w * 1.83 + h.y * 6.2832)), .5 * push);
}
/** Adds the flapping of a leaf. A broad leaf sits on a stalk of some centimetres and a thin twig that swing with it: that is the lever. Needles turn about their own foot. */
fn leaf_blown(o: ptr<function, Blown>, n: vec3f, s: Stem, g: vec4f, much: f32, both: bool) {
  let a = flap(s.leaf.x, g.x, F.beat.z, F.beat.x) * much; let d = vec3f(F.air.xy, -.25) * broad(s.give); let arm = s.leaf.y + .045 * broad(s.give); (*o).p += (n * sin(a.x) + d * a.y) * arm; let turn = s.leaf.x * 402.1; (*o).n = normalize((*o).n + normalize(cross(n, vec3f(cos(turn), sin(turn), .4)) + vec3f(0, 0, 1e-4)) * a.x * .8);
  if (both) { let b = flap(s.leaf.x, g.z, F.beat.w, F.beat.y) * much; (*o).was += (n * sin(b.x) + d * b.y) * arm; }
}

/** Every point of a small plant moves as the tip of a blade that stands right below it: with the wind and down, its length stays. So a wide frond is carried along as a whole and does not fold. */
fn low_at(p: vec3f, d: vec2f, an: f32, side: f32, nod: f32) -> vec3f { let z = max(p.z, 0.0); let cs = cos(side); return vec3f(p.xy + (d * (sin(an) * cs) + across(d) * sin(side)) * z, min(p.z, 0.0) + max(z * cos(an) * cs + nod, min(z, .015))); }
/** Grass, ferns, small bushes. */
fn blown_low(p: vec3f, n: vec3f, flex: f32, s: Stem, g: vec4f, both: bool) -> Blown {
  let a = (s.own - .5) * .7 + .16 * sin(F.beat.x * (.55 + .3 * s.own) + s.own * 40); let d = F.air.xy * cos(a) + across(F.air.xy) * sin(a); let r = length(p.xy); let e = p.xy / max(r, 1e-3);
  if (!both && s.away > 26) {                                                                                         // far away: it lies down with the gust and rocks, no more can be seen
    let q = g.x / 19; let push = 1 - exp(-q * sqrt(sqrt(q))); let k = sin(F.beat.z * (3.7 + 2.4 * s.own) * clamp(.75 / sqrt(max(s.height, .1)), .75, 1.5) * vec2f(1, .81) + s.own * vec2f(61, 85)); let an = clamp((1.5 * push * mix(flex, sqrt(flex), .7 * push * push) + (.02 + .26 * push * (1 - .62 * push)) * k.x * flex) * F.gale.x * s.give, -.35, 1.45); let side = .1 * push * k.y * flex;
    var o: Blown; o.p = low_at(p, d, an, side, 0); o.was = o.p; let along = dot(n.xy, d); o.n = normalize(n + vec3f(d * (n.z * sin(an)), -along * sin(an))); return o;
  }
  // a tuft rocks around its lean, its parts one after the other; the harder it is pressed down, the less it can rock and the more it trembles
  let q = g.xz / 19; let push = 1 - exp(-q * sqrt(sqrt(q))); let lean = F.gale.x * s.give * 1.5 * push; let rock = F.gale.x * s.give * (.03 + .42 * push.x * (1 - .62 * push.x)); let fine = select(F.gale.w * s.give * (.010 + .045 * push.x) * (1 - smoothstep(16.0, 34.0, s.away)), 0.0, s.leaf.x > 0);
  let whole = mix(flex, sqrt(flex), .7 * push.x * push.x);                                                             // in a gale a blade does not only bend at its tip, it lies down from the root
  let w = (3.7 + 2.4 * s.own) * clamp(.75 / sqrt(max(s.height, .1)), .75, 1.5) * vec4f(1, 1.63, .81, 1.37); let group = .62 + .38 * sin(F.beat.x * vec2f(.83, .57) * (.7 + .6 * s.own) + s.own * vec2f(47, 83) + dot(p.xy, vec2f(1.3, .9)));  /* some seconds strong, some weak, and never both beats at once */ let ph = (s.own * 61 + dot(p.xy, vec2f(4.3, 3.1))) * vec4f(1, 1.9, 1.4, .8) + vec4f(0, 1.3, 2.1, 0); let fw = 23 * vec4f(1.2245, .793, .525, .405); let fp = (dot(p.xy, vec2f(19, 23)) + p.z * 9 + s.own * 90) * vec4f(1, .71, 1.31, .53);
  let nods = r * flex * rock * .8; let nw = w.x * .9; let np = s.own * 30 + dot(e, vec2f(2.1, 2.7)); let behind = r * flex * max(dot(e, d), 0.0) * .22;      // fronds nod, those behind the plant are pressed down
  var o: Blown; var k = sin(F.beat.z * w + ph); var v = vec4f(0); if (fine > 0) { v = sin(F.beat.z * fw + fp); }
  let an = clamp(lean.x * whole + (rock * (.80 * group.x * k.x + .52 * group.y * k.y) + fine * (v.x + v.y)) * flex, -.35, 1.45); let side = clamp((rock * (.36 * k.z + .24 * k.w) + fine * (v.z + v.w)) * flex, -.6, .6);
  o.p = low_at(p, d, an, side, nods * sin(F.beat.z * nw + np) + r * flex * fine * .5 * v.y - behind * lean.x);
  if (both) {
    k = sin(F.beat.w * w + ph); if (fine > 0) { v = sin(F.beat.w * fw + fp); }
    o.was = low_at(p, d, clamp(lean.y * whole + (rock * (.80 * group.x * k.x + .52 * group.y * k.y) + fine * (v.x + v.y)) * flex, -.35, 1.45), clamp((rock * (.36 * k.z + .24 * k.w) + fine * (v.z + v.w)) * flex, -.6, .6), nods * sin(F.beat.w * nw + np) + r * flex * fine * .5 * v.y - behind * lean.y);
  }
  let along = dot(n.xy, d); let ca = cos(an); let sa = sin(an); o.n = normalize(vec3f(n.xy + d * (along * ca + n.z * sa - along) + across(d) * (n.z * side), n.z * ca - along * sa)); if (s.leaf.x > 0) { leaf_blown(&o, n, s, g, F.gale.w * .5 * (1 - smoothstep(14.0, 26.0, s.away)), both); } return o;
}

/** 1 = a bush or a small tree, 0 = a tall one. A small one bends as a whole from its root, and all its stems with it. A tall one has a stiff trunk, and every layer of its branches swings for itself. */
fn young(H: f32) -> f32 { return 1 - smoothstep(6.0, 17.0, H); }
/** Stems of a bush stand beside its middle: they are held at the ground too. */
fn lift(u: f32, y: f32) -> f32 { return mix(1.0, smoothstep(0.0, .8, u), y); }
/** Where the top of a tree is, m: it bends with the wind and swings around that, along it more than across. Tall trees are slower. Two beats that never meet again make it uneven. */
fn tree_top(H: f32, give: f32, own: f32, heavy: f32, t: f32) -> vec2f {
  let y = young(H); let much = F.gale.y * give * (H + min(H * 2, 1.0)); let q = heavy / 24; let far = much * .155 * (1 - exp(-q * q)) * (1 + .45 * y); let swing = mix(.24, .17, y) * far + much * .0010 * min(heavy, 14.0); let w = 6.2832 * clamp(1.5 / sqrt(H), .2, 1.1) * (.84 + .32 * own); let ph = own * 71;
  let k = sin(t * w * vec4f(1, 1.31, .92, 1.47) + ph * vec4f(1, 1.7, 2.3, .6) + vec4f(0, 1, 0, 3)); let o = F.air.xy * (far + swing * (.62 * k.x + .38 * k.y)) + across(F.air.xy) * (swing * (.25 * k.z + .17 * k.w) * (1 - .5 * y)); let l = length(o); return o * (min(l, .5 * H) / max(l, 1e-4));
}
/** Shape of a trunk that is held at its foot: its share of the way of the top at the height u = 0..1. */
fn bow(u: f32) -> f32 { return u * u * (6 - 4 * u + u * u) / 3; }
/** How far branches swing at their ends, share of their length. Needles stand stiffer than birch twigs. */
fn limb(give: f32, heavy: f32) -> f32 { let q = heavy / 19; return F.gale.z * min(give * give * .8, 1.15) * (.014 + .36 * (1 - exp(-q * sqrt(q)))); }
/** The trunk: what sits on it turns with it. */
fn on_trunk(p: vec3f, top: vec2f, H: f32, u: f32, turn: vec2f) -> vec3f { return vec3f(p.xy + top * bow(u), p.z - dot(p.xy, turn) - .55 * dot(top, top) / H * u * u); }

fn blown_tree(p: vec3f, n: vec3f, flex: f32, s: Stem, g: vec4f, both: bool) -> Blown {
  let H = s.height; let u = clamp(p.z / H, 0.0, 1.0); let slope = 4 * u * (3 - 3 * u + u * u) / 3 / H; let top = tree_top(H, s.give, s.own, g.y, F.beat.x); let turn = top * slope; var o: Blown; o.p = on_trunk(p, top, H, u, turn);
  // branches: neighbours share a beat because phase and mixture change slowly from place to place. Pressed against the trunk on the side of the wind, flapping behind it
  let d = F.air.xy; let c = across(d); let r = length(p.xy); let e = p.xy / max(r, 1e-3); let q = clamp(r / s.reach, 0.0, 1.0); let lee = dot(e, d); let y = max(young(H), .75 * broad(s.give)); let old_z = (1 - y) * (1 - y); let z = p.z * old_z + u * .5 * y; /* phase along the height: a wave that climbs a small tree looks like a dance */ let gone = q * q * (3 - 2 * q) * s.reach * limb(s.give, g.y) * lift(u, y); let free = gone * (.72 + .42 * lee) * (1 - .55 * y);
  let w = 6.2832 * clamp(.64 / sqrt(max(s.reach, .3)), .30, .95) * (.78 + .44 * s.own) * vec4f(1, 1.43, .57, 3.3); let round = 1 - .65 * y; let ph = (s.own * 53 + dot(e, vec2f(3.0, 2.2)) * round + z * 1.7) * vec4f(1, 1.7, .7, 1.3) + vec4f(0, 2, 4, 1); let mixed = .5 + .5 * sin(F.beat.x * (.47 + .3 * s.own) + z * 1.3 + dot(e, vec2f(2.7, -1.9)) * round + s.own * 9);   /* which of the two beats a branch follows changes in the course of some seconds */
  let rest = d * (gone * (.35 + .4 * smoothstep(8.0, 26.0, g.y))); let down = gone * .10 * lee; var k = sin(F.beat.x * w + ph); var B = .74 * mix(k.x, k.y, mixed) + .42 * k.z + .15 * k.w; var C = .7 * mix(k.y, -k.x, mixed) + .32 * k.z + .17 * k.w; o.p += vec3f(rest + d * (free * .55 * B) + c * (free * .42 * C), free * (.62 * C - .28 * B) - down);
  o.n = vec3f(n.xy + turn * n.z, n.z - dot(n.xy, turn)) + vec3f(d * B + c * C, 0) * (free / s.reach * .8);
  o.n = normalize(o.n);
  if (both) {
    let old = tree_top(H, s.give, s.own, g.w, F.beat.y); o.was = on_trunk(p, old, H, u, old * slope); k = sin(F.beat.y * w + ph); B = .74 * mix(k.x, k.y, mixed) + .42 * k.z + .15 * k.w; C = .7 * mix(k.y, -k.x, mixed) + .32 * k.z + .17 * k.w; o.was += vec3f(rest + d * (free * .55 * B) + c * (free * .42 * C), free * (.62 * C - .28 * B) - down);
  }
  if (s.leaf.x > 0 && s.away < 40) { leaf_blown(&o, n, s, g, F.gale.w * mix(.2, 1.0, broad(s.give)) * (1 - smoothstep(22.0, 40.0, s.away)), both); } return o;
}
fn blown(p: vec3f, n: vec3f, flex: f32, s: Stem, g: vec4f, both: bool) -> Blown { if (s.tree) { return blown_tree(p, n, flex, s, g, both); } return blown_low(p, n, flex, s, g, both); }

/** Two targets of the main picture while the new wind blows: the colour, and how far this point of the plant has moved since the last picture, with its depth, by which the anti-aliasing knows whose way it is. */
struct Moved { @location(0) color: vec4f, @location(1) way: vec4f }
