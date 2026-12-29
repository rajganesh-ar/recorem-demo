"use client";
import { useEffect, useRef, useState } from "react";
import type { Levels } from "./voice";

/*
 * Ava's face: a sphere of moving light drawn on the graphics card. It breathes when idle, its edge ripples with your
 * voice while she listens, currents swirl inside while she thinks, and it swells and glows with her own voice.
 * With "reduce motion" switched on it stays calm: only the brightness changes.
 */
export type AvaState = "off" | "connecting" | "listening" | "thinking" | "speaking";
const V = "attribute vec2 p;void main(){gl_Position=vec4(p,0.,1.);}";
const F = `precision highp float;
uniform vec2 r;uniform float t,l,lo,hi,k;uniform vec3 s;
float H(vec3 p){p=fract(p*.3183099+.1);p*=17.;return fract(p.x*p.y*p.z*(p.x+p.y+p.z));}
float N(vec3 x){vec3 i=floor(x),f=fract(x);f=f*f*(3.-2.*f);
return mix(mix(mix(H(i),H(i+vec3(1,0,0)),f.x),mix(H(i+vec3(0,1,0)),H(i+vec3(1,1,0)),f.x),f.y),mix(mix(H(i+vec3(0,0,1)),H(i+vec3(1,0,1)),f.x),mix(H(i+vec3(0,1,1)),H(i+vec3(1,1,1)),f.x),f.y),f.z);}
float B(vec3 p){return .55*N(p)+.28*N(p*2.1+3.)+.17*N(p*4.3+7.);}
void main(){
vec2 p=(gl_FragCoord.xy*2.-r)/min(r.x,r.y)*1.5;float d=length(p),a=atan(p.y,p.x);vec2 u=p/max(d,.001);
float edge=B(vec3(u*1.7,t*.55))-.5;
float fine=B(vec3(u*4.5,t*1.3+9.))-.5;
float R=.74+.022*sin(t*1.5)*(1.-k)+edge*(.07+.34*l*(s.x+s.z))+fine*(.02+.22*hi*(s.x+s.z))+.06*lo*s.z+.025*sin(a*3.+t*4.)*s.y;
float z=sqrt(max(0.,R*R-d*d))/R;vec3 n=vec3(p/R,z);
float w=t*(.22+1.1*s.y)+z*(.6+1.4*s.y);mat2 m=mat2(cos(w),-sin(w),sin(w),cos(w));n.xy=m*n.xy;
vec3 q=n*1.5+vec3(0.,0.,t*(.25+.5*s.z));
float f1=B(q+1.6*vec3(B(q+t*.12),B(q+5.2-t*.1),B(q+9.1)));float f2=B(q*1.9-f1*2.+4.);
vec3 cy=vec3(.114,.858,1.),bl=vec3(.357,.357,.969),vi=vec3(.66,.33,1.),dk=vec3(.09,.10,.36);
vec3 c=mix(dk,bl,smoothstep(.2,.55,f1));c=mix(c,vi,smoothstep(.42,.74,f2));c=mix(c,cy,smoothstep(.52,.8,f1+.18*(s.x-.3)+.1*l));
c+=vec3(.75,.9,1.)*pow(smoothstep(.55,.95,f1*f2*2.6),2.)*(.5+1.6*l+.5*s.y);
float fr=pow(1.-z,2.6);c+=mix(cy,vi,.5+.5*sin(a+t*.7))*fr*(.75+.9*l);
c+=vec3(1.)*pow(max(0.,dot(normalize(vec3(p/R,z)),normalize(vec3(-.45,.55,.75)))),26.)*.55;
float A=smoothstep(R+.012,R-.012,d);
float o=max(0.,d-R);float g=exp(-o*(5.2-2.6*l))*(.30+.75*l*(s.x+s.z)+.2*s.y);
vec3 gc=mix(bl,cy,.45+.45*sin(a*2.+t*.8));
float ring=0.;for(int i=0;i<3;i++){float ph=fract(t*.42+float(i)/3.);float rr=.82+ph*.62;ring+=exp(-pow((d-rr)*46.,2.))*(1.-ph)*(s.x*(.10+.9*l));}
float arc=0.;for(int i=0;i<2;i++){float dir=i==0?1.:-1.;float v=mod(a*dir+t*2.3+float(i)*2.1,6.2832)/6.2832;arc+=exp(-pow((d-(1.0+.14*float(i)))*52.,2.))*smoothstep(.45,1.,v)*s.y;}
float e=smoothstep(1.5,1.12,d);
vec3 oc=gc*g+mix(cy,vi,.4)*ring+mix(cy,vec3(1.),.35)*arc;float oa=clamp(g*.8+ring+arc,0.,1.);
vec3 col=mix(oc*e,c,A);float al=mix(oa*e,1.,A);gl_FragColor=vec4(col*mix(1.,1.,A),al);}`;

export function Orb({ state, levels, size, label }: { state: AvaState; levels: () => Levels; size: number; label: string }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const st = useRef(state);
  const lv = useRef(levels);
  const [plain, setPlain] = useState(false);
  st.current = state;
  lv.current = levels;
  useEffect(() => {
    const cv = ref.current;
    const gl = cv?.getContext("webgl", { premultipliedAlpha: true, alpha: true, antialias: false });
    if (!cv || !gl) return setPlain(true);
    const dpr = Math.min(2, devicePixelRatio || 1);
    cv.width = cv.height = Math.round(size * dpr);
    const sh = (type: number, src: string) => {
      const x = gl.createShader(type)!;
      gl.shaderSource(x, src);
      gl.compileShader(x);
      return x;
    };
    const pr = gl.createProgram()!;
    gl.attachShader(pr, sh(gl.VERTEX_SHADER, V));
    gl.attachShader(pr, sh(gl.FRAGMENT_SHADER, F));
    gl.linkProgram(pr);
    if (!gl.getProgramParameter(pr, gl.LINK_STATUS)) return setPlain(true);
    gl.useProgram(pr);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0);
    gl.bindAttribLocation(pr, 0, "p");
    gl.vertexAttribPointer(gl.getAttribLocation(pr, "p"), 2, gl.FLOAT, false, 0, 0);
    gl.viewport(0, 0, cv.width, cv.height);
    const U = Object.fromEntries(["r", "t", "l", "lo", "hi", "k", "s"].map((n) => [n, gl.getUniformLocation(pr, n)]));
    gl.uniform2f(U.r, cv.width, cv.height);
    const calm = matchMedia("(prefers-reduced-motion: reduce)");
    const mix = [0, 0, 0];
    let l = 0, lo = 0, hi = 0, time = 7, last = performance.now(), id = 0;
    const draw = (now: number) => {
      id = requestAnimationFrame(draw);
      const dt = Math.min(0.05, (now - last) / 1000);
      if (calm.matches && now - last < 100) return;
      last = now;
      const s = st.current;
      const want = [s === "listening" ? 1 : 0, s === "thinking" || s === "connecting" ? 1 : 0, s === "speaking" ? 1 : 0];
      for (let i = 0; i < 3; i++) mix[i] += (want[i] - mix[i]) * (1 - Math.exp(-dt * 6)); // states melt into each other
      const v = want[0] || want[2] ? lv.current() : { l: 0, low: 0, high: 0 };
      const up = (a: number, b: number) => a + (b - a) * (1 - Math.exp(-dt * (b > a ? 22 : 7))); // quick to rise, slow to fall
      l = up(l, v.l); lo = up(lo, v.low); hi = up(hi, v.high);
      const c = calm.matches;
      time += c ? 0 : dt * (1 + l * 0.9);
      gl.uniform1f(U.t, time);
      gl.uniform1f(U.l, c ? l * 0.25 : l);
      gl.uniform1f(U.lo, c ? 0 : lo);
      gl.uniform1f(U.hi, c ? 0 : hi);
      gl.uniform1f(U.k, c ? 1 : 0);
      gl.uniform3f(U.s, mix[0], mix[1], mix[2]);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    };
    id = requestAnimationFrame(draw);
    const lost = (e: Event) => { e.preventDefault(); cancelAnimationFrame(id); setPlain(true); };
    cv.addEventListener("webglcontextlost", lost);
    return () => {
      cancelAnimationFrame(id);
      cv.removeEventListener("webglcontextlost", lost);
      gl.deleteProgram(pr);
    };
  }, [size]);
  return plain ? <span className={`t-orb0 ${state}`} role="img" aria-label={label} style={{ width: size * 0.6, height: size * 0.6, margin: size * 0.2 }} /> : <canvas ref={ref} role="img" aria-label={label} data-state={state} style={{ width: size, height: size, display: "block" }} />;
}
