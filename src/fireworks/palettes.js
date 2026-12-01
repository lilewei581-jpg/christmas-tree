import { THREE } from '../engine/three.js';

export function createFireworkPalettes() {
  return [
    { main: new THREE.Color(0xffb703), mid: new THREE.Color(0xfb8500), tip: new THREE.Color(0xffedd5) }, // 香槟暖金
    { main: new THREE.Color(0xff5e7e), mid: new THREE.Color(0xffb703), tip: new THREE.Color(0xffe4e6) }, // 珊瑚玫瑰金
    { main: new THREE.Color(0x34d399), mid: new THREE.Color(0xfde047), tip: new THREE.Color(0xd1fae5) }, // 翡翠薄荷金
    { main: new THREE.Color(0xf97316), mid: new THREE.Color(0xf43f5e), tip: new THREE.Color(0xfef3c7) }  // 落日琥珀红
  ];

}
