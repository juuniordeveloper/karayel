// Yağmur ve kar: tamamı GPU'da hareket eden, kamerayı izleyen parçacık hacmi.
import * as THREE from 'three';
import { U } from './shared.js';

const BOX = 26;

function precipitation({ count, snow }) {
  const geo = new THREE.InstancedBufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute([-1, 0, 0, 1, 0, 0, 1, 1, 0, -1, 1, 0], 3));
  geo.setIndex([0, 1, 2, 0, 2, 3]);
  const seeds = new Float32Array(count * 4);
  for (let i = 0; i < seeds.length; i++) seeds[i] = Math.random();
  geo.setAttribute('aSeed', new THREE.InstancedBufferAttribute(seeds, 4));
  geo.instanceCount = count;
  const mat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending,
    uniforms: {
      ...U, uAmount: { value: 0 }, uRoof: { value: 0 },
      uTorchPos: { value: new THREE.Vector3() }, uTorchDir: { value: new THREE.Vector3(0, 0, -1) }, uTorchPower: { value: 0 },
      uAmbient: { value: new THREE.Color(0.05, 0.06, 0.08) },
    },
    vertexShader: `
      attribute vec4 aSeed; uniform float uTime, uWind, uAmount, uFlash, uTorchPower, uRoof;
      uniform vec3 uTorchPos, uTorchDir, uAmbient; varying vec2 vUv; varying vec3 vC;
      void main() {
        vec3 vel = ${snow ? 'vec3(1.6 * uWind, -1.5, 0.7 * uWind)' : 'vec3(3.2 * uWind, -17.0, 1.4 * uWind)'};
        vec3 p = aSeed.xyz * ${BOX.toFixed(1)} + vel * uTime * (0.8 + aSeed.w * 0.4);
        ${snow ? 'p.xz += vec2(sin(uTime * 0.9 + aSeed.w * 40.0), cos(uTime * 0.7 + aSeed.x * 40.0)) * 0.7;' : ''}
        p = mod(p - cameraPosition, ${BOX.toFixed(1)}) - ${(BOX / 2).toFixed(1)};
        vec3 w = p + cameraPosition;
        float d = length(p);
        vec3 V = p / d;
        vec3 axis = ${snow ? 'vec3(0.0, 1.0, 0.0)' : 'normalize(vel)'};
        vec3 side = normalize(cross(axis, V));
        ${snow
    ? 'vec3 upv = cross(V, side); w += (side * position.x + upv * (position.y - 0.5) * 2.0) * (0.018 + aSeed.w * 0.02);'
    : 'w += side * position.x * (0.0035 + d * 0.0005) - axis * position.y * (0.35 + aSeed.w * 0.45);'}
        vUv = vec2(position.x, position.y);
        vec3 L = w - uTorchPos; float l = length(L);
        float cone = smoothstep(0.84, 0.97, dot(L / l, uTorchDir)) * uTorchPower / (1.0 + l * l * 0.06);
        float show = step(aSeed.w, uAmount) * smoothstep(0.6, 1.6, d) * smoothstep(${(BOX / 2).toFixed(1)}, ${(BOX / 3).toFixed(1)}, d);
        if (uRoof > 0.5) show *= smoothstep(3.6, 4.6, length(p.xz));
        vC = (uAmbient + uFlash * 0.35 + vec3(1.0, 0.9, 0.75) * cone * ${snow ? '0.9' : '0.5'}) * show;
        gl_Position = projectionMatrix * viewMatrix * vec4(w, 1.0);
      }`,
    fragmentShader: `
      varying vec2 vUv; varying vec3 vC;
      void main() {
        float a = ${snow ? 'smoothstep(1.0, 0.2, length(vec2(vUv.x, vUv.y * 2.0 - 1.0)))' : '(1.0 - abs(vUv.x)) * smoothstep(0.0, 0.3, vUv.y) * smoothstep(1.0, 0.5, vUv.y) * 0.6'};
        gl_FragColor = vec4(vC * a, a);
      }`,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.frustumCulled = false;
  mesh.renderOrder = 5;
  mesh.visible = false;
  return mesh;
}

export class Weather {
  constructor(scene, quality) {
    this.rain = precipitation({ count: quality.rain, snow: false });
    this.snow = precipitation({ count: Math.round(quality.rain * 0.7), snow: true });
    scene.add(this.rain, this.snow);
    this.nextStrike = 8;
    this.pulses = [];
    this.storm = 0;
    this.onThunder = () => {};
  }

  set({ rain = 0, snow = 0, storm = 0 }) {
    this.rain.material.uniforms.uAmount.value = rain;
    this.snow.material.uniforms.uAmount.value = snow;
    this.rain.visible = rain > 0;
    this.snow.visible = snow > 0;
    this.storm = storm;
    this.nextStrike = 5 + Math.random() * 8;
  }

  strike(power = 1) {
    const now = U.uTime.value;
    this.pulses = [0, 0.09, 0.22].map((o, i) => ({ at: now + o + Math.random() * 0.04, power: power * [0.7, 1, 0.55][i] }));
    const distance = 0.3 + Math.random() * 1.8;
    this.onThunder(distance, power);
  }

  update(dt, torch, sheltered) {
    const now = U.uTime.value;
    if (this.storm > 0) {
      this.nextStrike -= dt;
      if (this.nextStrike <= 0) {
        this.nextStrike = (5 + Math.random() * 16) / this.storm;
        this.strike(0.6 + Math.random() * 0.6);
      }
    }
    U.uFlash.value = this.pulses.reduce((sum, p) => sum + (now < p.at ? 0 : p.power * Math.exp(-(now - p.at) * 9)), 0);
    for (const mesh of [this.rain, this.snow]) {
      const u = mesh.material.uniforms;
      u.uTorchPos.value.copy(torch.position);
      u.uTorchDir.value.copy(torch.direction);
      u.uTorchPower.value = torch.power;
      u.uRoof.value = sheltered ? 1 : 0;
    }
  }
}
