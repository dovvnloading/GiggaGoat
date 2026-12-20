import * as THREE from 'three';
import type { IslandWeather } from '../world/island-weather';
import type { Game } from './Game';
import type { Vec3 } from '../physics';

const COUNT = 440;
const BLIZZARD_COUNT = 10500;
// Showers need a dense curtain of longer streaks; flurries keep their own lighter count.
const RAIN_COUNT = 1400;
const SPAN = 36;
const UP = { x: 0, y: 1, z: 0 };
const wrap = THREE.MathUtils.euclideanModulo;

/** Camera-local volume, with drops anchored to world coordinates as the goat moves. */
export class IslandAtmosphere {
  readonly group = new THREE.Group();
  private readonly positions = new Float32Array(RAIN_COUNT * 6);
  private readonly rain = new THREE.LineSegments(new THREE.BufferGeometry(),
    new THREE.LineBasicMaterial({ color: 0xc3dfec, transparent: true, depthWrite: false, opacity: 0 }));
  private readonly flakes = new THREE.Points(new THREE.BufferGeometry(), new THREE.ShaderMaterial({
    transparent:true, depthWrite:false, uniforms:{ uBrightness:{value:1}, uStorm:{value:0} },
    vertexShader:`varying float vFade; uniform float uStorm;
      void main() { vec4 eye = modelViewMatrix * vec4(position,1.0);
        gl_Position = projectionMatrix * eye;
        gl_PointSize = clamp((27.0+uStorm*135.0)/max(.7,-eye.z),1.35,5.4+uStorm*19.0);
        vFade = smoothstep(.5,2.0,-eye.z)*(1.0-smoothstep(12.0,24.0,-eye.z)); }`,
    fragmentShader:`uniform float uBrightness,uStorm; varying float vFade;
      void main() {
        vec2 q = gl_PointCoord-.5;
        q.x -= q.y*uStorm*.55;
        q.x *= 1.0+uStorm*.6;
        float a=1.0-smoothstep(.12,.5,length(q));
        gl_FragColor=vec4(vec3(.83,.92,1.0)*uBrightness,a*vFade*.85);
        #include <colorspace_fragment>
      }`
  }));
  private readonly seeds = new Float32Array(BLIZZARD_COUNT * 3);
  private readonly lamps: THREE.Vector3[];
  private readonly lights = [new THREE.PointLight(0xffb45e, 0, 13, 2), new THREE.PointLight(0xffb45e, 0, 13, 2)];
  private nextCheck = -1;
  private cameraUnderCover = false;
  private goatUnderCover = false;
  get playerUnderCover(): boolean { return this.goatUnderCover; }

  constructor(private readonly game: Game) {
    let seed = 19273;
    for (let i = 0; i < this.seeds.length; i++) {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      this.seeds[i] = seed / 4294967296;
    }
    this.rain.name = 'island-rain';
    this.rain.frustumCulled = false;
    this.rain.geometry.setAttribute('position', new THREE.BufferAttribute(this.positions, 3).setUsage(THREE.DynamicDrawUsage));
    this.lamps = game.island.props.filter(p => p.kind === 'lamp').map(p => {
      const { x,y,z } = p.transform.position;
      return new THREE.Vector3(x, y + .34*p.size.y, z);
    });
    this.flakes.name = 'island-flurries';
    this.flakes.renderOrder = 6;
    this.flakes.frustumCulled = false;
    this.flakes.visible = false;
    this.flakes.geometry.setAttribute('position', new THREE.BufferAttribute(new Float32Array(BLIZZARD_COUNT*3),3).setUsage(THREE.DynamicDrawUsage));
    this.group.add(this.rain, this.flakes, ...this.lights);
  }

  private hasRoofAbove(position: Vec3): boolean {
    // Rapier treats unparented island geometry as fixed. PhysicsWorld excludes sensors.
    return !!this.game.physics.raycast(position, UP, 32, {
      predicate: collider => collider.parent()?.isFixed() ?? true,
    });
  }

  update(weather: IslandWeather, camera: THREE.Vector3, player: Vec3, low: boolean, snowfall = 1, storm = 0): void {
    const { time, rain, phase } = weather;
    const dusk = THREE.MathUtils.smoothstep(-Math.cos(phase * Math.PI * 2), -.40, .22);
    const lightPower = 115 * (1 - dusk);
    if (time >= this.nextCheck || time < this.nextCheck - .5) {
      this.nextCheck = time + .32;
      this.cameraUnderCover = (rain > .01 || !!weather.snow) && this.hasRoofAbove(camera);
      this.goatUnderCover = (rain > .01 || !!weather.snow || weather.wet > .15) && this.hasRoofAbove(player);
      if (lightPower > .01) {
        let first: THREE.Vector3 | undefined, second: THREE.Vector3 | undefined;
        let a = Infinity, b = Infinity;
        for (const lamp of this.lamps) {
          const d = lamp.distanceToSquared(camera);
          if (d < a) { second = first; b = a; first = lamp; a = d; }
          else if (d < b) { second = lamp; b = d; }
        }
        if (first) this.lights[0]!.position.copy(first);
        if (second) this.lights[1]!.position.copy(second);
      }
    }
    for (const light of this.lights) light.intensity = lightPower;
    this.flakes.visible = (!!storm || (!!weather.snow && !this.cameraUnderCover)) && snowfall > 0;
    if (this.flakes.visible) {
      const snow = weather.snow!;
      const density = storm ? BLIZZARD_COUNT*(.5+.5*storm) : COUNT*(.26+.74*snow);
      const count = Math.round(density * (low ? .48 : 1) * Math.min(1, Math.max(0, snowfall)));
      const pts = this.flakes.geometry.getAttribute('position') as THREE.BufferAttribute;
      const gust = .80*Math.sin(time*.37) + .48*Math.sin(time*.61);
      const wind = storm ? time*5+4*Math.sin(time*1.24) : 0;
      for (let i=0;i<count;i++) {
        const k=i*3, seed=this.seeds[k]!, spin=time*(.75+seed)+seed*48;
        pts.setXYZ(i, camera.x + wrap(seed*SPAN + time*1.13 + gust + wind + .49*Math.sin(spin)-camera.x,SPAN)-SPAN/2,
          camera.y + wrap(this.seeds[k+1]!*16-time*(.67+seed*.75)*(storm ? 4 : 1)-camera.y,16)-(storm ? 11 : 6),
          camera.z + wrap(this.seeds[k+2]!*SPAN-time*.34+.46*Math.cos(spin)-camera.z,SPAN)-SPAN/2);
      }
      pts.needsUpdate=true;
      this.flakes.geometry.setDrawRange(0,count);
      this.flakes.material.uniforms.uBrightness!.value=storm ? 1.2 : .35+.65*dusk;
      this.flakes.material.uniforms.uStorm!.value=storm;
    }
    this.rain.visible = rain > .012 && !this.cameraUnderCover;
    if (!this.rain.visible) return;
    const count = Math.ceil(RAIN_COUNT * rain * (low ? .46 : 1));
    this.rain.material.opacity = .26 + rain * .3;
    for (let i = 0; i < count; i++) {
      const s = i * 3, p = i * 6;
      const speed = 12 + 4 * this.seeds[s]!;
      const x = camera.x + wrap(this.seeds[s]! * SPAN + time * 2.4 - camera.x, SPAN) - SPAN / 2;
      const y = camera.y + wrap(this.seeds[s+1]! * 21 - time * speed - camera.y, 21) - 7;
      const z = camera.z + wrap(this.seeds[s+2]! * SPAN - time * .95 - camera.z, SPAN) - SPAN / 2;
      this.positions[p] = x; this.positions[p+1] = y; this.positions[p+2] = z;
      this.positions[p+3] = x + .108; this.positions[p+4] = y - speed * .046; this.positions[p+5] = z - .044;
    }
    this.rain.geometry.setDrawRange(0, count * 2);
    this.rain.geometry.attributes.position!.needsUpdate = true;
  }

  dispose(): void {
    this.flakes.geometry.dispose(); this.flakes.material.dispose();
    this.rain.geometry.dispose();
    this.rain.material.dispose();
    this.group.removeFromParent();
  }
}
