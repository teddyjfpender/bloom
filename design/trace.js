// Where everything that moves was one frame ago. The lens rebuilds each picture
// from the frames before it, so it has to know not only how the camera turned but
// how far every plate, arm and cloak has travelled across the glass. The suit is
// drawn as one mesh with a matrix for each joint, now and before; the horde reads
// the bones it had last time (see track in horde.js).
import * as T from 'three'
// What each of these shaders shares: the picture's own two views, without the
// small shake that every frame looks through.
export const paths = { steady: { value: new T.Matrix4() }, wasSeen: { value: new T.Matrix4() } }
export const pathVertex = 'uniform mat4 steady,wasSeen; varying vec4 vNow,vWas; varying float vFar;\nvoid trace(vec3 now,vec3 was){ vec4 v=viewMatrix*vec4(now,1.); vFar=-v.z; vNow=steady*vec4(now,1.); vWas=wasSeen*vec4(was,1.); gl_Position=projectionMatrix*v; }\n'
export const pathFragment = 'varying vec4 vNow,vWas; varying float vFar;\nvoid leave(){ if(vWas.w<.02) discard; gl_FragColor=vec4((vNow.xy/vNow.w-vWas.xy/vWas.w)*.5,vFar,1.); }\n'
const MOST = 32
export function createTrace() {
  const scene = new T.Scene(), joints = { now: { value: [] }, was: { value: [] } }, bare = new T.Color(); let suit = null, owner = null, bones = [], tracks = []
  for (const k in joints) joints[k].value = Array.from({ length: MOST }, () => new T.Matrix4())
  const cloth = new T.ShaderMaterial({ side: T.DoubleSide, uniforms: { ...paths, ...joints }, vertexShader: `attribute float bone; uniform mat4 now[${MOST}],was[${MOST}];\n${pathVertex}void main(){ int i=int(bone+.5); vec4 p=vec4(position,1.); trace((now[i]*p).xyz,(was[i]*p).xyz); }`, fragmentShader: pathFragment + 'void main(){ leave(); }' })
  // Sew every plate of the suit into one mesh that remembers its joint.
  function sew(root) {
    const parts = []; bones = []; root.traverse(o => { if (!o.isMesh || !o.userData.part || !o.geometry.index) return; let i = bones.indexOf(o.parent); if (i < 0) i = bones.push(o.parent) - 1; if (i < MOST) parts.push([o, i]) })
    const total = parts.reduce((n, [o]) => n + o.geometry.attributes.position.count, 0), long = parts.reduce((n, [o]) => n + o.geometry.index.count, 0), at = new Float32Array(total * 3), bone = new Uint8Array(total), order = new Uint32Array(long), v = new T.Vector3(); let n = 0, k = 0
    for (const [o, i] of parts) { o.updateMatrix(); const p = o.geometry.attributes.position, list = o.geometry.index.array; for (let j = 0; j < p.count; j++) { v.fromBufferAttribute(p, j).applyMatrix4(o.matrix).toArray(at, (n + j) * 3); bone[n + j] = i } for (let j = 0; j < list.length; j++) order[k++] = list[j] + n; n += p.count }
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(at, 3)); g.setAttribute('bone', new T.BufferAttribute(bone, 1)); g.setIndex(new T.BufferAttribute(order, 1)); return g
  }
  return {
    scene, get size() { return suit ? suit.geometry.index.count / 3 : 0 },
    // root: the suit to follow, or null. A new one starts from where it stands.
    follow(root) {
      if (root === owner) return; owner = root; if (suit) { suit.geometry.dispose(); scene.remove(suit); suit = null } if (!root) return
      suit = new T.Mesh(sew(root), cloth); suit.frustumCulled = false; scene.add(suit); bones.forEach((b, i) => { if (i < MOST) joints.was.value[i].copy(b.matrixWorld) })
    },
    // track: { root, before(), after() } for anything that knows its own past.
    add(track) { tracks.push(track); scene.add(track.root) },
    // Once the scene is drawn and its matrices are true.
    draw(renderer, camera, target, shown) {
      if (suit) { suit.visible = shown(owner); bones.forEach((b, i) => { if (i < MOST) joints.now.value[i].copy(b.matrixWorld) }) } for (const t of tracks) { t.root.visible = shown(t.of); t.before() }
      const was = renderer.getClearColor(bare).clone(), alpha = renderer.getClearAlpha(); renderer.setClearColor(0, 0); renderer.setRenderTarget(target); renderer.render(scene, camera); renderer.setClearColor(was, alpha)
      if (suit) joints.now.value.forEach((m, i) => joints.was.value[i].copy(m)); for (const t of tracks) t.after()
    },
    dispose() { suit?.geometry.dispose(); cloth.dispose() }
  }
}
