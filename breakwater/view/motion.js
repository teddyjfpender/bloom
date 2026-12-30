// The scene and history targets already have a spare half float per pixel.
// Use its sign to separate actors and scenery. Zero in history marks the
// player's hands and weapon. Reuse the same encoding in both targets.
// Each component has 127 square-root-spaced steps. Store an integer index
// as the 10 mantissa bits + 4 exponent bits of a finite normal binary16.
// Read these values with texelFetch only. Filtering would mix the indices.
export const velocity = `
  float packFlow(vec2 delta) {
    vec2 q=63.+round(63.*sign(delta)*sqrt(min(vec2(1.),abs(delta)*12.)));
    uint bits=uint(q.x+127.*q.y);
    return uintBitsToFloat((bits+(117u<<10u))<<13u);
  }
  vec2 unpackFlow(float tag) {
    float i=float((floatBitsToUint(abs(tag))>>13u)-(117u<<10u));
    vec2 q=(vec2(mod(i,127.),floor(i/127.))-63.)/63.;
    return q*abs(q)/12.;
  }
`

// Every rendered limb uses the same local vertex in the previous two
// palettes. Recycled slots, newly spawned and newly severed parts don't
// inherit the velocity of the last occupant. Shadows use only today's pose.
export function trackBody(shader, motion) {
  if (!motion) return
  Object.assign(shader.uniforms, motion)
  const vary = 'varying vec4 previousClip;\n'
  shader.vertexShader = vary + 'uniform mat4 previousView;\n' + shader.vertexShader.replace('#include <project_vertex>', `
    #include <project_vertex>
    int earlier=row+textureSize(bones,0).y/2;
    vec4 prior=texelFetch(bones,ivec2(88,earlier),0);
    vec3 then=transformed;
    if(prior.z>0. && all(equal(prior.xy,state.xy))){
      vec3 old=vec3(dot(texelFetch(bones,ivec2(k,earlier),0),own),
                    dot(texelFetch(bones,ivec2(k+1,earlier),0),own),
                    dot(texelFetch(bones,ivec2(k+2,earlier),0),own));
      if(influence>0.) old=mix(old,neighbour(own,earlier),influence);
      if(dot(old-transformed,old-transformed)<2.25) then=old;
    }
    previousClip=previousView*vec4(then,1.);
  `)
  shader.fragmentShader = vary + velocity + 'uniform vec2 renderSize, jitterPixels;\n' +
    shader.fragmentShader.replace('#include <tonemapping_fragment>', `
      vec2 here=(gl_FragCoord.xy-jitterPixels)/renderSize;
      vec2 delta=previousClip.w>.055 ? .5+.5*previousClip.xy/previousClip.w-here : vec2(0.);
      gl_FragColor.a=-packFlow(delta);
      #include <tonemapping_fragment>
    `)
}

// At rest the four existing neighbouring reads sharpen high-frequency
// detail. In motion those same four reads integrate along the shutter.
// Don't smear a moving sleeve across a wall or the sight over a target.
export const developMotion = `
  uniform float shutter;
  vec3 developPixel(vec2 uv) {
    vec4 center=texelFetch(from,ivec2(gl_FragCoord.xy),0);
    vec3 c=center.rgb;
    vec2 px=1./wide;
    if(shutter>0. && center.a!=0.) {
      vec2 offset=(uv-.5)*wide/wide.y;
      vec2 line=unpackFlow(center.a)*wide*shutter*smoothstep(.045,.16,length(offset));
      float extent=length(line);
      if(extent>1.) {
        line*=min(1.,min(16.,.012*wide.y)/extent);
        vec3 sum=c; float weight=1.;
        for(int i=-2;i<=2;i++){
          if(i==0) continue;
          vec2 p=clamp(gl_FragCoord.xy+line*(float(i)*.21),vec2(.5),wide-.5);
          vec4 tap=texelFetch(from,ivec2(p),0);
          float w=sign(tap.a)==sign(center.a)?1.:0.;
          sum+=tap.rgb*w; weight+=w;
        }
        return mix(c,sum/weight,.94*smoothstep(1.,2.8,extent));
      }
    }
    vec3 n=texture2D(from,uv+vec2(0.,px.y)).rgb,s=texture2D(from,uv-vec2(0.,px.y)).rgb,
         e=texture2D(from,uv+vec2(px.x,0.)).rgb,w=texture2D(from,uv-vec2(px.x,0.)).rgb;
    vec3 lo=min(c,min(min(n,s),min(e,w))),hi=max(c,max(max(n,s),max(e,w)));
    float edge=max(hi.g-lo.g,hi.r-lo.r)/(max(hi.g,hi.r)+.04);
    return clamp(c+(c-(n+s+e+w)*.25)*crisp*(1.-.75*smoothstep(.35,.85,edge))/(1.+hi),lo*.8,hi*1.15);
  }
`
