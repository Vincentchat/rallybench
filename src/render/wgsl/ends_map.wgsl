// For a stage without mirrors (src/world/stages.ts, `map`): the road ends, the world does not, and nothing has an image. Takes the place of ends.wgsl; src/render/shared.ts writes the numbers of the map in front of it:
//   MAP_AT     west side and middle (north) of the map in the world, metres
//   LIGHT_END  width of the map, a little less
// Light is looked up by its place on that map and not by metres along the road: the climb passes the same trees twice, and what is near in the world would be far apart along the road.
/** Banks that are too steep for a texture that is laid on them from above (land.wgsl): the mountain was cut open for the road. */
const STEEP = true;
fn world_fold(p: vec3f) -> vec3f { return p; }
fn stage_fold(s: f32) -> f32 { return s; }
fn world_image(rel: vec3f, end: u32) -> vec3f { return rel; }
fn world_image_dir(n: vec3f, end: u32) -> vec3f { return n; }
/** Where the light of a place is found: metres to the east of the map's side, metres to the south of its middle. The place on the stage does not matter. */
fn light_place(sd: vec2f, world: vec3f) -> vec2f { return vec2f(clamp(world.x - MAP_AT.x, 2, LIGHT_END - 2), MAP_AT.y - world.y); }
/** The same for something near the car: off = metres from it in the world. */
fn light_beside(off: vec2f, along: vec2f) -> vec2f { return light_place(vec2f(0), F.carPos + vec3f(off, 0)); }
