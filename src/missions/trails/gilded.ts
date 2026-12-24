import * as T from 'three';

/** Turns the goat's hooves and Roman's shoes to gold, by colouring the lowest part of each body as it stood when it was modelled. */
export class Gilded {
  private readonly gold = { value: 0 }; private readonly done = new WeakSet<T.Material>(); private wanted = 0; private wait = 0;

  update(root: T.Object3D | undefined, on: boolean, dt: number): void {
    this.wanted = on ? 1 : 0; this.gold.value += (this.wanted - this.gold.value) * Math.min(1, dt * 3);
    // Roman is only dressed the first time he is needed, so look again now and then.
    if (!on || !root || (this.wait -= dt) > 0) return;
    this.wait = 1; root.traverse(o => { if (o instanceof T.SkinnedMesh && !Array.isArray(o.material) && /^(Mesh0|Roman|Aviator|rigged goat)/.test(o.name)) this.dip(o); });
  }
  private dip(mesh: T.SkinnedMesh): void {
    const material = mesh.material as T.MeshStandardMaterial; if (this.done.has(material)) return; this.done.add(material);
    mesh.geometry.computeBoundingBox(); const { min, max } = mesh.geometry.boundingBox!, goat = !/^(Roman|Aviator)/.test(mesh.name), tall = max.y - min.y, top = min.y + tall * (goat ? .14 : .052);
    const before = material.onBeforeCompile.bind(material), key = material.customProgramCacheKey.bind(material);
    material.customProgramCacheKey = () => key() + ' gilded ' + top.toFixed(4) + goat;
    material.onBeforeCompile = (shader, renderer) => {
      before(shader, renderer); shader.uniforms['uGold'] = this.gold;
      shader.vertexShader = 'varying float vShoe;\n' + shader.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvShoe = position.y;');
      // Straight after the last of the paint is mixed, which is the one step both bodies share.
      const shoe = `
          float plainness = dot(diffuseColor.rgb, vec3(.33)), shod = uGold * (1. - smoothstep(${(top - tall * .006).toFixed(4)}, ${top.toFixed(4)}, vShoe))${goat ? ' * (1. - smoothstep(.05, .13, plainness))' : ''};
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(1., .56, .09) * (.8 + .5 * smoothstep(0., .5, plainness)), shod); roughnessFactor = mix(roughnessFactor, .24, shod); metalnessFactor = mix(metalnessFactor, .55, shod);
          totalEmissiveRadiance = mix(totalEmissiveRadiance, vec3(.3, .15, .018), shod);`;
      shader.fragmentShader = 'uniform float uGold;\nvarying float vShoe;\n' + shader.fragmentShader.replace('#include <lights_physical_fragment>', shoe + '\n#include <lights_physical_fragment>');
    };
    material.needsUpdate = true;
  }
}
