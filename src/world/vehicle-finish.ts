import * as THREE from 'three';
import { coachTrim } from './coach-trim';
import { ToyPaint } from '../core/PrizeArt';
import type { FleetModel, TrafficVehicle } from '../core/IslandTraffic';
import { shadeRelief } from './painted-relief';

const ink = 0x243342, alloy = 0xc8d7d7, gold = 0xf5b843, leather = 0x8e5038;

// Front fascia centre, width and height, then driver hip and foot of the
// windscreen, in the same +Z chassis frame as the wheel sockets.
const chassis: Record<FleetModel, readonly [number,number,number,number,number,number,number]> = {
  delivery: [1.5,.6,.51,.23,.70,.60,1.1],
  van: [1.25,.58,.58,.19,.71,.32,.85],
  taxi: [1.25,.604,.53,.31,.73,.01,.65],
  tractor: [1.014,.70,.17,.25,.94,-.2,.207],
  firetruck: [1.422,.805,.64,.26,.93,.98,1.403],
  'garbage-truck': [1.6,.59,.51,.24,.70,.78,1.2],
  ambulance: [1.5,.61,.51,.20,.72,.60,1.1],
  'sedan-sports': [1.15,.535,.53,.155,.61,-.05,.55],
  'hatchback-sports': [1.3,.54,.63,.14,.59,-.03,.573],
  suv: [1.25,.65,.55,.28,.67,.08,.65],
  truck: [1.35,.545,.75,.18,.73,.14,.75],
};

// Windshield upper half-width, rise and rake, then headlight centre and radii.
// Coordinates follow the stock body under the paint, before service scaling.
const trim: Record<FleetModel, readonly [number,number,number,number,number,number,number]> = {
  delivery:[.367,.407,.163,.413,.65,.128,.048],
  van:[.367,.407,.163,.447,.633,.096,.041],
  taxi:[.364,.422,.338,.413,.75,.127,.046],
  tractor:[.273,.434,.124,.135,.732,.039,.082],
  firetruck:[.55,.406,.038,.45,.844,.094,.043],
  'garbage-truck':[.367,.407,.163,.413,.65,.128,.048],
  ambulance:[.367,.407,.163,.413,.633,.128,.041],
  'sedan-sports':[.368,.24,.32,.413,.638,.122,.062],
  'hatchback-sports':[.388,.18,.24,.45,.55,.094,.049],
  suv:[.384,.324,.259,.413,.65,.097,.097],
  truck:[.364,.422,.338,.481,.60,.064,.094],
};

/** One removable close mesh per chassis. Nothing is added to the shadow proxy. */
export function cabinAndGrille(service: TrafficVehicle['service']) {
  const model = service.model;
  const [nose,y,w,h,seat,back,glass] = chassis[model];
  const a = new ToyPaint();
  const farm = model === 'tractor', gt = model.endsWith('sports');
  const border = gt ? 0x455664 : alloy;
  const box = (color: number,x: number,y: number,z: number,w: number,h: number,d: number) =>
    a.add(new THREE.BoxGeometry(w,h,d),color,[x,y,z]);
  const driver = farm ? 0 : .22;
  const dash = model === 'firetruck' ? .985 : farm ? .94 : .79;
  const wheelY = Math.min(seat+.14,dash+.095);
  const wheelZ = Math.min(back+.30,glass-.15);
  for (const x of farm ? [0] : [-.22,.22]) {
    const upholstery = gt ? ink : leather;
    a.box(upholstery,[x,seat+.08,back-.135],[.356,.34,.104],[-.14,0,0]);
    a.box(upholstery,[x,seat+.298,back-.158],[.24,.118,.105]);
    box(gt ? 0xe96c3e : 0xe0b87d,x,seat+.28,back-.102,.206,.024,.012);
  }
  a.box(ink,[0,dash-.055,glass-.125],[farm ? .60 : .99,.126,.19]);
  box(alloy,0,dash-.02,glass-.224,farm ? .54 : .92,.019,.014);
  a.add(new THREE.TorusGeometry(.102,.016,5,16),ink,[driver,wheelY,wheelZ],[1,1,1],[.42,0,0]);
  a.rod(ink,[driver,wheelY,wheelZ],[driver,dash-.065,glass-.10],.025);
  box(alloy,driver,wheelY,wheelZ,.185,.025,.025);
  box(gold,driver,wheelY,wheelZ-.01,.054,.052,.03);
  const [top,rise,rake,lx,ly,rx,ry] = trim[model];
  const sill = farm ? .99 : model==='firetruck' ? .994 : .8;
  const half = farm ? .339 : model==='firetruck' ? .55 : .448;
  const point = (x:number,t:number):[number,number,number] =>
    [x*(half+t*(top-half)),sill+t*rise,glass-t*rake+.009];
  a.rod(ink,point(-1,0),point(1,0),.014);
  a.rod(border,point(-1,1),point(1,1),.01);
  for (const side of [-1,1]) {
    a.rod(ink,point(side,0),point(side,1),.013);
    const pivot = side*.47-.22;
    a.rod(ink,point(pivot,0),point(pivot+.25,.14),.009);
    a.rod(ink,point(pivot-.045,.106),point(pivot+.57,.175),.007);
    if (service.specialty==='royal' || service.specialty==='lawnmageddon') continue;
    const slope = model==='sedan-sports' ? -1.03 : model==='firetruck' ? -.09 : 0;
    const x = side*lx, z = nose+(model==='sedan-sports' ? -.054 : .009);
    // Leave the original signal faces visible for animated blinkers.
    a.add(new THREE.TorusGeometry(1,.118,7,28),ink,[x,ly,z],[rx,ry,.098],[slope,0,0]);
    a.add(new THREE.TorusGeometry(1,.057,6,28),alloy,[x,ly,z+.009],[rx,ry,.085],[slope,0,0]);
    if (!gt && !farm) {
      for (let k=-1;k<=1;k++)
        box(0xfff3cd,x+k*rx*.48,ly,z+.005,.005,ry*1.32,.005);
    }
  }
  if (service.specialty==='bass' || service.specialty==='sundae') {
    const accent=service.specialty==='bass' ? 0xf26ac8 : 0x75cdc1;
    a.box(ink,[0,y,nose],[w,h,.077]);
    for (let j=-2;j<=2;j++) {
      const offset=j*h*.155;
      a.rod(j===0 ? accent : alloy,[-w*.426,y+offset,nose+.043],[w*.426,y+offset,nose+.043],.009);
    }
    a.add(new THREE.OctahedronGeometry(.044),accent,[0,y,nose+.051],[1.13,.96,.45]);
  }
  if (!service.specialty) {
    // Set the dark grille back into a bright rolled surround. Work trucks
    // and the trail SUV use upright ribs, touring cars use horizontal blades.
    a.box(border,[0,y,nose-.012],[w,h,.076]);
    box(ink,0,y,nose+.028,w-.037,h-.035,.012);
    const upright = farm || model === 'suv' || model === 'truck';
    const ribs = upright ? (farm ? 3 : 7) : gt ? 2 : 3;
    for (let i=1;i<=ribs;i++) {
      const t = i/(ribs+1)-.5;
      if (upright) box(border,t*(w-.03),y,nose+.036,.022,h-.04,.012);
      else box(border,0,y+t*(h-.03),nose+.036,w-.045,.012,.014);
    }
    if (!farm) {
      a.add(new THREE.CylinderGeometry(.044,.044,.024,8).rotateX(Math.PI/2),ink,[0,y,nose+.048]);
      a.add(new THREE.OctahedronGeometry(.033),gold,[0,y,nose+.062],[1,1,.34]);
    }
    if (!farm && model!=='firetruck') {
      // A recessed valance with swept ends and inset driving lights.
      const lip = nose+(model==='garbage-truck' ? .1 : .05);
      const level = model==='suv' || model==='ambulance' ? .35 : .305;
      const path = new THREE.CatmullRomCurve3([-1,-.84,-.54,0,.54,.84,1].map(t=>
        new THREE.Vector3(t*.635,level+.044,lip+.01-.086*Math.abs(t)**9)));
      a.add(new THREE.TubeGeometry(path,30,.016,7),border);
      for (const side of [-1,1]) {
        a.box(ink,[side*.372,level-.01,lip],[.34,.081,.045]);
        a.rod(border,[side*.235,level-.004,lip+.024],[side*.43,level-.004,lip+.024],.009);
        a.add(new THREE.CylinderGeometry(.031,.033,.012,16).rotateX(Math.PI/2),0xffedbe,
          [side*.481,level-.008,lip+.029]);
      }
    }
    if (gt || model==='truck' || model==='suv' || model==='taxi') {
      const front = model==='truck' ? .86 : gt ? (model==='sedan-sports' ? .66 : .81) : .76;
      const rear = model==='truck' || model==='taxi' ? -.76 :
        model==='suv' ? -.56 : model==='sedan-sports' ? -.66 : -.81;
      for (const side of [-1,1]) {
        for (const z of [front,rear]) {
          // A rolled lip follows the actual wheel arch, ending at the sill.
          a.add(new THREE.TorusGeometry(.343,.016,7,34,Math.PI).rotateY(side*Math.PI/2),
            border,[side*.647,.298,z]);
        }
        a.rod(border,[side*.571,.302,rear+.335],[side*.571,.302,front-.335],.023);
        a.box(ink,[side*.553,.725,-.146],[.019,.042,.163]);
        a.rod(alloy,[side*.571,.731,-.202],[side*.571,.731,-.09],.012);
      }
    }
    if (model === 'ambulance') {
      for (const s of [-1,1]) {
        // Rescue badge on the solid panel forward of the side window.
        for (const angle of [0,Math.PI/3,-Math.PI/3])
          a.add(new THREE.BoxGeometry(.014,.34,.098),0x286398,[s*.656,1.35,.056],[1,1,1],[angle,0,0]);
        box(0xfff4cf,s*.667,1.35,.056,.012,.2,.028);
        box(ink,s*.652,1.03,-.83,.016,.265,.78);
        box(0x407687,s*.663,1.036,-.83,.012,.204,.718);
        box(alloy,s*.673,1.036,-.83,.009,.215,.025);
        box(gold,s*.653,.83,-.6,.012,.032,1.975);
        for (const z of [-1.47,-.18,.28]) box(0xffd46e,s*.66,.51,z,.02,.055,.113);
      }
    }
    if (model === 'firetruck') {
      for (const s of [-1,1]) {
        // Fit roll-up shutters inside each existing hose bay.
        for (const z of [.065,-.505,-1.07]) {
          const bottom = z>0 ? .39 : .76;
          box(ink,s*.733,(1.5+bottom)/2,z,.02,1.5-bottom,.46);
          for (let row=1.453;row>bottom+.042;row-=.085)
            box(0x98acb6,s*.745,row,z,.022,.075,.42);
          box(ink,s*.762,bottom+.126,z,.028,.045,.22);
          box(alloy,s*.781,bottom+.12,z,.018,.022,.164);
        }
        box(gold,s*.755,1.55,-.6,.013,.03,1.91);
        box(alloy,s*.654,.91,.54,.021,.035,.157);
      }
      for (let z=-1.11;z<.26;z+=.18) box(alloy,0,1.697,z,.97,.04,.058);
    }
    if (model === 'suv') {
      for (const x of [-.41,.41]) {
        for (const z of [-.78,.09]) box(ink,x,1.298,z,.054,.115,.085);
        box(alloy,x,1.35,-.345,.062,.053,1.15);
      }
      for (const z of [-.74,.04]) box(ink,0,1.365,z,1,.05,.048);
    }
    if (model === 'truck') {
      for (const x of [-.46,.46]) {
        box(alloy,x,.853,-.815,.048,.064,1.02);
        for (const z of [-1.25,-.39]) box(ink,x,.786,z,.05,.12,.07);
      }
    }
    if (model === 'taxi') {
      for (const s of [-1,1]) for (let i=0;i<12;i++)
        box(i%2 ? ink : 0xffdf8b,.552*s,.706,.54-.103*i,.009,.073,.103);
    }
  }
  coachTrim(a,service);
  const paint = new THREE.MeshStandardMaterial({vertexColors:true, roughness:.46,metalness:.16});
  const mesh = a.mesh(paint);
  mesh.name = 'fitted-cabin-and-grille';
  mesh.castShadow = false;
  shadeRelief(mesh.geometry);
  return mesh;
}

const colours: Record<string,number> = {
  'Harbour GT':0xcd493d, 'Coastal sport':0x288d9c, 'Hillclimb hatch':0xe66e2c,
  'Harbour rally':0x6154a4, 'Pines trail crew':0x368367, 'Dock pickup':0x3e75a6,
};

/** Coachbuilt fabrics and machined faces share the base material and stay
 * locked to the part even on a turning wheel or a moving speaker. */
export function trimFinish(m: THREE.MeshStandardMaterial, bass: boolean) {
  const cloth = /upholstery|leather/.test(m.name);
  const cone = m.name==='specialty-waffle';
  const brushed = /brushed|machined|polished|champagne/.test(m.name);
  const speaker = bass && m.name==='specialty-rubber';
  if (!(cloth || cone || brushed || speaker)) return;
  const previous=m.onBeforeCompile, key=m.customProgramCacheKey();
  m.customProgramCacheKey=()=>key+'/trim/'+m.name;
  m.onBeforeCompile=function(shader,renderer) {
    previous.call(this,shader,renderer);
    shader.vertexShader='varying vec3 vTrimPoint;\n'+shader.vertexShader.replace(
      '#include <begin_vertex>','#include <begin_vertex>\nvTrimPoint=position;');
    shader.fragmentShader='varying vec3 vTrimPoint;\n'+shader.fragmentShader.replace(
      '#include <color_fragment>',`#include <color_fragment>
      vec3 qTrim = vTrimPoint;
      float trimPixels = max(length(dFdx(qTrim)),length(dFdy(qTrim)));
      float nearTrim = 1.-smoothstep(.009,.032,trimPixels);
      ${cloth || cone ? `
        vec2 trimUv=${cloth ? 'vec2(qTrim.x+.47*qTrim.z,qTrim.y+.79*qTrim.z)' :
          'vec2(atan(qTrim.z+.42,qTrim.x)*.191,qTrim.y)'};
        vec2 lines = abs(fract(vec2(trimUv.x+trimUv.y,trimUv.x-trimUv.y)*10.)-.5);
        float welt=1.-smoothstep(.02,.078+trimPixels*5.,min(lines.x,lines.y));
        diffuseColor.rgb*=1.+nearTrim*(.085-.32*welt);` : brushed ? `
        float polish=sin(dot(qTrim,vec3(51.,577.,35.)));
        diffuseColor.rgb*=1.+.115*polish*(1.-smoothstep(.001,.006,trimPixels));` : `
        // Bright concentric rolls in the side-mounted woofers.
        vec2 coneXY = vec2(abs(qTrim.z+.57)-.34,qTrim.y-1.79);
        float radius = length(coneXY);
        float roll = .5+.5*cos(radius*163.);
        diffuseColor.rgb += nearTrim*step(.81,abs(qTrim.x))*(1.-smoothstep(.18,.23,radius))
          *vec3(.032,.044,.053)*roll;`}
    `);
  };
}

/** Paint responds to the view, while the island sky band stays world-up
 * through pitch and bank. No reflection capture or additional lights. */
export function lacquer(material: THREE.MeshStandardMaterial, service?: TrafficVehicle['service']) {
  const original = material.onBeforeCompile, key = material.customProgramCacheKey();
  const glass = material.name === 'windscreen', lamp = /^(front|rear)-/.test(material.name);
  const colour = service && !service.specialty && !service.companions && colours[service.name];
  const repaint = material.name === 'base' && !!colour;
  const swatch = service?.model === 'sedan-sports' ? .844 : .469;
  material.customProgramCacheKey = () => key + '/isle-lacquer/' + [glass,lamp,repaint].join('/');
  material.onBeforeCompile = function(shader,renderer) {
    original.call(this,shader,renderer);
    if (repaint) {
      shader.uniforms.uEnamel = {value:new THREE.Color(colour)};
      shader.uniforms.uSwatch = {value:swatch};
      shader.fragmentShader = 'uniform vec3 uEnamel; uniform float uSwatch;\n' +
        shader.fragmentShader.replace('#include <map_fragment>',`#include <map_fragment>
        #ifdef USE_MAP
          if(abs(vMapUv.x-uSwatch)<.015 && vMapUv.y>.25 && vMapUv.y<.5) {
            float lightness = max(max(diffuseColor.r,diffuseColor.g),diffuseColor.b);
            diffuseColor.rgb = uEnamel * (.45+1.35*lightness);
          }
        #endif`);
    }
    shader.fragmentShader = shader.fragmentShader.replace('#include <opaque_fragment>',`
      vec3 viewRay = normalize(vViewPosition);
      float glossEdge = 1.-clamp(dot(normal,viewRay),0.,1.);
      float skyY = dot(reflect(-viewRay,normal),viewMatrix[1].xyz);
      float horizon = smoothstep(-.19,.22,skyY);
      float ribbon = 1.-smoothstep(.025,.15,abs(skyY-.34));
      float fuel = clamp(dot(outgoingLight,vec3(.6,1.15,.25)),.018,1.);
      ${glass ? `
        outgoingLight = mix(outgoingLight,vec3(.21,.49,.65)*fuel,.52*horizon);
        outgoingLight += vec3(.72,.91,1.)*(.48*ribbon+.58*glossEdge)*fuel;
        diffuseColor.a = min(1.,diffuseColor.a*(1.+.68*glossEdge+.37*ribbon));` :
        lamp ? `
        outgoingLight += vec3(1.,.91,.64)*(.16+.35*ribbon)*fuel;` : `
        outgoingLight *= mix(vec3(.81,.80,.86),vec3(1.13,1.12,1.10),horizon);
        outgoingLight += vec3(.81,.92,1.)*(.18*ribbon+.41*glossEdge*glossEdge)*fuel;`}
      #include <opaque_fragment>`);
  };
}
