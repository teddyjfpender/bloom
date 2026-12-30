// Sky, rain and wind. BLOCKOUT: a dome with a band of light under the cloud.
import * as T from 'three'
export function createWeather({ scene, lens }) {
  const u = { fog: lens.air.fog, glare: lens.air.glare, dir: lens.air.dir }, dome = new T.Mesh(new T.SphereGeometry(300, 32, 16), new T.ShaderMaterial({ side: T.BackSide, depthWrite: false, fog: false, uniforms: u,
    vertexShader: 'varying vec3 v; void main(){ v=normalize(position); vec4 p=projectionMatrix*mat4(mat3(viewMatrix))*vec4(position,1.); gl_Position=p.xyww; }',
    fragmentShader: 'varying vec3 v; uniform vec3 fog,glare,dir; void main(){ vec3 d=normalize(v); float s=max(dot(d,dir),0.),low=exp(-abs(d.y-.05)*9.); gl_FragColor=vec4(fog*(1.1-.55*smoothstep(0.,.6,d.y))+glare*(low*(.5+2.6*pow(s,3.))),1.); }' })); dome.frustumCulled = false; dome.renderOrder = -1; scene.add(dome)
  return { step() {}, hear() {} }
}
