import type * as THREE from 'three';

type SnowSurface = 'terrain' | 'road' | 'scenery' | 'foliage';

export interface TrailPowder {
  uKitGround: { value: THREE.Texture };
  uPowderReady: { value: number };
  uTerrainScale: { value: number };
}

const powderDetail = `if (uPowderReady > .5) {
          vec2 snowP = p + vec2(.41,.67) * vSnowWorld.y;
          vec2 driftUV = snowP / (6.2*uTerrainScale) + .035*vec2(sin(snowP.y*.45), sin(snowP.x*.52));
          vec3 finePowder = texture2D(uKitGround,driftUV).rgb;
          vec3 broadPowder = texture2D(uKitGround,snowP/(14.2*uTerrainScale) + .21).rgb;
          // Only the kit's light and shade texture the powder; its grass and dirt
          // hues read as grey blotches on snow.
          float grain = dot(mix(broadPowder,finePowder,.70), vec3(.3333));
          powder = vec3(.88,.92,.97) * mix(1.0, .78 + .5*grain, .45) * (.94+.08*bank);
        }`;

/** Pigment on the existing triangles keeps the silhouette, collision and every LOD aligned. */
export function winterSurface(material: THREE.MeshToonMaterial, winter: { value: number }, kind: SnowSurface,
  trailPowder?: TrailPowder): void {
  const paint = material.onBeforeCompile;
  const key = material.customProgramCacheKey();
  material.customProgramCacheKey = () => key + '/winter-' + kind + (trailPowder ? '-powder' : '');
  material.userData.snowSurface = kind;
  material.onBeforeCompile = (shader, renderer) => {
    paint.call(material, shader, renderer);
    shader.uniforms.uSnowCover = winter;
    if (trailPowder) {
      Object.assign(shader.uniforms, trailPowder);
      shader.vertexShader = shader.vertexShader.replace('#include <common>',
        '#include <common>\nattribute float bankDepth; varying float vBankDepth; uniform float uSnowCover, uTerrainScale;')
        .replace('#include <begin_vertex>', `#include <begin_vertex>
          vBankDepth = bankDepth;
          // Drift against the sides of the alpine trail, anchored to the walkable top.
          float alpine = 1.0 - smoothstep(56.0,72.0,length(position.xz)/uTerrainScale);
          if (uSnowCover > 0.0) transformed.xz += normal.xz * alpine * min(bankDepth*1.4,1.3) * uTerrainScale;`);
      shader.fragmentShader = shader.fragmentShader.replace('#include <common>',
        '#include <common>\nuniform sampler2D uKitGround;\nuniform float uTerrainScale, uPowderReady; varying float vBankDepth;');
    }
    shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vSnowWorld;\nvarying float vSnowUp;')
      .replace('#include <project_vertex>', `#include <project_vertex>
      vSnowUp = normalize((vec4(transformedNormal,0.0) * viewMatrix).xyz).y;
      vSnowWorld = cameraPosition + (vec4(mvPosition.xyz, 0.0) * viewMatrix).xyz;`);
    shader.fragmentShader = shader.fragmentShader.replace('#include <common>',
      '#include <common>\nvarying vec3 vSnowWorld;\nvarying float vSnowUp;\nuniform float uSnowCover;')
      .replace('#include <normal_fragment_begin>', `#include <normal_fragment_begin>
      if (uSnowCover > 0.0) {
        float up = clamp(vSnowUp, -1.0, 1.0);
        #ifdef DOUBLE_SIDED
        // A back face seen through a double-sided roof (its underside, a distant LOD shell)
        // takes the side it shows, so it no longer flickers bare paint through the snow.
        up *= faceDirection;
        #endif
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
        diffuseColor.rgb = mix(diffuseColor.rgb, rockLuma*vec3(.76,.84,.96), .72);` :
        kind === 'foliage' ? `diffuseColor.rgb *= vec3(.51,.57,.67);
        crust = .93*smoothstep(.07,.68,up+bank*.21);` :
        // Baked districts mix leaves with roofs and walls: green-dominant paint takes the foliage
        // treatment (wintry tone, powder over the canopy) instead of a white cap on summer green.
        `float leafy = smoothstep(.035,.15,diffuseColor.g - max(diffuseColor.r,diffuseColor.b));
        diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb*vec3(.51,.57,.67), leafy);
        crust = mix(.94*smoothstep(.20,.76,up+bank*.14), .93*smoothstep(.07,.68,up+bank*.21), leafy);`}
        ${trailPowder ? 'crust = max(crust, .96 * (1.0-smoothstep(.18,1.32,vBankDepth+bank*.16)));' : ''}
        ${kind === 'terrain' || trailPowder ? powderDetail : ''}
        diffuseColor.rgb = mix(diffuseColor.rgb,powder, clamp(crust,0.0,.975));
      }`);
  };
}
