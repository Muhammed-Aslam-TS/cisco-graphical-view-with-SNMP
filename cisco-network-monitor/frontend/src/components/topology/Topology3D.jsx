import { useMemo, useRef } from 'react';
import { Canvas, useFrame } from '@react-three/fiber';
import { Html, Line, OrbitControls } from '@react-three/drei';
import * as THREE from 'three';

function SwitchMesh({ color }) {
  return (
    <group>
      <mesh>
        <boxGeometry args={[1.6, 0.34, 0.85]} />
        <meshStandardMaterial color="#1e293b" metalness={0.75} roughness={0.3} />
      </mesh>
      <mesh position={[0, 0.14, 0.43]}>
        <boxGeometry args={[1.55, 0.03, 0.02]} />
        <meshStandardMaterial color="#00bceb" emissive="#00bceb" emissiveIntensity={0.8} />
      </mesh>
      <mesh position={[0, -0.02, 0.43]}>
        <boxGeometry args={[1.2, 0.14, 0.02]} />
        <meshStandardMaterial color={color} emissive={color} emissiveIntensity={0.4} />
      </mesh>
    </group>
  );
}

function AccessPointMesh({ color }) {
  return (
    <group>
      <mesh>
        <cylinderGeometry args={[0.42, 0.46, 0.12, 24]} />
        <meshStandardMaterial color="#cbd5e1" metalness={0.3} roughness={0.45} />
      </mesh>
      <mesh position={[0, 0.07, 0]} rotation={[Math.PI / 2, 0, 0]}>
        <torusGeometry args={[0.18, 0.025, 12, 24]} />
        <meshStandardMaterial color={color} emissive={color} emissiveIntensity={1.2} />
      </mesh>
    </group>
  );
}

function RouterMesh({ color }) {
  return (
    <group>
      <mesh>
        <boxGeometry args={[0.9, 0.24, 0.6]} />
        <meshStandardMaterial color="#1e293b" metalness={0.6} roughness={0.35} />
      </mesh>
      {[-0.32, 0.32].map((ax) => (
        <mesh key={ax} position={[ax, 0.28, -0.18]}>
          <cylinderGeometry args={[0.025, 0.035, 0.38, 10]} />
          <meshStandardMaterial color="#475569" />
        </mesh>
      ))}
      <mesh position={[0, 0.03, 0.31]}>
        <boxGeometry args={[0.6, 0.05, 0.02]} />
        <meshStandardMaterial color={color} emissive={color} emissiveIntensity={1.0} />
      </mesh>
    </group>
  );
}

function ServerMesh({ color }) {
  return (
    <group>
      <mesh>
        <boxGeometry args={[0.56, 0.85, 0.72]} />
        <meshStandardMaterial color="#0f172a" metalness={0.65} roughness={0.35} />
      </mesh>
      {[-0.22, -0.05, 0.12, 0.29].map((by) => (
        <mesh key={by} position={[0, by, 0.37]}>
          <boxGeometry args={[0.44, 0.11, 0.02]} />
          <meshStandardMaterial color="#334155" />
        </mesh>
      ))}
      <mesh position={[0.16, 0.34, 0.38]}>
        <boxGeometry args={[0.08, 0.04, 0.02]} />
        <meshStandardMaterial color={color} emissive={color} emissiveIntensity={1.4} />
      </mesh>
    </group>
  );
}

function WorkstationMesh({ color }) {
  return (
    <group>
      <mesh position={[0, 0.18, 0]}>
        <boxGeometry args={[0.72, 0.45, 0.06]} />
        <meshStandardMaterial color="#334155" metalness={0.5} roughness={0.4} />
      </mesh>
      <mesh position={[0, 0.18, 0.035]}>
        <planeGeometry args={[0.62, 0.36]} />
        <meshStandardMaterial color="#0b1f3a" emissive={color} emissiveIntensity={0.35} />
      </mesh>
      <mesh position={[0, -0.1, -0.02]}>
        <boxGeometry args={[0.1, 0.16, 0.06]} />
        <meshStandardMaterial color="#475569" />
      </mesh>
      <mesh position={[0, -0.19, 0.02]}>
        <boxGeometry args={[0.36, 0.04, 0.24]} />
        <meshStandardMaterial color="#64748b" />
      </mesh>
    </group>
  );
}

function LivePacketPulse({ start, end, active }) {
  const ref = useRef();
  const s = useMemo(() => new THREE.Vector3(...start), [start]);
  const e = useMemo(() => new THREE.Vector3(...end), [end]);

  useFrame(({ clock }) => {
    if (!ref.current || !active) return;
    const t = (clock.getElapsedTime() * 0.75) % 1;
    ref.current.position.lerpVectors(s, e, t);
  });

  if (!active) return null;
  return (
    <mesh ref={ref}>
      <sphereGeometry args={[0.075, 12, 12]} />
      <meshStandardMaterial color="#10b981" emissive="#10b981" emissiveIntensity={1.8} />
    </mesh>
  );
}

function DeviceMesh({ type, color }) {
  if (type === 'switch') return <SwitchMesh color={color} />;
  if (type === 'access_point') return <AccessPointMesh color={color} />;
  if (type === 'router') return <RouterMesh color={color} />;
  if (type === 'server') return <ServerMesh color={color} />;
  return <WorkstationMesh color={color} />;
}

export default function Topology3D({ nodes = [], edges = [] }) {
  const positioned = useMemo(() => {
    const map = new Map();
    const switches = nodes.filter((n) => n.type === 'switch');
    const others = nodes.filter((n) => n.type !== 'switch');

    switches.forEach((sw, idx) => {
      const x = (idx - (switches.length - 1) / 2) * 4.5;
      map.set(sw.id, { ...sw, pos: [x, 1.5, 0] });
    });

    others.forEach((dev, idx) => {
      const angle = (idx / Math.max(1, others.length)) * Math.PI * 2;
      const radius = Math.max(4.2, Math.min(7, others.length * 0.45));
      map.set(dev.id, {
        ...dev,
        pos: [Math.cos(angle) * radius, -1.1, Math.sin(angle) * radius],
      });
    });
    return map;
  }, [nodes]);

  return (
    <div className="h-[580px] enterprise-panel overflow-hidden relative">
      <Canvas camera={{ position: [0, 4.2, 10.5], fov: 45 }}>
        <color attach="background" args={['#060a14']} />
        <ambientLight intensity={0.75} />
        <directionalLight position={[6, 8, 6]} intensity={1.5} />
        <gridHelper args={[18, 18, '#1e293b', '#0f172a']} position={[0, -2.2, 0]} />

        {Array.from(positioned.values()).map((node) => {
          const isSwitch = node.type === 'switch';
          const color = isSwitch
            ? '#00bceb'
            : node.status === 'online'
            ? '#10b981'
            : node.status === 'offline'
            ? '#ef4444'
            : '#64748b';
          return (
            <group key={node.id} position={node.pos}>
              <DeviceMesh type={node.type} color={color} />
              <Html distanceFactor={12} position={[0, 0.72, 0]} center>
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
          const active = e.status === 'up' && (e.hasTraffic || (e.inBps || 0) + (e.outBps || 0) > 0);
          return (
            <group key={e.id}>
              <Line
                points={[src.pos, dst.pos]}
                color={active ? '#10b981' : e.status === 'up' ? '#00bceb' : '#ef4444'}
                lineWidth={e.protocol === 'lldp' ? 2.2 : 1.2}
              />
              <LivePacketPulse start={src.pos} end={dst.pos} active={active} />
            </group>
          );
        })}

        <OrbitControls enableDamping />
      </Canvas>
    </div>
  );
}
