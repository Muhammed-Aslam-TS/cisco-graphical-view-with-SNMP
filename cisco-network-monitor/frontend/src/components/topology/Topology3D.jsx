import { useMemo } from 'react';
import { Canvas } from '@react-three/fiber';
import { Html, Line, OrbitControls } from '@react-three/drei';

export default function Topology3D({ nodes = [], edges = [] }) {
  const positioned = useMemo(() => {
    const map = new Map();
    const switches = nodes.filter((n) => n.type === 'switch');
    const others = nodes.filter((n) => n.type !== 'switch');

    switches.forEach((sw, idx) => {
      const x = (idx - (switches.length - 1) / 2) * 4;
      map.set(sw.id, { ...sw, pos: [x, 1.4, 0] });
    });

    others.forEach((dev, idx) => {
      const angle = (idx / Math.max(1, others.length)) * Math.PI * 2;
      const radius = 4.2;
      map.set(dev.id, {
        ...dev,
        pos: [Math.cos(angle) * radius, -1.2, Math.sin(angle) * radius],
      });
    });
    return map;
  }, [nodes]);

  return (
    <div className="h-[580px] enterprise-panel overflow-hidden relative">
      <Canvas camera={{ position: [0, 3.8, 9.5], fov: 45 }}>
        <color attach="background" args={['#060a14']} />
        <ambientLight intensity={0.7} />
        <directionalLight position={[6, 8, 6]} intensity={1.4} />
        <gridHelper args={[16, 16, '#1e293b', '#0f172a']} position={[0, -2.2, 0]} />

        {Array.from(positioned.values()).map((node) => {
          const isSwitch = node.type === 'switch';
          const color = isSwitch ? '#00bceb' : node.status === 'online' ? '#10b981' : '#64748b';
          return (
            <group key={node.id} position={node.pos}>
              <mesh>
                {isSwitch ? <boxGeometry args={[1.4, 0.4, 0.8]} /> : <sphereGeometry args={[0.28, 20, 20]} />}
                <meshStandardMaterial color={color} emissive={color} emissiveIntensity={0.45} />
              </mesh>
              <Html distanceFactor={12} position={[0, 0.55, 0]} center>
                <div className="pointer-events-none whitespace-nowrap rounded bg-navy-950/90 border border-slate-700 px-2 py-0.5 text-[10px] text-slate-200">
                  {node.label}
                </div>
              </Html>
            </group>
          );
        })}

        {edges.map((e) => {
          const src = positioned.get(e.source);
          const dst = positioned.get(e.target);
          if (!src || !dst) return null;
          return (
            <Line
              key={e.id}
              points={[src.pos, dst.pos]}
              color={e.status === 'up' ? '#10b981' : '#475569'}
              lineWidth={e.protocol === 'lldp' ? 2 : 1}
            />
          );
        })}

        <OrbitControls enableDamping />
      </Canvas>
    </div>
  );
}
