import * as T from 'three';

// Frames can have any number of clients. Grow buffers on demand, retaining shared geometries.
export class Instances {
  private mesh: T.InstancedMesh;
  private readonly pose = new T.Object3D();
  private readonly color = new T.Color();

  constructor(
    private parent: T.Object3D,
    private geometry: T.BufferGeometry,
    private material: T.Material,
    capacity = 64,
  ) {
    this.mesh = this.allocate(capacity);
  }

  private allocate(capacity: number) {
    const mesh = new T.InstancedMesh(this.geometry, this.material, capacity);
    mesh.count = 0;
    mesh.frustumCulled = false;
    mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
    this.parent.add(mesh);
    return mesh;
  }

  begin() {
    this.mesh.count = 0;
  }

  add(
    color: number | T.Color,
    x: number,
    y: number,
    z: number,
    sx: number,
    sy: number,
    sz: number,
    rx = 0,
    ry = 0,
    rz = 0,
  ) {
    if (this.mesh.count === this.mesh.instanceMatrix.count) {
      const old = this.mesh;
      this.mesh = this.allocate(old.count * 2);
      this.mesh.count = old.count;
      this.mesh.instanceMatrix.array.set(old.instanceMatrix.array);
      if (old.instanceColor) {
        this.mesh.setColorAt(0, this.color);
        this.mesh.instanceColor!.array.set(old.instanceColor.array);
      }
      old.removeFromParent();
      old.dispose();
    }
    const p = this.pose;
    p.position.set(x, y, z);
    p.scale.set(sx, sy, sz);
    p.rotation.set(rx, ry, rz);
    p.updateMatrix();
    this.mesh.setMatrixAt(this.mesh.count, p.matrix);
    this.mesh.setColorAt(this.mesh.count++, typeof color === 'number' ? this.color.setHex(color) : color);
  }

  end() {
    this.mesh.visible = this.mesh.count > 0;
    if (this.mesh.visible) {
      this.mesh.instanceMatrix.needsUpdate = true;
      if (this.mesh.instanceColor) this.mesh.instanceColor.needsUpdate = true;
    }
  }
}
