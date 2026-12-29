
import * as THREE from 'three';
import { useControls } from 'leva';
import { useRef, useEffect, useMemo } from 'react';
import { CSG } from 'three-csg-ts';
import { mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { Line, Html } from '@react-three/drei';

// =====================================
// DIMENSION COMPONENT
// =====================================

function Dimension({ start, end, label, labelPosition }) {
  const a = new THREE.Vector3(...start);
  const b = new THREE.Vector3(...end);

  const direction = b.clone().sub(a).normalize();

  const reference = Math.abs(direction.z) > 0.9
    ? new THREE.Vector3(0, 1, 0)
    : new THREE.Vector3(0, 0, 1);

  const perpendicular = direction.clone()
    .cross(reference)
    .normalize();

  const arrowSize = 1.2;

  function arrowPoints(point, sign) {
    const inward = direction.clone().multiplyScalar(sign * arrowSize);
    const side = perpendicular.clone().multiplyScalar(arrowSize * 0.4);

    return [
      point.clone().add(inward).add(side),
      point.clone().add(inward).sub(side)
    ];
  }

  const startArrow = arrowPoints(a, 1);
  const endArrow = arrowPoints(b, -1);

  const lineStyle = {
    color: '#55b8ff',
    lineWidth: 2,
    depthTest: false,
    renderOrder: 1000
  };

  return (
    <group renderOrder={1000}>
      {/* MAIN DIMENSION LINE */}
      <Line
        points={[a, b]}
        {...lineStyle}
      />

      {/* START ARROW */}
      <Line
        points={startArrow}
        {...lineStyle}
      />

      {/* END ARROW */}
      <Line
        points={endArrow}
        {...lineStyle}
      />

      {/* DIMENSION TEXT */}
      <Html
        position={labelPosition}
        center
        distanceFactor={10}
        occlude={false}
        zIndexRange={[10000, 0]}
        style={{
          pointerEvents: 'none'
        }}
      >
        <div style={{
    display: 'block',
    color: '#ffffff',
    background: 'rgba(15, 23, 42, 0.98)',
    border: '2px solid #55b8ff',
    borderRadius: '7px',
    padding: '8px 14px',
    fontFamily: 'Arial, sans-serif',
    fontSize: '200px',
    fontWeight: '800',
    whiteSpace: 'nowrap',
    textAlign: 'center',
    userSelect: 'none',
    visibility: 'visible',
    opacity: 1,
    textShadow: '0 1px 3px rgba(0,0,0,0.8)'
  }}>
    {String(label)}
  </div>
</Html>
    </group>
  );
}

// =====================================
// Parametric Clamp
// =====================================

export default function ParametricClamp({
  scale = 1,
  exportRef,
  material
}) {
  const meshRef = useRef();

  const {
    w, d, wt, h, b, s, r, g, e
  } = useControls('Parametric Clamp', {
    w: { value: 3, min: 0.1, max: 10, step: 0.01 },
    d: { value: 50, min: 5, max: 9999, step: 0.01 },
    wt: { value: 1.2, min: 0, max: 20, step: 0.01 },
    h: { value: 30, min: 1, max: 500, step: 0.01 },
    b: { value: 100, min: 1, max: 500, step: 0.01 },
    s: { value: 25, min: 1, max: 100, step: 0.01 },
    r: { value: 1, min: 0, max: 50, step: 0.01 },
    g: { value: 5, min: 0, max: 50, step: 0.01 },
    e: { value: 5, min: 0, max: 50, step: 0.01 }
  });

  const r1 = w + r;

  // =====================================
  // GEOMETRY
  // =====================================

  const merged = useMemo(() => {
    const shape = new THREE.Shape();

    shape.moveTo(0, 0);
    shape.lineTo(0, s - r1);
    shape.quadraticCurveTo(0, s, r1, s);
    shape.lineTo(h - r, s);
    shape.quadraticCurveTo(h, s, h, s + r);
    shape.lineTo(h, b + s - r);
    shape.quadraticCurveTo(h, b + s, h - r, b + s);
    shape.lineTo(r1, b + s);
    shape.quadraticCurveTo(0, b + s, 0, b + s + r1);
    shape.lineTo(0, b + s + s);
    shape.lineTo(w, b + s + s);
    shape.lineTo(w, b + w + s + r);
    shape.quadraticCurveTo(w, b + w + s, w + r, b + w + s);
    shape.lineTo(h + w - r1, b + w + s);
    shape.quadraticCurveTo(h + w, b + w + s, h + w, b + w + s - r1);
    shape.lineTo(h + w, s + r1 - w);
    shape.quadraticCurveTo(h + w, s - w, h + w - r1, s - w);
    shape.lineTo(w + r, s - w);
    shape.quadraticCurveTo(w, s - w, w, s - r - w);
    shape.lineTo(w, 0);
    shape.closePath();

    const extrude = new THREE.ExtrudeGeometry(shape, {
      depth: d,
      bevelEnabled: false,
      curveSegments: 64
    });

    const holeGeo = new THREE.CylinderGeometry(
      g / 2,
      g / 2,
      128,
      32
    );

    const hole1 = new THREE.Mesh(holeGeo);
    hole1.position.set(0, (s - w) / 2, d / 2);
    hole1.rotation.z = Math.PI / 2;
    hole1.updateMatrix();

    const hole2 = new THREE.Mesh(holeGeo);
    hole2.position.set(
      0,
      (s + w) / 2 + b + s,
      d / 2
    );
    hole2.rotation.z = Math.PI / 2;
    hole2.updateMatrix();

    const baseMesh = new THREE.Mesh(extrude);
    baseMesh.updateMatrix();

    const holes = CSG.union(hole1, hole2);
    const result = CSG.subtract(baseMesh, holes);

    result.geometry.deleteAttribute('normal');

    const geometry = mergeVertices(result.geometry, 1e-5);
    geometry.computeVertexNormals();

    extrude.dispose();
    holeGeo.dispose();
    holes.geometry.dispose();
    result.geometry.dispose();

    return geometry;
  }, [w, d, h, b, s, r, g, r1]);

  // =====================================
  // EXPORT REF
  // =====================================

  useEffect(() => {
    if (exportRef) {
      exportRef.current = meshRef.current;
    }

    return () => {
      if (exportRef) exportRef.current = null;
    };
  }, [exportRef, merged]);

  // =====================================
  // DIMENSIONS
  // =====================================

  // All dimension positions are in the original
  // geometry coordinate system. The parent group
  // shifts everything by -d/2 on the Z axis.

  const z = d / 2 + 2;

  const holeY1 = (s - w) / 2;

  return (
    <group
      position-z={-d / 2}
      scale={scale}
    >
      {/* MODEL */}

      <mesh
        ref={meshRef}
        geometry={merged}
        material={material}
      />

      {/* H */}

      <Dimension
        start={[0, s + b + 15, z]}
        end={[h, s + b + 15, z]}
        label={`H ${Number(h).toFixed(1)} mm`}
        labelPosition={[h / 2, s + b + 22, z]}
      />

      {/* B */}

      <Dimension
        start={[h + 12, s, z]}
        end={[h + 12, s + b, z]}
        label={`B ${Number(b).toFixed(1)} mm`}
        labelPosition={[h + 18, s + b / 2, z]}
      />

      {/* W */}

      <Dimension
        start={[0, -8, z]}
        end={[w, -8, z]}
        label={`W ${Number(w).toFixed(1)} mm`}
        labelPosition={[w / 2, -15, z]}
      />

      {/* D */}

      <Dimension
        start={[h + w + 20, s + b / 2, 0]}
        end={[h + w + 20, s + b / 2, d]}
        label={`D ${Number(d).toFixed(1)} mm`}
        labelPosition={[h + w + 25, s + b / 2, d / 2]}
      />

      {/* HOLE DIAMETER G */}

      <Html
        position={[w + 10, holeY1, z]}
        center
        distanceFactor={10}
        occlude={false}
        zIndexRange={[10000, 0]}
      >
        <div style={{
          display: 'block',
          color: '#ffffff',
          background: 'rgba(20, 28, 40, 0.98)',
          border: '1px solid #55b8ff',
          borderRadius: '5px',
          padding: '5px 10px',
          fontFamily: 'Arial, sans-serif',
          fontSize: '200px',
          fontWeight: '700',
          whiteSpace: 'nowrap',
          pointerEvents: 'none',
          opacity: 1
        }}>
          {`Ø ${Number(g).toFixed(1)} mm`}
        </div>
      </Html>
    </group>
  );
}
