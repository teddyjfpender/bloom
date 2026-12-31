// The seals have the same centres and radii as their triggers. A tether
// runs from each intact shield to the sleeping bearer. The floor remains
// visible through these effects and pillars can occlude all of them.
import * as T from 'three'

const disc = `
  varying vec2 p;
  void main() {
    p = position.xy;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.);
  }`
const inscription = `
  uniform float clock, opened, fade;
  varying vec2 p;
  float stroke(float d,float width){
    return 1.-smoothstep(width,width+max(.004,min(.03,fwidth(d))),abs(d));
  }
  void main(){
    vec2 uv=p*1.15;
    float r=length(uv), a=atan(uv.x,uv.y+.00001);
    float fin=abs(fract(8.*a/6.2831853+.5)-.5);
    float arc=step(fract(.5+a/6.2831853),opened);
    float orbit=abs(fract(a/6.2831853*24.+clock*.28)-.5);
    float k=0.;
    // The broad band fills from the far side when standing in the seal.
    k+=stroke(r-.965,.009)*.65+stroke(r-.87,.035)*(.16+1.8*arc);
    k+=stroke(r-.78,.017)*step(.18,orbit);
    k+=stroke(abs(r-.73)+fin*.55-.19,.006)*.68;
    k+=stroke(r-.48,.005)+stroke(r-.45,.006);
    k+=stroke(abs(uv.x)+abs(uv.y)*.62-.23,.012);
    k+=stroke(abs(uv.x)+abs(uv.y)*.62-.13,.025)*.5;
    k+=exp(-abs(r-.94)*12.)*.35+.24*exp(-r*2.);
    vec3 light=mix(vec3(.13,1.45,1.23),vec3(.67,2.3,1.72),.45+.32*sin(clock*3.));
    gl_FragColor=vec4(light*k,fade);
  }`
const veil = `
  uniform float clock, fade;
  varying vec2 v;
  void main(){
    float q=v.x*6.2831853;
    float stream=sin(11.*q+.53*sin(5.*q-2.*clock)+v.y*8.+clock);
    float thread=pow(.5+.5*sin(q*23.+clock+2.5*v.y),25.);
    float dust=pow(.5+.5*cos(q*62.-v.y*6.),19.)*pow(.5+.5*sin(q*23.-v.y*9.+clock*3.),15.);
    float height=pow(1.-v.y,4.);
    float k=height*(.15+.1*stream)+thread*.32*height+dust*(1.-v.y);
    gl_FragColor=vec4(vec3(.12,1.38,1.09)*k,fade);
  }`
const light = {
  transparent: true, depthWrite: false, blending: T.AdditiveBlending,
  side: T.DoubleSide, forceSinglePass: true
}
function shrine() {
  const uniforms = { clock: { value: 0 }, opened: { value: 0 }, fade: { value: 0 } }
  const holder = new T.Group()
  const floor = new T.Mesh(new T.PlaneGeometry(2.3, 2.3), new T.ShaderMaterial({
    ...light, uniforms, vertexShader: disc, fragmentShader: inscription
  }))
  floor.position.y = .048; floor.rotation.x = -Math.PI / 2
  const fire = new T.Mesh(new T.CylinderGeometry(.86, .95, 1.8, 56, 1, true).translate(0, .9, 0), new T.ShaderMaterial({
    ...light, uniforms, vertexShader: 'varying vec2 v; void main(){ v=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }', fragmentShader: veil
  }))
  holder.add(floor, fire)
  return { holder, step(o, t) {
    holder.visible = !!o && o.progress < 1
    if (!holder.visible) return
    holder.position.set(o.x, 0, o.z); holder.scale.set(o.r, 1, o.r)
    uniforms.clock.value = t; uniforms.opened.value = o.progress; uniforms.fade.value = 1
  } }
}

function bond() {
  const uniforms = { clock: { value: 0 }, end: { value: new T.Vector3() }, start: { value: new T.Vector3() } }
  const mesh = new T.Mesh(new T.PlaneGeometry(2, 2, 36, 1), new T.ShaderMaterial({
    ...light, uniforms,
    vertexShader: `
      uniform vec3 start,end;
      uniform float clock;
      varying vec2 v;
      void main(){
        v=vec2(uv.x,position.y);
        vec3 p=mix(start,end,uv.x);
        float k=sin(uv.x*3.14159);
        p.y-=k*(.53+.10*sin(clock*3.+uv.x*6.));
        vec3 side=cross(end-start,cameraPosition-p);
        p+=side*(position.y*.22/max(.01,length(side)));
        gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);
      }`,
    fragmentShader: `
      uniform float clock;
      varying vec2 v;
      void main(){
        float p=abs(v.y), ray=exp(-p*5.);
        float n=fract(v.x*6.-clock);
        float chain=1.-smoothstep(.055,.15,abs(v.y*v.y+(n-.5)*(n-.5)-.09));
        gl_FragColor=vec4(vec3(1.45,.62,.19)*(.85*ray+.8*chain+1.6*ray*pow(n,6.)),1.);
      }`
  }))
  mesh.frustumCulled = false
  return { mesh, step(source, defender, t) {
    mesh.visible = !!source && !!defender
    if (!mesh.visible) return
    uniforms.clock.value = t
    uniforms.start.value.set(defender.x, defender.progress === undefined ? 1.15 : .18, defender.z)
    uniforms.end.value.set(source.x, 1.85, source.z)
  } }
}

// A flame over the stone and a thin line on the floor show the reach of
// the tomb or the bell. Both use the same radius as the simulation.
function beacon() {
  const uniforms = { clock: { value: 0 }, hue: { value: new T.Color() } }
  const glow = new T.Mesh(new T.PlaneGeometry(3, 3.6), new T.ShaderMaterial({
    ...light, uniforms,
    vertexShader: `
      varying vec2 p;
      void main(){
        p=uv;
        vec4 mid=modelViewMatrix*vec4(0.,0.,0.,1.);
        mid.xy+=position.xy;
        gl_Position=projectionMatrix*mid;
      }`,
    fragmentShader: `
      uniform float clock;
      uniform vec3 hue;
      varying vec2 p;
      void main(){
        float h=p.y, x=(p.x-.5)*2.;
        float sway=sin(h*13.-clock*2.3)+.55*sin(h*19.-clock*4.3);
        float shape=abs(x-.08*sway*h);
        float fire=exp(-shape*(12.+h*h*35.))*smoothstep(.08,.3,h)*(1.-smoothstep(.37,.78,h));
        float mist=exp(-length(vec2(x,h-.35))*5.)*smoothstep(0.,.16,h);
        float seed=floor((x+1.)*18.);
        float a=fract(sin(12.7*seed)*1784.+.25*clock);
        float dots=(1.-smoothstep(.0,.15,abs(fract(x*18.)-.5)))*
          (1.-smoothstep(.0,.016,abs(h-a)))*sin(3.14*a)*exp(-abs(x)*4.);
        gl_FragColor=vec4(hue*(3.*fire+.85*mist+2.1*dots),1.);
      }`
  }))
  const rim = new T.Mesh(new T.PlaneGeometry(2.3, 2.3), new T.ShaderMaterial({
    ...light, uniforms, vertexShader: disc, fragmentShader: `
      uniform vec3 hue;
      varying vec2 p;
      void main(){
        float r=length(p)*1.15;
        float arc=fract(atan(p.y,p.x+.0001)*7.63944);
        float line=1.-smoothstep(0.,.008+min(.018,fwidth(r)),abs(r-.99));
        float k=.32*line+.65*step(.85,arc)*(1.-smoothstep(.01,.034,abs(.954-r)));
        gl_FragColor=vec4(hue*k,1.);
      }`
  }))
  rim.rotation.x = -Math.PI / 2
  return { glow, rim, step(o, t) {
    glow.visible = rim.visible = !!o
    if (!o) return
    glow.position.set(o.x, 2.08, o.z)
    rim.position.set(o.x, .055, o.z)
    rim.scale.setScalar(o.r)
    uniforms.clock.value = t
    if (o.kind === 'bell') uniforms.hue.value.setRGB(1.6,.83,.28)
    else uniforms.hue.value.setRGB(.12,1.45,.78)
  } }
}

export function createSeals() {
  const root = new T.Group(), seals = [shrine(), shrine()], chains = [bond(), bond()], site = beacon()
  root.name = 'Seals'
  root.add(...seals.map(o => o.holder), ...chains.map(o => o.mesh), site.rim, site.glow)
  return { root, update(state, calm) {
    root.visible = !!state?.journey && state.tale.phase === 'fight'
    if (!root.visible) return
    const t = calm ? 0 : state.clock
    site.step(state.journey.landmark, t)
    const bearer = state.foes.find(f => !f.out && f.bound)
    const warders = state.journey.seals.length
      ? state.journey.seals.filter(o => o.progress < 1)
      : bearer ? state.foes.filter(f => !f.out && f.mark && !f.bare) : []
    seals.forEach((shrine, i) => shrine.step(state.journey.seals[i], t))
    chains.forEach((link, i) => link.step(bearer, warders[i], t))
  } }
}
