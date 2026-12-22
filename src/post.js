// Son işleme: MSAA HDR sahne → hacimsel ışık + AO (yarım çözünürlük) → bloom → kompozit.
import * as THREE from 'three';
import { U } from './shared.js';

const FULLSCREEN = 'varying vec2 vUv; void main() { vUv = position.xy * 0.5 + 0.5; gl_Position = vec4(position.xy, 0.0, 1.0); }';

const DEPTH_GLSL = `
  uniform sampler2D tDepth; uniform mat4 uInvProj, uCamWorld; uniform vec3 uCam;
  vec3 viewPos(vec2 uv, float z) { vec4 p = uInvProj * vec4(uv * 2.0 - 1.0, z * 2.0 - 1.0, 1.0); return p.xyz / p.w; }
  float ign(vec2 p) { return fract(52.9829189 * fract(dot(p, vec2(0.06711056, 0.00583715)))); }
`;

const VOLUME_FRAG = `
  varying vec2 vUv; ${DEPTH_GLSL}
  uniform sampler2D uNoise; uniform float uTime, uWind, uFrame, uFogDensity, uFogHeight, uMist, uAO, uFlash;
  uniform vec3 uBeamPos, uBeamDir, uBeamColor; uniform float uBeamPower, uBeamCos;
  uniform vec3 uTorchPos, uTorchDir; uniform float uTorchPower, uTorchCos;
  uniform vec3 uMistColor; uniform vec2 uTexel, uRatio; uniform mat4 uProj;
  #define STEPS_BEAM 14
  float noiseAt(vec3 p) {
    vec2 w = vec2(uTime * 0.018, uTime * 0.007) * (0.5 + uWind);
    return texture2D(uNoise, p.xz * 0.016 + p.y * vec2(0.013, 0.021) - w).r * 0.65 + texture2D(uNoise, p.xz * 0.055 + p.y * 0.04 - w * 2.2).g * 0.35;
  }
  // Işın-koni kesişimi: [t0, t1]
  vec2 coneRange(vec3 ro, vec3 rd, vec3 A, vec3 D, float c, float far) {
    vec3 co = ro - A; float dv = dot(rd, D), cd = dot(co, D), cc = c * c;
    float a = dv * dv - cc, b = 2.0 * (dv * cd - dot(rd, co) * cc), k = cd * cd - dot(co, co) * cc;
    float disc = b * b - 4.0 * a * k;
    if (abs(a) < 1e-5) a = 1e-5;
    if (disc < 0.0) return a > 0.0 ? vec2(0.0, far) : vec2(1.0, 0.0);
    float s = sqrt(disc), t0 = (-b - s) / (2.0 * a), t1 = (-b + s) / (2.0 * a);
    if (t0 > t1) { float tmp = t0; t0 = t1; t1 = tmp; }
    vec2 r;
    if (a < 0.0) { r = vec2(t0, t1); if (cd + 0.5 * (t0 + t1) * dv < 0.0) return vec2(1.0, 0.0); }
    else r = dv > 0.0 ? vec2(t1, far) : vec2(0.0, t0);
    return vec2(max(r.x, 0.0), min(r.y, far));
  }
  void main() {
    // Yarım çözünürlükte örnek, tam çözünürlük pikselinin ortasına oturtulur (AO bantlaşmasın).
    vec2 vUv = (floor(gl_FragCoord.xy * uRatio) + 0.5) * uTexel;
    float z = texture2D(tDepth, vUv).r;
    vec3 vp = viewPos(vUv, z);
    float dist = length(vp);
    vec3 rd = normalize((uCamWorld * vec4(vp, 0.0)).xyz);
    float far = min(dist, 320.0);
    float jitter = fract(ign(gl_FragCoord.xy) + uFrame * 0.61803);
    vec3 light = vec3(0.0);

    if (uBeamPower > 0.001) {
      vec2 r = coneRange(uCam, rd, uBeamPos, uBeamDir, uBeamCos, far);
      if (r.y > r.x) {
        float dt = (r.y - r.x) / float(STEPS_BEAM), acc = 0.0;
        for (int i = 0; i < STEPS_BEAM; i++) {
          vec3 p = uCam + rd * (r.x + (float(i) + jitter) * dt);
          vec3 L = p - uBeamPos; float l = length(L); float ca = dot(L / l, uBeamDir);
          float edge = smoothstep(uBeamCos, 1.0, ca); edge = edge * edge * 1.5 + pow(edge, 9.0) * 2.0;
          float n = noiseAt(p);
          acc += edge * (0.35 + n * 1.3) / (1.0 + l * 0.05 + l * l * 0.0006);
        }
        light += uBeamColor * min(acc * dt, 60.0) * uBeamPower * 0.034 * (0.5 + min(uFogDensity * 45.0, 1.1));
      }
    }
    if (uTorchPower > 0.001) {
      float reach = min(dist, 26.0), dt = reach / 6.0, acc = 0.0;
      for (int i = 0; i < 6; i++) {
        vec3 p = uCam + rd * ((float(i) + jitter) * dt + 0.05);
        vec3 L = p - uTorchPos; float l = length(L);
        float ca = smoothstep(uTorchCos - 0.02, 1.0, dot(L / l, uTorchDir));
        acc += ca * ca * (0.3 + noiseAt(p * 2.5) * 1.4) / (1.6 + l * l * 0.12);
      }
      light += vec3(1.0, 0.88, 0.7) * acc * dt * uTorchPower * (0.012 + uFogDensity * 0.9);
    }
    if (uMist > 0.0) {
      float reach = min(dist, 60.0), dt = reach / 7.0, acc = 0.0;
      for (int i = 0; i < 7; i++) {
        float t = (float(i) + jitter) * dt; vec3 p = uCam + rd * t;
        float n = smoothstep(0.42, 0.75, noiseAt(p * 1.6));
        acc += n * exp(-max(p.y - uFogHeight, 0.0) * 0.35) * exp(-t * 0.02);
      }
      light += uMistColor * acc * dt * uMist * 0.03 * (1.0 + uFlash * 6.0);
    }

    float ao = 1.0;
    if (uAO > 0.0 && dist < 60.0) {
      vec3 dx = viewPos(vUv + vec2(uTexel.x, 0.0), texture2D(tDepth, vUv + vec2(uTexel.x, 0.0)).r) - vp;
      vec3 dx2 = vp - viewPos(vUv - vec2(uTexel.x, 0.0), texture2D(tDepth, vUv - vec2(uTexel.x, 0.0)).r);
      vec3 dy = viewPos(vUv + vec2(0.0, uTexel.y), texture2D(tDepth, vUv + vec2(0.0, uTexel.y)).r) - vp;
      vec3 dy2 = vp - viewPos(vUv - vec2(0.0, uTexel.y), texture2D(tDepth, vUv - vec2(0.0, uTexel.y)).r);
      vec3 n = normalize(cross(abs(dx.z) < abs(dx2.z) ? dx : dx2, abs(dy.z) < abs(dy2.z) ? dy : dy2));
      float radius = 0.55, occ = 0.0, a0 = jitter * 6.2832;
      for (int i = 0; i < 9; i++) {
        float fi = (float(i) + 0.5) / 9.0, an = a0 + float(i) * 2.39996;
        vec2 o = vec2(cos(an), sin(an)) * sqrt(fi) * radius * uProj[1][1] * 0.5 / -vp.z; o.x *= uProj[0][0] / uProj[1][1];
        o = clamp(o, -0.2, 0.2);
        vec3 q = viewPos(vUv + o, texture2D(tDepth, vUv + o).r) - vp;
        float ql = dot(q, q);
        occ += max(dot(q, n) - 0.025 - 0.0008 * -vp.z, 0.0) / (ql + 0.02) * smoothstep(radius * radius * 2.0, 0.0, ql);
      }
      ao = clamp(1.0 - occ * 0.2 * uAO, 0.0, 1.0);
      ao = mix(ao, 1.0, smoothstep(30.0, 60.0, dist));
    }
    gl_FragColor = vec4(light, ao);
  }`;

const DOWN_FRAG = `
  varying vec2 vUv; uniform sampler2D tMap; uniform vec2 uTexel; uniform float uFirst;
  vec3 tap(vec2 o) { vec3 c = texture2D(tMap, vUv + o * uTexel).rgb; c = min(c, vec3(24.0));
    if (uFirst > 0.5) { float l = max(c.r, max(c.g, c.b)); c *= smoothstep(0.55, 1.6, l) / (1.0 + l * 0.12); } return c; }
  void main() { gl_FragColor = vec4(tap(vec2(0.0)) * 0.25 + (tap(vec2(-1.0)) + tap(vec2(1.0)) + tap(vec2(1.0, -1.0)) + tap(vec2(-1.0, 1.0))) * 0.125
    + (tap(vec2(2.0, 0.0)) + tap(vec2(-2.0, 0.0)) + tap(vec2(0.0, 2.0)) + tap(vec2(0.0, -2.0))) * 0.0625, 1.0); }`;

const UP_FRAG = `
  varying vec2 vUv; uniform sampler2D tMap, tBase; uniform vec2 uTexel; uniform float uMix;
  void main() { vec3 c = vec3(0.0);
    c += texture2D(tMap, vUv + uTexel * vec2(-1.0, 0.0)).rgb * 2.0 + texture2D(tMap, vUv + uTexel * vec2(1.0, 0.0)).rgb * 2.0;
    c += texture2D(tMap, vUv + uTexel * vec2(0.0, -1.0)).rgb * 2.0 + texture2D(tMap, vUv + uTexel * vec2(0.0, 1.0)).rgb * 2.0;
    c += texture2D(tMap, vUv + uTexel).rgb + texture2D(tMap, vUv - uTexel).rgb + texture2D(tMap, vUv + uTexel * vec2(1.0, -1.0)).rgb + texture2D(tMap, vUv + uTexel * vec2(-1.0, 1.0)).rgb;
    c += texture2D(tMap, vUv).rgb * 4.0;
    gl_FragColor = vec4(texture2D(tBase, vUv).rgb + c / 16.0 * uMix, 1.0); }`;

const COMPOSITE_FRAG = `
  varying vec2 vUv; ${DEPTH_GLSL}
  uniform sampler2D tScene, tVolume, tBloom, uNoise;
  uniform vec2 uVolTexel, uRes; uniform float uTime, uFogDensity, uFogHeight, uFogFalloff, uFlash, uWet, uFrame;
  uniform vec3 uFogColor, uFogMoon, uMoonDir, uTint;
  uniform float uExposure, uInsanity, uHurt, uFade, uGrain, uLens, uSat, uBright, uBeamGlare;
  vec3 aces(vec3 x) {
    x = mat3(0.59719, 0.076, 0.0284, 0.35458, 0.90834, 0.13383, 0.04823, 0.01566, 0.83777) * x;
    vec3 a = x * (x + 0.0245786) - 0.000090537, b = x * (0.983729 * x + 0.4329510) + 0.238081;
    return clamp(mat3(1.60475, -0.10208, -0.00327, -0.53108, 1.10813, -0.07276, -0.07367, -0.00605, 1.07602) * (a / b), 0.0, 1.0);
  }
  float lin(float z) { return -viewPos(vec2(0.5), z).z; }
  // Derinliğe duyarlı büyütme: ışık huzmesi nesne kenarından taşmaz.
  vec4 volume(vec2 uv, float d) {
    vec4 acc = vec4(0.0); float ws = 0.0;
    for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) {
      vec2 o = uv + vec2(float(x), float(y)) * uVolTexel;
      float dd = lin(texture2D(tDepth, o).r);
      float w = exp(-abs(dd - d) / (0.15 + d * 0.06)) * (x == 0 && y == 0 ? 1.4 : 1.0) + 1e-4;
      acc += texture2D(tVolume, o) * w; ws += w;
    }
    return acc / ws;
  }
  void main() {
    vec2 uv = vUv; vec2 c = uv - 0.5; float r2 = dot(c, c);
    // Akıl kaybı: ekran soluklanır, kenarlar akar.
    if (uInsanity > 0.01) {
      float n = texture2D(uNoise, uv * 0.6 + uTime * 0.03).r - 0.5;
      float m = texture2D(uNoise, uv * 0.8 - uTime * 0.025).g - 0.5;
      uv += vec2(n, m) * uInsanity * (0.012 + r2 * 0.09);
      uv -= c * sin(uTime * 1.3) * 0.012 * uInsanity;
    }
    // Mercekteki damlalar
    if (uLens > 0.01) {
      vec2 g = uv * vec2(uRes.x / uRes.y, 1.0) * 9.0; g.y += uTime * 0.12; vec2 id = floor(g);
      vec4 h = texture2D(uNoise, (id + 0.5) / 256.0); vec2 q = fract(g) - 0.5 - (h.xy - 0.5) * 0.7;
      float life = fract(uTime * 0.18 + h.a); float rad = (0.05 + h.g * 0.13) * smoothstep(0.0, 0.08, life) * (1.0 - life);
      float on = step(1.0 - uLens * 0.35, h.a); float k = smoothstep(rad, rad * 0.3, length(q)) * on;
      uv -= q * k * 0.35;
    }
    float z = texture2D(tDepth, uv).r;
    vec3 vp = viewPos(uv, z); float dist = length(vp);
    vec3 rd = normalize((uCamWorld * vec4(vp, 0.0)).xyz);
    float ca = (0.0011 + uInsanity * 0.005 + uHurt * 0.006) * r2 * 4.0;
    vec3 col = vec3(texture2D(tScene, uv + c * ca).r, texture2D(tScene, uv).g, texture2D(tScene, uv - c * ca).b);
    vec4 vol = volume(uv, -vp.z);
    col *= mix(1.0, vol.a, 1.0);
    // Yükseklik sisi (analitik)
    float isSky = step(0.99999, z);
    float fd = mix(dist, 420.0, isSky);
    float k = uFogFalloff; float y0 = uCam.y - uFogHeight;
    float dy = rd.y * fd * k; float integ = abs(dy) > 1e-3 ? (1.0 - exp(-dy)) / dy : 1.0;
    float od = uFogDensity * exp(-max(y0, -6.0) * k) * fd * integ + uFogDensity * 0.18 * fd * (1.0 - isSky);
    vec3 wp = uCam + rd * min(fd, 70.0);
    od *= 0.7 + 0.6 * texture2D(uNoise, wp.xz * 0.006 + wp.y * 0.01 - uTime * 0.004).r;
    float T = exp(-od);
    vec3 fog = uFogColor + uFogMoon * pow(max(dot(rd, uMoonDir), 0.0), 6.0) + uFlash * vec3(0.16, 0.19, 0.26);
    col = col * T + fog * (1.0 - T) + vol.rgb;
    col += texture2D(tBloom, uv).rgb * 0.13;
    col *= uExposure;
    col = aces(col * 1.25);
    // Renk: gölgeler petrol mavisi, ışıklar sıcak.
    float l = dot(col, vec3(0.2126, 0.7152, 0.0722));
    col = mix(vec3(l), col, uSat * (1.0 - uInsanity * 0.45));
    col *= mix(uTint, vec3(1.04, 1.0, 0.94), smoothstep(0.0, 0.55, l));
    col = pow(max(col, 0.0), vec3(1.0 / (2.2 * uBright)));
    float vig = smoothstep(0.95, 0.2, r2 * (1.55 + uInsanity * 1.5 + uHurt));
    col *= mix(0.25, 1.0, vig);
    col = mix(col, vec3(0.34, 0.012, 0.01) * (0.4 + l), uHurt * smoothstep(0.03, 0.42, r2 + (texture2D(uNoise, uv * 0.7).b - 0.5) * 0.22));
    float g = fract(sin(dot(gl_FragCoord.xy + fract(uTime) * 61.0, vec2(12.9898, 78.233))) * 43758.5453) - 0.5;
    col += g * uGrain * (1.15 - l) + (ign(gl_FragCoord.xy) - 0.5) / 255.0;
    gl_FragColor = vec4(col * (1.0 - uFade), 1.0);
  }`;

const BLOOM_LEVELS = 6;

export class Post {
  constructor(renderer, quality) {
    this.renderer = renderer;
    this.quality = quality;
    this.scene = new THREE.Scene();
    this.cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    const tri = new THREE.BufferGeometry();
    tri.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3));
    this.quad = new THREE.Mesh(tri);
    this.quad.frustumCulled = false;
    this.scene.add(this.quad);
    const v = () => new THREE.Vector3();
    this.shared = {
      ...U, tDepth: { value: null }, uInvProj: { value: new THREE.Matrix4() }, uProj: { value: new THREE.Matrix4() },
      uCamWorld: { value: new THREE.Matrix4() }, uCam: { value: v() }, uFrame: { value: 0 },
      uFogDensity: { value: 0.01 }, uFogHeight: { value: 3 }, uFogFalloff: { value: 0.09 },
      uFogColor: { value: new THREE.Color() }, uFogMoon: { value: new THREE.Color() }, uMoonDir: { value: v() },
      uBeamPos: { value: v() }, uBeamDir: { value: new THREE.Vector3(1, 0, 0) }, uBeamColor: { value: new THREE.Color(1, 0.8, 0.52) },
      uBeamPower: { value: 0 }, uBeamCos: { value: 0.97 },
      uTorchPos: { value: v() }, uTorchDir: { value: new THREE.Vector3(0, 0, -1) }, uTorchPower: { value: 0 }, uTorchCos: { value: 0.9 },
      uMist: { value: quality.mist ? 1 : 0 }, uMistColor: { value: new THREE.Color(0.1, 0.13, 0.17) }, uAO: { value: quality.ao ? 1 : 0 },
    };
    const mat = (fragmentShader, uniforms) => new THREE.ShaderMaterial({ vertexShader: FULLSCREEN, fragmentShader, uniforms, depthTest: false, depthWrite: false });
    this.volumeMat = mat(VOLUME_FRAG, { ...this.shared, uTexel: { value: new THREE.Vector2() }, uRatio: { value: new THREE.Vector2() } });
    this.downMat = mat(DOWN_FRAG, { tMap: { value: null }, uTexel: { value: new THREE.Vector2() }, uFirst: { value: 0 } });
    this.upMat = mat(UP_FRAG, { tMap: { value: null }, tBase: { value: null }, uTexel: { value: new THREE.Vector2() }, uMix: { value: 1 } });
    this.look = {
      uExposure: { value: 1.35 }, uInsanity: { value: 0 }, uHurt: { value: 0 }, uFade: { value: 1 }, uGrain: { value: 0.045 },
      uLens: { value: 0 }, uSat: { value: 0.9 }, uTint: { value: new THREE.Vector3(0.86, 0.98, 1.1) }, uBright: { value: 1 },
    };
    this.compositeMat = mat(COMPOSITE_FRAG, {
      ...this.shared, ...this.look, tScene: { value: null }, tVolume: { value: null }, tBloom: { value: null },
      uVolTexel: { value: new THREE.Vector2() }, uRes: { value: new THREE.Vector2() },
    });
    this.targets = [];
  }

  setSize(w, h) {
    this.targets.forEach((t) => t.dispose());
    const hdr = (tw, th, opts = {}) => {
      const t = new THREE.WebGLRenderTarget(Math.max(1, tw), Math.max(1, th), { type: THREE.HalfFloatType, depthBuffer: false, ...opts });
      this.targets.push(t);
      return t;
    };
    this.targets = [];
    const depthTexture = new THREE.DepthTexture(w, h, THREE.UnsignedIntType);
    this.main = hdr(w, h, { depthBuffer: true, samples: this.quality.msaa, depthTexture });
    const s = this.quality.volumeScale;
    this.volume = hdr(Math.round(w * s), Math.round(h * s));
    this.down = [];
    this.up = [];
    for (let i = 0; i < BLOOM_LEVELS; i++) {
      const f = 2 ** (i + 1);
      this.down.push(hdr(Math.floor(w / f), Math.floor(h / f)));
      if (i < BLOOM_LEVELS - 1) this.up.push(hdr(Math.floor(w / f), Math.floor(h / f)));
    }
    this.volumeMat.uniforms.uTexel.value.set(1 / w, 1 / h);
    this.volumeMat.uniforms.uRatio.value.set(w / this.volume.width, h / this.volume.height);
    this.compositeMat.uniforms.uVolTexel.value.set(1 / this.volume.width, 1 / this.volume.height);
    this.compositeMat.uniforms.uRes.value.set(w, h);
  }

  pass(material, target) {
    this.quad.material = material;
    this.renderer.setRenderTarget(target);
    this.renderer.render(this.scene, this.cam);
  }

  bloom() {
    const d = this.downMat.uniforms;
    let src = this.main;
    this.down.forEach((t, i) => {
      d.tMap.value = src.texture;
      d.uTexel.value.set(1 / src.width, 1 / src.height);
      d.uFirst.value = i === 0 ? 1 : 0;
      this.pass(this.downMat, t);
      src = t;
    });
    const u = this.upMat.uniforms;
    for (let i = BLOOM_LEVELS - 2; i >= 0; i--) {
      u.tMap.value = src.texture;
      u.tBase.value = this.down[i].texture;
      u.uTexel.value.set(1 / src.width, 1 / src.height);
      this.pass(this.upMat, this.up[i]);
      src = this.up[i];
    }
    return src.texture;
  }

  render(scene, camera) {
    const { shared, renderer } = this;
    renderer.setRenderTarget(this.main);
    renderer.render(scene, camera);
    shared.tDepth.value = this.main.depthTexture;
    shared.uProj.value.copy(camera.projectionMatrix);
    shared.uInvProj.value.copy(camera.projectionMatrixInverse);
    shared.uCamWorld.value.copy(camera.matrixWorld);
    shared.uCam.value.setFromMatrixPosition(camera.matrixWorld);
    shared.uFrame.value = (shared.uFrame.value + 1) % 64;
    this.pass(this.volumeMat, this.volume);
    const c = this.compositeMat.uniforms;
    c.tBloom.value = this.bloom();
    c.tScene.value = this.main.texture;
    c.tVolume.value = this.volume.texture;
    this.pass(this.compositeMat, null);
  }
}
