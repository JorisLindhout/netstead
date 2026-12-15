import { paintedVertices } from './materials';
import * as T from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

// Bake the stationary parts once per template, leaving the GLB editable.
// Each animated pivot gets its own local batch. Keep named crew parts,
// status lights, transparent surfaces and inventory drawers independent.
export function batchTemplate(root: T.Object3D) {
  root.updateMatrixWorld(true);
  function collect(anchor: T.Object3D) {
    const parts: T.Mesh<T.BufferGeometry, T.MeshLambertMaterial>[] = [];
    function visit(o: T.Object3D) {
      if (o instanceof T.Mesh) {
        if (
          o.userData.lit ||
          o.userData.steam != null ||
          o.userData.drawer != null ||
          o.material.transparent ||
          !o.visible
        )
          return;
        if (/^(display|wifi|plate|hand|boot|face|hair|curl|phone|onAir)/.test(o.name)) return;
        parts.push(o as T.Mesh<T.BufferGeometry, T.MeshLambertMaterial>);
      } else if (
        /^(neck|phone|body|rays_|medium|rich|float|roof|lettering|spin|roller|orbit|press|shake|sway|track|scan|cut|gauge|winch|slipway|hoist|eyes|arm|leftArm)/.test(
          o.name,
        )
      ) {
        collect(o);
        return;
      }
      for (const child of o.children) visit(child);
    }
    for (const child of anchor.children.slice()) visit(child);
    if (parts.length < 2) return;
    const inverse = anchor.matrixWorld.clone().invert();
    const geos = parts.map((m) => {
      const geo = m.geometry.index ? m.geometry.toNonIndexed() : m.geometry.clone();
      geo.applyMatrix4(new T.Matrix4().multiplyMatrices(inverse, m.matrixWorld));
      const colors = new Float32Array(geo.attributes.position.count * 3);
      for (let i = 0; i < colors.length; i += 3) m.material.color.toArray(colors, i);
      geo.setAttribute('color', new T.BufferAttribute(colors, 3));
      return geo;
    });
    const merged = mergeGeometries(geos);
    if (!merged) return;
    parts.forEach((m) => m.removeFromParent());
    anchor.add(new T.Mesh(merged, paintedVertices()));
  }
  collect(root);
}
