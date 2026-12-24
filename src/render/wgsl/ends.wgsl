// Behind the start and behind the finish the world goes on as its own mirror image (src/world/ends.ts, the numbers are the same). The mirrors are upright planes across the road at s = 0 (y = 0) and at s = 1604. Comes after frame.wgsl.
const STAGE_LENGTH: f32 = 1604;
const FINISH_AT = vec2f(-777.021627, 907.321729);
const FINISH_DIR = vec2f(-.9495666026, -.3135654114);                              // away from the stage

/** Place of which p (world) is the image, p itself beside the stage. For everything that is looked up by its place in the world: sun, openness, noise. */
fn world_fold(p: vec3f) -> vec3f { let q = vec2f(p.x, abs(p.y)); return vec3f(q - FINISH_DIR * (2 * max(dot(q - FINISH_AT, FINISH_DIR), 0)), p.z); }
/** The same for metres along the stage. */
fn stage_fold(s: f32) -> f32 { return STAGE_LENGTH - abs(STAGE_LENGTH - abs(s)); }
/** Banks that are too steep for a texture that is laid on them from above (land.wgsl). */
const STEEP = false;
/** Last place along the stage at which the picture of the light on the ground is read. */
const LIGHT_END: f32 = 1603.99;
/** Where the light of a place is found: here by metres along the stage and to the right of its centre line. A stage with a map (ends_map.wgsl) goes by the place in the world. */
fn light_place(sd: vec2f, world: vec3f) -> vec2f { return sd; }
/** The same for something near the car: off = metres from it in the world, along = direction of the road there. */
fn light_beside(off: vec2f, along: vec2f) -> vec2f { return F.carSD + vec2f(dot(off, along), dot(off, vec2f(along.y, -along.x))); }
/** Image of a place given relative to the camera. end: 0 = the thing itself, 1 = its image behind the start, 2 = behind the finish. */
fn world_image(rel: vec3f, end: u32) -> vec3f {
  if (end == 1u) { return vec3f(rel.x, -rel.y - 2 * V.cam.y, rel.z); }
  if (end == 2u) { return vec3f(rel.xy - FINISH_DIR * (2 * (dot(rel.xy, FINISH_DIR) + dot(V.cam.xy - FINISH_AT, FINISH_DIR))), rel.z); }
  return rel;
}
/** Image of a direction or normal. A reflection turns the winding of triangles round. */
fn world_image_dir(n: vec3f, end: u32) -> vec3f {
  if (end == 1u) { return vec3f(n.x, -n.y, n.z); }
  if (end == 2u) { return vec3f(n.xy - FINISH_DIR * (2 * dot(n.xy, FINISH_DIR)), n.z); }
  return n;
}
