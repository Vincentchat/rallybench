// What lies behind the ends of the stage, and where the light of a place is found. Comes after frame.wgsl; every number comes from the last three rows of AmbientParams (ambient.wgsl), written by endRows() in ends.ts, so that all stages share the shaders.
//
//   A.how.x = 1  behind the start and behind the finish the world goes on as its own mirror image (src/world/ends.ts). The mirrors are upright planes across the road at s = 0 (y = 0) and at the end (A.end)
//   A.how.x = 0  the road ends, the world does not, and nothing has an image
//   A.how.x = 2  the road is a circuit: metres along it go on growing from round to round (A.place.w = one round), nothing has an image
//   A.how.y = 0  light is kept by metres along the stage and to the right of its centre line
//   A.how.y = 1  light is kept on a map of the world (A.place): the climb passes the same trees twice, and what is near in the world would be far apart along the road

/** Place of which p (world) is the image, p itself beside the stage. For everything that is looked up by its place in the world: sun, openness, noise. */
fn world_fold(p: vec3f) -> vec3f { if (A.how.x != 1) { return p; } let q = vec2f(p.x, abs(p.y)); return vec3f(q - A.end.zw * (2 * max(dot(q - A.end.xy, A.end.zw), 0)), p.z); }
/** The same for metres along the stage. */
fn stage_fold(s: f32) -> f32 { if (A.how.x != 1) { return s; } return A.place.w - abs(A.place.w - abs(s)); }
/** Where the light of a place is found: metres along the stage and to the right of its centre line, or metres to the east of the map's side and to the south of its middle. */
fn light_place(sd: vec2f, world: vec3f) -> vec2f { if (A.how.y == 0) { return sd; } return vec2f(clamp(world.x - A.place.x, 2, A.place.z - 2), A.place.y - world.y); }
/** The same for something near the car: off = metres from it in the world, along = direction of the road there. */
fn light_beside(off: vec2f, along: vec2f) -> vec2f { if (A.how.y == 0) { return F.carSD + vec2f(dot(off, along), dot(off, vec2f(along.y, -along.x))); } return light_place(vec2f(0), F.carPos + vec3f(off, 0)); }
/** Image of a place given relative to the camera. end: 0 = the thing itself, 1 = its image behind the start, 2 = behind the finish. */
fn world_image(rel: vec3f, end: u32) -> vec3f {
  if (end == 1u) { return vec3f(rel.x, -rel.y - 2 * V.cam.y, rel.z); }
  if (end == 2u) { return vec3f(rel.xy - A.end.zw * (2 * (dot(rel.xy, A.end.zw) + dot(V.cam.xy - A.end.xy, A.end.zw))), rel.z); }
  return rel;
}
/** Image of a direction or normal. A reflection turns the winding of triangles round. */
fn world_image_dir(n: vec3f, end: u32) -> vec3f {
  if (end == 1u) { return vec3f(n.x, -n.y, n.z); }
  if (end == 2u) { return vec3f(n.xy - A.end.zw * (2 * dot(n.xy, A.end.zw)), n.z); }
  return n;
}
