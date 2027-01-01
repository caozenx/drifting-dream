import * as THREE from 'three';
import { V3, TAU, clamp, lerp, smooth, damp, angDiff, R, rr } from '../core/util.js';
import { fadeIn } from '../core/glsl.js';
import { rigMat, step } from '../world/rig.js';
import { make, beast, ready } from '../world/beasts.js';
import { wingPose } from '../world/pelican.js';
import { L, cx, hw, height } from '../world/river.js';
import { crest, damH, GAP } from '../world/dam.js';
import { Folk, cast } from '../world/folk.js';

const S = Math.sin, K = 0.001;
/** 一只眨眼似的小动作：平时 0，隔一阵快快地来一下 */
const tic = (t, ph, every, len) => { const q = (t + ph * 7.3) % every; return q < len ? S(q / len * Math.PI) : 0; };
const put = (a, x, y = 0, z = 0) => { a[0] = x; a[1] = y; a[2] = z; };

/* ———————— 姿势：把“走、吃、望、坐、卧、游”的分量化成每块骨头的转角 ———————— */
/** 四条腿的。a: v 速度 p 步子 graze sit lie look lookY tilt alert bound wag；q: 各家的身量 */
const quad = (a, t, q) => {
  const { r, o, k } = a.rig, W = a.w, v = a.v / a.rig.s, mv = clamp(v / 0.5), run = a.bound, A = clamp(0.2 + 0.15 * v, 0, q.A) * mv * (1 - run), trot = smooth(q.trot, q.trot * 1.3, v), up = 1 - Math.max(W.sit, W.lie), L0 = q.pace ? [0.1, 0.6, 0, 0.5] /* 驼步：同一边的前后腿一起迈 */ : [0.25 - 0.25 * trot, 0.75 - 0.25 * trot, 0, 0.5];
  const br = S(t * (1.7 + 2.2 * mv) + a.ph), pit = q.sitP * W.sit, B = a.p * TAU, fl = Math.max(0, S(B));
  a.lift = (-q.hip * 0.5 * W.sit - q.low * W.lie) * a.rig.s + (0.012 * Math.abs(S(a.p * TAU * (trot > 0.5 ? 1 : 2))) * mv * q.H + run * q.jump * fl) * a.rig.s; a.pit = run * 0.2 * Math.cos(B);
  put(r[0], pit, 0.03 * S(a.p * TAU) * mv * (1 - run), (0.02 + 0.035 * (q.pace || 0)) * S(a.p * TAU) * mv * (1 - run)); put(r[1], -0.16 * W.graze * q.bow - 0.1 * run * Math.cos(B), -0.05 * S(a.p * TAU) * mv * (1 - run), 0); put(k[1], 1 + 0.014 * br, 1 + 0.01 * br, 1);
  for (let i = 0; i < 4; i++) { const f = i < 2, b = 8 + i * 2, [s, fd] = step(a.p + L0[i], A, lerp(0.66, 0.5, trot)), j = run * (f ? 0.75 * S(B + 0.9) + 0.25 : -0.8 * S(B + 0.35) + 0.05), jf = run * (f ? clamp(S(B + 2.0)) : clamp(-S(B + 1.3))), sd = i & 1 ? 1 : -1;
    const st = f ? -pit : q.hSit - pit, sk = f ? 0 : q.hSit2, ly = f ? q.fLie : q.hLie, lk = f ? q.fLie2 : q.hLie2; put(r[b], (s + (f ? 0.5 : 0.3) * fd * mv * (1 - run) + j) * up + st * W.sit + ly * W.lie + (f ? 0.16 * W.graze * q.bow + (i ? -0.24 : 0.2) * W.graze * q.bow * (1 - mv) : 0), 0, sd * (f ? 0.03 : 0.12) * Math.max(W.sit, W.lie)); put(r[b + 1], (f ? -1.15 : 0.62) * fd * clamp(A * 3.2) * up + (f ? -1.5 : 0.8) * jf * up + sk * W.sit + lk * W.lie, 0, 0); }
  // 颈与头：低头吃、抬头望、左右看；走起来一点一点
  const g = W.graze, nib = g * (1 - mv) * S(t * 5.2 + a.ph) * (S(t * 0.8 + a.ph) > -0.2 ? 1 : 0.2), lk = a.look * (1 - 0.8 * g), nod = 0.035 * S(a.p * TAU * 2) * mv * (1 - run), up2 = W.alert * q.al;
  put(r[2], -q.g1 * g + up2 + nod - pit * 0.35 - W.nap * q.nap, lk * 0.34, 0); put(r[3], -q.g2 * g + up2 * 0.3 - pit * 0.25 - W.nap * q.nap * 0.4, lk * 0.33, 0); put(r[4], q.g3 * g - up2 * 1.1 - pit * 0.4 - nod + a.lookY * (1 - g) + 0.05 * nib + W.nap * q.nap * 0.5, lk * 0.4 + 0.1 * g * S(t * 0.9 + a.ph), a.tilt); put(o[2], 0, -q.reach * g, -q.reach * 0.6 * g);
  // 耳：各转各的
  const e1 = tic(t, a.ph, 3.7, 0.28), e2 = tic(t, a.ph + 2, 5.3, 0.25), eb = -q.ear * run; put(r[16], 0, -0.7 * e1 + 0.3 * W.alert + eb, 0.35 * e1); put(r[17], 0, 0.7 * e2 - 0.3 * W.alert - eb, -0.35 * e2);
};
const tails = {
  deer: (a, t) => { const { r, k } = a.rig, f = tic(t, a.ph, 4.1, 0.9); put(r[5], -0.5 * f * Math.abs(S(t * 16)) - 1.5 * a.w.flare, 0.5 * f * S(t * 19), 0); put(k[5], 1 + 0.5 * a.w.flare, 1 + 0.35 * a.w.flare, 1 + 0.5 * a.w.flare); },
  roe: (a) => { const f = a.w.flare; put(a.rig.r[5], 0); put(a.rig.k[5], 0.92 + 0.5 * f, 0.92 + 0.45 * f, 0.9 + 0.9 * f); },
  dog: (a, t) => { const { r } = a.rig, w = a.wag, q = S(t * 13 + a.ph), ly = Math.max(a.w.lie, 0) * 0.9 - w * 0.2; put(r[5], -1.1 * ly, 0.35 * w * q, 0.55 * w * q); put(r[6], 0.3 * ly, 0.2 * w * S(t * 13 + a.ph - 0.7), 0.3 * w * S(t * 13 + a.ph - 0.6)); put(r[7], 0.3 * ly, 0, 0.3 * w * S(t * 13 + a.ph - 1.1)); },
  camel: (a, t) => { const { r } = a.rig; put(r[5], 0.1 * tic(t, a.ph, 3.3, 0.8), 0, 0.3 * S(t * 1.2 + a.ph)); put(r[6], 0, 0, 0.35 * S(t * 1.2 + a.ph - 0.8)); put(r[7], 0, 0, 0.35 * S(t * 1.2 + a.ph - 1.5)); },
  fox: (a, t) => { const { r } = a.rig, up = a.w.sit * 0.72; put(r[5], 0.15 - up * 0.2 - 0.35 * a.bound, 0.5 * a.w.sit + 0.05 * S(t * 1.1), 0); put(r[6], 0.1 * S(t * 1.3 - 0.6) + 0.35 * up, 0.8 * a.w.sit, 0); put(r[7], 0.1 * S(t * 1.3 - 1.3), 0.7 * a.w.sit, 0); },
  tiger: (a, t) => { const { r } = a.rig, c = 0.5 + 0.5 * S(t * 0.31 + a.ph); put(r[5], 0.05 * S(t * 0.7), 0.16 * S(t * 1.1), 0); put(r[6], 0.12 * S(t * 0.9 - 0.8), 0.3 * S(t * 1.1 - 0.9), 0); put(r[7], 0.25 * c + 0.2 * S(t * 1.3 - 1.4), 0.5 * S(t * 1.1 - 1.9) + 0.4 * tic(t, a.ph, 2.9, 0.5), 0); },
};
const DEER = { A: 0.46, trot: 9, H: 0.8, hip: 0.8, low: 0.5, sitP: 0, hSit: 0, hSit2: 0, fLie: 1.2, fLie2: -2.5, hLie: 1.15, hLie2: 0.45, bow: 1, g1: 1.55, g2: 0.5, g3: 0.75, reach: 0.07, al: 0.16, jump: 0.34, ear: 0.5, nap: 0.3, duty: 0.66 };
const DOG = { ...DEER, trot: 2.0, H: 0.46, A: 0.55, hip: 0.43, low: 0.3, sitP: 0.72, hSit: 1.0, hSit2: 0.55, fLie: 1.45, fLie2: 0.1, hLie: 1.15, hLie2: 0.4, bow: 0.5, g1: 1.1, g2: 0.5, g3: 0.5, reach: 0.04, al: 0.15, jump: 0.2, ear: 0.7, nap: 0.85 };
const TIGER = { ...DEER, trot: 9, H: 0.72, A: 0.42, hip: 0.7, low: 0.45, fLie: 1.45, fLie2: 0.1, hLie: 1.1, hLie2: 0.4, bow: 0.3, g1: 0.5, g2: 0.3, g3: 0.3, reach: 0, al: 0.22, jump: 0.2, ear: 0.3, nap: 0.5 };

const CAMEL = { ...DEER, trot: 99, H: 0.95, A: 0.42, pace: 1, hip: 0.8, low: 0.5, bow: 0.12, g1: 0.75, g2: 1.75, g3: 1.0, reach: 0.02, al: 0.06, nap: 0.05, fLie: 1.35, fLie2: -2.65, hLie: 1.2, hLie2: 0.5 }, FOX = { ...DOG, trot: 1.2, A: 0.5, g1: 1.0 };
/** 跳鼠：只用两条后腿一蹦一蹦，落地时缩成一团，尾巴在后头甩着找平衡 */
const jerboaPose = (a, t) => { const { r, k } = a.rig, B = a.p * TAU, mv = clamp(a.v / 0.5), fl = Math.max(0, S(B)) * mv, sq = Math.max(0, -S(B)) * mv; a.lift = (0.16 * fl - 0.012 * sq) * a.rig.s; a.pit = 0.3 * Math.cos(B) * mv; put(r[0], 0.12 * (1 - mv)); put(r[1], 0); const br = S(t * 9 + a.ph); put(k[1], 1 + 0.03 * br, 1 + 0.02 * br, 1); put(r[2], 0, a.look * 0.3, 0); put(r[3], 0); put(r[4], 0.1 * S(t * 1.3 + a.ph), a.look * 0.6, a.tilt); for (const b of [8, 10]) { put(r[b], 0.5 + 0.2 * S(t * 11) * (1 - mv)); put(r[b + 1], 0.3); } for (const b of [12, 14]) { put(r[b], -0.9 * fl + 0.35 * sq); put(r[b + 1], 0.9 * fl - 0.4 * sq); } put(r[5], -0.25 * mv + 0.35 * S(B - 0.7) * mv, 0.12 * S(t * 0.9), 0); put(r[6], 0.3 * S(B - 1.3) * mv); put(r[7], 0.35 * S(B - 1.9) * mv); const e = tic(t, a.ph, 2.3, 0.2); put(r[16], 0.5 * mv, 0, 0.3 * e); put(r[17], 0.5 * mv, 0, -0.3 * tic(t, a.ph + 1, 3.1, 0.2)); };
/** 金雕：平伸着翅膀滑翔，隔一会儿才懒懒地扇两下 */
const eaglePose = (a, t) => { const { r } = a.rig, f = a.flap || 0; for (const b of [0, 1, 2, 3, 5, 10, 11, 12, 13]) put(r[b], 0); put(r[4], 0.1, 0.35 * S(t * 0.43 + a.ph), 0); a.lift = a.pit = 0; wings(a.rig, 1, 0.13 + 0.02 * S(t * 2.1) + 0.55 * f * S(t * 9), 0, 0.17 + 0.5 * f * S(t * 9 - 0.8)); put(r[14], 0, 0.1 * S(t * 0.7), 0.25 * S(t * 0.5 + 1)); fishOn(a.rig, false); };
/** 河狸：坐起来啃、四脚爬、在水里游 */
const beaverPose = (a, t) => {
  const { r, k } = a.rig, W = a.w, v = a.v / a.rig.s, mv = clamp(v / 0.3) * (1 - W.swim), up = W.sit, pit = 0.78 * up, gn = up * S(t * 15 + a.ph) * (S(t * 1.1 + a.ph) > -0.35 ? 1 : 0.1); a.lift = 0.02 * a.rig.s * Math.abs(S(a.p * TAU)) * mv; a.pit = 0;
  put(r[0], pit, 0.07 * S(a.p * TAU) * mv, 0); put(r[1], 0.12 * up, 0, 0); const br = S(t * 2.4 + a.ph); put(k[1], 1 + 0.02 * br, 1 + 0.015 * br, 1); put(r[2], -0.3 * up, a.look * 0.3, 0); put(r[3], -0.25 * up + 0.12 * W.swim, a.look * 0.3, 0); put(r[4], -0.3 * up + 0.14 * W.swim + 0.045 * gn, a.look * 0.3, 0.05 * up * S(t * 0.9));
  for (let i = 0; i < 4; i++) { const f = i < 2, b = 8 + i * 2, [s, fd] = step(a.p + [0.25, 0.75, 0, 0.5][i], 0.5 * mv, 0.6), pd = W.swim * S(t * 6.5 + (i & 1) * Math.PI); put(r[b], f ? s + 0.4 * fd * mv + 1.35 * up + 0.06 * gn - 0.9 * W.swim : s - pit - 0.7 * W.swim + 0.5 * pd, 0, f ? (i ? 1 : -1) * -0.35 * up : 0); put(r[b + 1], f ? 0.9 * up - 0.3 * W.swim : -0.5 * W.swim + 0.4 * pd, 0, 0); }
  const un = W.swim; put(r[5], -pit * 0.75 + 0.14 * un * S(t * 4.2) + 1.25 * a.slap, 0, 0); put(r[6], -pit * 0.12 + 0.24 * un * S(t * 4.2 - 0.9) + 0.25 * a.slap, 0.1 * S(t * 0.8) * (1 - un), 0); put(r[7], 0.28 * un * S(t * 4.2 - 1.7), 0, 0); const h = a.hold > 0.5 ? 1 : K; put(k[17], h, h, h); put(r[17], 0, 0, 0.1 * gn);
  /* 垒坝：低头拱，前爪一替一下地按 */ const st = W.stir; if (st > 0.01) { const q = t * 7 + a.ph; for (const [b, k2] of [[8, 0], [10, Math.PI]]) { const d = Math.max(0, S(q + k2)); r[b][0] += st * (0.55 - 0.75 * d); r[b + 1][0] += st * (0.35 - 0.3 * d); } r[1][0] -= st * 0.06 * S(q * 2); } const nd = a.nod || 0; r[2][0] -= 0.35 * nd; r[4][0] -= 0.3 * nd;
  put(r[16], 0);
};
/** 松鼠 */
const squirrelPose = (a, t) => {
  const { r, k } = a.rig, W = a.w, up = W.sit, pit = 0.8 * up, B = a.p * TAU, mv = clamp(a.v / 0.6), nb = up * a.eat * S(t * 24); a.lift = mv * 0.07 * a.rig.s * Math.max(0, S(B)) - 0.006 * up; a.pit = mv * 0.34 * Math.cos(B);
  put(r[0], pit, 0, 0); put(r[1], 0.1 * up - 0.2 * mv * Math.cos(B), 0, 0); const br = S(t * 7 + a.ph); put(k[1], 1 + 0.03 * br, 1 + 0.02 * br, 1); put(r[2], -0.25 * up, a.look * 0.4, 0); put(r[3], 0); put(r[4], -0.55 * up + 0.05 * nb, a.look * 0.6, a.tilt);
  for (let i = 0; i < 4; i++) { const f = i < 2, b = 8 + i * 2; put(r[b], f ? mv * 0.95 * S(B + 0.9) + up * (1.15 + 0.06 * nb) : -mv * 0.95 * S(B + 0.3) - pit + 0.15 * up, 0, f ? (i ? -1 : 1) * 0.35 * up : 0); put(r[b + 1], f ? up * 0.9 - 0.3 * mv : 0.5 * mv * Math.max(0, S(B)), 0, 0); }
  const fk = tic(t, a.ph, 2.6, 0.7) * S(t * 21); put(r[5], -0.95 * up - 0.75 * mv + 0.16 * fk, 0, 0.1 * S(t * 1.3)); put(r[6], 0.28 * fk + 0.18 * mv * S(B - 0.8), 0, 0); put(r[7], 0.35 * fk - 0.2 * up + 0.3 * mv * S(B - 1.6), 0, 0); const h = a.eat > 0.5 ? 1 : K; put(k[17], h, h, h); put(r[16], 0, 0, 0.3 * tic(t, a.ph, 3.1, 0.2));
};
/** 鸟的翅膀：w 张开多少，f 扇到哪儿（弧度，向上为正），hang 把羽毛垂下来（晾翅） */
export const wings = (rig, w, f = 0, hang = 0, f2 = f) => { const { r, k } = rig, h = w < 0.02 ? K : 0.25 + 0.75 * w, c = w < 0.02 ? K : 0.5 + 0.5 * w; for (const s of [-1, 1]) { const b = s < 0 ? 6 : 8; put(r[b], hang, -s * 1.35 * (1 - w), s * f); put(r[b + 1], 0, s * 1.2 * (1 - w) * 0.9 - s * 0.14 * hang, s * (f2 - f * 0.35)); put(k[b], h, h < 0.01 ? K : 1, c); put(k[b + 1], 1, 1, 1); } };
const fishOn = (rig, on, t = 0) => { const h = on ? 1 : K; put(rig.k[15], h, h, h); put(rig.r[15], 0, 0, on ? 0.35 * S(t * 22) : 0); };
/** 白鹭：缩颈站着、伸颈看水、一步一停、猛地一啄、张翅飞走 */
const egretPose = (a, t) => {
  const { r } = a.rig, W = a.w, e = W.ext, st = a.strike, fl = W.fly, q = 1 - e, L2 = W.stir; a.lift = 0; a.pit = -0.42 * st * (1 - fl) + 0.1 * fl; put(r[0], 0.02 * S(t * 1.1 + a.ph) - 0.3 * fl, 0, 0);
  put(r[1], (-0.3 * q * (1 - st) - 0.25 * e * W.aim) * (1 - fl) - 1.25 * st - 0.35 * fl, a.look * 0.25, 0); put(r[2], (1.25 * q * (1 - st) - 0.15 * W.aim) * (1 - fl) - 0.5 * st + 1.75 * fl, a.look * 0.3, 0); put(r[3], (-1.35 * q * (1 - st) - 0.3 * W.aim) * (1 - fl) + 0.35 * st - 1.7 * fl, a.look * 0.35, 0); put(r[4], 0.35 * q * (1 - st) * (1 - fl) - 0.45 * W.aim - 0.1 * st + 0.7 * a.gulp + 0.55 * fl, a.look * 0.3, 0);
  const mv = clamp(a.v / 0.12); for (let i = 0; i < 2; i++) { const b = 10 + i * 2, [s, fd] = step(a.p + i * 0.5, 0.36 * mv, 0.7), sh = L2 * (i ? 0 : 1); put(r[b], s + 0.75 * fd * mv + 0.3 * st + sh * (0.55 + 0.12 * S(t * 19)) - 1.25 * fl - a.pit * (1 - fl), 0, 0); put(r[b + 1], -1.35 * fd * mv - sh * (0.55 + 0.2 * S(t * 19 + 1)) + 0.1 * fl, 0, 0); }
  put(r[14], 0.15 * tic(t, a.ph, 6, 0.6) * S(t * 20), 0, 0); wings(a.rig, W.wing, W.wing * (0.12 + 0.72 * S(a.fl)), 0, W.wing * 0.5 * S(a.fl - 0.9)); fishOn(a.rig, a.fish, t); put(r[5], 0);
};
/** 鹈鹕：浮着、埋头一兜、压着喉囊沥水、仰头咽下 */
const pelicanPose = (a, t) => {
  const { r, k } = a.rig, u = a.sc, dip = smooth(0, 0.16, u) * smooth(0.42, 0.3, u), dr = smooth(0.34, 0.46, u) * smooth(0.78, 0.68, u), gu = smooth(0.72, 0.8, u) * smooth(1, 0.92, u), full = smooth(0.14, 0.28, u) * smooth(0.9, 0.5, u), rest = 1 - Math.max(dip, dr, gu), bk = a.w.rest; a.lift = 0.012 * S(t * 1.6 + a.ph); a.pit = 0.015 * S(t * 1.3 + a.ph) - 0.07 * dip;
  put(r[0], 0); put(r[1], -rest * 0.25 * bk - 1.0 * dip - 0.1 * dr, a.look * 0.2, 0); put(r[2], rest * 0.95 * bk - 0.95 * dip + 0.1 * gu, a.look * 0.25, 0); put(r[3], -rest * 0.75 * bk + 0.35 * dip - 0.2 * dr + 0.15 * gu, a.look * 0.3, 0); put(r[4], -0.2 * bk * rest + 0.55 * dip - 0.55 * dr + 0.95 * gu + 0.03 * S(t * 9) * gu, a.look * 0.35, 0);
  put(r[5], -0.42 * dip - 0.07 * full - 0.1 * a.yawn, 0, 0); put(k[16], 1 + 1.5 * full + 0.5 * dip, 1 + 2.4 * full, 1); { const w = a.w.wing, h = w > 0.3 ? K : 1; for (const s of [-1, 1]) wingPose(a.rig, s, w, w * (0.25 + 0.55 * S(a.fl)), w * 0.5 * S(a.fl - 0.9)); put(k[17], h, h, h); } const pd = S(t * 3.2 + a.ph) * clamp(a.v * 2); put(r[10], 0.4 * pd, 0, 0); put(r[12], -0.4 * pd, 0, 0); put(r[11], 0); put(r[13], 0); put(r[14], 0.12 * tic(t, a.ph, 5, 0.7) * S(t * 18), 0.2 * tic(t, a.ph, 5, 0.7) * S(t * 15), 0); fishOn(a.rig, false);
};
/** 鸬鹚：左顾右盼、张翅晾干、伸直了颈扎进水里 */
export const cormorantPose = (rig, t, ph, { dry = 0, look = 0, dive = 0, swim = 0, fish = false, gulp = 0 }) => { const { r } = rig, tw = tic(t, ph, 5.1, 0.5) * S(t * 24); put(r[0], 0.1 * dry - 0.5 * swim, 0, 0); put(r[1], -0.25 * (1 - dive) * (0.5 + 0.5 * S(t * 0.37 + ph)) - 0.7 * dive + 0.4 * swim, look * 0.2, 0); put(r[2], 0.85 * (1 - dive) * (0.5 + 0.5 * S(t * 0.37 + ph)) - 0.3 * dive, look * 0.3, 0); put(r[3], -0.7 * (1 - dive) * (0.5 + 0.5 * S(t * 0.37 + ph)), look * 0.35, 0); put(r[4], 0.06 * S(t * 1.1 + ph) + 0.3 * dive + 0.95 * gulp, look * 0.4, 0.12 * tw); put(r[5], -0.3 * gulp, 0, 0); wings(rig, dry, dry * (0.1 + 0.035 * S(t * 2.3 + ph) + 0.1 * tic(t, ph, 4.3, 0.9) * S(t * 11)), 0.95 * dry, dry * (0.02 - 0.12 * S(t * 2.3 + ph - 0.6))); const pd = swim * S(t * 7 + ph); put(r[10], 0.5 * pd); put(r[12], -0.5 * pd); put(r[11], 0); put(r[13], 0); put(r[14], 0.25 * tw, 0.3 * tw, 0); fishOn(rig, fish, t); rig.solve(); };

const POSE = { camel: [quad, CAMEL, tails.camel], pack: [quad, CAMEL, tails.camel], gazelle: [quad, { ...DEER, al: 0.2 }, tails.deer], ewe: [quad, { ...DEER, al: 0.2 }, tails.deer], fox: [quad, FOX, tails.fox], jerboa: [jerboaPose], eagle: [eaglePose], sika: [quad, DEER, tails.deer], hind: [quad, DEER, tails.deer], white: [quad, DEER, tails.deer], water: [quad, { ...DEER, al: 0.1 }, tails.deer], roe: [quad, DEER, tails.roe], doe: [quad, DEER, tails.roe], tiger: [quad, TIGER, tails.tiger], yellow: [quad, DOG, tails.dog], black: [quad, DOG, tails.dog], husk: [quad, DOG, tails.dog], beaver: [beaverPose], squirrel: [squirrelPose], egret: [egretPose], pelican: [pelicanPose] };
const DRY = new Set(['deer', 'follow', 'tiger', 'dog', 'squirrel', 'camel', 'fox', 'jerboa']), LEG = { beaver: 0.13, squirrel: 0.2, jerboa: 0.35, fox: 0.43, egret: 0.5, pelican: 9 };

/* ———————— 谁在哪儿 ———————— */
/* s 沿河位置，sd 岸（-1 左 1 右），off 离水边多远；if 什么天气、什么时辰才在 */
const day = c => c.night < 0.55, CAST = [
  { s: 368, sd: 1, off: 4, k: ['sika', 'hind'], b: 'deer', shy: 8.5 }, { s: 1655, sd: -1, off: 4.5, k: ['sika', 'hind', 'hind'], b: 'deer', shy: 8.5 },
  { s: 446, sd: -1, off: 5.5, k: ['doe', 'roe'], b: 'deer', shy: 14, run: 1 }, { s: 1566, sd: 1, off: 5.5, k: ['roe', 'doe', 'doe'], b: 'deer', shy: 14, run: 1 },
  { s: 1148, sd: 1, off: 3.5, k: ['water'], b: 'deer', shy: 11, run: 1, zig: 1 }, { s: 1862, sd: 1, off: 4.4, k: ['white'], b: 'follow' },
  { s: 1948, sd: -1, off: 23, k: ['tiger'], b: 'tiger', if: c => c.snow > 0.35 },
  { s: 206, sd: 1, off: 7, k: ['yellow'], b: 'dog', home: [196, 5.4] }, { s: 833, sd: 1, off: 7, k: ['black'], b: 'dog', home: [834, 6.2] }, { s: 1366, sd: -1, off: 12.5, k: ['yellow'], b: 'dog', stay: 1 }, { s: 1590, sd: -1, off: 7, k: ['black'], b: 'dog', home: [1591, 6.2] }, { s: 1801, sd: -1, off: 6, k: ['husk'], b: 'dog', home: [1794, 6], cold: 1 },
  { s: 952, sd: 1, off: 0, k: ['beaver', 'beaver'], b: 'beaver', if: c => c.snow < 0.5 }, { s: 2585, sd: -1, off: 0, k: ['pelican', 'pelican'], b: 'pelican' },
  { s: 1618, sd: 1, off: 2.6, k: ['squirrel'], b: 'squirrel', if: c => day(c) && c.rain < 0.3 }, { s: 118, sd: -1, off: 2.6, k: ['squirrel'], b: 'squirrel', if: c => day(c) && c.rain < 0.3 && c.snow < 0.5 },
  /* 沙漠：一路上隔一阵才遇见一样 */
  { s: 2100, sd: 1, off: 50, k: ['pack', 'pack', 'pack', 'pack'], b: 'caravan', wide: 165, if: c => c.night < 0.8 && c.rain < 0.3 }, { s: 2040, sd: 1, off: 7, k: ['gazelle', 'ewe', 'ewe'], b: 'deer', shy: 17, run: 1, if: day },
  { s: 2216, sd: -1, off: 9, k: ['camel', 'camel', 'camel'], b: 'camel' }, { s: 2284, sd: 1, off: 8, k: ['fox'], b: 'fox' }, { s: 2026, sd: -1, off: 8, k: ['fox'], b: 'fox', if: c => !day(c) }, { s: 2068, sd: -1, off: 2, k: ['jerboa', 'jerboa'], b: 'jerboa', if: c => c.night > 0.6 && c.snow < 0.3 }, { s: 2190, sd: -1, off: 30, k: ['eagle'], b: 'eagle', wide: 180, if: c => day(c) && c.rain < 0.2 },
  { s: 268, sd: 1, off: 0, k: ['egret'], b: 'egret', if: c => c.snow < 0.5 }, { s: 642, sd: -1, off: 0, k: ['egret'], b: 'egret', if: c => c.snow < 0.5 }, { s: 2678, sd: 1, off: 0, k: ['egret'], b: 'egret', if: c => c.snow < 0.5 },
];

export class Beasts {
  constructor(g) {
    this.g = g; this.pool = {}; this.live = []; this.job = null; this.c = CAST.map(q => ({ ...q, on: null, done: false })); this.stand = []; this.only = null;
    /* 先放一小块空的，让这种着色器在开场时就编好 */ const e = new THREE.BufferGeometry(); for (const [k, n] of [['position', 3], ['normal', 3], ['color', 3], ['aFx', 4], ['aCenter', 3], ['uv', 2], ['aB', 3]]) e.setAttribute(k, new THREE.Float32BufferAttribute(new Float32Array(n * 3), n)); const m = new THREE.Mesh(e, rigMat()); m.visible = false; g.scene.add(m);
  }
  /** 有没有造好；没有就排上，每帧造一点点 */
  need(k) { if (ready(k)) return true; if (!this.job) this.job = { k, it: make(k) }; return false; }
  work(ms) { const t0 = performance.now(); while (this.job && performance.now() - t0 < ms) if (this.job.it.next().done) this.job = null; }
  take(k) { const r = this.pool[k]?.pop(); if (r) { fadeIn(r.mesh, 2); r.mesh.visible = true; return r; } const q = beast(k); fadeIn(q.mesh, 2); q.wire(); this.g.scene.add(q.mesh); q.mesh.visible = true; return q; }
  give(k, r) { r.mesh.visible = false; (this.pool[k] ??= []).push(r); }
  drop(q) { this['out_' + q.b]?.(q); for (const a of q.on) { this.give(a.k, a.rig); if (a.it) a.it.dead = true; } q.on = null; this.g.touch.sweep(); this.live = this.live.filter(a => a.q !== q); }
  reset() { for (const q of this.c) { if (q.on) this.drop(q); q.done = false; } for (const r of this.stand) if (r.q) { this.give('egret', r.a.rig); r.q = null; } this.stand = []; }
  has(b) { return this.c.some(q => q.b === b && q.on); }
  spawn(q, z0) {
    const g = this.g; q.z0 = z0; q.t = 0; q.on = q.k.map((k, i) => { const a = { q, k, i, rig: this.take(k), ph: R() * 9, v: 0, want: 0, p: R(), yaw: R() * TAU, to: null, look: 0, lookY: 0, tilt: 0, wag: 0, bound: 0, slap: 0, hold: 0, eat: 0, strike: 0, gulp: 0, sc: 0, yawn: 0, fl: 0, fish: false, mode: '', mt: 0, pos: V3(), y: 0, lift: 0, pit: 0, slope: 0, w: {}, W: {} }; for (const n of ['graze', 'sit', 'lie', 'alert', 'nap', 'flare', 'swim', 'ext', 'aim', 'fly', 'stir', 'wing', 'rest']) a.w[n] = a.W[n] = 0; a.rig.near = q.wide ? 0.55 : 1; this['in_' + q.b](a, q); a.y = this.ground(a); a.poke = 0; const bird = k === 'pelican' || k === 'egret'; a.it = g.touch.add({ kind: bird ? 'duck' : 'panda', o: a.pos, x: 0, y: 0.7 * a.rig.s, z: 0, r: 0.8 * a.rig.s, pri: 4, deg: 2 + i * 2, on: (_, own) => { if (own) a.poke = 1; } }); this.live.push(a); return a; });
  }
  ground(a) { return height(a.x, a.z); }
  bank(s, sd, off) { const z = this.zOf(s); return [cx(z) + sd * (hw(z) + off), z]; }
  zOf(s) { const b = this.g.boat.pos.z, S0 = this.g.s; let d = ((s - S0) % L + L) % L; if (d > L / 2) d -= L; return b - d; }
  /** 水边第一处深浅合适的地方 */
  shallow(z, sd, h = -0.16) { const X = cx(z); let w = hw(z) + 3; for (; w > 1; w -= 0.25) if (height(X + sd * w, z) < h) break; return X + sd * w; }
  update(dt, t, s, c) {
    const g = this.g, b = g.boat.pos; this.work(1.2); if (g.cave.on) return;
    for (const q of this.c) {
      let d = ((q.s - s) % L + L) % L; if (d > L / 2) d -= L; if (this.only && !q.k.includes(this.only)) continue;
      if (!q.on) { if (Math.abs(d) > 185) { q.done = false; continue; } if (q.done || d > (q.wide || 165) || d < -8 || q.if && !q.if(c)) continue; if (!q.k.every(k => this.need(k)) || d > (q.wide || 84)) continue; if (q.b === 'tiger' && !this.only && R() < 0.35) { q.done = true; continue; } this.spawn(q, b.z - d); continue; }
      q.t += dt; const away = q.on.every(a => a.z > b.z + 34 || a.z < b.z - 130); if (away) { this.drop(q); q.done = true; continue; }
      const n = q.on.length; for (const a of q.on) { a.d = Math.hypot(a.x - b.x, a.z - b.z); a.mt -= dt; this['do_' + q.b](a, dt, t, c, q); this.move(a, dt, t); if (q.on === null) break; }
    }
    this.egrets(dt, t);
  }
  /** 走一步、转个身、落在地上，再把姿势交给骨头 */
  move(a, dt, t) {
    const m = a.rig.mesh, w = a.w, W = a.W; for (const n in w) if (w[n] !== W[n]) w[n] = Math.abs(w[n] - W[n]) < 0.002 ? W[n] : damp(w[n], W[n], a.fast ? 9 : n === 'flare' ? 7 : n === 'wing' ? 6 : 3.2, dt); a.v = damp(a.v, a.want, a.acc ?? 2.6, dt); if (a.v < 0.01 && !a.want) a.v = 0; if (a.to != null) { const e = angDiff(a.yaw, a.to); a.yaw += clamp(e * 3, -(a.turn ?? 1.9), a.turn ?? 1.9) * dt; }
    if (a.v && !a.held) { a.x -= S(a.yaw) * a.v * dt; a.z -= Math.cos(a.yaw) * a.v * dt; const s = a.rig.s, LG = (LEG[a.k] ?? (a.q.b === 'dog' ? 0.43 : a.k === 'tiger' ? 0.7 : 0.78)) * s; a.p += a.bound > 0.5 ? dt * (1.75 + 0.1 * a.v) / Math.sqrt(s) : a.v * dt * 0.66 / (2 * clamp(0.2 + 0.15 * a.v / s, 0.2, 0.5) * LG); if (a.q.b !== 'pelican' && !a.w.swim) for (const c of this.g.stream.near()) if (Math.abs(c.z0 - 30 - a.z) < 42) for (const [x, z, r] of c.taken || []) { const dx = a.x - x, dz = a.z - z, d = Math.hypot(dx, dz), q = r * 0.72; if (d < q && d > 0.01) { a.x = x + dx / d * q; a.z = z + dz / d * q; } } }
    /* 岸上走的不往水里闯：贴着岸边滑过去 */ if (a.v && DRY.has(a.q.b) && this.ground(a) < 0.16) { a.x += a.q.sd * (a.v + 1) * dt; if (a.q.b !== 'follow') a.to = -a.q.sd * 1.2; }
    const gy = a.fy ?? this.ground(a); if (a.k === 'eagle') { a.slope = 0; } a.y = a.fy != null ? gy : damp(a.y, gy, 12, dt); if (Math.abs(a.y - gy) > 1.5) a.y = gy; if (a.fy == null) { const e = 0.4 * a.rig.s, h1 = height(a.x - S(a.yaw) * e, a.z - Math.cos(a.yaw) * e), h2 = height(a.x + S(a.yaw) * e, a.z + Math.cos(a.yaw) * e); a.slope = damp(a.slope, clamp(Math.atan2(h1 - h2, 2 * e), -0.5, 0.5), 6, dt); } else a.slope = damp(a.slope, 0, 6, dt);
    const [P, q, T] = POSE[a.k], far = a.d > 70; if (!far || !a.rig.posed) { P(a, t, q); T?.(a, t); a.rig.solve(); a.rig.posed = true; } m.position.set(a.x, a.y + a.lift - (a.fy == null ? 0.03 : 0), a.z); m.rotation.set(a.pit + a.slope * 0.85 + (a.px || 0), a.yaw, a.roll || 0); a.pos.copy(m.position); m.layers.set(a.d < (a.fy == null && a.k !== 'egret' ? 17 : 30) ? 0 : 1); m.visible = !a.hid && a.d < (a.q.wide || 95);
  }
  at(a, x, z) { return Math.atan2(-(x - a.x), -(z - a.z)); }
  toBoat(a) { const b = this.g.boat.pos; return this.at(a, b.x, b.z); }
  /** 把头转向船（转不过去的就只转一半） */
  watch(a, k, dt, mx = 1.5) { const e = k ? clamp(angDiff(a.yaw, this.toBoat(a)), -mx, mx) * k : 0; a.look = damp(a.look, e, 2.6, dt); }
  near(a) { const b = this.g.boat.pos, d = Math.hypot(a.x - b.x, a.z - b.z); return [clamp(1 - d / 44), clamp((a.x - b.x) / 16, -0.7, 0.7)]; }
  splash(a, m, h, flat = 0.3) { const [v, pan] = this.near(a); this.g.plunge(a.x, a.z, { m, h, flat, v, pan }); }

  /* —— 鹿一家：吃草，抬头听听，挪几步；船近了跳开几步，停下来回头望 —— */
  in_deer(a, q) { const z = q.z0 + (a.i - (q.k.length - 1) / 2) * 3.4 + rr(-0.8, 0.8); a.z = z; a.x = cx(z) + q.sd * (hw(z) + q.off + rr(0, 2.5)); a.yaw = R() * TAU; a.mode = 'graze'; a.mt = rr(2, 7); a.W.graze = a.w.graze = 1; }
  do_deer(a, dt, t, c, q) {
    const W = a.W, off = q.sd * (a.x - cx(a.z)) - hw(a.z), flee = () => { a.mode = 'bolt'; a.mt = rr(1.5, 2.4); a.dl = a.i * rr(0.1, 0.3); a.to = Math.atan2(-q.sd * (off > 19 ? -0.1 : 1), rr(-0.2, 0.9)); a.side = R() < 0.5 ? 1 : -1; }; if (a.poke) { a.poke = 0; for (const o of q.on) o.scared = 1; } if (a.mode !== 'bolt' && a.d < q.shy && off < 17) for (const o of q.on) o.scared = 1;
    if (a.scared && a.mode !== 'bolt') { a.scared = 0; if (a.mode === 'stare' && a.mt > 1) a.scared = 0; else flee(); }
    if (a.mode === 'bolt') { W.graze = 0; W.alert = 1; W.flare = 1; W.lie = 0; if ((a.dl -= dt) > 0) { a.want = 0; return; } a.scared = 0; a.bound = damp(a.bound, 1, 9, dt); a.want = (q.run ? 5.6 : 4.4) * Math.sqrt(a.rig.s); a.acc = 5; a.turn = 4; if (q.zig) a.to += Math.cos(t * 5) * 2.6 * dt * a.side; this.watch(a, 0, dt); if (a.mt < 0 || off > 23) { a.mode = 'stare'; a.mt = rr(3.5, 7); } }
    else if (a.mode === 'stare') { a.bound = damp(a.bound, 0, 6, dt); a.want = 0; a.acc = 3.4; a.turn = 1.7; W.graze = 0; W.alert = 1; W.flare = a.mt > 2 ? 0.8 : 0; const e = angDiff(a.yaw, this.toBoat(a)); a.to = Math.abs(e) > 1.3 ? a.yaw + e * 0.5 : null; this.watch(a, 1, dt); if (a.mt < 0) { a.mode = 'graze'; a.mt = rr(4, 9); } }
    else if (a.mode === 'walk') { a.want = 0.62 * a.rig.s; a.acc = 2; a.turn = 0.9; W.graze = 0.25; W.alert = 0; W.flare = 0; a.bound = 0; this.watch(a, 0, dt); if (a.mt < 0) { a.mode = 'graze'; a.mt = rr(5, 11); } }
    else if (a.mode === 'up') { a.want = 0; W.graze = 0; W.alert = 0.7; this.watch(a, a.d < 40 ? 1 : 0.4 * S(t * 0.6 + a.ph), dt); if (a.mt < 0) { a.mode = R() < 0.6 ? 'graze' : 'walk'; a.mt = rr(3, 8); a.to = this.at(a, cx(a.z) + q.sd * (hw(a.z) + q.off + rr(-1.5, 3)), q.z0 + rr(-6, 6)); if (a.mode === 'walk') a.mt = rr(2, 4.5); } }
    else { a.want = 0; W.graze = 1; W.alert = 0; W.flare = 0; a.to = null; this.watch(a, 0, dt); if (a.mt < 0) { a.mode = R() < 0.62 ? 'up' : 'walk'; a.mt = rr(2.2, 5); a.to = this.at(a, cx(a.z) + q.sd * (hw(a.z) + q.off + rr(-1.5, 3)), q.z0 + rr(-6, 6)); } }
  }
  /* —— 骆驼：慢吞吞地走、低头啃刺、卧着反刍；船来了只扭头看看 —— */
  in_camel(a, q) { a.z = q.z0 + (a.i - 1) * 5 + rr(-1, 1); a.x = cx(a.z) + q.sd * (hw(a.z) + q.off + [2, -2, 5][a.i % 3]); a.yaw = q.sd * (Math.PI / 2 + rr(-0.9, 0.9)); a.mode = a.i === 1 ? 'lie' : 'graze'; a.mt = a.i === 1 ? 999 : rr(4, 10); if (a.i === 1) a.w.lie = a.W.lie = 1; else a.w.graze = a.W.graze = 1; }
  do_camel(a, dt, t, c, q) { const W = a.W, see = a.d < 26; if (a.poke) { a.poke = 0; a.mode = a.mode === 'lie' ? 'lie' : 'up'; a.mt = 5; a.tilt = 0.2; } a.tilt = damp(a.tilt, 0, 1, dt); a.acc = 0.8; a.turn = 0.45; W.lie = a.mode === 'lie' ? 1 : 0; W.graze = a.mode === 'graze' ? 0.95 : 0; W.alert = see ? 1 : 0.3; a.want = 0; a.to = null;
    if (a.mode === 'walk') { a.want = 0.85; a.to = a.go; this.watch(a, 0, dt); } else this.watch(a, a.mode === 'graze' ? 0 : see ? 1 : 0.35 * S(t * 0.3 + a.ph), dt, 1.9); if (a.mt < 0 && a.mode !== 'lie') { const k = R(); a.mode = a.mode === 'walk' || k < 0.45 ? 'graze' : k < 0.75 ? 'up' : 'walk'; a.mt = a.mode === 'walk' ? rr(4, 7) : rr(6, 13); a.go = this.at(a, cx(a.z) + q.sd * (hw(a.z) + q.off + rr(-3, 4)), q.z0 + rr(-9, 9)); } }
  /* —— 驼队：沿着沙脊一匹跟一匹，前头一个牵驼的人；铃声远远地飘过来 —— */
  ridge(z, sd) { let b = -1, bd = 50; for (let d = 34; d < 92; d += 2) { const h = height(cx(z) + sd * (hw(z) + d), z); if (h > b) { b = h; bd = d; } } return cx(z) + sd * (hw(z) + bd - 0.5); }
  in_caravan(a, q) { a.z = q.z0 + a.i * 4.6 + 4; a.x = this.ridge(a.z, q.sd); a.yaw = 0; a.acc = 1; if (!a.i) { q.folk ??= new Folk(this.g.scene, cast({ robe: '#7a5a3c', sash: '#a8402c', hat: 'straw', fixed: 1 }, 7)); q.B = { x: a.x, y: 0, z: a.z - 3.6, yaw: 0, sd: q.sd, v: 0.85 }; q.bt = 2; } }
  do_caravan(a, dt, t, c, q) { const lead = q.on[0], z1 = a.z - 5, x1 = this.ridge(z1, q.sd); a.turn = 0.5; a.to = damp(a.to ?? 0, Math.atan2(-(x1 - a.x), 5), 1.2, dt); a.want = 0.85 + (a.i ? clamp((a.z - lead.z - a.i * 4.6) * 0.3, -0.35, 0.35) : 0); this.watch(a, 0, dt); a.lookY = 0.04 * S(t * 0.7 + a.ph);
    if (!a.i) { const B = q.B, d = a.d; B.z = a.z - 3.7; B.x = damp(B.x, this.ridge(B.z, q.sd), 1.2, dt); B.y = height(B.x, B.z) + 0.02; B.yaw = a.yaw; q.folk.live(t, dt, B, d, true); if ((q.bt -= dt) < 0) { q.bt = rr(1.25, 1.5); q.n = (q.n || 0) + 1; if (q.n % 9 < 6) this.g.audio.camel((1 - clamp(d / 150)) * 0.5 + 0.12, clamp((a.x - this.g.boat.pos.x) / 60, -0.7, 0.7)); } } }
  out_caravan(q) { if (q.folk) q.folk.m.visible = false; }
  /* —— 沙狐：碎步小跑，忽然停住，歪着头听沙底下的动静，扑一下；船近了一溜烟上沙坡，回头看 —— */
  in_fox(a, q) { [a.x, a.z] = this.bank(q.s, q.sd, q.off); a.z = q.z0; a.yaw = R() * TAU; a.mode = 'sit'; a.mt = rr(3, 6); a.w.sit = a.W.sit = 1; }
  do_fox(a, dt, t, c, q) { const W = a.W, off = q.sd * (a.x - cx(a.z)) - hw(a.z); if ((a.poke || a.d < 11) && a.mode !== 'bolt' && a.mode !== 'stare') { a.mode = 'bolt'; a.mt = 2.6; a.to = Math.atan2(-q.sd, rr(-0.3, 0.7)); } a.poke = 0; W.sit = a.mode === 'sit' ? 1 : 0; W.graze = a.mode === 'hark' ? 0.45 : 0; W.alert = a.mode === 'stare' || a.mode === 'sit' ? 0.8 : 0; a.bound = damp(a.bound, a.mode === 'bolt' || a.mode === 'leap' ? 1 : 0, 9, dt); a.tilt = damp(a.tilt, a.mode === 'hark' ? 0.4 * S(t * 1.7 + a.ph) : 0, 6, dt); a.turn = 3; a.acc = 4;
    if (a.mode === 'bolt') { a.want = 4.2; this.watch(a, 0, dt); if (a.mt < 0 || off > 26) { a.mode = 'stare'; a.mt = rr(5, 8); } } else if (a.mode === 'leap') { a.want = 1.9; if (a.mt < 0) { a.mode = 'hark'; a.mt = rr(1.5, 3); } } else if (a.mode === 'trot') { a.want = 1.15; a.to = a.go; this.watch(a, 0, dt); if (a.mt < 0) { a.mode = R() < 0.6 ? 'hark' : 'sit'; a.mt = rr(2, 5); } } else { a.want = 0; const e = angDiff(a.yaw, this.toBoat(a)); a.to = a.mode === 'stare' && Math.abs(e) > 1.2 ? a.yaw + e * 0.5 : null; this.watch(a, a.mode === 'hark' ? 0 : a.d < 40 ? 1 : 0.5 * S(t * 0.5), dt); if (a.mt < 0) { if (a.mode === 'hark' && R() < 0.5) { a.mode = 'leap'; a.mt = 0.42; } else { a.mode = 'trot'; a.mt = rr(2, 4); a.go = this.at(a, cx(a.z) + q.sd * (hw(a.z) + q.off + rr(-2, 6)), q.z0 + rr(-10, 10)); } } } }
  /* —— 跳鼠：夜里出来，蹦几下，停下来搓搓脸 —— */
  in_jerboa(a, q) { a.z = q.z0 + a.i * 3; a.x = cx(a.z) + q.sd * (hw(a.z) + q.off + a.i); a.yaw = R() * TAU; a.mt = rr(1, 3); a.mode = 'rest'; }
  do_jerboa(a, dt, t, c, q) { a.turn = 6; a.acc = 9; if ((a.d < 6 || a.poke) && a.mode !== 'hop') { a.mode = 'hop'; a.mt = 1.6; a.to = Math.atan2(-q.sd, rr(-1, 1)); } a.poke = 0; a.want = a.mode === 'hop' ? 1.5 : 0; this.watch(a, a.mode === 'hop' ? 0 : 0.8, dt); if (a.mt < 0) { if (a.mode === 'hop') { a.mode = 'rest'; a.mt = rr(1.5, 5); a.to = null; } else { a.mode = 'hop'; a.mt = rr(0.7, 1.8); a.to = this.at(a, cx(a.z) + q.sd * (hw(a.z) + q.off + rr(-1, 4)), q.z0 + rr(-7, 7)); } } }
  /* —— 金雕：在沙山上头盘旋，一圈比一圈高一点 —— */
  in_eagle(a, q) { a.held = 1; a.an = R() * TAU; a.R = rr(24, 30); }
  do_eagle(a, dt, t, c, q) { a.an += dt * 7.5 / a.R; a.flap = damp(a.flap || 0, tic(t, a.ph, 13, 1.6) > 0.2 ? 1 : 0, 3, dt); a.x = cx(q.z0) + q.sd * q.off + a.R * Math.cos(a.an); a.z = q.z0 + a.R * S(a.an); a.fy = 42 + 4 * S(t * 0.06 + a.ph); a.to = null; a.yaw = -a.an + Math.PI; a.roll = 0.32; a.want = 0; }
  /* —— 白鹿：在雪岸上陪船走一段，停下来望一望 —— */
  in_follow(a, q) { a.z = q.z0; a.sd = q.sd; a.x = cx(a.z) + a.sd * (hw(a.z) + q.off); a.yaw = this.toBoat(a); a.gone = 0; a.mt = 3; }
  do_follow(a, dt, t, c, q) {
    const g = this.g, b = g.boat.pos, W = a.W, f = z => cx(z) + a.sd * (hw(z) + q.off + 0.8 * S(z * 0.13)), ahead = b.z - a.z; if (a.poke) { a.poke = 0; a.dash = 2.2; } a.dash = Math.max(0, (a.dash || 0) - dt); const go = (ahead < 12 && a.gone < 46) || a.dash > 0; a.turn = a.dash > 0 ? 3 : 1.2; a.acc = 0.9;
    if (go) { a.want = a.dash > 0 ? 5.2 : Math.max(1.25, g.boat.speed * 0.94); a.bound = damp(a.bound, a.want > 3.6 ? 1 : 0, 4, dt); a.to = Math.atan2(-(f(a.z - 2) - a.x), 2); W.graze = 0; W.alert = 0.4; this.watch(a, 0.35, dt, 0.8); a.gone += a.v * dt; } else { a.want = 0; a.bound = damp(a.bound, 0, 4, dt); const e = angDiff(a.yaw, this.toBoat(a)), gr = ahead > 26 || a.gone > 45 && (t * 0.07 + a.ph) % 1 > 0.6; a.to = Math.abs(e) > 1.2 && !gr ? a.yaw + e * 0.6 : null; W.graze = gr ? 1 : 0; W.alert = gr ? 0 : 1; this.watch(a, gr ? 0 : 1, dt); }
  }
  /* —— 东北虎：远远的林子边上，不紧不慢地走；站住，望你一眼，又走 —— */
  in_tiger(a, q) { a.z = q.z0 + 8; a.x = cx(a.z) + q.sd * (hw(a.z) + q.off); a.yaw = 0; a.mode = 'walk'; a.mt = rr(7, 11); }
  do_tiger(a, dt, t, c, q) {
    const f = z => cx(z) + q.sd * (hw(z) + q.off + 2 * S(z * 0.07)); a.turn = 0.7; a.acc = 1.1; if (a.poke) { a.poke = 0; a.mode = 'look'; a.mt = 5; } if (a.mode === 'walk') { a.want = 0.95; a.to = Math.atan2(-(f(a.z - 3) - a.x), 3); a.W.alert = 0; a.lookY = damp(a.lookY, -0.06, 2, dt); this.watch(a, 0, dt); if (a.mt < 0) { a.mode = 'look'; a.mt = rr(4, 7); } } else { a.want = 0; a.to = null; a.W.alert = 0.8; a.lookY = damp(a.lookY, 0.02, 2, dt); this.watch(a, 1, dt, 1.6); if (a.mt < 0) { a.mode = 'walk'; a.mt = rr(9, 16); } }
  }

  /* —— 狗：打盹、坐着看河；船来了摇着尾巴在岸上跟一段；下雨、入夜回屋檐下蜷着 —— */
  in_dog(a, q) { const [x, z] = this.bank(q.s, q.sd, q.off); a.x = x; a.z = z; a.hx = x; a.hz = z; if (q.home) { const h = this.bank(q.home[0], q.sd, q.home[1]); a.ex = h[0]; a.ez = h[1]; } else { a.ex = x; a.ez = z; } const c = this.g.env.cur; a.in = c.rain > 0.2 || c.night > 0.6; if (a.in) { a.x = a.ex; a.z = a.ez; } a.yaw = this.toBoat(a); a.mode = a.in || R() < 0.5 ? 'lie' : 'sit'; a.mt = rr(3, 8); a.w.lie = a.W.lie = a.mode === 'lie' ? 1 : 0; a.w.sit = a.W.sit = 1 - a.w.lie; a.w.nap = a.W.nap = a.in ? 1 : 0; a.ran = 0; }
  walk(a, x, z, v, stop = 0.5) { const d = Math.hypot(x - a.x, z - a.z); if (d < stop) { a.want = 0; return true; } a.to = this.at(a, x, z); a.want = Math.min(v, 0.5 + d * 1.2) * clamp(1.2 - Math.abs(angDiff(a.yaw, a.to)) * 0.55, 0.1); return false; }
  do_dog(a, dt, t, c, q) {
    const g = this.g, b = g.boat.pos, W = a.W, home = c.rain > 0.2 || c.night > 0.6, see = a.d < (home ? 12 : 34), stand = () => { W.sit = W.lie = W.nap = 0; }; a.turn = 3; a.acc = 3; a.tilt = damp(a.tilt, a.mode === 'sit' && see && S(t * 0.55 + a.ph) > 0.35 ? 0.34 * (S(t * 0.27 + a.ph) > 0 ? 1 : -1) : 0, 5, dt); a.wag = damp(a.wag, see && !home ? (a.mode === 'run' ? 0.7 : 1) : a.poked > 0 ? 1 : 0, 4, dt); a.poked = Math.max(0, (a.poked || 0) - dt);
    if (a.poke) { a.poke = 0; a.poked = 4; a.ran = 0; if (!home && !q.stay) { a.mode = 'run'; a.mt = 9; } else if (a.mode === 'lie') { a.mode = 'sit'; a.mt = 6; } }
    if (home !== a.in) { a.in = home; a.mode = 'back'; a.mt = 20; } W.alert = see ? 0.8 : 0; const X = z => cx(z) + q.sd * (hw(z) + 2.1);
    if (a.mode === 'run') { stand(); const z = clamp(b.z - 3.5, a.hz - 15, a.hz + 15), ok = this.walk(a, X(z), z, 4.2, 0.9); this.watch(a, 0.5, dt, 0.9); if (a.mt < 0 || ok && a.mt < 6) { a.mode = 'sit'; a.mt = rr(6, 10); a.ran = 1; } }
    else if (a.mode === 'back') { stand(); this.watch(a, 0, dt); const ok = this.walk(a, home ? a.ex : a.hx, home ? a.ez : a.hz, 1.5); if (ok || a.mt < 0) { a.mode = home ? 'lie' : 'sit'; a.mt = rr(6, 14); } }
    else if (a.mode === 'sit') { a.want = 0; W.sit = 1; W.lie = W.nap = 0; const e = angDiff(a.yaw, this.toBoat(a)); a.to = see && Math.abs(e) > 1 ? a.yaw + e : null; this.watch(a, see ? 1 : 0.3 * S(t * 0.4 + a.ph), dt, 1.3); if (see && !a.ran && !home && !q.stay && a.mt < 7) { a.mode = 'run'; a.mt = 10; } else if (a.mt < 0) { const far = Math.hypot(a.x - a.hx, a.z - a.hz) > 2.5; a.mode = far && !see ? 'back' : see ? 'sit' : 'lie'; a.mt = rr(7, 16); } }
    else { a.want = 0; a.to = null; W.lie = 1; W.sit = 0; W.nap = see && !home ? 0 : 1; this.watch(a, W.nap ? 0 : 0.8, dt, 1.1); if (see && !home && a.mt < 8 || !home && a.mt < 0) { a.mode = 'sit'; a.mt = rr(3, 7); } }
  }

  /* —— 河狸两口子垒坝：一只上岸啃下枝条，衔着游回来，爬上坝顶往里塞；一只潜下去捧泥，用前爪拍实。船近了，尾巴一拍就没影了 —— */
  in_beaver(a, q) { a.w.sit = a.W.sit = 0; a.src = [cx(q.z0) + hw(q.z0) + 2.9, q.z0 + 12.5]; if (a.i) { const p = crest(0.42, q.z0); a.x = p.x; a.z = p.z; a.yaw = 0.3; a.mode = 'pat'; a.mt = rr(7, 11); a.t0 = 0.42; } else { [a.x, a.z] = a.src; a.yaw = 1.2; a.mode = 'gnaw'; a.mt = rr(5, 9); a.hold = 1; a.w.sit = a.W.sit = 1; a.t0 = GAP; } }
  do_beaver(a, dt, t, c, q) {
    const g = this.g, W = a.W, zb = q.z0, wl = -0.2 * a.rig.s, H = (x, z) => Math.max(damH(x, z, zb), height(x, z)), h = H(a.x, a.z), wet = h < wl, go = (x, z, v) => { a.to = this.at(a, x, z); a.want = wet ? v : Math.min(v, 0.42); return Math.hypot(x - a.x, z - a.z); }, set = (m, n) => { a.mode = m; a.mt = n; };
    a.turn = 1.5; a.acc = 2; if (a.poke || a.d < 7) { a.poke = 0; a.fright = 1; }
    if (a.mode !== 'dive') { a.fy = Math.max(wl + (wet ? 0.01 * S(t * 2.1 + a.ph) : 0), damp(a.fy ?? h, h, 9, dt)); W.swim = wet ? 1 : 0; const e = 0.22, sl = wet ? 0 : Math.atan2(Math.max(wl, H(a.x - S(a.yaw) * e, a.z - Math.cos(a.yaw) * e)) - Math.max(wl, H(a.x + S(a.yaw) * e, a.z + Math.cos(a.yaw) * e)), 2 * e); a.px = damp(a.px || 0, clamp(sl, -0.5, 0.6) * 0.8, 5, dt); if (wet) this.wake(a, dt, 0.5); }
    { const o = q.on[1 - a.i]; if (o && !o.hid) { const dx = a.x - o.x, dz = a.z - o.z, d = Math.hypot(dx, dz); if (d < 1.1 && d > 0.01) { const k = (1.1 - d) * 1.2 * dt / d; a.x += dx * k; a.z += dz * k; } } }
    W.sit = a.mode === 'gnaw' ? 1 : 0; W.stir = 0;
    if (a.fright && !['slap', 'dive', 'flee'].includes(a.mode)) set('flee', 6);
    if (a.mode === 'gnaw') { a.want = 0; a.to = null; a.hold = 1; this.watch(a, a.d < 15 ? 0.6 : 0, dt, 0.8); if (a.mt < 0) set('haul', 40); }
    else if (a.mode === 'haul') { a.hold = 1; a.t0 ??= GAP; const p = crest(a.t0, zb), far = a.z - p.z > 4.5; this.watch(a, 0, dt); if (go(far ? p.x - 2.4 : p.x, far ? p.z + 2.5 : p.z, 0.72) < 0.3 || a.mt < 0) set('tuck', 5.2); }
    else if (a.mode === 'tuck') { /* 叼着往枝缝里一拱一拱，松口，再用前爪按两下 */ a.want = 0; a.to = null; const u = 5.2 - a.mt; W.stir = u > 2.6 ? 1 : 0.35; a.nod = u < 2.6 ? 0.5 + 0.5 * S(u * 5.2) : 0.3; if (u > 2.5) a.hold = 0; if (a.mt < 0) { a.nod = 0; a.t0 = clamp(GAP + rr(-0.13, 0.13)); set('back', 40); } }
    else if (a.mode === 'back') { a.hold = 0; const near = Math.hypot(a.src[0] - a.x, a.src[1] - a.z) < 5; if (go(near ? a.src[0] : a.src[0] - 3.6, near ? a.src[1] : a.src[1] - 1.5, 0.8) < (near ? 0.35 : 1) && near || a.mt < 0) set('gnaw', rr(7, 12)); }
    else if (a.mode === 'pat') { a.want = 0; a.to = null; W.stir = S(t * 0.9 + a.ph) > -0.5 ? 1 : 0; a.nod = 0.25 * W.stir; this.watch(a, W.stir ? 0 : 0.5, dt); if (a.mt < 0) { a.nod = 0; a.t0 = clamp(a.t0 + rr(-0.14, 0.14), 0.2, 0.46); set('off', 9); } }
    else if (a.mode === 'off') { const p = crest(a.t0, zb); if (go(p.x - 2.3, p.z, 0.6) < 0.5 && wet || a.mt < 0) { set('dive', rr(3.5, 5)); a.dt0 = 0; a.mud = 1; } }
    else if (a.mode === 'climb') { const p = crest(a.t0, zb); if (go(p.x, p.z, 0.6) < 0.28 || a.mt < 0) set('pat', rr(8, 13)); }
    else if (a.mode === 'flee') { a.hold = 0; a.nod = 0; go(a.x - 3, a.z - 0.6, 1.4); if (!wet) a.want = 1.1; if (wet || a.mt < 0) { set('slap', 0.55); a.done = 0; } }
    else if (a.mode === 'slap') { a.want = 0.6; a.to = null; const u = 0.55 - a.mt; a.slap = u < 0.3 ? -0.9 * smooth(0, 0.28, u) : lerp(-0.9, 0.3, clamp((u - 0.3) / 0.07)); if (u > 0.35 && !a.done) { a.done = 1; this.splash(a, 1.1, 0.9, 1); } if (a.mt < 0) { set('dive', rr(6, 9)); a.dt0 = 0; a.mud = 0; } }
    else if (a.mode === 'dive') { a.want = a.hid ? 0 : 0.5; a.dt0 += dt; a.slap = damp(a.slap, 0, 6, dt); if (!a.hid) { a.px = -0.95 * smooth(0, 0.5, a.dt0); a.fy = wl - 1.3 * smooth(0.1, 0.9, a.dt0); } if (a.dt0 > 1) { a.hid = true; if ((a.bub = (a.bub || 0.5) - dt) < 0) { a.bub = rr(0.4, 0.9); g.water.drop(a.x + rr(-0.2, 0.2), a.z + rr(-0.2, 0.2), 0.2, 0.12); } }
      if (a.mt < 0) { if (!a.mud && a.d < 15) { a.mt = 1.5; return; } a.hid = false; a.fright = 0; a.px = 0.2; a.fy = wl; g.water.drop(a.x, a.z, 0.5, 0.3); set(a.i ? 'climb' : 'back', 25); } }
  }
  wake(a, dt, k) { if ((a.wk = (a.wk || 0) - dt) < 0) { a.wk = 0.34; this.g.water.drop(a.x + S(a.yaw) * 0.2 * a.rig.s, a.z + Math.cos(a.yaw) * 0.2 * a.rig.s, 0.3 * k + 0.1, 0.22 * k * clamp(a.v)); } }

  /* —— 鹈鹕：在开阔水面慢慢地游，埋头一兜，沥了水，仰头咽下去 —— */
  in_pelican(a, q) { a.z = q.z0 + a.i * 3.2; a.x = cx(a.z) + q.sd * (0.3 * hw(a.z) + a.i * 1.6); a.yaw = rr(-0.5, 0.5) + 0.6; a.fy = 0; a.mt = rr(3, 9); a.w.rest = a.W.rest = 1; a.hx = a.x; a.hz = a.z; }
  do_pelican(a, dt, t, c, q) {
    const sh = a.d < 9.5, b = this.g.boat.pos; a.turn = sh ? 0.9 : 0.35; a.acc = 1; a.fy = -0.02; if (a.poke) { a.poke = 0; a.stretch = 2.4; } a.stretch = Math.max(0, (a.stretch || 0) - dt); a.W.wing = a.stretch > 0.6 ? 1 : 0; a.fl += dt * 8;
    if (sh) { a.want = 1.05; const sd = Math.sign(a.x - b.x) || 1, x = a.x + sd * 4, z = a.z - 2; a.to = this.at(a, height(x, z) < -0.8 ? x : a.x - sd * 0.5, z - 3); a.W.rest = 0.4; } else { a.want = a.sc > 0 ? 0.1 : 0.26; a.W.rest = 1; a.to = this.at(a, a.hx + 4.5 * S(t * 0.07 + a.i * 0.5), a.hz + 6 * Math.cos(t * 0.06 + a.i * 0.4) - 1); } this.wake(a, dt, 0.7); this.watch(a, a.sc > 0 ? 0 : sh || a.d < 22 ? 0.6 : 0.35 * S(t * 0.31 + a.ph), dt, 1.1);
    if (a.sc > 0) { const u = a.sc; a.sc += dt / 5.2; if (u < 0.13 && a.sc >= 0.13) { const q2 = { x: a.x - S(a.yaw) * 0.95, z: a.z - Math.cos(a.yaw) * 0.95 }, [v, pan] = this.near(a); this.g.plunge(q2.x, q2.z, { m: 0.35, h: 0.25, flat: 0.5, v, pan }); } if (u > 0.4 && u < 0.72 && (a.dp = (a.dp || 0) - dt) < 0) { a.dp = rr(0.12, 0.3); this.g.water.drop(a.x - S(a.yaw) * 0.75 + rr(-0.1, 0.1), a.z - Math.cos(a.yaw) * 0.75 + rr(-0.1, 0.1), 0.14, 0.12); } if (a.sc >= 1) { a.sc = 0; a.mt = rr(7, 16); } } else if (a.mt < 0 && !sh) a.sc = 0.001;
  }

  /* —— 松鼠：一窜一停，捧着松果坐起来啃，尾巴一抖一抖 —— */
  in_squirrel(a, q) { const [x, z] = this.bank(q.s, q.sd, q.off); a.x = a.hx = x; a.z = a.hz = z; a.yaw = this.toBoat(a) + 0.8; a.mode = 'eat'; a.mt = rr(4, 8); a.fast = true; a.turn = 9; a.acc = 14; a.w.sit = a.W.sit = 1; a.eat = 1; }
  do_squirrel(a, dt, t, c, q) {
    if (a.poke || a.d < 6.5) { a.poke = 0; if (a.mode !== 'off') { a.mode = 'off'; a.mt = 3.2; } } const sit = (e, m) => { a.mode = 'eat'; a.eat = e; a.W.sit = 1; a.want = 0; a.to = null; a.mt = m; }; a.tilt = 0;
    if (a.mode === 'off') { a.eat = 0; a.W.sit = 0; const [x, z] = [cx(a.hz) + q.sd * (hw(a.hz) + 15), a.hz - 3]; this.walk(a, x, z, 3.8); this.watch(a, 0, dt); if (a.mt < 0) a.hid = true; return; }
    if (a.mode === 'eat') { this.watch(a, a.d < 15 ? 0.7 : 0.4 * Math.sign(S(t * 1.7 + a.ph)), dt * 3, 1); if (a.mt < 0) { a.mode = 'dash'; a.tx = a.hx + rr(-1.6, 1.8); a.tz = a.hz + rr(-3, 3); a.mt = 2; a.n = 0; } return; }
    a.eat = 0; a.W.sit = 0; this.watch(a, 0, dt); const stop = a.halt > 0; if (stop) { a.halt -= dt; a.want = 0; return; } if (this.walk(a, a.tx, a.tz, 2.7, 0.25) || a.mt < 0) { if (R() < 0.45) { a.tx = a.hx + rr(-1.6, 1.8); a.tz = a.hz + rr(-3, 3); a.mt = 2; a.halt = rr(0.3, 1); } else sit(R() < 0.7 ? 1 : 0, rr(3, 7)); } else if (R() < dt * 1.1) a.halt = rr(0.15, 0.6);
  }

  /* —— 白鹭：定住，探颈，一步一停，猛地一啄；船近了，飞到前头的浅滩去 —— */
  in_egret(a, q) { a.z = q.z0; a.sd = q.sd; a.x = this.shallow(a.z, q.sd); a.yaw = rr(0, TAU); a.mode = 'still'; a.mt = rr(3, 7); a.w.ext = a.W.ext = 0.3; a.turn = 1.1; a.acc = 5; a.hops = 0; }
  hunt(a, dt, t, walk) {
    const W = a.W; a.fl += dt * 9; if (a.mode === 'strike') { a.st += dt; const u = a.st; a.strike = u < 0.16 ? smooth(0, 0.16, u) : smooth(1.1, 0.55, u); if (u > 0.13 && !a.hit) { a.hit = 1; const x = a.x - S(a.yaw) * 0.55, z = a.z - Math.cos(a.yaw) * 0.55; this.g.water.drop(x, z, 0.3, 0.3); const [v, pan] = this.near(a); if (v > 0.2) this.g.audio.drop(0.06 * v, pan, 0, 0.3); } a.fish = a.got && u > 0.5 && u < 2; a.gulp = a.got ? smooth(1.2, 1.5, u) * smooth(2.5, 2.1, u) : 0; if (u > 2.6) { a.mode = 'still'; a.mt = rr(4, 9); a.strike = a.gulp = 0; a.fish = false; } return; }
    W.aim = a.mode === 'aim' ? 1 : 0; W.ext = a.mode === 'still' ? (S(t * 0.2 + a.ph) > 0 ? 0.15 : 0.8) : 0.95; W.stir = a.mode === 'stir' ? 1 : 0; a.want = a.mode === 'step' ? 0.2 : 0; if (a.mode === 'stir' && (a.wk = (a.wk || 0) - dt) < 0) { a.wk = 0.3; this.g.water.drop(a.x - S(a.yaw) * 0.22, a.z - Math.cos(a.yaw) * 0.22, 0.14, 0.1); }
    if (a.mt < 0) { const u = R(); if (a.mode === 'aim') { a.mode = 'strike'; a.st = 0; a.hit = 0; a.got = R() < 0.55; } else if (a.mode === 'stir' || u < 0.34) { a.mode = 'aim'; a.mt = rr(0.8, 2.4); } else if (walk && u < 0.66) { a.mode = 'step'; a.mt = rr(1.6, 4); const z = a.z + rr(-3, 3); a.to = this.at(a, this.shallow(z, a.sd), z); } else if (walk && u < 0.82) { a.mode = 'stir'; a.mt = rr(1.6, 3); } else { a.mode = 'still'; a.mt = rr(3, 8); } }
  }
  do_egret(a, dt, t, c, q) {
    const W = a.W; if (a.mode !== 'fly' && (a.d < 7.5 || a.poke)) { a.poke = 0; a.mode = 'fly'; a.ft = 0; a.T = a.hops > 1 ? 9 : 5; a.a = V3(a.x, this.ground(a), a.z); const z = a.z - (a.hops > 1 ? 75 : rr(24, 32)), x = this.shallow(z, q.sd); a.b = V3(x, height(x, z) + (a.hops > 1 ? 12 : 0), z); a.hops++; a.strike = a.gulp = 0; a.fish = false; const [v, pan] = this.near(a); this.g.audio.wings(3, 0.16 * v, pan); this.g.water.drop(a.x, a.z, 0.5, 0.4); }
    if (a.mode === 'fly') { a.ft += dt; const u = clamp(a.ft / a.T), e = smooth(0, 1, u) * 0.5 + u * 0.5, out = smooth(0.84, 1, u) * (a.hops > 2 ? 0 : 1); a.held = true; a.x = lerp(a.a.x, a.b.x, e) - q.sd * 2.5 * S(u * Math.PI); a.z = lerp(a.a.z, a.b.z, e); a.fy = lerp(a.a.y, a.b.y, e) + 3.6 * Math.pow(S(u * Math.PI), 0.8); a.to = Math.atan2(-(a.b.x - a.a.x), -(a.b.z - a.a.z)); a.turn = 4; W.wing = 1; W.fly = 1 - out; W.ext = 0.2; W.aim = W.stir = 0; a.fl += dt * (u < 0.2 ? 11 : 7); a.want = 0; this.watch(a, 0, dt); a.px = 0.3 * smooth(0.14, 0, u) + 0.45 * out; if (u >= 1) { if (a.hops > 2) { a.hid = true; a.mode = 'gone'; a.mt = 99; return; } a.mode = 'still'; a.mt = rr(3, 6); a.fy = null; a.held = false; a.px = 0; W.wing = W.fly = 0; a.turn = 1.1; this.g.water.drop(a.x, a.z, 0.4, 0.3); } return; }
    if (a.mode === 'gone') return; this.watch(a, a.d < 14 ? 0.5 : 0, dt, 1); this.hunt(a, dt, t, true);
  }
  /** 白鹭群里离船最近的两三只换成精细的，会探颈会啄；别的还是远远的影子 */
  egrets(dt, t) {
    const E = this.g.life.egret.b, b = this.g.boat.pos, want = []; for (const q of E) { q.fine = false; if (q.mode === 'perch') { const d = Math.hypot(q.p.x - b.x, q.p.z - b.z); if (d < 46) want.push([d, q]); } } if (!want.length && !this.stand.length) return; want.sort((x, y) => x[0] - y[0]); want.length = Math.min(want.length, 3);
    this.stand = this.stand.filter(r => { if (r.q.mode === 'perch' && Math.hypot(r.q.p.x - b.x, r.q.p.z - b.z) < 52) return true; this.give('egret', r.a.rig); return false; }); if (want.length && !this.need('egret')) return;
    for (const [d, q] of want) if (this.stand.length < 3 && d > 15 && !this.stand.some(r => r.q === q)) { const a = { k: 'egret', q: { b: 'egret' }, rig: this.take('egret'), ph: R() * 9, v: 0, want: 0, p: 0, yaw: Math.atan2(-q.v.x, -q.v.z), to: null, look: 0, strike: 0, gulp: 0, fl: 0, fish: false, mode: 'still', mt: rr(1, 6), pos: V3(), y: 0, lift: 0, pit: 0, slope: 0, x: q.p.x, z: q.p.z, fy: q.p.y - 0.34, held: true, w: {}, W: {} }; for (const n of ['ext', 'aim', 'fly', 'stir', 'wing']) a.w[n] = a.W[n] = 0; a.w.ext = 0.5; this.stand.push({ q, a }); }
    for (const { q, a } of this.stand) { q.fine = true; a.d = Math.hypot(a.x - b.x, a.z - b.z); a.mt -= dt; this.hunt(a, dt, t, false); this.watch(a, a.d < 20 ? 0.5 : 0.25 * S(t * 0.4 + a.ph), dt, 1); this.move(a, dt, t); }
  }
}

/** 标本台（只在测试时用）：把一只摆在船前的水面上，摆个姿势，从某个角度看 */
const SHOW = { bind: {}, walk: { v: 0.9, p: 0.1 }, walk2: { v: 0.9, p: 0.35 }, run: { v: 5, p: 0.2, bound: 1 }, run2: { v: 5, p: 0.55, bound: 1, W: { flare: 1 } }, graze: { W: { graze: 1 } }, alert: { look: 1.2, W: { alert: 1, flare: 1 } }, sit: { W: { sit: 1 }, hold: 1, eat: 1, tilt: 0.3 }, lie: { W: { lie: 1 } }, nap: { W: { lie: 1, nap: 1 } }, trot: { v: 3, p: 0.1 }, swim: { W: { swim: 1 }, hold: 1 }, slap: { W: { swim: 1 }, slap: -0.9 }, still: { W: { ext: 0.1 } }, aim: { W: { ext: 1, aim: 1 } }, strike: { strike: 1, W: { ext: 1 } }, gulp: { gulp: 1, fish: true, W: { ext: 0.9 } }, fly: { fl: 1.4, W: { fly: 1, wing: 1 } }, fly2: { fl: 4.4, W: { fly: 1, wing: 1 } }, step: { v: 0.2, p: 0.85, W: { ext: 0.9 } }, rest: { W: { rest: 1 } }, scoop: { sc: 0.24 }, drain: { sc: 0.58 }, swallow: { sc: 0.86 }, dry: { dry: 1 }, dive: { dive: 1, swim: 1 } };
export const zoo = g => (kind, pose, an, near = 1) => {
  let ms = 0, mx = 0; const it = make(kind); for (;;) { const q = performance.now(), d = it.next().done, e = performance.now() - q; ms += e; mx = Math.max(mx, e); if (d) break; }
  const Z = g._zoo ??= {}; if (Z.r) g.scene.remove(Z.r.mesh); const r = Z.r = beast(kind).wire(), o = SHOW[pose] || {}; r.mesh.visible = true; const a = { rig: r, ph: 1, v: 0, p: 0, look: 0, lookY: 0, tilt: 0, wag: 0, bound: 0, slap: 0, hold: 0, eat: 0, strike: 0, gulp: 0, sc: 0, yawn: 0, fl: 0, fish: false, lift: 0, pit: 0, ...o, w: { graze: 0, sit: 0, lie: 0, alert: 0, nap: 0, flare: 0, swim: 0, ext: 0.6, aim: 0, fly: 0, stir: 0, wing: 0, rest: 0, ...o.W } };
  if (kind === 'cormorant') cormorantPose(r, 1, 1, o); else if (pose !== 'bind') { const [P, q, T] = POSE[kind]; P(a, 1, q); T?.(a, 1); r.solve(); } else r.solve();
  g.scene.add(r.mesh); const b = g.boat.pos, Y = 1.2; r.mesh.position.set(b.x, Y + a.lift, b.z - 26); r.mesh.rotation.set(a.pit, 0, 0); r.mesh.updateMatrixWorld();
  const B = r.mesh.geometry.boundingSphere, D = B.radius / 1.5 * r.s * 3.1 * near, c = g.engine.camera, y = Y + B.center.y * r.s; c.position.set(b.x + S(an) * D, y + D * 0.11, b.z - 26 + Math.cos(an) * D); c.lookAt(b.x, y, b.z - 26); c.updateMatrixWorld(); g.engine.render(); return { ms: Math.round(ms), mx: +mx.toFixed(1), tri: r.mesh.geometry.index.count / 3 | 0 };
};
