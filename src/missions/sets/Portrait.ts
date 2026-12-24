import * as T from 'three';

/** Only the sitter and the lights are on this layer while their picture is taken. */
const SITTING = 30, W = 1024, H = 768, ASPECT = W / H;
const NOISE = /* glsl */`
float hash(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
float noise(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(hash(i),hash(i+vec2(1.,0.)),f.x),mix(hash(i+vec2(0.,1.)),hash(i+vec2(1.,1.)),f.x),f.y);}
`;
const vertexShader = /* glsl */`
attribute vec4 seed; attribute vec3 step3;
uniform float from; uniform float upto; uniform float scene; uniform float gain; uniform vec4 rect; uniform sampler2D photo;
varying vec2 at; varying vec3 tone; varying float salt; varying float flick;
${NOISE}
// An evening on the pier: a burning sky, a wide sea and the boards underfoot.
vec3 view(vec2 p){
  float sky=smoothstep(.4,.98,p.y),swirl=noise(vec2(p.x*3.+sin(p.y*9.)*.5,p.y*7.));
  vec3 c=mix(vec3(1.,.47,.13),vec3(.93,.2,.2),smoothstep(.0,.42,sky+.16*(swirl-.5)));c=mix(c,vec3(.12,.2,.52),smoothstep(.3,.95,sky+.28*(swirl-.5)));
  c=mix(c,vec3(1.,.72,.34),.75*smoothstep(.62,.86,noise(vec2(p.x*2.6+4.,p.y*11.)))*smoothstep(.1,.4,sky));
  float sun=length((p-vec2(.5,.52))*vec2(${ASPECT.toFixed(3)},1.));c=mix(c,vec3(1.,.86,.42),1.-smoothstep(.1,.36,sun));c=mix(c,vec3(1.,.97,.75),1.-smoothstep(.085,.1,sun));
  vec3 sea=mix(vec3(.015,.16,.24),vec3(.05,.36,.42),noise(vec2(p.x*5.,p.y*46.)));sea=mix(sea,vec3(1.,.55,.2),smoothstep(.5,.75,noise(vec2(p.x*8.,p.y*70.)))*(1.-smoothstep(.04,.34,abs(p.x-.5))));
  c=mix(sea,c,step(.44,p.y));
  float plank=(p.x-.5)/(.62-p.y)*7.,gap=abs(fract(plank)-.5);vec3 wood=mix(vec3(.22,.09,.04),vec3(.55,.28,.12),noise(vec2(floor(plank)*3.7,p.y*5.)));wood=mix(wood,vec3(.07,.025,.03),smoothstep(.42,.48,gap));
  return mix(wood,c,step(.2,p.y));
}
void main(){
  vec2 s=seed.xy;float size=step3.y,on=step(from,step3.x)*step(step3.x,upto-1e-6),ang,tuck=1.;vec4 c;
  if(scene>.5){c=vec4(view(s),1.);float sky=step(.44,s.y);ang=s.y<.2?atan(.62-s.y,(.5-s.x)*1.3)+.15*(seed.z-.5):mix(.12*(seed.z-.5),(noise(s*vec2(4.,5.))-.5)*3.4,sky);size*=1.5;}
  else{
    c=texture2D(photo,s);on*=step(.55,c.a);vec3 l=vec3(.3,.6,.1);float e=max(.004,size*.45);
    vec4 r=texture2D(photo,s+vec2(e,0.)),q=texture2D(photo,s-vec2(e,0.)),u=texture2D(photo,s+vec2(0.,e)),d=texture2D(photo,s-vec2(0.,e));
    vec2 g=vec2(sqrt(dot(r.rgb,l))+r.a-sqrt(dot(q.rgb,l))-q.a,sqrt(dot(u.rgb,l))+u.a-sqrt(dot(d.rgb,l))-d.a);float edge=length(g);
    ang=mix((noise(s*5.)-.5)*3.+.9,atan(g.x,-g.y),step(.05,edge));
    // Strokes that would poke out over the edge are cut short.
    vec2 tipward=vec2(cos(ang),sin(ang))*size*mix(1.9,1.2,step(1.5,step3.z));tuck=mix(.38,1.,step(.5,min(texture2D(photo,s+tipward).a,texture2D(photo,s-tipward).a)));
    // The smallest brush only comes out where there is something to say.
    if(step3.z>2.5)on*=step(.045,edge);
    c.rgb=pow(c.rgb*gain,vec3(.94));float grey=dot(c.rgb,l);c.rgb=max(vec3(0.),mix(vec3(grey),c.rgb,1.28));c.rgb*=mix(vec3(.72,.74,1.16),vec3(1.12,1.03,.86),smoothstep(.04,.6,grey));size*=rect.w;
  }
  float length2=scene>.5?1.:mix(.75,.5,step(1.5,step3.z));float jit=hash(seed.zw*7.1);tone=c.rgb*mix(.92+.16*jit,.84+.32*jit,scene)*mix(vec3(1.05,.97,.93),vec3(.95,1.,1.07),hash(seed.wz*3.3));tone=min(tone,vec3(1.));
  float cs=cos(ang),sn=sin(ang);vec2 k=vec2(position.x*size*(2.1+1.6*seed.w)*length2*tuck,position.y*size*.62);vec2 o=vec2(k.x*cs-k.y*sn,k.x*sn+k.y*cs);
  vec2 mid=scene>.5?s*2.-1.:rect.xy+(s*2.-1.)*vec2(rect.z,rect.w);
  at=position.xy;salt=seed.z*61.+seed.w*17.;flick=seed.w;gl_Position=vec4(mid+o*vec2(${(1 / ASPECT).toFixed(4)},1.)*2.*on,0.,1.);
}`;
const fragmentShader = /* glsl */`
uniform float relief; varying vec2 at; varying vec3 tone; varying float salt; varying float flick;
${NOISE}
void main(){
  float bristle=noise(vec2(at.y*7.+salt,at.x*1.1+salt*.3)),fine=noise(vec2(at.y*19.+salt*2.,at.x*2.2)),ragged=noise(vec2(at.x*3.+salt,at.y*2.));
  float side=1.-smoothstep(.72,.96,abs(at.y)+.22*ragged),end=.72+.28*noise(vec2(at.y*9.+salt*3.,flick*9.)),tip=1.-smoothstep(end-.1,end,abs(at.x)),streak=.62*bristle+.38*fine;
  float cover=side*tip*mix(1.,smoothstep(.2,.42,streak),smoothstep(.1,.8,at.x));if(cover<.03)discard;
  float ridge=smoothstep(.45,.74,abs(at.y))*.3;
  gl_FragColor=relief>.5?vec4(vec3(clamp(.2+.6*streak+ridge,0.,1.)),cover):vec4(tone*(.8+.4*streak),cover);
}`;

/** All the strokes for one layer: broad ones first, then finer and finer. `levels` is [how many, how big]. */
function strokes(levels: ReadonlyArray<readonly [count: number, size: number]>): T.InstancedBufferGeometry {
  const g = new T.InstancedBufferGeometry(), all = levels.reduce((n, [c]) => n + c, 0), seed = new Float32Array(all * 4), step3 = new Float32Array(all * 3); g.setIndex([0, 1, 2, 2, 1, 3]); g.setAttribute('position', new T.BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, -1, 1, 0, 1, 1, 0]), 3));
  let i = 0; levels.forEach(([count, size], level) => { for (let n = 0; n < count; n++, i++) { for (let j = 0; j < 4; j++) seed[i * 4 + j] = Math.random(); step3.set([i / all, size * (.75 + .5 * Math.random()), level], i * 3); } });
  g.setAttribute('seed', new T.InstancedBufferAttribute(seed, 4)); g.setAttribute('step3', new T.InstancedBufferAttribute(step3, 3)); g.instanceCount = all; return g;
}
export interface Sitting {
  /** Who is sitting: everything under this is in the picture. */
  sitter: T.Object3D;
  /** The middle of the picture in the world, how much of the world it takes in, and where the painter stands: round from north and up, in radians. */
  at: T.Vector3; reach: number; turn: number; up: number;
  /** Where it goes on the canvas: middle and height, from −1 to 1. */
  place: readonly [x: number, y: number, high: number];
  /** Brighter paint for a sitting after dark. */
  gain: number;
  /** Called just before and just after the picture is taken. */
  pose?: () => void; relax?: () => void;
}
interface Layer { ask?: () => Sitting; sitting?: Sitting; words?: T.Texture; photo?: T.WebGLRenderTarget; done: number; seconds: number }

/** A canvas that gets painted, stroke by stroke, from real pictures of whoever sat for it. */
export class Portrait {
  /** Colour, and how thick the paint is. */
  private readonly canvas = target(); private readonly thick = target();
  /** Put this anywhere in the scene. It draws nothing itself: it does the painting just before the picture is needed. */
  readonly hook: T.Mesh;
  private readonly layers: Layer[] = []; private primed = false; private busy = false; private gone = false;
  private readonly stage = new T.Scene(); private readonly eye = new T.OrthographicCamera(); private readonly brush: T.Mesh<T.InstancedBufferGeometry, T.ShaderMaterial>; private readonly wash = strokes([[900, .085], [2600, .042], [2600, .022]]); private readonly figure = strokes([[900, .05], [5000, .023], [17000, .0115], [24000, .0062]]);
  private readonly uniforms = { from: { value: 0 }, upto: { value: 0 }, scene: { value: 1 }, gain: { value: 1 }, rect: { value: new T.Vector4() }, photo: { value: null as T.Texture | null }, relief: { value: 0 } };
  constructor() {
    this.brush = new T.Mesh(this.wash, new T.ShaderMaterial({ vertexShader, fragmentShader, uniforms: this.uniforms, transparent: true, depthTest: false, depthWrite: false })); this.brush.frustumCulled = false; this.stage.add(this.brush);
    this.hook = new T.Mesh(new T.BufferGeometry().setAttribute('position', new T.BufferAttribute(new Float32Array(9), 3)), new T.MeshBasicMaterial({ colorWrite: false, depthWrite: false })); this.hook.frustumCulled = false; this.hook.name = 'painting hand';
    this.hook.onBeforeRender = (renderer, scene) => { if (!this.busy && !this.gone) { this.busy = true; try { this.work(renderer, scene); } finally { this.busy = false; } } };
  }
  get map(): T.Texture { return this.canvas.texture; }
  get relief(): T.Texture { return this.thick.texture; }
  /** Nothing left to paint. */
  get dry(): boolean { return this.primed && this.layers.every(l => l.done >= 1); }
  get count(): number { return this.layers.length; }
  /** The view behind everybody. */
  sky(seconds = 1.6): void { this.layers.push({ done: 0, seconds }); }
  /** `ask` is only called when the picture is taken, so it can say where the sitter is by then. */
  sit(ask: () => Sitting, seconds = 2.8): void { this.layers.push({ ask, done: 0, seconds }); }
  sign(words: T.Texture): void { this.layers.push({ words, done: 0, seconds: .4 }); }
  /** A material that shows the paint, ridges and all. */
  material(): T.MeshStandardMaterial { return new T.MeshStandardMaterial({ map: this.map, bumpMap: this.relief, bumpScale: 2.2, roughness: .46 }); }
  private last = 0;
  private work(renderer: T.WebGLRenderer, scene: T.Scene): void {
    const now = performance.now() / 1000, dt = Math.min(.1, now - this.last), waiting = this.layers.find(l => l.ask && !l.photo && l.done < 1), layer = this.layers.find(l => l.done < 1); this.last = now; if (this.primed && !layer) return;
    const was = renderer.getRenderTarget(), face = renderer.getActiveCubeFace(), level = renderer.getActiveMipmapLevel(), clear = renderer.getClearColor(new T.Color()), alpha = renderer.getClearAlpha(), auto = renderer.autoClear, shadows = renderer.shadowMap.autoUpdate, xr = renderer.xr.enabled; renderer.xr.enabled = false; renderer.shadowMap.autoUpdate = false;
    try {
      if (!this.primed) { this.primed = true; renderer.setClearColor(0xefe6d2, 1); renderer.setRenderTarget(this.canvas); renderer.clear(); renderer.setClearColor(0x595959, 1); renderer.setRenderTarget(this.thick); renderer.clear(); }
      if (waiting) this.snap(renderer, scene, waiting);
      if (layer) this.paint(renderer, layer, dt);
    } finally { renderer.autoClear = auto; renderer.shadowMap.autoUpdate = shadows; renderer.xr.enabled = xr; renderer.setClearColor(clear, alpha); renderer.setRenderTarget(was, face, level); }
  }
  private snap(renderer: T.WebGLRenderer, scene: T.Scene, layer: Layer): void {
    const { sitter, at, reach, turn, up, pose, relax } = layer.sitting = layer.ask!(), photo = layer.photo = new T.WebGLRenderTarget(640, 640, { type: T.HalfFloatType, samples: 4 }), eye = new T.OrthographicCamera(-reach, reach, reach, -reach, .01, reach * 12), changed: T.Object3D[] = [];
    eye.position.set(at.x + Math.sin(turn) * Math.cos(up) * reach * 5, at.y + Math.sin(up) * reach * 5, at.z - Math.cos(turn) * Math.cos(up) * reach * 5); eye.lookAt(at); eye.updateMatrixWorld(); eye.layers.set(SITTING);
    const { background, fog, matrixWorldAutoUpdate } = scene, bones = (): void => sitter.traverse(o => { if (o instanceof T.SkinnedMesh) o.skeleton.update(); }); if (pose) { pose(); sitter.updateMatrixWorld(true); bones(); }
    const join = (o: T.Object3D): void => { if (!o.layers.isEnabled(SITTING)) { o.layers.enable(SITTING); changed.push(o); } }; sitter.traverse(join); scene.traverse(o => { if ((o as T.Light).isLight) join(o); });
    scene.background = null; scene.fog = null; scene.matrixWorldAutoUpdate = false; renderer.setClearColor(0, 0); renderer.autoClear = true; renderer.setRenderTarget(photo);
    try { renderer.clear(); renderer.render(scene, eye); } finally { Object.assign(scene, { background, fog, matrixWorldAutoUpdate }); for (const o of changed) o.layers.disable(SITTING); if (relax) { relax(); sitter.updateMatrixWorld(true); bones(); } }
  }
  private paint(renderer: T.WebGLRenderer, layer: Layer, dt: number): void {
    const u = this.uniforms, { sitting, photo } = layer, from = layer.done; layer.done = Math.min(1, layer.done + dt / layer.seconds); renderer.autoClear = false;
    if (layer.words) { if (layer.done >= 1) this.stamp(renderer, layer.words); return; }
    this.brush.geometry = sitting ? this.figure : this.wash; u.from.value = from; u.upto.value = layer.done >= 1 ? 1.1 : layer.done; u.scene.value = sitting ? 0 : 1; if (sitting && photo) { u.gain.value = sitting.gain; u.photo.value = photo.texture; u.rect.value.set(sitting.place[0], sitting.place[1], sitting.place[2] / ASPECT, sitting.place[2]); }
    for (const [into, relief] of [[this.canvas, 0], [this.thick, 1]] as const) { u.relief.value = relief; renderer.setRenderTarget(into); renderer.render(this.stage, this.eye); }
    if (layer.done >= 1 && photo) { photo.dispose(); u.photo.value = null; }
  }
  private stamp(renderer: T.WebGLRenderer, words: T.Texture): void {
    const mesh = new T.Mesh(new T.PlaneGeometry(.52, .3), new T.MeshBasicMaterial({ map: words, transparent: true, depthTest: false, depthWrite: false, toneMapped: false })), scene = new T.Scene(); mesh.position.set(.68, -.84, -.5); scene.add(mesh); renderer.setRenderTarget(this.canvas); renderer.render(scene, new T.OrthographicCamera(-1, 1, 1, -1, 0, 1)); mesh.geometry.dispose(); mesh.material.dispose();
  }
  dispose(): void { if (this.gone) return; this.gone = true; for (const l of this.layers) { l.photo?.dispose(); l.words?.dispose(); } this.canvas.dispose(); this.thick.dispose(); this.wash.dispose(); this.figure.dispose(); this.brush.material.dispose(); this.hook.geometry.dispose(); (this.hook.material as T.Material).dispose(); this.hook.removeFromParent(); }
}
function target(): T.WebGLRenderTarget { const t = new T.WebGLRenderTarget(W, H, { type: T.HalfFloatType, depthBuffer: false, generateMipmaps: true, minFilter: T.LinearMipmapLinearFilter }); t.texture.anisotropy = 8; return t; }

/** The Painter's title, in the corner, in red. */
export function signature(): T.CanvasTexture | undefined {
  if (typeof document === 'undefined') return undefined; const c = document.createElement('canvas'); c.width = 512; c.height = 220; const pen = c.getContext('2d'); if (!pen) return undefined;
  pen.translate(256, 120); pen.rotate(-.06); pen.font = 'italic 700 124px "Segoe Script", "Brush Script MT", cursive'; pen.textAlign = 'center'; pen.textBaseline = 'middle'; pen.fillStyle = '#c3261c'; pen.fillText('Oh No', 0, -8); pen.strokeStyle = '#c3261c'; pen.lineWidth = 7; pen.lineCap = 'round'; pen.beginPath(); pen.moveTo(-190, 70); pen.bezierCurveTo(-60, 40, 60, 92, 200, 52); pen.stroke(); const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; return t;
}
/** The best painting of this session, for the wall at home. */
let kept: Portrait | undefined; const waiting = new Set<() => void>();
export const masterpiece = (): Portrait | undefined => kept;
/** Keep a finished painting. The one it replaces is thrown out. */
export function keep(portrait: Portrait): void { const old = kept; kept = portrait; for (const tell of waiting) tell(); if (old !== portrait) old?.dispose(); }
export const onKeep = (tell: () => void): (() => void) => { waiting.add(tell); return () => { waiting.delete(tell); }; };
