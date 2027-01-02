import * as THREE from 'three';
import { G } from '../core/glsl.js';
import { skyU } from '../world/sky.js';
import { lerp, clamp, smooth } from '../core/util.js';
import { L, band, still, sand } from '../world/river.js';
import { Weather, SEA } from './weather.js';
import { moonAge } from './almanac.js';

const base = {
  top: '#141f3c', mid: '#3e5080', low: '#b89aa6', midH: 0.32, sunAz: 0, sunEl: 0.02, sun: '#ffb890', glow: 0.8,
  light: '#8fa0c8', lightAz: 0.6, lightEl: 0.7, amb: '#5a6a98', gnd: '#1c2438', fog: 0.0042, mistH: 10, mist: 0.65, snow: 0, frost: 0, wind: 1, ink: '#0e1422',
  moonAz: 0, moonEl: -0.15, moonP: 0.5, moonSize: 0.05, moonCol: '#fff2d8', moonA: 1, cloud: 0.5, cloudCol: '#c8b8c8', stars: 0.4, galaxy: 0, galRot: 0, aurora: 0,
  deep: '#0c1c2c', shallow: '#23485a', wave: 1, glit: 1, glitCol: '#ffe8c0', reflK: 1, mirror: 0, foam: '#d8e4f0', trail: 0, trailCol: '#b0d0ff', alive: 0, sea: 0,
  fogP: 0.55, fogN: 0, hill: 0.2, steam: 0, halo: 0, curt: 0, curtAz: 0, curtW: 0.3, rain: 0, wet: 0, night: 0, rainbow: 0, petal: 0, leaf: 0, flake: 0, fly: 0, dust: 0, shadow: 0.85, ray: 0.3, ao: 0.9,
  exposure: 1, bloom: 0.75, sat: 1.05, tint: '#ffffff', paper: 0.32, edge: 0.28, vig: 0.5, pulse: '#ffd8a0',
};
const E = o => ({ ...base, ...o });

/** 白昼的底子：天光足，阴影清楚，不发暗 */
const D = o => E({ top: '#5a93cf', mid: '#a4c6e2', low: '#e6ebe4', midH: 0.34, sun: '#fff0cc', glow: 0.7, light: '#fff0d6', amb: '#9db4d2', gnd: '#5c6450', moonA: 0, moonEl: -0.3, stars: 0, cloud: 0.7, cloudCol: '#ffffff', deep: '#2c5560', shallow: '#6f9a90', glit: 0, glitCol: '#fff0c8', wave: 0.7, fog: 0.0018, mist: 0.35, mistH: 9, ray: 0.35, shadow: 0.9, exposure: 1.12, bloom: 0.45, sat: 1.1, vig: 0.28, paper: 0.25, edge: 0.18, ...o });
const NIGHT = { night: 1, moonAz: 0.12 };
/**
 * 各处调好的画意：[位置, 画意]。季节、花叶、积雪、水色由河段决定；
 * 时辰（TIMES）和天气（weather.js）自己走，与河段随意相遇。
 */
export const SKY = [
  [0, D({ top: '#7fa6d4', mid: '#e2c8cc', low: '#ffdcb8', midH: 0.3, sunAz: 0.42, sunEl: 0.09, sun: '#ffc890', glow: 1, light: '#ffdcb4', lightAz: 0.42, lightEl: 0.42, amb: '#b0b8d4', gnd: '#6a6664', cloudCol: '#ffe4d0', cloud: 0.6, deep: '#3c5c68', shallow: '#86a4a0', fog: 0.0034, mist: 0.82, mistH: 12, exposure: 1.2, bloom: 0.55, ray: 0.45, fly: 0 })],
  [120, D({ top: '#6a9fd4', mid: '#bcd2e2', low: '#f6e6d4', sunAz: 0.55, sunEl: 0.42, light: '#ffeccb', lightAz: 0.6, lightEl: 0.66, fog: 0.0022, mist: 0.5, petal: 0.7 })],
  [290, D({ sunAz: 0.7, sunEl: 0.8, lightAz: 0.75, lightEl: 0.85, petal: 1, wind: 1.1 })],
  [405, D({ top: '#7898b8', mid: '#b4c4cc', low: '#e4e6dc', sunAz: 0.8, sunEl: 0.9, light: '#f4ecd8', lightAz: 0.8, lightEl: 0.95, amb: '#9fb0c2', cloud: 0.95, cloudCol: '#d8dee2', rain: 0.32, wet: 0.7, petal: 0.55, rainbow: 0.2, ray: 0.2, shadow: 0.7, mist: 0.5 })],
  [462, D({ top: '#5f95c8', mid: '#a8cad8', low: '#e8f0e0', sunAz: 0.8, sunEl: 1, lightAz: 0.7, lightEl: 1.05, light: '#fdf4d4', wet: 0.75, rainbow: 1, petal: 0.1, cloud: 0.8 })],
  [545, D({ top: '#5c9cc4', mid: '#a6cebc', low: '#dcecc8', sunAz: 0.4, sunEl: 1.1, lightAz: 0.35, lightEl: 1.1, light: '#f6f6c8', amb: '#8fb29c', gnd: '#4a6040', deep: '#22483c', shallow: '#5c8c66', wet: 0.35, mist: 0.5, ray: 0.4, dust: 1, wind: 1.3, cloud: 0.5 })],
  [650, D({ top: '#5a8cc4', mid: '#c2ccc8', low: '#fbe2b4', sunAz: 0.1, sunEl: 0.42, sun: '#ffd890', glow: 0.9, lightAz: 0.05, lightEl: 0.5, light: '#ffe2ac', amb: '#a4aec0', dust: 0.3, wave: 0.8 })],
  [742, D({ top: '#4c62a0', mid: '#e09478', low: '#ec9660', midH: 0.33, sunAz: -0.08, sunEl: 0.1, sun: '#ee6030', glow: 0.42, lightAz: -0.1, lightEl: 0.36, light: '#f4a878', amb: '#a48ca4', gnd: '#5a4a48', cloud: 0.8, cloudCol: '#ff9e78', deep: '#33404c', shallow: '#6c6c70', glit: 0.9, glitCol: '#ff9a58', moonAz: -0.08, moonEl: 0.1, moonA: 1, moonSize: 0.05, moonCol: '#ffd9a0', ray: 0.55, exposure: 1.1, bloom: 0.38, night: 0.25 })],
  [806, E({ top: '#3a4468', mid: '#8a7080', low: '#c89884', midH: 0.34, sunAz: -0.1, sunEl: 0.0, sun: '#e08860', glow: 0.6, light: '#c8a898', lightAz: -0.1, lightEl: 0.5, amb: '#7c80a0', gnd: '#3c3c48', moonA: 0, moonEl: -0.02, moonAz: -0.08, stars: 0, cloud: 0.95, cloudCol: '#a88c90', deep: '#22303e', shallow: '#546468', glit: 0, wave: 0.7, fog: 0.004, mist: 0.6, rain: 0.12, wet: 0.3, wind: 1.6, night: 0.45, ray: 0, exposure: 1.12 })],
  [868, E({ top: '#33404e', mid: '#5c707c', low: '#96a4a4', midH: 0.36, sunEl: -0.05, sun: '#c8c0b0', glow: 0.25, light: '#aebfc8', lightAz: 0.2, lightEl: 0.8, amb: '#72869a', gnd: '#34423e', moonA: 0, moonEl: -0.2, stars: 0, cloud: 0.95, cloudCol: '#7c8a96', deep: '#1a2e36', shallow: '#486864', glit: 0, wave: 0.6, fog: 0.0058, mist: 0.75, rain: 0.92, wet: 1, wind: 1.8, shadow: 0.45, ray: 0, exposure: 1.16, sat: 1.12, night: 0.6 })],
  [945, E({ top: '#2e3a58', mid: '#5c6888', low: '#a49aa4', midH: 0.34, sunEl: -0.04, sun: '#d8a898', glow: 0.4, light: '#a4aecc', lightAz: 0.2, lightEl: 0.7, amb: '#6a7aa0', gnd: '#30384a', moonA: 0, moonEl: -0.2, stars: 0, cloud: 0.85, cloudCol: '#8c8a9c', deep: '#182a3c', shallow: '#40606c', glit: 0, wave: 0.55, fog: 0.0046, mist: 0.7, rain: 0.35, wet: 1, wind: 1.1, shadow: 0.5, ray: 0, exposure: 1.18, night: 0.75, fly: 0.2 })],
  [1015, E({ top: '#16204c', mid: '#4c4a88', low: '#c88498', midH: 0.28, sunAz: 0, sunEl: -0.03, sun: '#e88888', glow: 0.7, light: '#a49cd8', lightAz: 0.2, lightEl: 0.6, amb: '#646cac', gnd: '#282c4a', moonAz: 0.12, moonEl: -0.12, moonA: 0, stars: 0.45, cloud: 0.5, cloudCol: '#a078a4', deep: '#141e40', shallow: '#345078', glit: 0, wave: 0.5, fog: 0.0036, mist: 0.6, wet: 0.7, shadow: 0.55, exposure: 1.2, fly: 1, night: 0.9 })],
  [1110, E({ top: '#101a40', mid: '#38508c', low: '#a88ca8', sunEl: -0.08, sun: '#c89ca0', glow: 0.35, light: '#a8b4e0', lightAz: 0.12, lightEl: 0.4, amb: '#5a6cac', gnd: '#262c4c', moonEl: 0.035, moonSize: 0.07, moonCol: '#ffdca0', stars: 0.5, cloud: 0.4, cloudCol: '#9a90b0', deep: '#0e1e3c', shallow: '#2a4c70', glit: 1.1, glitCol: '#ffdc9c', wave: 0.65, fog: 0.0028, mist: 0.5, exposure: 1.24, fly: 0.7, wet: 0.2, ...NIGHT })],
  [1225, E({ top: '#0c1838', mid: '#2c4c8c', low: '#8098c0', sunEl: -0.12, sun: '#a8b8e8', glow: 0.3, light: '#c0d0ff', lightAz: 0.12, lightEl: 0.5, amb: '#5470ac', gnd: '#1e2a48', moonEl: 0.2, moonSize: 0.062, moonCol: '#fff4dc', stars: 0.6, cloud: 0.4, cloudCol: '#a0b0d4', deep: '#0a1c38', shallow: '#245078', glit: 1.2, glitCol: '#ffeccc', wave: 0.7, fog: 0.0025, mist: 0.45, exposure: 1.26, ray: 0.35, wind: 1.3, fly: 0.15, ...NIGHT })],
  [1400, E({ top: '#0a1430', mid: '#243c68', low: '#6a7490', midH: 0.34, sunEl: -0.14, sun: '#9a98b0', glow: 0.3, light: '#a4b8e4', lightAz: 0.1, lightEl: 0.62, amb: '#485c8c', gnd: '#282a3c', moonEl: 0.42, moonSize: 0.046, moonCol: '#f4f2ea', stars: 0.7, cloud: 0.35, cloudCol: '#8490ac', deep: '#0a1628', shallow: '#1f3c54', glit: 0.6, glitCol: '#ffe8c0', wave: 0.55, fog: 0.003, mist: 0.6, exposure: 1.32, bloom: 0.8, ...NIGHT })],
  [1510, E({ top: '#121c3e', mid: '#34507c', low: '#98909c', midH: 0.33, sunAz: 0.35, sunEl: -0.06, sun: '#d8a090', glow: 0.4, light: '#a0b4dc', lightAz: 0.3, lightEl: 0.6, amb: '#54689a', gnd: '#2c2e40', moonEl: 0.5, moonSize: 0.044, moonA: 0.6, moonCol: '#f4f2ea', stars: 0.4, cloud: 0.4, cloudCol: '#a094a8', deep: '#102038', shallow: '#2c4a60', glit: 0.2, wave: 0.5, fog: 0.0036, mist: 0.75, mistH: 9, exposure: 1.3, frost: 0.4, leaf: 0.4, night: 0.8, moonAz: 0.12 })],
  [1592, D({ top: '#7a94ba', mid: '#d4b8b0', low: '#ffd0a0', midH: 0.3, sunAz: 0.3, sunEl: 0.08, sun: '#ffb878', glow: 1, light: '#ffd0a0', lightAz: 0.35, lightEl: 0.42, amb: '#a8a8c0', gnd: '#64544c', cloudCol: '#ffd8bc', cloud: 0.6, deep: '#3a4a54', shallow: '#847c70', fog: 0.0036, mist: 0.8, mistH: 10, exposure: 1.15, ray: 0.5, frost: 0.5, leaf: 1, night: 0.2, bloom: 0.55, moonAz: 0.12, moonEl: 0.5, moonA: 0 })],
  [1668, D({ top: '#8a9aac', mid: '#c0c4c6', low: '#e2dcd0', sunAz: 0.4, sunEl: 0.35, sun: '#ffe4c0', glow: 0.5, light: '#e8dcc8', lightAz: 0.4, lightEl: 0.65, amb: '#a0a8b8', gnd: '#66605a', cloud: 0.9, cloudCol: '#c4c8cc', deep: '#46565e', shallow: '#84908c', fog: 0.0034, mist: 0.75, frost: 0.4, leaf: 0.8, flake: 0.06, shadow: 0.7, ray: 0.15, sat: 1, exposure: 1.18, wind: 1.4 })],
  [1755, D({ top: '#a4b0be', mid: '#ccd2d8', low: '#e6e6e2', midH: 0.4, sunEl: 0.6, sun: '#ffffff', glow: 0.15, light: '#dce0e8', lightAz: 0.4, lightEl: 0.85, amb: '#a4aebc', gnd: '#767c84', cloud: 0.8, cloudCol: '#ccd2d8', deep: '#54646e', shallow: '#8e9ca2', snow: 0.65, fog: 0.005, mist: 0.85, mistH: 14, flake: 0.8, shadow: 0.5, ray: 0, wave: 0.45, exposure: 1.2, bloom: 0.2, sat: 0.95, vig: 0.24, night: 0.15, ink: '#1c2028', edge: 0.35, leaf: 0 })],
  [1880, D({ top: '#b0bcc8', mid: '#d6dbe0', low: '#ebeae5', midH: 0.4, sunEl: 0.6, sun: '#ffffff', glow: 0.12, light: '#e0e4ec', lightAz: 0.3, lightEl: 0.9, amb: '#a8b2c0', gnd: '#808890', cloud: 0.5, cloudCol: '#d4d9de', deep: '#5c6c78', shallow: '#97a4aa', snow: 1, fog: 0.0056, mist: 0.9, mistH: 15, flake: 1, shadow: 0.45, ray: 0, wave: 0.35, exposure: 1.17, bloom: 0.15, sat: 0.95, vig: 0.24, night: 0.3, ink: '#1c2028', edge: 0.45, wind: 0.8 })],
  [1960, D({ top: '#6a86b4', mid: '#c0c4d8', low: '#ffd6c0', midH: 0.32, sunAz: -0.2, sunEl: 0.08, sun: '#ffc0a0', glow: 0.7, light: '#ffdccc', lightAz: -0.25, lightEl: 0.42, amb: '#9caacc', gnd: '#70788c', cloud: 0.5, cloudCol: '#ffd8d0', deep: '#4a5c78', shallow: '#8c9cb0', snow: 1, fog: 0.0026, mist: 0.5, flake: 0.12, shadow: 0.8, ray: 0.35, wave: 0.35, exposure: 1.1, bloom: 0.4, night: 0.5, moonAz: 0, moonEl: -0.3 })],
  /* 雪薄了，露出戈壁；再往前是沙 */
  [2035, D({ top: '#4f8ccc', mid: '#a9c6da', low: '#f0e2c6', midH: 0.3, sunAz: 0.3, sunEl: 0.5, light: '#ffeccc', lightAz: 0.5, lightEl: 0.55, amb: '#a8b4c8', gnd: '#8a7458', cloud: 0.35, deep: '#3c5c60', shallow: '#8c9a84', snow: 0.1, fog: 0.0016, mist: 0.3, mistH: 7, wave: 0.55, wind: 1.1, exposure: 1.06, bloom: 0.34, sat: 1.06 })],
  [2130, D({ top: '#4a86cc', mid: '#b4c8d2', low: '#f6dfb8', midH: 0.28, sunAz: 0.2, sunEl: 0.3, sun: '#ffd898', glow: 0.8, light: '#ffdfae', lightAz: 0.55, lightEl: 0.42, amb: '#a6aec6', gnd: '#96744c', cloud: 0.25, cloudCol: '#fff0dc', deep: '#3a5a58', shallow: '#9a9a78', fog: 0.0013, mist: 0.2, mistH: 6, wave: 0.5, wind: 1, exposure: 1.04, bloom: 0.34, sat: 1.06 })],
  [2270, D({ top: '#4c7cc0', mid: '#c4bcc0', low: '#f8cf9c', midH: 0.28, sunAz: -0.1, sunEl: 0.14, sun: '#ffb870', glow: 0.8, light: '#ffcf98', lightAz: 0.5, lightEl: 0.36, amb: '#a8a4c0', gnd: '#8e6c4c', cloud: 0.25, cloudCol: '#ffe0c0', deep: '#30545c', shallow: '#7c9488', fog: 0.0014, mist: 0.24, mistH: 6, wave: 0.3, mirror: 0.3, galaxy: 0.34, galRot: 0.1, exposure: 1.05, bloom: 0.36, sat: 1.06, night: 0.2 })],
  [2435, E({ top: '#101c48', mid: '#3a508c', low: '#b48ca4', midH: 0.3, sunAz: -0.2, sunEl: -0.04, sun: '#d898a8', glow: 0.5, light: '#98a8dc', lightAz: -0.1, lightEl: 0.7, amb: '#586ca8', gnd: '#2c3658', moonA: 0, moonEl: -0.3, stars: 0.8, galaxy: 0.12, cloud: 0.25, cloudCol: '#a08cb0', deep: '#142448', shallow: '#345480', wave: 0.3, mirror: 0.35, glit: 0, snow: 0.02, fog: 0.0026, mist: 0.4, exposure: 1.22, night: 1 })],
  [2520, E({ top: '#070d28', mid: '#182858', low: '#4a5890', midH: 0.35, sun: '#7888c8', glow: 0.3, sunEl: -0.12, light: '#90a4e4', lightEl: 0.9, lightAz: 0, amb: '#40508c', gnd: '#1a2040', moonA: 0, moonEl: -0.3, stars: 1, galaxy: 0.47, galRot: 0.15, cloud: 0.1, cloudCol: '#4a5890', deep: '#060c22', shallow: '#142650', wave: 0.2, mirror: 0.85, glit: 0, trail: 0.5, trailCol: '#a8c8ff', fog: 0.0018, mist: 0.25, exposure: 1.26, bloom: 0.95, edge: 0.1, sat: 1.15, night: 1, snow: 0.05 })],
  [2625, E({ top: '#060b22', mid: '#14204c', low: '#3a4888', midH: 0.3, sun: '#8890d8', glow: 0.25, sunEl: -0.1, light: '#a0b0f0', lightEl: 0.9, lightAz: 0.2, amb: '#48589c', gnd: '#242a58', moonA: 0, moonEl: -0.3, stars: 1.15, galaxy: 0.8, galRot: 0.5, cloud: 0.05, cloudCol: '#4a5890', deep: '#050a20', shallow: '#102048', wave: 0.14, mirror: 0.95, glit: 0, trail: 0.7, trailCol: '#b8d0ff', fog: 0.0018, mist: 0.2, exposure: 1.24, bloom: 0.95, edge: 0.08, sat: 1.1, night: 1 })],
  [2705, E({ top: '#2c447c', mid: '#8a86b4', low: '#f4b8a4', midH: 0.3, sunAz: 0.4, sunEl: 0.0, sun: '#ffa888', glow: 0.7, light: '#d0b8d0', lightAz: 0.4, lightEl: 0.5, amb: '#8088b8', gnd: '#48486a', moonA: 0, moonEl: -0.3, stars: 0.3, galaxy: 0.15, galRot: 0.6, cloud: 0.5, cloudCol: '#f0b4b0', deep: '#243c58', shallow: '#5c7c90', wave: 0.4, mirror: 0.3, glit: 0, trail: 0.1, fog: 0.003, mist: 0.65, exposure: 1.18, bloom: 0.7, night: 0.5 })],
];

const dir = (az, el) => new THREE.Vector3(Math.sin(az) * Math.cos(el), Math.sin(el), -Math.cos(az) * Math.cos(el));
const COLS = new Set(['top', 'mid', 'low', 'sun', 'light', 'amb', 'gnd', 'ink', 'moonCol', 'cloudCol', 'deep', 'shallow', 'glitCol', 'foam', 'trailCol', 'tint', 'pulse']);

const OCHRE = new THREE.Color('#dcb47c'), OCHREL = OCHRE.r * 0.21 + OCHRE.g * 0.71 + OCHRE.b * 0.08;
const P = SKY.map(([s, o]) => { const r = {}; for (const k in o) r[k] = COLS.has(k) ? new THREE.Color(o[k]) : o[k]; return [s, r]; });


/* 时辰的底色：拿各处最好的那一刻来，串成一昼夜 */
const at = (s, o = {}) => ({ ...SKY.find(q => q[0] === s)[1], ...o });
const TIMES = [
  [1.6, at(2625, { galaxy: 0.5, moonEl: 0.62, moonAz: 0.12, moonSize: 0.044 })],
  [3.4, at(2520, { galaxy: 0.3, moonEl: 0.62 })],
  /* 日出：靛青天边一线橙红 → 半天粉紫 → 太阳出来满河金 → 天转蓝，水边还留着暖。中间不许混成一片米灰 */
  [4.6, at(2705, { top: '#22376f', mid: '#6a6cae', low: '#e88f86', moonEl: 0.62, night: 0.62, mist: 0.5, fog: 0.0026 })],
  [5.4, at(0, { top: '#3f62b4', mid: '#c28cae', low: '#ff9a6c', midH: 0.34, sunEl: 0.03, sun: '#ff8a58', glow: 0.75, light: '#f6b4a0', amb: '#9a98c8', cloudCol: '#ff9f98', cloud: 0.7, mist: 0.5, fog: 0.0022, exposure: 1.14, night: 0.2 })],
  [6.2, at(0, { top: '#4480d0', mid: '#c4b2c6', low: '#ffbe84', midH: 0.21, sunEl: 0.1, sun: '#ffa458', glow: 0.62, light: '#ffd09a', amb: '#a2aed4', cloudCol: '#ffc8a4', cloud: 0.6, mist: 0.46, fog: 0.002, exposure: 1.14 })],
  [7, at(120, { top: '#4488d2', mid: '#a9cbe6', low: '#ffdca4', midH: 0.26, sunEl: 0.25, light: '#ffe2b4', cloudCol: '#fff0dc', mist: 0.4, fog: 0.0018 })],
  [8, at(120, { mist: 0.38 })],
  [10, at(290)],
  [14, at(290, { sunAz: 0.3, lightAz: 0.25, sunEl: 0.9 })],
  [16.3, at(650, { moonEl: 0.32, moonAz: -0.08, moonCol: '#ffe6b0' })],
  /* 日落：先是金，再是橙红与粉紫，最后一线余烬压在靛青底下 */
  [17.3, at(650, { top: '#467cc4', mid: '#c9b6b8', low: '#ffc676', midH: 0.26, sunEl: 0.2, sun: '#ffb050', glow: 0.7, light: '#ffcf8c', amb: '#a4a6c6', cloudCol: '#ffd6a0', cloud: 0.7, mist: 0.46, moonA: 0 })],
  [18, at(742, { top: '#426cba', mid: '#a890ae', low: '#ffa064', midH: 0.26, sun: '#ff7a3c', glow: 0.5, light: '#f8b080', fog: 0.0022, mist: 0.5, amb: '#9c90ba', cloudCol: '#ff9a7c' })],
  [18.5, at(742, { top: '#2a4a90', mid: '#7d6c9e', low: '#f0845f', midH: 0.28, sunEl: 0.01, sun: '#f0603c', glow: 0.5, light: '#dc98a0', fog: 0.0024, mist: 0.5, amb: '#7c84b6', cloudCol: '#ea8480', stars: 0.15, night: 0.5 })],
  [19.1, at(1015, { top: '#182c68', mid: '#4c5494', low: '#d68a84', midH: 0.24, mist: 0.46, fog: 0.003 })],
  [20.1, at(1110)],
  [21.7, at(1225)],
  [23.6, at(1400)],
];
const T = TIMES.map(([h, o]) => { const r = {}; for (const k in o) r[k] = COLS.has(k) ? new THREE.Color(o[k]) : o[k]; return [h, r]; });
const mixTo = (c, a, b, q) => { const k = q * q * (3 - 2 * q); for (const n in c) { if (c[n].isColor) c[n].lerpColors(a[n], b[n], k); else c[n] = lerp(a[n], b[n], k); } };
const tint = o => { for (const k in o) o[k] = new THREE.Color(o[k]); return o; }, ROSE = tint({ top: '#5468b4', mid: '#c090b4', low: '#f4b0a0', light: '#f0b0a4', amb: '#a49ac0', cloudCol: '#f0a4b4' }), PEARL = tint({ top: '#5c86cc', mid: '#dcb0bc', low: '#ffc294', light: '#ffd6b0', amb: '#a8aed2', cloudCol: '#ffc4b4' });
const hump = (h, m, w) => { const d = Math.abs(h - m); return Math.exp(-(d * d) / (w * w)); }, SNOWAMB = [new THREE.Color('#aab6c8'), new THREE.Color('#5f74aa')];
/** 清晨、正午、黄昏、夜 */
const STOPS = [6.1, 12.2, 17.8, 22];
/** 各处最好看的时辰 */
const BEST = [[0, 5.8], [70, 7.6], [290, 10], [440, 13], [600, 15.6], [650, 17.5], [742, 17.9], [790, 15.5], [1000, 19], [1080, 20.2], [1200, 21.7], [1335, 22.6], [1500, 5.9], [1640, 8], [1740, 10], [1960, 17.2], [2040, 16.6], [2100, 17.6], [2230, 18.3], [2410, 19.3], [2455, 2.4], [2690, 4.8]];
const hourOf = s => { let r = 5.8; for (const [q, h] of BEST) if (s >= q) r = h; return r; };
/** 月亮一夜只走一道缓弧：傍晚在低处淡淡浮出来，半夜最高，天亮前在另一边淡去 */
const MLOW = new THREE.Color('#ffdca4'), MHIGH = new THREE.Color('#f6f2e6');
/** 月相：0 朔 0.25 上弦 0.5 望 0.75 下弦。头一夜照今天的农历，往后一夜换一副模样；上弦月入夜已在高处、夜半先落，下弦月迟迟才升 */
const PHASES = [0.13, 0.2, 0.28, 0.36, 0.44, 0.5, 0.55, 0.63, 0.72, 0.82], lit = p => 0.5 - 0.5 * Math.cos(p * Math.PI * 2);
const moonAt = (h, k, c, p = 0.5) => { const q = h < 12 ? h + 24 : h, x = clamp((q - 17.4 - (p - 0.5) * (p < 0.5 ? 14 : 8)) / 13), u = Math.sin(Math.PI * x); c.moonEl = 0.07 + 0.37 * u; c.moonAz = -0.05 + 0.32 * x; c.moonSize = lerp(0.062, 0.046, u); c.moonCol.lerpColors(MLOW, MHIGH, smooth(0.1, 0.7, u)); c.moonA = smooth(17.9, 19.4, q) * (1 - smooth(28.7, 30, q)) * smooth(0, 0.28, u) * k; c.moonP = p; };
/** 调画面时用：网址后加 ?h=18.2&w=snow 把时辰、天气停住 */
const DAY = 620;
export const HOLD = { h: null, w: null, k: null, air: null }; // k：雨雪雾多大；air：风多大

/** 每一处的主色与点缀：[位置, 主色, 点缀, 其余颜色留几成] */
const chroma = h => { const c = new THREE.Color(h), l = c.r * 0.2126 + c.g * 0.7152 + c.b * 0.0722; return new THREE.Vector3(c.r - l, c.g - l, c.b - l).normalize(); };
const BLUE = new THREE.Color('#3f62a4'), BLUEL = BLUE.r * 0.2126 + BLUE.g * 0.7152 + BLUE.b * 0.0722, TMP = new THREE.Color();
const HUES = [[0, '#f0b880', '#f08aa8', 0.8], [90, '#f07a9c', '#5c86a8', 0.6], [400, '#f07a9c', '#6c98a0', 0.62], [470, '#5c9a58', '#5c9a80', 0.7], [610, '#5c9a58', '#5c9a80', 0.7], [670, '#d0a060', '#7a9a60', 0.7], [750, '#f08a50', '#f07a90', 0.62], [850, '#f0708c', '#5a9a70', 0.6], [990, '#f0708c', '#d09050', 0.66], [1080, '#4a6cb0', '#ff9440', 0.5], [1310, '#4a6cb0', '#ff9440', 0.5], [1420, '#ff8038', '#3c5ca4', 0.66], [1510, '#f07c38', '#5c78a0', 0.6], [1680, '#f07c38', '#c8a470', 0.55], [1760, '#d03038', '#8098c8', 0.45], [1950, '#d03038', '#8098c8', 0.5], [2040, '#d8a25c', '#5c88b8', 0.74], [2300, '#e0a058', '#4c74b0', 0.74], [2490, '#3c58a8', '#ffa050', 0.62], [2690, '#4c60b0', '#a888d8', 0.8]].map(([s, a, b, m]) => [s, chroma(a), chroma(b), m]);

/** 环境：河段 × 时辰 × 天气，处处连续 */
export class Env {
  constructor(engine, water) { this.engine = engine; const w = water.u, p = engine.post; this.cur = {}; for (const k in P[0][1]) { const v = P[0][1][k]; this.cur[k] = v.isColor ? v.clone() : v; }
    this.map = { top: G.uSkyTop, mid: G.uSkyMid, low: G.uSkyLow, midH: G.uMidH, sun: G.uSunCol, glow: G.uGlow, light: G.uLightCol, amb: G.uAmbCol, gnd: G.uGndCol, fog: G.uFogD, mistH: G.uMistH, mist: G.uMistA, snow: G.uSnow, frost: G.uFrost, wind: G.uWind, rain: G.uRain, wet: G.uWet, ink: G.uInkCol, pulse: G.uPulseCol, night: G.uNight,
      moonSize: skyU.uMoonSize, moonCol: skyU.uMoonCol, moonA: skyU.uMoonA, moonP: skyU.uMoonP, cloud: skyU.uCloud, cloudCol: skyU.uCloudCol, stars: skyU.uStars, galaxy: skyU.uGalaxy, halo: skyU.uHalo, aurora: skyU.uAurora, rainbow: skyU.uRainbow,
      deep: w.uDeep, shallow: w.uShallow, wave: w.uWave, glit: w.uGlit, glitCol: w.uGlitCol, reflK: w.uReflK, mirror: w.uMirror, foam: w.uFoamCol, trail: w.uTrail, trailCol: w.uTrailCol, alive: w.uAlive, sea: w.uSea,
      exposure: p.uExposure, bloom: p.uBloom, sat: p.uSat, tint: p.uTint, paper: p.uPaper, edge: p.uEdge, vig: p.uVig };
    this.wx = new Weather(); this.lun = Math.min(9, Math.floor(moonAge() * 10)); this.hour = 6; this.rate = 1; this.tone = 0; const copy = () => Object.fromEntries(Object.entries(this.cur).map(([k, v]) => [k, v.isColor ? v.clone() : v])); this.pl = copy(); this.tg = copy(); this.at(0); this.apply();
  }
  /** 到了某处，先是那里最好看的时辰和天气，之后就各走各的 */
  natural(s) { this.aim = null; this.hour = hourOf(s) + (Math.random() - 0.5) * 0.5; this.rate = 0.88 + Math.random() * 0.3; this.tone = Math.random(); this.mk = 1; this.mh = this.hour; this.wx.natural(s); }
  /** 一昼夜约十分钟：晨昏走得慢些，正午快些 */
  /** 拨到下一个时辰：天光像延时摄影一样流过去，十来秒走完 */
  next() { const h = this.aim ? this.aim.to : this.hour, to = STOPS.find(q => q > h + 0.6) ?? STOPS[0], D = ((to - this.hour) % 24 + 24) % 24; this.aim = { from: this.hour, D, to, t: 0, T: 6 + 0.45 * D }; return to; }
  /** 中秋是满月 */
  get phase() { return this.full ? 0.5 : PHASES[this.lun]; }
  tick(dt, s) { const h9 = this.hour; SEA.tick(dt); if (HOLD.h != null) this.hour = HOLD.h; else if (this.aim) { const a = this.aim, h0 = this.hour; a.t += dt; this.hour = (a.from + a.D * smooth(0, 1, a.t / a.T)) % 24; if (h0 > this.hour) this.tone = Math.random(); if (a.t >= a.T) this.aim = null; } else { const h = this.hour, v = 1 - 0.32 * (hump(h, 6, 1.6) + hump(h, 18.2, 1.8)) + 0.75 * hump(h, 12, 3.6); this.hour = (h + dt * 24 / DAY * v * this.rate) % 24; if (h < 12 && this.hour >= 12 || h > this.hour) this.tone = Math.random(); } /* 拨时辰时月亮不跟着飞跑：先淡掉，到了再从新的地方浮出来 */ if (this.aim) { this.mk = Math.max(0, (this.mk ?? 1) - dt / 1.6); if (!this.mk) this.mh = this.aim.to; } else { if (this.mk > 0.999 || !this.mk) this.mh = this.hour; this.mk = Math.min(1, (this.mk ?? 1) + dt / 3); } if (h9 < 12 && this.hour >= 12) this.lun = (this.lun + 1) % PHASES.length; this.wx.tick(dt, s, this); }
  at(s, k2 = 0) {
    const c = this.cur, p = this.pl; this.time(this.hour, c); moonAt(this.mh ?? this.hour, this.mk ?? 1, c, this.phase); this.sample(s, p); if (SEA.sum > 0) { p.snow = SEA.mix(p.snow, [0, 0, 0, 0.95 - 0.52 * sand(s)]); p.frost = SEA.mix(p.frost, [0, 0, 0.06, 0.55]); p.petal = SEA.mix(p.petal, [Math.max(0.6, p.petal), 0, 0, 0]); p.leaf = SEA.mix(p.leaf, [0, 0, Math.max(0.75, p.leaf), 0]); } const w = SEA.w, us = G.uQtr.value; us.set(w[0], w[1], w[2], w[3]); const N = c.night, day = 1 - N;
    // 河段自己的：雪、花、叶、水的脾气；时辰相近时，也借它调好的水色和地色
    for (const k of ['snow', 'frost', 'petal', 'leaf', 'mirror', 'mistH', 'wave', 'alive', 'sea', 'galRot', 'wind']) c[k] = p[k];
    { /* 每天的霞色都不一样：有时金，有时粉紫 */ const h = this.hour, e = Math.exp(-((h - 18.1) ** 2) / 1.1) * this.tone, m = Math.exp(-((h - 5.8) ** 2) / 1.2) * (1 - this.tone); for (const k in ROSE) { c[k].lerp(ROSE[k], e * 0.42); c[k].lerp(PEARL[k], m * 0.6); } }
    const near = Math.pow(1 - Math.abs(p.night - N), 2); for (const k of ['deep', 'shallow', 'gnd', 'foam', 'ink']) c[k].lerp(p[k], 0.55 * near); c.amb.lerp(p.amb, 0.25 * near); c.mist = lerp(c.mist, p.mist, 0.4); c.fog = lerp(c.fog, p.fog, 0.35);
    const deep = smooth(0.8, 1, N); c.galaxy = c.galaxy * 0.4 + p.galaxy * deep; c.stars = c.stars * (1 + 0.4 * p.galaxy * deep); c.moonA *= 1 - smooth(0.1, 0.45, p.galaxy) * deep; c.glit *= 1 - 0.7 * p.galaxy * deep; c.trail = p.trail * N; c.trailCol.copy(p.trailCol); c.dust = p.dust * day; c.flake = 0.1 * smooth(0.5, 1, p.snow); c.rain = c.wet = c.rainbow = 0; c.steam = c.halo = c.curt = 0; c.fogP = 0.55; c.fogN = 0; c.hill = 0.12 + 0.3 * c.mist; c.paper = p.paper; c.edge = lerp(c.edge, p.edge, 0.5);
    if (p.snow > 0.05) { /* 雪地把天光托亮，夜里也是青白的 */ c.amb.lerp(SNOWAMB[N > 0.5 ? 1 : 0], 0.3 * p.snow); { const lowSun = hump(this.hour, 5.8, 1.6) * p.snow; c.exposure = lerp(c.exposure, Math.min(c.exposure, 1.08), p.snow * day) * (1 - 0.16 * lowSun); /* 正午的雪最亮：压一压直射的光，留住雪面的层次 */ const hi = p.snow * day * (1 - lowSun); c.light.multiplyScalar(1 - 0.3 * hi); c.bloom *= 1 - 0.45 * hi; c.exposure *= 1 - 0.1 * hi; c.bloom *= 1 - 0.5 * lowSun; c.glow *= 1 - 0.45 * lowSun; } c.sat = lerp(c.sat, 0.98, p.snow * 0.7); }
    c.fly = smooth(0.45, 0.9, N) * (1 - clamp(p.snow * 2)) * (0.25 + 0.75 * band(s, 60, 1290, 60));
    { const lo = band(s, 700, 1010, 40) * day; c.exposure *= 1 - 0.18 * lo; c.bloom *= 1 - 0.6 * lo; c.light.multiplyScalar(1 - 0.16 * lo); }
    c.fly = Math.max(c.fly, 0.9 * w[1] * smooth(0.45, 0.9, N)); this.hue(s); { /* 芦苇月夜只要蓝和一点橙：把暮色里的紫收一收，明暗不变 */ const k = 0.85 * band(s, 1070, 1300, 50) * smooth(0.3, 0.8, N); if (k > 0.01) for (const q of ['top', 'mid', 'low', 'deep', 'shallow', 'amb', 'light']) { const o = c[q], l = o.r * 0.2126 + o.g * 0.7152 + o.b * 0.0722; TMP.copy(BLUE).multiplyScalar(l / BLUEL); o.lerp(TMP, k * (q === 'light' ? 0.4 : q === 'low' ? 0.45 : 1)); } } { /* 月缺时地上暗一分、星星多一分 */ const f = lit(c.moonP); skyU.uMoonF.value = f; c.glit *= lerp(1, 0.15 + 0.85 * f, c.moonA); const d = (1 - f) * c.moonA * N; c.light.multiplyScalar(1 - 0.22 * d); c.stars *= 1 + 0.45 * d; } this.wx.paint(c, s, this); this.engine.post.uMute.value = lerp(this.engine.post.uMute.value, 1, 0.8 * (this.wx.fair || 0)); { /* 空水处多一层薄雾，远处退得更淡 */ const e = still(s); c.mist += 0.22 * e; c.hill += 0.12 * e; }
    { /* 大风天的沙漠：天边起一层黄，远处的沙山淡进去 */ const k = sand(s) * smooth(0.4, 0.95, this.wx.air) * (1 - clamp(c.rain * 2)) * (1 - clamp(p.snow * 2)); if (k > 0.01) { const l = o => o.r * 0.21 + o.g * 0.71 + o.b * 0.08; for (const [q, v] of [['low', 0.55], ['mid', 0.32], ['cloudCol', 0.4]]) c[q].lerp(TMP.copy(OCHRE).multiplyScalar(l(c[q]) / OCHREL), v * k); c.fog += 0.0034 * k; c.mist += 0.25 * k; } }
    { /* 水有动静：清晨、雨后、没风的间歇最平，像镜子；风一来就皱 */ const q = clamp(0.75 * hump(this.hour, 5.9, 1.5) + 0.8 * (this.wx.steam || 0) * (1 - c.rain) + 0.5 * (this.lull || 0)) * (1 - 0.8 * (this.breeze || 0)); this.calm = q; if (q > 0.01) { c.mirror = Math.max(c.mirror, lerp(c.mirror, 0.92, q * 0.85)); c.wave *= 1 - 0.55 * q; } }
    if (k2 > 0.001) { /* 零点的夜色，盖过此处的天光；雨雪花叶还是这里的 */ const n = this.tg; this.time(23.6, n); moonAt(23.6, 1, n); for (const k in c) { if (/^(snow|frost|rain|wet|petal|leaf|flake|fly|dust|wind|mist|mistH|mirror|wave)$/.test(k)) continue; if (c[k].isColor) c[k].lerp(n[k], k2); else c[k] = lerp(c[k], n[k], k2); } }
  }
  time(h, c) { h = ((h % 24) + 24) % 24; let i = T.length - 1; while (i >= 0 && T[i][0] > h) i--; const a = T[(i + T.length) % T.length], b = T[(i + 1) % T.length], h0 = i < 0 ? a[0] - 24 : a[0], h1 = i + 1 >= T.length ? b[0] + 24 : b[0]; mixTo(c, a[1], b[1], clamp((h - h0) / (h1 - h0))); }
  sample(s, c) { let i = P.length - 1; while (i > 0 && P[i][0] > s) i--; const [s0, a] = P[i], [s1, b] = i + 1 < P.length ? P[i + 1] : [P[0][0] + L, P[0][1]]; mixTo(c, a, b, clamp((s - s0) / (s1 - s0))); }
  /** 此处的主色交给调色那一步：不多画任何东西 */
  hue(s) { let i = HUES.length - 1; while (i > 0 && HUES[i][0] > s) i--; const a = HUES[i], b = HUES[(i + 1) % HUES.length], s1 = i + 1 < HUES.length ? b[0] : L, k = smooth(0, 1, (s - a[0]) / (s1 - a[0])), p = this.engine.post; p.uKeepA.value.lerpVectors(a[1], b[1], k).normalize(); p.uKeepB.value.lerpVectors(a[2], b[2], k).normalize(); p.uMute.value = lerp(a[3], b[3], k); }
  /** 雨要来了：好让天色先暗下来、雨点先落几颗 */
  rainAt() { return Math.max(this.cur.rain, 0.9 * this.wx.pre * (1 - clamp(this.pl.snow * 3))); }
  /** 天还暗着，高处先亮；暮色里高处最后暗。晴天才看得见 */
  alpen(c) {
    const h = this.hour, am = h < 12, k = am ? smooth(4.25, 4.55, h) * smooth(5.95, 5.3, h) : smooth(17.95, 18.35, h) * smooth(19.7, 19.35, h), t = am ? smooth(0, 1, (h - 4.15) / 1.4) : smooth(0, 1, (19.75 - h) / 1.4);
    G.uAlpen.value.set(lerp(128, 4, t), k > 0.001 ? k * (1 - clamp(c.rain * 3)) * smooth(0.95, 0.55, c.cloud) * smooth(0.02, 0.006, c.fog) : 0, t);
  }
  apply() { const c = this.cur, en = this.engine; this.alpen(c); en.wantShadow = c.shadow; en.rayK = c.ray; en.post.uAO.value = en.noAO ? 0 : c.ao; en.post.uAOF.value = c.fog * 1.6 + Math.max(0, c.mist - 0.3) * 0.02; en.rayDir = c.moonEl > 0.02 && c.moonA > 0.5 && c.sunEl < 0.05 ? skyU.uMoonDir.value : null; for (const k in this.map) { const u = this.map[k]; if (c[k].isColor) u.value.copy(c[k]); else u.value = c[k]; } G.uFogC.value.set(c.fogP, c.fogN, c.hill, c.steam); G.uCurt.value.set(c.curt, c.curtAz, c.curtW); G.uSunDir.value.copy(dir(c.sunAz, c.sunEl)); G.uLightDir.value.copy(dir(c.lightAz, c.lightEl)); skyU.uMoonDir.value.copy(dir(c.moonAz, c.moonEl)); }
}
