import * as THREE from 'three';

// ============================================================================
// MILESTONE 1.2 — ATMOSPHERE, DIAGONAL RAIN STREAKS, TRAIL PARTICLES & BLOOM
// ============================================================================

interface TrailParticle {
  mesh: THREE.Mesh;
  vx: number;
  vy: number;
  vz: number;
  life: number;
  maxLife: number;
}

export function createBloomSprite(
  tex: THREE.Texture,
  scaleX: number,
  scaleY: number,
  opacity: number
): THREE.Sprite {
  const mat = new THREE.SpriteMaterial({
    map: tex,
    blending: THREE.AdditiveBlending,
    transparent: true,
    opacity,
    depthWrite: false
  });
  const sp = new THREE.Sprite(mat);
  sp.scale.set(scaleX, scaleY, 1);
  return sp;
}

export class AtmosphereFX {
  private scene: THREE.Scene;
  private rainLines: THREE.LineSegments;
  private rainPos: Float32Array;
  private rainCount = 380;

  private dustPoints: THREE.Points;
  private dustPos: Float32Array;
  private dustCount = 120;

  private trails: TrailParticle[] = [];
  private trailGeo = new THREE.BoxGeometry(0.14, 0.14, 0.14);
  private trailCyanMat = new THREE.MeshBasicMaterial({ color: '#6cf4ff', transparent: true, opacity: 0.7 });
  private trailSmokeMat = new THREE.MeshBasicMaterial({ color: '#c4ab8c', transparent: true, opacity: 0.5 });

  constructor(scene: THREE.Scene) {
    this.scene = scene;

    // 1. Diagonal 3D Cyberpunk Rain Streaks (LineSegments = crisp rain streaks, 1 draw call!)
    const rainGeo = new THREE.BufferGeometry();
    this.rainPos = new Float32Array(this.rainCount * 6);
    for (let i = 0; i < this.rainCount; i++) {
      this.resetDrop(i, Math.random() * 18);
    }
    rainGeo.setAttribute('position', new THREE.BufferAttribute(this.rainPos, 3));
    const rainMat = new THREE.LineBasicMaterial({ color: '#9eefff', transparent: true, opacity: 0.42 });
    this.rainLines = new THREE.LineSegments(rainGeo, rainMat);
    this.rainLines.visible = false;
    this.rainLines.frustumCulled = false;
    scene.add(this.rainLines);

    // 2. Ambient Drifting Sea-Spray / City Dust Motes (1 draw call)
    const dustGeo = new THREE.BufferGeometry();
    this.dustPos = new Float32Array(this.dustCount * 3);
    for (let i = 0; i < this.dustCount; i++) {
      this.dustPos[i * 3] = (Math.random() - 0.5) * 34;
      this.dustPos[i * 3 + 1] = 0.5 + Math.random() * 7;
      this.dustPos[i * 3 + 2] = (Math.random() - 0.5) * 34;
    }
    dustGeo.setAttribute('position', new THREE.BufferAttribute(this.dustPos, 3));
    this.dustPoints = new THREE.Points(
      dustGeo,
      new THREE.PointsMaterial({ color: '#d8e8f2', size: 0.09, transparent: true, opacity: 0.3 })
    );
    this.dustPoints.frustumCulled = false;
    scene.add(this.dustPoints);
  }

  private resetDrop(i: number, y: number): void {
    const x = (Math.random() - 0.5) * 34;
    const z = (Math.random() - 0.5) * 34;
    const idx = i * 6;
    this.rainPos[idx] = x;
    this.rainPos[idx + 1] = y;
    this.rainPos[idx + 2] = z;
    this.rainPos[idx + 3] = x - 0.14;
    this.rainPos[idx + 4] = y - 0.95;
    this.rainPos[idx + 5] = z + 0.08;
  }

  setRainEnabled(enabled: boolean): void {
    this.rainLines.visible = enabled;
  }

  spawnVehicleTrail(pos: THREE.Vector3, isHover: boolean): void {
    if (this.trails.length > 48) return;
    const mesh = new THREE.Mesh(
      this.trailGeo,
      (isHover ? this.trailCyanMat : this.trailSmokeMat).clone()
    );
    mesh.position.set(
      pos.x + (Math.random() - 0.5) * 0.28,
      pos.y + 0.18 + Math.random() * 0.12,
      pos.z + (Math.random() - 0.5) * 0.28
    );
    this.scene.add(mesh);
    this.trails.push({
      mesh,
      vx: (Math.random() - 0.5) * 0.4,
      vy: 0.45 + Math.random() * 0.35,
      vz: (Math.random() - 0.5) * 0.4,
      life: 0.42,
      maxLife: 0.42
    });
  }

  update(dt: number, t: number, focusPos: THREE.Vector3): void {
    // Keep weather box centered on camera focus across both cities
    this.dustPoints.position.set(focusPos.x, 0, focusPos.z);
    for (let i = 0; i < this.dustCount; i++) {
      this.dustPos[i * 3] += Math.sin(t * 0.6 + i) * dt * 0.25;
      this.dustPos[i * 3 + 1] += Math.cos(t * 0.5 + i) * dt * 0.12;
    }
    this.dustPoints.geometry.attributes.position.needsUpdate = true;

    if (this.rainLines.visible) {
      this.rainLines.position.set(focusPos.x, 0, focusPos.z);
      const speedY = 21 * dt;
      const driftX = -2.8 * dt;
      for (let i = 0; i < this.rainCount; i++) {
        const idx = i * 6;
        this.rainPos[idx] += driftX;
        this.rainPos[idx + 1] -= speedY;
        this.rainPos[idx + 3] += driftX;
        this.rainPos[idx + 4] -= speedY;
        if (this.rainPos[idx + 1] < -0.5) {
          this.resetDrop(i, 15 + Math.random() * 4);
        }
      }
      this.rainLines.geometry.attributes.position.needsUpdate = true;
    }

    // Update vehicle exhaust / repulsor trails
    for (let i = this.trails.length - 1; i >= 0; i--) {
      const p = this.trails[i];
      p.life -= dt;
      if (p.life <= 0) {
        this.scene.remove(p.mesh);
        (p.mesh.material as THREE.Material).dispose();
        this.trails.splice(i, 1);
        continue;
      }
      p.mesh.position.x += p.vx * dt;
      p.mesh.position.y += p.vy * dt;
      p.mesh.position.z += p.vz * dt;
      const frac = p.life / p.maxLife;
      p.mesh.scale.setScalar(0.5 + (1 - frac) * 1.1);
      (p.mesh.material as THREE.MeshBasicMaterial).opacity = frac * 0.65;
    }
  }
}
