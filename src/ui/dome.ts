/** The dome: every page of the Mushaf as a glazed tile, drawn in one WebGL pass.
 *  Thirty wedges, one per juz, two columns each. Pages run outward from the centre and juz run right to left from the top.
 *  It is laid out in log-polar space, so the tiles interlock and grow with distance, as they do in Safavid domes. */
import { juzPages, juzOfPage } from '../lib/quran'
export const W = Math.PI / 30, H = 0.165, R0 = 0.165, D = 2.6, ROWS = 24
/** Where the camera is: the dome's centre and radius in pixels, its turn, how far it leans away, how dark it is, and how far everything but the subject fades. */
export interface Pose { x: number; y: number; r: number; rot: number; tilt: number; dim: number; only: number }

const VERT = 'attribute vec2 p;void main(){gl_Position=vec4(p,0.,1.);}'
const FRAG = `precision highp float;
uniform vec2 uRes,uC;uniform float uR,uRot,uTilt,uT,uIn,uL,uOnly,uDim,uGlow;uniform sampler2D uS;
const float W=${W},H=${H},R0=${R0},D=${D.toFixed(1)};
float hash(vec2 p){return fract(sin(dot(p,vec2(41.3,289.1)))*43758.5453);}
void main(){
  vec2 px=vec2(gl_FragCoord.x,uRes.y-gl_FragCoord.y),s=(px-uC)/uR,scr=px/uRes;
  vec3 deep=vec3(.014,.112,.084),mid=vec3(.034,.262,.196);
  vec3 ground=mix(mid,deep,smoothstep(.0,1.9,length(s-vec2(-.25,-.3))));
  float ct=cos(uTilt),st=-sin(uTilt),den=s.y*st-D*ct;vec3 col=ground;float hub=0.;
  if(den<-.08){
    float t=-(D*ct)/den;vec3 P=vec3(s*t,D-D*t);vec2 q=vec2(P.x,P.y*ct-P.z*st);
    float r=length(q),a=atan(-q.x,-q.y)+uRot,x=mod(a/W,60.),y=log(max(r,1e-4)/R0)/H,pix=t/uR/(max(r,.02)*H)*1.6;
    float best=9.;vec2 cell=vec2(0.),dl=vec2(0.);
    for(int i=0;i<2;i++){float c=floor(x-.5)+float(i),o=mod(c,2.)*.5,n=floor(y-o+.5);vec2 d=vec2(x-c-.5,(y-n-o)*2.);float m=abs(d.x)+abs(d.y);if(m<best){best=m;cell=vec2(mod(c+60.,60.),n);dl=d;}}
    float juz=floor(cell.x/2.),k=cell.y*2.+mod(cell.x,2.);
    vec4 S=(cell.y>=0.&&k<${ROWS}.)?texture2D(uS,vec2((juz+.5)/30.,(k+.5)/${ROWS}.)):vec4(0.);
    float real=step(.5,S.a),code=floor(S.r*255.+.5),due=S.g,noise=hash(cell+juz);
    float grow=real*smoothstep(0.,1.,uIn*2.2-max(y,0.)*.095-noise*.22);
    float f=pow(abs(dl.x),1.28)+pow(abs(dl.y),1.28),edge=.80*(.55+.45*grow);
    float inside=smoothstep(edge+pix,edge-pix,f);
    vec2 er=q/max(r,1e-4),et=vec2(-er.y,er.x)*-1.;
    float bev=smoothstep(.12,edge,f);
    vec2 slope=(et*sign(dl.x)*pow(abs(dl.x),.28)+er*sign(dl.y)*pow(abs(dl.y),.28))*bev;
    vec3 L=normalize(vec3(cos(uL),sin(uL),.85));
    float relief=(code<.5||real<.5)?-.55:1.15;
    vec3 n=normalize(vec3(slope*relief,1.));
    float diff=max(dot(n,L),0.),spec=pow(max(dot(n,normalize(L+vec3(0.,0.,1.))),0.),46.),rim=smoothstep(edge-.22,edge-.03,f);
    vec3 base=ground*1.0;float shine=.10;vec3 tint=vec3(1.,.96,.86);
    if(real>.5){
      if(code<.5){base=ground*1.22+.006;shine=.12;}
      else if(code<1.5){base=vec3(.62,.585,.47);shine=.16;}
      else if(code<2.5){base=mix(vec3(.30,.085,.065),vec3(.80,.215,.125),smoothstep(.12,-.05,dl.y));shine=.55;}
      else if(code<3.5){base=mix(vec3(.42,.255,.075),vec3(.93,.56,.13),smoothstep(.30,.12,dl.y));shine=.6;}
      else if(code<4.5){base=vec3(.105,.43,.315);shine=.4;}
      else if(code<5.5){base=vec3(.10,.66,.45);shine=.75;}
      else{float g=.5+.5*sin(uL*2.+noise*6.28+dl.x*1.6-dl.y*1.1);base=mix(vec3(.62,.42,.13),vec3(.98,.82,.46),g);shine=1.5;tint=vec3(1.,.90,.62);}
      base*=.90+.20*noise;
    }
    base=mix(ground*1.12,base,grow);
    vec3 lit=base*(.50+.72*diff)+tint*spec*shine*(.35+.65*grow);
    lit+=vec3(1.,.93,.74)*due*grow*rim*(.42+.30*sin(uT*1.7+juz));
    float far=real>.5?1.:exp(-max(r-.95,0.)*1.15)*step(0.,cell.y+.5)*.8;
    float detail=smoothstep(1.4,.5,pix);
    lit=mix(lit,mix(ground,lit,.30),uOnly*(1.-step(.5,S.b)));
    col=mix(ground*mix(1.,.80,far*detail),lit,inside*far*mix(.7,1.,detail));
    // The opening at the crown: a gilded sunburst of sixteen rays around a lamp.
    float o=R0*.90,u=r/o,ray=abs(fract(a/6.2831853*16.)-.5)*2.,ap=t/uR/o*1.4;
    float star=smoothstep(.09,-.09,u-(.52+.44*ray)),leaf=smoothstep(.05,-.05,u-(.30+.30*(1.-ray)));
    vec3 sun=mix(vec3(.30,.175,.04),vec3(.93,.70,.29),star);sun=mix(sun,vec3(1.,.88,.58),leaf*.8);sun=mix(sun,vec3(1.,.97,.86),exp(-u*u*7.));
    sun*=.72+.38*uGlow+.10*sin(a*3.+uL*2.);
    float near=1.-smoothstep(.16,.5,uR*o/uRes.x);sun=mix(deep*.7,sun,near);hub=smoothstep(1.+ap,1.-ap,u)*uIn;col=mix(col,sun,hub);
    col+=vec3(1.,.66,.26)*exp(-max(r-o,0.)*9.)*step(1.,u)*(.05+.24*uGlow)*uIn*near;
  }
  col=mix(col,ground*.82,uDim*(1.-hub*.6));
  col*=1.-.38*smoothstep(.35,1.05,scr.y);
  col+=(hash(px)-.5)/190.;
  gl_FragColor=vec4(col,1.);
}`

/** Finds the page under a point, using the same geometry as the shader. */
export function pageAt(px: number, py: number, p: Pose): number {
  const R = p.r, sx = (px - p.x) / R, sy = (py - p.y) / R, ct = Math.cos(p.tilt), st = -Math.sin(p.tilt), den = sy * st - D * ct
  if (den > -0.08) return 0
  const t = -(D * ct) / den, qx = sx * t, qy = sy * t * ct - (D - D * t) * st, r = Math.hypot(qx, qy), x = ((((Math.atan2(-qx, -qy) + p.rot) / W) % 60) + 60) % 60, y = Math.log(Math.max(r, 1e-4) / R0) / H
  let best = 9, c0 = 0, n0 = 0
  for (const i of [0, 1]) { const c = Math.floor(x - 0.5) + i, o = (((c % 2) + 2) % 2) * 0.5, n = Math.floor(y - o + 0.5), m = Math.abs(x - c - 0.5) + Math.abs(y - n - o) * 2; if (m < best) { best = m; c0 = (c + 60) % 60; n0 = n } }
  if (n0 < 0) return 0
  const [a, b] = juzPages(Math.floor(c0 / 2) + 1), page = a + n0 * 2 + (c0 % 2); return page <= b ? page : 0
}
/** The rotation that brings a juz to the given clock angle, measured to the left from the top. */
export const rotFor = (juz: number, at = 0) => (juz - 0.5) * 2 * W - at
/** Where a page's tile sits: distance from the centre and angle from the top. */
export function placeOf(page: number) { const j = juzOfPage(page), k = page - juzPages(j)[0], col = (j - 1) * 2 + (k % 2), n = Math.floor(k / 2) + (k % 2) * 0.5; return { r: R0 * Math.exp(n * H), a: (col + 0.5) * W } }

export interface Dome { data(d: Uint8Array): void; draw(p: Pose, u: { t: number; intro: number; light: number; glow: number }): void; size(w: number, h: number): void }
export function createDome(canvas: HTMLCanvasElement): Dome | null {
  const gl = canvas.getContext('webgl', { alpha: false, antialias: false, powerPreference: 'low-power' }); if (!gl) return null
  const sh = (type: number, src: string) => { const s = gl.createShader(type)!; gl.shaderSource(s, src); gl.compileShader(s); return s }
  const prog = gl.createProgram()!; gl.attachShader(prog, sh(gl.VERTEX_SHADER, VERT)); gl.attachShader(prog, sh(gl.FRAGMENT_SHADER, FRAG)); gl.linkProgram(prog)
  if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) return null
  gl.useProgram(prog); gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW); const at = gl.getAttribLocation(prog, 'p'); gl.enableVertexAttribArray(at); gl.vertexAttribPointer(at, 2, gl.FLOAT, false, 0, 0)
  gl.bindTexture(gl.TEXTURE_2D, gl.createTexture()); for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.NEAREST], [gl.TEXTURE_MAG_FILTER, gl.NEAREST], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v)
  const loc = Object.fromEntries(['uRes', 'uC', 'uR', 'uRot', 'uTilt', 'uT', 'uIn', 'uL', 'uOnly', 'uDim', 'uGlow'].map(n => [n, gl.getUniformLocation(prog, n)])); let scale = 1
  return {
    data: d => gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 30, ROWS, 0, gl.RGBA, gl.UNSIGNED_BYTE, d),
    // The number of pixels drawn is capped, so large screens stay smooth and cool.
    size: (cw, ch) => { scale = Math.min(devicePixelRatio || 1, 2.5, Math.sqrt(2.4e6 / (cw * ch))); canvas.width = Math.round(cw * scale); canvas.height = Math.round(ch * scale); gl.viewport(0, 0, canvas.width, canvas.height) },
    draw: (p, u) => { gl.uniform2f(loc.uRes, canvas.width, canvas.height); gl.uniform2f(loc.uC, p.x * scale, p.y * scale); gl.uniform1f(loc.uR, p.r * scale); gl.uniform1f(loc.uRot, p.rot); gl.uniform1f(loc.uTilt, p.tilt); gl.uniform1f(loc.uT, u.t); gl.uniform1f(loc.uIn, u.intro); gl.uniform1f(loc.uL, u.light); gl.uniform1f(loc.uOnly, p.only); gl.uniform1f(loc.uDim, p.dim); gl.uniform1f(loc.uGlow, u.glow); gl.drawArrays(gl.TRIANGLES, 0, 3) },
  }
}
const FLAT = ['#0B3A2B', '#9E957A', '#C8371F', '#EC8F22', '#1B6E50', '#1BA873', '#E9BE62']
/** A plain drawing of the same dome for devices where WebGL is switched off. It does not lean. */
export function createFlat(canvas: HTMLCanvasElement): Dome | null {
  const c = canvas.getContext('2d'); if (!c) return null
  let d: Uint8Array = new Uint8Array(30 * ROWS * 4), w = 1, h = 1; const k = Math.min(devicePixelRatio || 1, 2)
  return { data: x => { d = x }, size: (cw, ch) => { w = cw; h = ch; canvas.width = cw * k; canvas.height = ch * k }, draw: p => {
    c.setTransform(k, 0, 0, k, 0, 0); c.globalAlpha = 1; c.fillStyle = '#06291F'; c.fillRect(0, 0, w, h)
    for (let j = 0; j < 30; j++) for (let n = 0; n < ROWS; n++) { const i = (n * 30 + j) * 4; if (!d[i + 3]) continue
      const r = R0 * Math.exp((Math.floor(n / 2) + (n % 2) * 0.5) * H) * p.r, a = (j * 2 + (n % 2) + 0.5) * W - p.rot, x = p.x - Math.sin(a) * r, y = p.y - Math.cos(a) * r, u = W * r * 0.84, v = (H * r * 0.84) / 2
      if (x < -u || x > w + u || y < -u || y > h + u) continue
      c.save(); c.translate(x, y); c.rotate(-a); c.globalAlpha = (1 - p.dim * 0.9) * (d[i + 2] ? 1 : 1 - p.only * 0.7); c.fillStyle = FLAT[d[i]]; c.beginPath(); c.moveTo(0, -v); c.bezierCurveTo(u * 0.22, -v, u, -v * 0.22, u, 0); c.bezierCurveTo(u, v * 0.22, u * 0.22, v, 0, v); c.bezierCurveTo(-u * 0.22, v, -u, v * 0.22, -u, 0); c.bezierCurveTo(-u, -v * 0.22, -u * 0.22, -v, 0, -v); c.fill(); c.restore() } } }
}
