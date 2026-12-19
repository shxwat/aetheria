import * as T from 'three';
import { buildings, roads } from './layout';
import { riverX } from './terrain';
import { createRandom } from './random';

/** A parchment survey drawn from the same street and building positions as the city. */
export function valleyChart() {
  const page = document.createElement('canvas');
  page.width = 1024;
  page.height = 768;
  const ctx = page.getContext('2d')!;
  const random = createRandom(742);
  ctx.fillStyle = '#e6cf99';
  ctx.fillRect(0, 0, 1024, 768);
  ctx.strokeStyle = '#7a462c';
  for (const inset of [13, 19, 32]) {
    ctx.lineWidth = inset === 19 ? 5 : 2;
    ctx.strokeRect(inset, inset, 1024 - 2 * inset, 768 - 2 * inset);
  }
  ctx.save();
  ctx.translate(512, 435);
  ctx.scale(6, 6);
  ctx.strokeStyle = '#776a40';
  ctx.lineWidth = 0.24;
  for (let i = 0; i < 270; i++) {
    const x = (random() - 0.5) * 148,
      z = random() * 108 - 63;
    if (Math.abs(x) < 40 || (x > 37 && z < -35 && x < 53)) continue;
    ctx.beginPath();
    ctx.moveTo(x - 1, z + 1);
    ctx.lineTo(x, z - 1.7);
    ctx.lineTo(x + 1, z + 1);
    ctx.stroke();
  }
  ctx.lineJoin = 'round';
  ctx.strokeStyle = '#57858a';
  ctx.lineWidth = 4;
  ctx.beginPath();
  for (let z = -66; z <= 49; z++) ctx.lineTo(riverX(z), z);
  ctx.stroke();
  ctx.strokeStyle = '#b0844a';
  ctx.lineWidth = 1.12;
  for (const { p } of roads) {
    ctx.beginPath();
    for (const [x, z] of p) ctx.lineTo(x, z);
    ctx.stroke();
  }
  ctx.fillStyle = '#83442f';
  for (const b of buildings) {
    if (b.z < -62) continue;
    ctx.save();
    ctx.translate(b.x, b.z);
    ctx.rotate(b.rot);
    ctx.fillRect(-b.w * 0.32, -b.d * 0.32, b.w * 0.64, b.d * 0.64);
    ctx.restore();
  }
  ctx.restore();
  ctx.fillStyle = '#543323';
  ctx.font = 'italic 40px Georgia';
  ctx.fillText('Aetheria', 60, 94);
  ctx.font = 'italic 22px Georgia';
  ctx.fillText('Old Town', 112, 537);
  ctx.fillText('Crown Court', 694, 138);
  ctx.fillText('Mill Quarter', 715, 567);
  ctx.translate(898, 650);
  for (let i = 0; i < 8; i++) {
    ctx.rotate(Math.PI / 4);
    ctx.beginPath();
    ctx.moveTo(-7, 0);
    ctx.lineTo(0, i % 2 ? 56 : 34);
    ctx.lineTo(7, 0);
    ctx.fill();
  }
  const texture = new T.CanvasTexture(page);
  texture.colorSpace = T.SRGBColorSpace;
  texture.anisotropy = 8;
  return new T.MeshStandardMaterial({ map: texture, emissiveMap: texture, emissive: 0x594630 });
}
