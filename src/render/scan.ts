import * as THREE from 'three';
import { SplatMesh } from '@sparkjsdev/spark';
import type { SceneTransform } from '../sim/grid.ts';

/** Puts the scan into world axes: metres, y up, floor at 0. */
export function placeScan(splat: SplatMesh, T: SceneTransform): SplatMesh {
  const [a, b, c] = T.R; splat.quaternion.setFromRotationMatrix(new THREE.Matrix4().set(a[0], a[1], a[2], 0, b[0], b[1], b[2], 0, c[0], c[1], c[2], 0, 0, 0, 0, 1));
  splat.scale.setScalar(T.scale); splat.position.set(T.t[0], T.t[1], T.t[2]); return splat;
}
/** Download with progress, 0..1. Servers that compress on the fly give no length, so it can stay at 0 until the end. */
export async function download(url: string, progress: (f: number) => void): Promise<Uint8Array> {
  const r = await fetch(url); if (!r.ok || !r.body) throw new Error(`${url}: HTTP ${r.status}`); const total = Number(r.headers.get('content-length')) || 0, parts: Uint8Array[] = []; let n = 0;
  for (const rd = r.body.getReader(); ;) { const { done, value } = await rd.read(); if (done) break; parts.push(value); n += value.length; if (total) progress(Math.min(1, n / total)); }
  const out = new Uint8Array(n); let at = 0; for (const p of parts) { out.set(p, at); at += p.length; } progress(1); return out;
}
export async function loadScan(url: string, T: SceneTransform, progress: (f: number) => void = () => {}): Promise<SplatMesh> {
  const splat = placeScan(new SplatMesh({ fileBytes: await download(url, progress), fileName: 'scan.sog' }), T); await splat.initialized; return splat;
}
/** row-major rotation of a camera, the form QualityField.view expects */
export const rowMajor = (c: THREE.Camera): number[] => { const m = c.matrixWorld.elements; return [m[0], m[4], m[8], m[1], m[5], m[9], m[2], m[6], m[10]]; };
