// Arazi ağı, çok katmanlı zemin shader'ı ve oyuncuyu izleyen çim alanı.
import * as THREE from 'three';
import { GRID, WORLD, buildHeightfield } from './layout.js';
import { U } from './shared.js';
import { tex } from './textures.js';
import { clamp, fbm, lerp, makeRng, smoothstep } from './util.js';

export class Terrain {
  constructor() {
    Object.assign(this, buildHeightfield());
    this.heightTexture = this.makeHeightTexture();
    U.uHeight.value = this.heightTexture;
    this.mesh = this.makeMesh();
  }

  sample(array, x, z) {
    const fx = clamp((x / WORLD + 0.5) * GRID, 0, GRID - 0.001);
    const fz = clamp((z / WORLD + 0.5) * GRID, 0, GRID - 0.001);
    const i = Math.floor(fx), j = Math.floor(fz);
    const u = fx - i, v = fz - j;
    const k = j * this.n + i;
    return lerp(lerp(array[k], array[k + 1], u), lerp(array[k + this.n], array[k + this.n + 1], u), v);
  }

  at(x, z) { return this.sample(this.height, x, z); }
  pathAt(x, z) { return this.sample(this.path, x, z); }
  padAt(x, z) { return this.sample(this.pad, x, z); }

  slope(x, z) {
    const e = 0.9;
    return Math.hypot(this.at(x + e, z) - this.at(x - e, z), this.at(x, z + e) - this.at(x, z - e)) / (2 * e);
  }

  /** R: yükseklik, G: çim yoğunluğu, B: patika. */
  makeHeightTexture() {
    const { n } = this;
    const data = new Uint16Array(n * n * 4);
    const half = THREE.DataUtils.toHalfFloat;
    for (let j = 0; j < n; j++) {
      for (let i = 0; i < n; i++) {
        const k = j * n + i;
        const x = (i / GRID - 0.5) * WORLD, z = (j / GRID - 0.5) * WORLD;
        const h = this.height[k];
        const dens = smoothstep(1.7, 3.2, h) * smoothstep(0.75, 0.4, this.slope(x, z))
          * (1 - smoothstep(0.1, 0.55, this.path[k])) * smoothstep(0.3, 0.52, fbm(x * 0.07 + 4, z * 0.07, 3));
        data.set([half(h), half(dens * (1 - smoothstep(0.35, 0.95, this.pad[k]))), half(this.path[k]), half(1)], k * 4);
      }
    }
    const t = new THREE.DataTexture(data, n, n, THREE.RGBAFormat, THREE.HalfFloatType);
    t.magFilter = t.minFilter = THREE.LinearFilter;
    t.needsUpdate = true;
    return t;
  }

  makeMesh() {
    const geo = new THREE.PlaneGeometry(WORLD, WORLD, GRID, GRID).rotateX(-Math.PI / 2);
    const pos = geo.attributes.position;
    for (let i = 0; i < pos.count; i++) pos.setY(i, this.height[i]);
    geo.computeVertexNormals();
    const splat = new Float32Array(pos.count * 2);
    for (let i = 0; i < pos.count; i++) { splat[i * 2] = this.path[i]; splat[i * 2 + 1] = this.pad[i]; }
    geo.setAttribute('aSplat', new THREE.BufferAttribute(splat, 2));
    const mesh = new THREE.Mesh(geo, terrainMaterial());
    mesh.receiveShadow = true;
    mesh.castShadow = true;
    return mesh;
  }
}

function terrainMaterial() {
  const mat = new THREE.MeshStandardMaterial({ roughness: 1 });
  mat.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, {
      uWet: U.uWet, uSnow: U.uSnow, uNoise: U.uNoise, uTime: U.uTime,
      tRock: { value: tex.rock.map }, nRock: { value: tex.rock.packed },
      tGround: { value: tex.ground.map }, nGround: { value: tex.ground.packed },
      tSand: { value: tex.sand.map }, nSand: { value: tex.sand.packed },
      tDirt: { value: tex.dirt.map }, nDirt: { value: tex.dirt.packed },
    });
    s.vertexShader = s.vertexShader
      .replace('#include <common>', `#include <common>
        attribute vec2 aSplat; varying vec2 vSplat; varying vec3 vWPos; varying vec3 vWNormal;`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        vSplat = aSplat; vWPos = position; vWNormal = normal;`);
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', `#include <common>
        varying vec2 vSplat; varying vec3 vWPos; varying vec3 vWNormal;
        uniform sampler2D tRock, nRock, tGround, nGround, tSand, nSand, tDirt, nDirt, uNoise;
        uniform float uWet, uSnow, uTime;
        float gRough; vec3 gNormal; float gPuddle;`)
      .replace('#include <map_fragment>', `
        vec2 p = vWPos.xz;
        vec3 N0 = normalize(vWNormal);
        vec4 macro = texture2D(uNoise, p * 0.011);
        vec4 meso = texture2D(uNoise, p * 0.043 + 0.3);
        float slope = 1.0 - N0.y;
        float wRock = smoothstep(0.16, 0.34, slope + (meso.r - 0.5) * 0.18);
        float wSand = smoothstep(2.5, 1.3, vWPos.y + (meso.g - 0.5) * 1.8);
        float wDirt = max(vSplat.x, vSplat.y * smoothstep(0.42, 0.62, meso.r) * 0.8);

        // Kaya: dik yüzeylerde yan izdüşüm.
        vec3 an = abs(N0); an = pow(an, vec3(4.0)); an /= an.x + an.y + an.z;
        vec2 rx = vWPos.zy * 0.17, ry = p * 0.17, rz = vWPos.xy * 0.17;
        vec4 rockC = texture2D(tRock, rx) * an.x + texture2D(tRock, ry) * an.y + texture2D(tRock, rz) * an.z;
        vec4 rockN = texture2D(nRock, rx) * an.x + texture2D(nRock, ry) * an.y + texture2D(nRock, rz) * an.z;
        vec2 g1 = p * 0.31;
        vec2 g2 = mat2(0.8, -0.6, 0.6, 0.8) * p * 0.093;
        vec4 groundC = mix(texture2D(tGround, g1), texture2D(tGround, g2), 0.45);
        vec4 groundN = mix(texture2D(nGround, g1), texture2D(nGround, g2), 0.35);
        vec4 sandC = texture2D(tSand, p * 0.23), sandN = texture2D(nSand, p * 0.23);
        vec4 dirtC = texture2D(tDirt, p * 0.29), dirtN = texture2D(nDirt, p * 0.29);

        // Yüksekliğe duyarlı karışım: taşlar toprağın içinden çıkar.
        vec4 w = vec4(1.0, wSand * 2.2, wDirt * 2.2, wRock * 3.0);
        w *= vec4(groundN.a, sandN.a + 0.25, dirtN.a + 0.2, rockN.a + 0.3);
        w = pow(max(w, 0.0), vec4(2.5)); w /= dot(w, vec4(1.0));
        vec3 col = groundC.rgb * w.x + sandC.rgb * w.y + dirtC.rgb * w.z + rockC.rgb * w.w;
        vec4 nm = groundN * w.x + sandN * w.y + dirtN * w.z + rockN * w.w;
        col *= 0.62 + macro.r * 0.75;
        col = mix(col, col * vec3(0.8, 0.92, 0.72), (1.0 - w.y) * macro.g * 0.6);

        // Kıyı ıslaklığı + yağmur + su birikintisi.
        float shore = smoothstep(1.15, 0.25, vWPos.y);
        float wet = max(shore, uWet * 0.85);
        gPuddle = uWet * smoothstep(0.6, 0.72, meso.r + wDirt * 0.1 - wSand * 0.05 - slope * 3.5) * (1.0 - wRock) * (1.0 - shore);
        col *= mix(1.0, 0.5, wet * (1.0 - w.w * 0.3));
        col = mix(col, vec3(0.012, 0.014, 0.015), gPuddle * 0.75);
        gRough = mix(nm.b, 0.34 + nm.b * 0.22, wet);
        gRough = mix(gRough, 0.06, gPuddle);
        vec2 nxy = (nm.rg * 2.0 - 1.0) * mix(1.0, 0.65, wet) * (1.0 - gPuddle);
        if (gPuddle > 0.01) {
          vec2 rp = p * 5.0; vec2 cell = floor(rp);
          vec4 rn = texture2D(uNoise, (cell + 0.5) / 256.0);
          float t = fract(uTime * 1.3 + rn.a);
          vec2 dv = fract(rp) - 0.5 - (rn.xy - 0.5) * 0.4; float dl = length(dv);
          nxy += normalize(dv + 1e-4) * sin((dl - t * 0.5) * 50.0) * smoothstep(0.08, 0.0, abs(dl - t * 0.5)) * (1.0 - t) * 0.6 * gPuddle;
        }
        float snow = uSnow * smoothstep(0.32, 0.12, slope - nm.a * 0.1) * smoothstep(0.9, 2.2, vWPos.y) * smoothstep(0.25, 0.5, meso.r + 0.3 - vSplat.x * 0.4);
        col = mix(col, vec3(0.62, 0.68, 0.76), snow);
        gRough = mix(gRough, 0.75, snow);
        nxy *= 1.0 - snow * 0.6;
        gNormal = normalize(vec3(N0.x + nxy.x * 0.9, N0.y, N0.z + nxy.y * 0.9));
        diffuseColor.rgb = col;`)
      .replace('#include <roughnessmap_fragment>', `
        vec3 dn = fwidth(gNormal);
        float roughnessFactor = clamp(max(gRough, mix(0.38, 0.07, gPuddle)) + dot(dn, dn) * 0.35, 0.0, 1.0);`)
      .replace('#include <opaque_fragment>', 'outgoingLight = min(outgoingLight, vec3(1.6));\n#include <opaque_fragment>')
      .replace('#include <normal_fragment_maps>', 'normal = normalize((viewMatrix * vec4(gNormal, 0.0)).xyz);');
  };
  return mat;
}

const GRASS_FIELD = 44;

/** Kameranın çevresinde sonsuzmuş gibi sarılan çim; maliyeti sabittir. */
export function createGrass(count) {
  const blade = new THREE.InstancedBufferGeometry();
  const SEG = 3;
  const verts = [], idx = [];
  for (let i = 0; i <= SEG; i++) {
    const t = i / SEG;
    if (i === SEG) verts.push(0, 1, 0);
    else verts.push(-0.5 * (1 - t * 0.55), t, 0, 0.5 * (1 - t * 0.55), t, 0);
  }
  for (let i = 0; i < SEG - 1; i++) { const a = i * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
  idx.push((SEG - 1) * 2, (SEG - 1) * 2 + 1, SEG * 2);
  blade.setAttribute('position', new THREE.Float32BufferAttribute(verts, 3));
  blade.setAttribute('normal', new THREE.Float32BufferAttribute(verts.map((_, i) => (i % 3 === 1 ? 1 : 0)), 3));
  blade.setIndex(idx);
  const rng = makeRng(9);
  const data = new Float32Array(count * 4);
  for (let i = 0; i < count; i++) data.set([rng() * GRASS_FIELD, rng() * GRASS_FIELD, rng(), rng()], i * 4);
  blade.setAttribute('aData', new THREE.InstancedBufferAttribute(data, 4));
  blade.instanceCount = count;

  const mat = new THREE.MeshStandardMaterial({ side: THREE.DoubleSide, roughness: 0.75 });
  mat.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, {
      uTime: U.uTime, uWind: U.uWind, uHeight: U.uHeight, uNoise: U.uNoise, uPlayer: U.uPlayer, uSnow: U.uSnow, uWet: U.uWet,
    });
    s.vertexShader = s.vertexShader
      .replace('#include <common>', `#include <common>
        attribute vec4 aData; uniform float uTime, uWind; uniform sampler2D uHeight, uNoise; uniform vec3 uPlayer;
        varying vec3 vBlade;
        vec3 gPos; vec3 gNor;
        void bladeTransform() {
          vec2 base = aData.xy + floor((uPlayer.xz - aData.xy) / ${GRASS_FIELD.toFixed(1)} + 0.5) * ${GRASS_FIELD.toFixed(1)};
          vec4 hm = texture2D(uHeight, (base / ${WORLD.toFixed(1)} + 0.5) * ${(GRID / (GRID + 1)).toFixed(6)} + ${(0.5 / (GRID + 1)).toFixed(6)});
          float dist = distance(base, uPlayer.xz);
          float keep = step(aData.z * 0.95 + 0.03, hm.g) * smoothstep(${(GRASS_FIELD / 2).toFixed(1)}, ${(GRASS_FIELD / 2 - 6).toFixed(1)}, dist);
          vec4 n = texture2D(uNoise, base * 0.03);
          float tall = mix(0.24, 0.95, pow(aData.w, 2.2)) * (0.55 + n.r * 0.95) * keep;
          float ang = aData.z * 40.0;
          float width = mix(0.022, 0.045, aData.w) * (1.0 + dist * 0.045);
          vec2 dir = vec2(cos(ang), sin(ang));
          float t = position.y;
          vec4 gust = texture2D(uNoise, base * 0.012 - vec2(uTime * 0.045, uTime * 0.02) * (0.6 + uWind));
          float bend = 0.28 + aData.w * 0.3;
          vec2 lean = vec2(-dir.y, dir.x) * bend + vec2(0.85, 0.35) * (gust.r - 0.3) * uWind * 1.5
            + vec2(sin(uTime * 5.0 + ang), cos(uTime * 4.1 + ang)) * 0.06 * uWind;
          vec2 away = base - uPlayer.xz; float al = length(away);
          lean += away / max(al, 0.05) * smoothstep(0.9, 0.2, al) * 1.3;
          lean *= tall * t * t;
          gPos = vec3(base.x + dir.x * position.x * width, hm.r + tall * t - dot(lean, lean) * 0.3 / max(tall, 0.1), base.y + dir.y * position.x * width);
          gPos.xz += lean;
          if (keep < 0.02) gPos = vec3(0.0, -500.0, 0.0);
          gNor = normalize(vec3(-lean.x * 0.7 + dir.x * position.x * 0.8, 1.0, -lean.y * 0.7 + dir.y * position.x * 0.8));
          vBlade = vec3(t, n.g, aData.w);
        }`)
      .replace('#include <beginnormal_vertex>', 'bladeTransform(); vec3 objectNormal = gNor;')
      .replace('#include <begin_vertex>', 'vec3 transformed = gPos;');
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vBlade; uniform float uSnow, uWet;')
      .replace('#include <map_fragment>', `
        vec3 gc = mix(vec3(0.055, 0.065, 0.028), vec3(0.21, 0.19, 0.095), vBlade.x * 0.6 + vBlade.y * 0.5);
        gc = mix(gc, vec3(0.27, 0.22, 0.14), step(0.8, vBlade.z) * 0.6);
        gc *= 0.18 + 0.82 * vBlade.x;
        gc = mix(gc, vec3(0.55, 0.6, 0.68), uSnow * smoothstep(0.55, 1.0, vBlade.x) * 0.8);
        diffuseColor.rgb = gc;`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = mix(0.85, 0.42, uWet);')
      // İki yüzde aynı normal: çim yere göre aydınlanır.
      .replace('#include <normal_fragment_begin>', 'vec3 normal = normalize(vNormal); vec3 nonPerturbedNormal = normal;');
  };
  const mesh = new THREE.Mesh(blade, mat);
  mesh.frustumCulled = false;
  mesh.receiveShadow = true;
  return mesh;
}
