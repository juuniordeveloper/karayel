// Birden çok shader'ın ortak kullandığı uniform'lar.
import * as THREE from 'three';

export const U = {
  uTime: { value: 0 },
  uWind: { value: 1 },
  uWet: { value: 0 },
  uSnow: { value: 0 },
  uNoise: { value: null },
  uHeight: { value: null },
  uFlash: { value: 0 },
  uPlayer: { value: new THREE.Vector3() },
};
