import * as THREE from 'three';

let sharedOutlineMaterial: THREE.MeshBasicMaterial | null = null;
let sharedEdgeMaterial: THREE.LineBasicMaterial | null = null;
let sharedGradientMap: THREE.DataTexture | null = null;
let sharedShadowTexture: THREE.CanvasTexture | null = null;

export function getToonGradientMap(): THREE.DataTexture {
  if (sharedGradientMap) return sharedGradientMap;
  // Crisp 4-band cel-shading steps for bright, readable LEGO plastic
  const tones = new Uint8Array([125, 175, 225, 255]);
  const tex = new THREE.DataTexture(tones, tones.length, 1, THREE.RedFormat);
  tex.minFilter = THREE.NearestFilter;
  tex.magFilter = THREE.NearestFilter;
  tex.generateMipmaps = false;
  tex.needsUpdate = true;
  sharedGradientMap = tex;
  return sharedGradientMap;
}

export function createToonMaterial(
  color: THREE.ColorRepresentation,
  options?: {
    emissive?: THREE.ColorRepresentation;
    emissiveIntensity?: number;
    roughness?: number;
    metalness?: number;
  }
): THREE.MeshToonMaterial {
  return new THREE.MeshToonMaterial({
    color,
    gradientMap: getToonGradientMap(),
    emissive: options?.emissive ?? 0x000000,
    emissiveIntensity: options?.emissiveIntensity ?? 0,
  });
}

export function getOutlineMaterial(): THREE.MeshBasicMaterial {
  if (sharedOutlineMaterial) return sharedOutlineMaterial;
  sharedOutlineMaterial = new THREE.MeshBasicMaterial({
    color: 0x0f172a,
    side: THREE.BackSide,
  });
  return sharedOutlineMaterial;
}

export function getEdgeMaterial(): THREE.LineBasicMaterial {
  if (sharedEdgeMaterial) return sharedEdgeMaterial;
  sharedEdgeMaterial = new THREE.LineBasicMaterial({
    color: 0x0f172a,
    transparent: true,
    opacity: 0.34,
  });
  return sharedEdgeMaterial;
}

export function addCelOutline(mesh: THREE.Mesh, scale = 1.05): void {
  const outline = new THREE.Mesh(mesh.geometry, getOutlineMaterial());
  outline.scale.setScalar(scale);
  outline.castShadow = false;
  outline.receiveShadow = false;
  mesh.add(outline);
}

export function addInkEdges(mesh: THREE.Mesh, thresholdAngle = 28): void {
  const edges = new THREE.EdgesGeometry(mesh.geometry, thresholdAngle);
  const lines = new THREE.LineSegments(edges, getEdgeMaterial());
  mesh.add(lines);
}

export function createContactShadowDisc(radius = 0.55): THREE.Mesh {
  if (!sharedShadowTexture) {
    const canvas = document.createElement('canvas');
    canvas.width = 64;
    canvas.height = 64;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      const grad = ctx.createRadialGradient(32, 32, 4, 32, 32, 30);
      grad.addColorStop(0, 'rgba(15, 23, 42, 0.34)');
      grad.addColorStop(1, 'rgba(15, 23, 42, 0)');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, 64, 64);
    }
    sharedShadowTexture = new THREE.CanvasTexture(canvas);
    sharedShadowTexture.colorSpace = THREE.SRGBColorSpace;
  }
  const geo = new THREE.CircleGeometry(radius, 18);
  const mat = new THREE.MeshBasicMaterial({
    map: sharedShadowTexture,
    transparent: true,
    depthWrite: false,
  });
  const disc = new THREE.Mesh(geo, mat);
  disc.rotation.x = -Math.PI / 2;
  disc.position.y = 0.015;
  return disc;
}

export function createBlueprintGroundTexture(maxAnisotropy: number): THREE.CanvasTexture {
  // Iconic green LEGO baseplate repeating stud texture for ground plane
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = '#53a635';
    ctx.fillRect(0, 0, 512, 512);

    const cells = 4;
    const cellSize = 512 / cells;
    for (let gx = 0; gx < cells; gx++) {
      for (let gy = 0; gy < cells; gy++) {
        const cx = (gx + 0.5) * cellSize;
        const cy = (gy + 0.5) * cellSize;
        const r = cellSize * 0.24;

        // Subtle baseplate grid seam
        ctx.strokeStyle = 'rgba(20, 60, 15, 0.14)';
        ctx.lineWidth = 2;
        ctx.strokeRect(gx * cellSize, gy * cellSize, cellSize, cellSize);

        // Stud drop shadow
        ctx.fillStyle = 'rgba(15, 50, 10, 0.28)';
        ctx.beginPath();
        ctx.arc(cx + 3, cy + 4, r, 0, Math.PI * 2);
        ctx.fill();

        // Stud top disc
        ctx.fillStyle = '#5eb83e';
        ctx.beginPath();
        ctx.arc(cx, cy, r, 0, Math.PI * 2);
        ctx.fill();

        // Specular rim
        ctx.strokeStyle = 'rgba(220, 255, 200, 0.35)';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(cx, cy, r - 1.5, Math.PI * 0.9, Math.PI * 1.85);
        ctx.stroke();
      }
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(50, 50);
  tex.anisotropy = Math.min(8, maxAnisotropy);
  return tex;
}

export function createBriefingBoardTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 160;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = '#1e3a5f';
    ctx.fillRect(0, 0, 256, 160);
    ctx.strokeStyle = '#93c5fd';
    ctx.lineWidth = 3;
    ctx.strokeRect(10, 10, 236, 140);

    // Simple visual LEGO brick icons: ramp, blocks, checkmark
    ctx.fillStyle = '#f59e0b';
    ctx.fillRect(28, 36, 60, 14);
    ctx.fillStyle = '#38bdf8';
    ctx.fillRect(28, 62, 86, 10);
    ctx.fillStyle = '#4ade80';
    ctx.beginPath();
    ctx.arc(180, 82, 26, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(168, 82);
    ctx.lineTo(177, 92);
    ctx.lineTo(194, 71);
    ctx.stroke();

    ctx.fillStyle = '#e2e8f0';
    ctx.fillRect(28, 92, 94, 8);
    ctx.fillRect(28, 110, 74, 8);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = Math.min(4, maxAnisotropy);
  return tex;
}
