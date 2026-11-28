import type * as THREE from 'three';

type SnowSurface = 'terrain' | 'road' | 'scenery';

/** Pigment on the existing triangles keeps the silhouette, collision and every LOD aligned. */
export function winterSurface(material: THREE.MeshToonMaterial, winter: { value: number }, kind: SnowSurface): void {
  const paint = material.onBeforeCompile;
  const key = material.customProgramCacheKey();
  material.customProgramCacheKey = () => key + '/winter-' + kind;
  material.userData.snowSurface = kind;
  material.onBeforeCompile = (shader, renderer) => {
    paint.call(material, shader, renderer);
    shader.uniforms.uSnowCover = winter;
    shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vSnowWorld;')
      .replace('#include <project_vertex>', `#include <project_vertex>
      vSnowWorld = cameraPosition + (vec4(mvPosition.xyz, 0.0) * viewMatrix).xyz;`);
    shader.fragmentShader = shader.fragmentShader.replace('#include <common>',
      '#include <common>\nvarying vec3 vSnowWorld;\nuniform float uSnowCover;')
      .replace('#include <normal_fragment_begin>', `#include <normal_fragment_begin>
      if (uSnowCover > 0.0) {
        vec3 n = normalize(cross(dFdx(vSnowWorld), dFdy(vSnowWorld)));
        vec2 p = vSnowWorld.xz;
        float bank = sin(dot(p, vec2(.15,.081)) + .9*sin(p.y*.13)) * .50
                   + sin(dot(p, vec2(-.39,.23))) * .28 + sin(dot(p, vec2(.8,.37))) * .16;
        float wind = dot(p,vec2(1.43,.54)) + 1.6*sin(p.y*.34) + .7*sin(p.x*.56);
        float ripple = sin(wind) * (1.0 - smoothstep(.35, 2.4, fwidth(wind)));
        float crust = smoothstep(.26,.86,n.y + bank*.19);
        ${kind === 'road' ? `float lane = abs(vAsphaltSection.x);
        crust *= (.055 + .88*smoothstep(.58,.97,lane + bank*.18) + .14*(1.0-smoothstep(.08,.28,lane)));
        ` : kind === 'terrain' ? `crust *= smoothstep(.3, 2.8, elevation + bank*.9);` :
        `crust *= .93 * smoothstep(.15,.58,n.y + bank*.15);`}
        vec3 powder = mix(vec3(.54,.68,.78),vec3(.88,.92,.91), .51 + .19*bank + .12*ripple + .11*n.y);
        diffuseColor.rgb = mix(diffuseColor.rgb,powder, clamp(crust,0.0,.975));
      }`);
  };
}
