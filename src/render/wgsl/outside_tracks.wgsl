// What the tyres have done to the ground: a strip along the road, 12 m wide and 102.4 m long, that repeats along the stage and is written by src/render/outside_tracks.ts. For the ground shaders, which bind it as `trackTex` in their group 2.
/** p = metres to the right of the centre line, metres along the stage. x = share of the water that is pushed away (flows back within seconds), y = foam, z = scraped: rubber on tarmac, torn earth beside it, w = water that was pushed onto both borders. In a race (A.how.w) the strip reaches less far behind the car and farther to the front. On a circuit the ground knows only its place in the first round, the strip that of the car. */
fn tyre_tracks(at: vec2f) -> vec4f {
  var p = at; if (A.how.x == 2) { p.y += A.place.w * round((F.carSD.x - p.y) / A.place.w); }
  let far = p.y - F.carSD.x; let k = select(smoothstep(6.0, 4.5, far) * smoothstep(-90.0, -70.0, far), smoothstep(46.0, 38.0, far) * smoothstep(-52.0, -40.0, far), A.how.w > 0) * step(abs(p.x), 5.9); if (k <= 0) { return vec4f(0); }
  return textureSampleLevel(trackTex, softRepeat, vec2f(p.x / 12 + .5, p.y / 102.4), 0) * k;
}
