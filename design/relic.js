// What a great blow shows for a moment: the bones inside whoever it is dealt to.
// One skeleton, cut into the bones Blood poses for the horde (kin.blood), drawn
// once for every body on the field. lens.js draws it apart from the scene and
// lays it into an impact frame, so it is never seen in ordinary play.
import * as T from 'three'
const v = (x, y, z) => new T.Vector3(x, y, z)
// Everything is in the bone's own space: up is +y, ahead is +z, limbs hang down.
// tint: 0 bone, 1 a hollow that shows what is behind it.
function carve() {
  const at = [], normal = [], tag = [], index = []
  const put = (g, bone, m, tint = 0) => { g.applyMatrix4(m); const n = at.length / 3, p = g.attributes.position, q = g.attributes.normal; for (let i = 0; i < p.count; i++) { at.push(p.getX(i), p.getY(i), p.getZ(i)); normal.push(q.getX(i), q.getY(i), q.getZ(i)); tag.push(bone, tint) } if (g.index) for (const i of g.index.array) index.push(n + i); else for (let i = 0; i < p.count; i++) index.push(n + i) }
  const still = new T.Quaternion(), turn = (x = 0, y = 0, z = 0) => new T.Quaternion().setFromEuler(new T.Euler(x, y, z))
  const ball = (bone, x, y, z, a, b = a, c = a, tint = 0, q = still) => put(new T.SphereGeometry(1, 14, 10), bone, new T.Matrix4().compose(v(x, y, z), q, v(a, b, c)), tint)
  // A long bone: thin in the shaft, wide where it meets the next.
  const rod = (bone, a, b, r, end = r * 1.8) => { const from = v(...a), to = v(...b), d = to.clone().sub(from), long = d.length(), g = new T.LatheGeometry([[0, 0], [end, .02], [end, .07], [r * 1.15, .18], [r, .5], [r * 1.15, .82], [end, .93], [end, .98], [0, 1]].map(([x, y]) => new T.Vector2(x, y * long)), 8); put(g, bone, new T.Matrix4().compose(from, new T.Quaternion().setFromUnitVectors(v(0, 1, 0), d.normalize()), v(1, 1, 1))) }
  const wire = (bone, points, r, n = 14) => { const g = new T.TubeGeometry(new T.CatmullRomCurve3(points.map(p => v(...p))), n, r, 6); put(g, bone, new T.Matrix4()) }
  // The skull: a round vault, deep sockets, cheekbones, and a jaw hanging open.
  const S = 1.2, k = (x, y, z) => [x * S, .02 + y * S, .02 + z * S], bit = (x, y, z, a, b, c, tint = 0, q) => ball(2, ...k(x, y, z), a * S, b * S, c * S, tint, q)
  bit(0, .118, -.012, .078, .082, .098); bit(0, .085, .052, .056, .062, .044); bit(0, .118, .070, .052, .014, .022)
  for (const s of [-1, 1]) { bit(s * .029, .088, .083, .0205, .019, .020, 1); wire(2, [k(s * .020, .058, .088), k(s * .056, .064, .066), k(s * .072, .076, .018)], .0085 * S, 8); wire(2, [k(s * .066, .060, .006), k(s * .058, -.018, .026), k(s * .030, -.044, .078), k(0, -.048, .092)], .0095 * S, 12); bit(s * .067, .070, -.004, .011, .024, .024) }
  bit(0, .060, .098, .0095, .016, .012, 1); bit(0, .036, .078, .034, .013, .022)
  for (let i = 0; i < 8; i++) { const a = (i - 3.5) * .30, x = Math.sin(a) * .033, z = .064 + Math.cos(a) * .033; bit(x, .020, z, .0042, .0100, .0040); bit(x * .92, -.032, z - .004, .0040, .0090, .0038) }
  // The spine, from between the hips to under the skull.
  const knuckle = (bone, x, y, z, r) => { ball(bone, x, y, z, r, r * .62, r * .9); rod(bone, [x, y, z], [x, y - r * .5, z - r * 2.3], r * .22) }
  for (let i = 0; i < 3; i++) knuckle(0, 0, .015 + i * .038, -.022, .027)
  for (let i = 0; i < 10; i++) { const t = i / 9; knuckle(1, 0, .01 + t * .40, -.030 - Math.sin(t * 3.1) * .034, .026 - t * .006) }
  for (let i = 0; i < 4; i++) knuckle(1, 0, .425 + i * .026, -.022 + i * .018, .0165)
  // Ribs run round from the spine and down to the breastbone; the last two float.
  for (let i = 0; i < 9; i++) for (const s of [-1, 1]) {
    const t = i / 8, y = .385 - t * .265, w = .082 + Math.sin(.5 + t * 2.0) * .056, deep = .082 + Math.sin(.4 + t * 1.8) * .034, fall = .040 + t * .030, tips = i > 6
    wire(1, [[s * .014, y, -.052], [s * w * .72, y + .004, -.058], [s * w, y - fall * .35, .004], ...(tips ? [[s * w * .86, y - fall * .8, deep * .50]] : [[s * w * .74, y - fall * .8, deep * .78], [s * .016, y - fall * .75 + t * .040, deep]])], .0078, 16)
  }
  ball(1, 0, .305, .098, .017, .080, .008); ball(1, 0, .385, .088, .026, .024, .010)
  for (const s of [-1, 1]) { wire(1, [[s * .018, .398, .086], [s * .100, .412, .070], [s * .200, .402, .034]], .0095, 10); ball(1, s * .118, .315, -.066, .046, .078, .007, 0, turn(0, s * .30, s * .16)); rod(1, [s * .085, .372, -.066], [s * .205, .398, .006], .008, .013) }
  // Hips: two wings and the ring they close.
  for (const s of [-1, 1]) { ball(0, s * .070, .032, -.012, .052, .060, .016, 0, turn(.35, s * .75, s * -.35)); wire(0, [[s * .030, .010, -.040], [s * .098, -.012, -.006], [s * .064, -.062, .030], [s * .010, -.040, .052]], .0135, 12); wire(0, [[s * .092, -.030, -.004], [s * .060, -.092, -.012], [s * .034, -.066, .032]], .0095, 10) }
  ball(0, 0, -.004, -.038, .030, .046, .016)
  for (const [upper, lower, foot, s] of [[3, 4, 12, 1], [5, 6, 13, -1]]) {
    ball(upper, 0, 0, 0, .029); rod(upper, [0, -.004, 0], [0, -.292, 0], .0135, .025)
    rod(lower, [s * .012, -.006, 0], [s * .020, -.262, .004], .0085, .0155); rod(lower, [-s * .012, .010, -.006], [-s * .014, -.262, 0], .0080, .0165)
    for (let i = 0; i < 5; i++) ball(lower, (i % 3 - 1) * .014, -.274 - (i > 2 ? .012 : 0), .002, .0095)
    // Fingers spread and hooked, longer than any hand has a right to.
    for (let i = 0; i < 5; i++) { const thumb = i === 4, x = thumb ? s * -.030 : (i - 1.5) * .0165, long = [.036, .040, .037, .031, .030][i], out = thumb ? s * -.55 : (i - 1.5) * .17; let p = [x * .7, -.284, .003], bend = .10; for (let j = 0; j < 4 - +thumb; j++) { const l = long * (j ? .92 - j * .14 : 1.35), q = [p[0] + Math.sin(out) * l, p[1] - Math.cos(bend) * l, p[2] + Math.sin(bend) * l]; rod(lower, p, q, .0044, .0072); p = q; bend += .36 } }
  }
  for (const [upper, lower, foot, s] of [[7, 8, 12, 1], [9, 10, 13, -1]]) {
    ball(upper, -s * .012, .006, 0, .031); rod(upper, [s * .008, -.010, 0], [0, -.402, 0], .0165, .034); ball(lower, 0, .004, .034, .021, .023, .012)
    rod(lower, [0, -.012, .004], [0, -.392, 0], .0145, .029); rod(lower, [s * .026, -.030, -.010], [s * .022, -.390, -.006], .0068, .0125)
    ball(foot, 0, -.036, -.030, .021, .022, .034); ball(foot, 0, -.030, .022, .026, .016, .030); for (let i = 0; i < 5; i++) { const x = (i - 2) * .0125; rod(foot, [x * .8, -.034, .036], [x * 1.25, -.054, .098], .0052, .0078); rod(foot, [x * 1.25, -.055, .100], [x * 1.4, -.060, .132 - Math.abs(i - 1.5) * .005], .0044, .0066) }
  }
  return { at: new Float32Array(at), normal: new Float32Array(normal), tag: new Float32Array(tag), index }
}
export function createRelic(bones, rows) {
  const { at, normal, tag, index } = carve(), g = new T.InstancedBufferGeometry(), lots = new T.InstancedBufferAttribute(new Float32Array(rows), 1).setUsage(T.DynamicDrawUsage); g.setAttribute('position', new T.BufferAttribute(at, 3)); g.setAttribute('normal', new T.BufferAttribute(normal, 3)); g.setAttribute('tag', new T.BufferAttribute(tag, 2)); g.setAttribute('lot', lots); g.setIndex(index); g.instanceCount = 0
  const material = new T.ShaderMaterial({ side: T.DoubleSide, uniforms: { bones: { value: bones }, blow: { value: new T.Vector3() } },
    vertexShader: `attribute vec2 tag; attribute float lot; uniform highp sampler2D bones; varying vec3 n,w; varying float cut,hollow,deep; vec4 texel(int x){ return texelFetch(bones,ivec2(x,int(lot+.5)),0); }
      void main(){ int j=int(tag.x+.5)*4; vec4 x=texel(j),y=texel(j+1),z=texel(j+2),plane=texel(j+3),own=vec4(position,1.); w=vec3(dot(x,own),dot(y,own),dot(z,own)); n=normalize(vec3(dot(x.xyz,normal),dot(y.xyz,normal),dot(z.xyz,normal))); bool parted=dot(plane.xyz,plane.xyz)>0.; cut=parted?dot(plane,own):1.; hollow=tag.y;
        if(!parted&&plane.w<-.5) w=vec3(0.,-60.,0.); vec4 v=viewMatrix*vec4(w,1.); deep=-v.z; gl_Position=projectionMatrix*v; if(hollow>.5) gl_Position.z-=.0006*gl_Position.w; }`,
    // How bright, whether hollow, how near, and that there is bone here at all.
    fragmentShader: `uniform vec3 blow; varying vec3 n,w; varying float cut,hollow,deep; void main(){ if(cut<0.) discard; vec3 to=normalize(cameraPosition-w),m=normalize(n)*(gl_FrontFacing?1.:-1.); float lit=max(0.,dot(m,normalize(blow+vec3(0.,.9,0.)-w))),rim=pow(1.-abs(dot(m,to)),2.); gl_FragColor=vec4(.10+.62*lit*lit+.55*rim*(.35+.65*max(0.,m.y)),hollow,1./deep,1.); }` })
  const mesh = new T.Mesh(g, material), scene = new T.Scene(); mesh.frustumCulled = false; scene.add(mesh)
  return { scene, triangles: index.length / 3,
    // spans: [first row, how many] for each build.
    pose(spans, blow) { let n = 0; for (const [first, many] of spans) for (let i = 0; i < many && n < rows; i++) lots.array[n++] = first + i; lots.needsUpdate = true; g.instanceCount = n; if (blow) material.uniforms.blow.value.fromArray(blow) },
    dispose() { g.dispose(); material.dispose() } }
}
