import { THREE } from '../engine/three.js';
import { diamondVertexShader, diamondFragmentShader } from '../shaders/diamondShaders.js';

export function createDiamondMaterial(pixelRatio) {
  return new THREE.ShaderMaterial({
    uniforms: { uTime: { value: 0 }, uPixelRatio: { value: pixelRatio } },
    vertexShader: diamondVertexShader, fragmentShader: diamondFragmentShader,
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending
  });
}
