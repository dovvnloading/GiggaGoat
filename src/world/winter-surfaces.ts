import type * as THREE from 'three';

type SnowSurface = 'terrain' | 'road' | 'scenery' | 'foliage';

/** Pigment on the existing triangles keeps the silhouette, collision and every LOD aligned. */
export function winterSurface(material: THREE.MeshToonMaterial, winter: { value: number }, kind: SnowSurface): void {
  const paint = material.onBeforeCompile;
  const key = material.customProgramCacheKey();
  material.customProgramCacheKey = () => key + '/winter-' + kind;
  material.userData.snowSurface = kind;
  material.onBeforeCompile = (shader, renderer) => {
    paint.call(material, shader, renderer);
    shader.uniforms.uSnowCover = winter;
    shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vSnowWorld;\nvarying float vSnowUp;')
      .replace('#include <project_vertex>', `#include <project_vertex>
      vSnowUp = normalize((vec4(transformedNormal,0.0) * viewMatrix).xyz).y;
      vSnowWorld = cameraPosition + (vec4(mvPosition.xyz, 0.0) * viewMatrix).xyz;`);
    shader.fragmentShader = shader.fragmentShader.replace('#include <common>',
      '#include <common>\nvarying vec3 vSnowWorld;\nvarying float vSnowUp;\nuniform float uSnowCover;')
      .replace('#include <normal_fragment_begin>', `#include <normal_fragment_begin>
      if (uSnowCover > 0.0) {
        float up = clamp(vSnowUp, -1.0, 1.0);
        vec2 p = vSnowWorld.xz;
        float bank = sin(dot(p, vec2(.15,.081)) + .9*sin(p.y*.13)) * .50
                   + sin(dot(p, vec2(-.39,.23))) * .28 + sin(dot(p, vec2(.8,.37))) * .16;
        float wind = dot(p,vec2(1.43,.54)) + 1.6*sin(p.y*.34) + .7*sin(p.x*.56);
        float ripple = sin(wind) * (1.0 - smoothstep(.35, 2.4, fwidth(wind)));
        float crust = smoothstep(.26,.86,up + bank*.19);
        vec3 powder = mix(vec3(.43,.59,.73),vec3(.90,.93,.94), .51 + .23*bank + .15*ripple + .11*up);
        ${kind === 'road' ? `float lane = abs(vAsphaltSection.x);
        crust *= (.055 + .88*smoothstep(.58,.97,lane + bank*.18) + .14*(1.0-smoothstep(.08,.28,lane)));
        ` : kind === 'terrain' ? `float shelter = 1.0 - cliffPaint.r;
        crust = smoothstep(.20,.79,shelter + .14*bank + .07*(up-.6))
          * smoothstep(.3,2.8,elevation + bank*.9);
        float rockLuma = dot(diffuseColor.rgb,vec3(.24,.62,.14));
        diffuseColor.rgb = mix(diffuseColor.rgb, rockLuma*vec3(.76,.84,.96), .72);
        if (uPowderReady > .5) {
          vec2 driftUV = p / (6.2*uTerrainScale) + .035*vec2(sin(p.y*.45), sin(p.x*.52));
          vec3 finePowder = texture2D(uKitGround,driftUV).rgb;
          vec3 broadPowder = texture2D(uKitGround,p/(14.2*uTerrainScale) + .21).rgb;
          powder = mix(broadPowder,finePowder,.70)*vec3(.87,.93,1.0) * (.94+.08*bank);
        }` :
        kind === 'foliage' ? `diffuseColor.rgb *= vec3(.51,.57,.67);
        crust = .93*smoothstep(.07,.68,up+bank*.21);` :
        `crust = .94*smoothstep(.20,.76,up+bank*.14);`}
        diffuseColor.rgb = mix(diffuseColor.rgb,powder, clamp(crust,0.0,.975));
      }`);
  };
}
