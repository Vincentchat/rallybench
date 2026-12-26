// Where the clouds of the thunderstorm lie in their picture (storm_sky.ts). Shared by the shader that makes it (storm_make.wgsl) and by those that look at it (storm.wgsl).
//   three pictures of the half ball of the sky below each other, all round 3072 wide, from the horizon to the zenith 960 high, finer near the horizon;
//   below them the bolt, 512 x 640, and a flat pattern of cloud heads and shreds that repeats itself, 1024 x 1024 with a rim
const STORM_SIZE = vec2f(3072, 3920);
const DOME = vec2f(3072, 960);
const BOLT_AT = vec2f(0, 2880); const BOLT_SIZE = vec2f(512, 640);
const TORN_AT = vec2f(600, 2888); const TORN_SIZE = 1024.0;
/** Towards the end of the clouds: from there comes the last light of the evening, 250 degrees from north. */
const CLEAR = vec2f(-.9397, -.3420);

/** Place of a direction in one of the three pictures, texels / size of the whole. */
fn dome_uv(dir: vec3f, which: f32) -> vec2f { let e = sqrt(asin(clamp(dir.z, 0.0, 1.0)) * .63661977); return vec2f(atan2(dir.x, dir.y) * .15915494 + .5, (which * DOME.y + clamp(e * DOME.y, .5, DOME.y - .5)) / STORM_SIZE.y); }
/** The direction of a texel. */
fn dome_dir(p: vec2f) -> vec3f { let a = (p.x / DOME.x - .5) * 6.2831853; let e = p.y / DOME.y; let h = e * e * 1.5707963; return vec3f(sin(a) * cos(h), cos(a) * cos(h), sin(h)); }
