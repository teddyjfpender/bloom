// Materials of the place. BLOCKOUT: one grey with a metre grid drawn on it, so
// that size and distance can be judged. The place's owner replaces this.
import * as T from 'three'
export function grey({ grid = .16, ...o } = {}) {
  const m = new T.MeshStandardMaterial({ vertexColors: true, roughness: .92, metalness: 0, ...o })
  m.onBeforeCompile = s => {
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vAt; varying vec3 vFace;').replace('#include <project_vertex>', '#include <project_vertex>\n vAt=(modelMatrix*vec4(transformed,1.)).xyz; vFace=normalize(mat3(modelMatrix)*objectNormal);')
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vAt; varying vec3 vFace;').replace('#include <color_fragment>', `#include <color_fragment>
      { vec3 a=abs(vFace); vec2 p=a.y>.5?vAt.xz:a.x>.5?vAt.zy:vAt.xy; vec2 w=fwidth(p)*1.2+.006,g=abs(fract(p-.5)-.5),l=1.-smoothstep(w*.4,w,g); float m=max(l.x,l.y)/(1.+20.*max(w.x,w.y)); diffuseColor.rgb*=1.-${grid.toFixed(2)}*m; }`)
  }
  m.customProgramCacheKey = () => 'grey' + grid; return m
}
