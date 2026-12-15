import { useEffect, useRef } from 'react';
import * as THREE from 'three';
import type { CrewIdentity } from '../game/types';
import { createToonMaterial } from './celMaterials';
import { createWorkerModel, setWorkerRigGear, setWorkerRigGender } from './models';

interface WorkerPreview3DProps {
  identity: CrewIdentity;
  hintText: string;
}

function detectSoftwareGl(): boolean {
  try {
    const canvas = document.createElement('canvas');
    const gl = canvas.getContext('webgl2');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param));
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

export function WorkerPreview3D({ identity, hintText }: WorkerPreview3DProps) {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const identityRef = useRef<CrewIdentity>(identity);
  identityRef.current = identity;

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const isSoftwareGl = detectSoftwareGl();
    const width = container.clientWidth || 180;
    const height = container.clientHeight || 220;

    const renderer = new THREE.WebGLRenderer({
      antialias: !isSoftwareGl,
      alpha: true,
      powerPreference: 'high-performance',
    });
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.NoToneMapping;
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    renderer.setSize(width, height);
    renderer.domElement.style.display = 'block';
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0xeef4fa);

    const camera = new THREE.PerspectiveCamera(34, width / height, 0.1, 30);
    camera.position.set(0, 1.35, 3.65);
    camera.lookAt(0, 0.92, 0);

    const hemiLight = new THREE.HemisphereLight(0xe0f2fe, 0xe7dcc8, 1.1);
    scene.add(hemiLight);

    const keyLight = new THREE.DirectionalLight(0xfff4dd, 1.45);
    keyLight.position.set(2.5, 4.5, 3.2);
    scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight(0x93c5fd, 0.55);
    rimLight.position.set(-2.5, 2.5, -2.5);
    scene.add(rimLight);

    // LEGO Studded Turntable Podium
    const podium = new THREE.Mesh(
      new THREE.CylinderGeometry(0.72, 0.78, 0.12, 24),
      createToonMaterial(0xcbd5e1)
    );
    podium.position.y = -0.06;
    scene.add(podium);

    const studGeo = new THREE.CylinderGeometry(0.11, 0.11, 0.06, 12);
    const studMat = createToonMaterial(0x94a3b8);
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      const stud = new THREE.Mesh(studGeo, studMat);
      stud.position.set(Math.cos(a) * 0.48, 0.03, Math.sin(a) * 0.48);
      scene.add(stud);
    }

    const worker = createWorkerModel(identityRef.current, false);
    worker.group.position.set(0, 0, 0);
    scene.add(worker.group);

    let yaw = 0.35;
    let dragging = false;
    let lastX = 0;

    const onPointerDown = (e: PointerEvent) => {
      dragging = true;
      lastX = e.clientX;
    };
    const onPointerMove = (e: PointerEvent) => {
      if (!dragging) return;
      const dx = e.clientX - lastX;
      lastX = e.clientX;
      yaw += dx * 0.015;
    };
    const onPointerUp = () => {
      dragging = false;
    };

    renderer.domElement.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('pointermove', onPointerMove);
    window.addEventListener('pointerup', onPointerUp);

    const onResize = () => {
      if (!container) return;
      const w = container.clientWidth || 180;
      const h = container.clientHeight || 220;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    };
    const ro = new ResizeObserver(onResize);
    ro.observe(container);

    let lastTimeMs = performance.now();
    let frameId = 0;
    let disposed = false;

    function afterDraw(cb: () => void) {
      const gl = renderer.getContext() as WebGL2RenderingContext;
      const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      const poll = () => {
        if (disposed) return;
        const status = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
        if (status === gl.UNSIGNALED) {
          frameId = window.setTimeout(poll, 5);
        } else {
          if (sync) gl.deleteSync(sync);
          frameId = window.setTimeout(cb, 80);
        }
      };
      frameId = window.setTimeout(poll, 5);
    }

    function tick() {
      if (disposed) return;
      const nowMs = performance.now();
      const dt = Math.min((nowMs - lastTimeMs) / 1000, 0.05);
      lastTimeMs = nowMs;

      const cur = identityRef.current;
      worker.helmetMat.color.set(cur.helmetColor);
      worker.vestMat.color.set(cur.vestColor);
      worker.skinMat.color.set(cur.skinColor);
      setWorkerRigGear(worker, cur.gear);
      setWorkerRigGender(worker, cur.gender);

      if (!dragging) {
        yaw += dt * 0.65;
      }
      worker.group.rotation.y = yaw;
      worker.leftArm.rotation.z = -0.17 - Math.sin(nowMs * 0.002) * 0.03;
      worker.rightArm.rotation.z = 0.17 + Math.sin(nowMs * 0.002) * 0.03;

      renderer.render(scene, camera);

      if (isSoftwareGl) {
        afterDraw(tick);
      } else {
        frameId = requestAnimationFrame(tick);
      }
    }

    tick();

    return () => {
      disposed = true;
      cancelAnimationFrame(frameId);
      clearTimeout(frameId);
      ro.disconnect();
      renderer.domElement.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerUp);
      scene.traverse((obj) => {
        if (obj instanceof THREE.Mesh) {
          obj.geometry.dispose();
          if (Array.isArray(obj.material)) obj.material.forEach((m) => m.dispose());
          else obj.material.dispose();
        }
      });
      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, []);

  return (
    <div className="relative w-full h-52 sm:h-60 rounded-sm border-2 border-slate-900 overflow-hidden bg-[#eef4fa] shadow-[inset_0_2px_0_rgba(255,255,255,0.8)]">
      <div ref={mountRef} className="w-full h-full cursor-grab active:cursor-grabbing" />
      <div className="absolute bottom-1.5 inset-x-0 text-center pointer-events-none">
        <span className="text-[10px] font-bold text-slate-600 bg-white/80 px-2 py-0.5 rounded-xs border border-slate-900/15">
          {hintText}
        </span>
      </div>
    </div>
  );
}
