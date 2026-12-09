import { useEffect, useMemo, useRef, useState } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { ContactShadows, Html, OrbitControls, RoundedBox } from '@react-three/drei';
import * as THREE from 'three';
import { RotateCcw, ZoomIn } from 'lucide-react';
import { formatBps, formatSpeed } from '../../utils/formatters';

const LED_HEX = {
  green: '#10b981',
  red: '#ef4444',
  amber: '#f59e0b',
  grey: '#475569',
};

function useChassisLabelTexture(modelText, statusText) {
  return useMemo(() => {
    const canvas = document.createElement('canvas');
    canvas.width = 512;
    canvas.height = 192;
    const ctx = canvas.getContext('2d');
    ctx.clearRect(0, 0, canvas.width, canvas.height);

    // Subtle Cisco style branding header
    ctx.fillStyle = '#00bceb';
    ctx.fillRect(16, 22, 110, 4);

    ctx.fillStyle = '#f8fafc';
    ctx.font = 'bold 34px Inter, sans-serif';
    ctx.fillText('CISCO', 16, 62);

    ctx.fillStyle = '#38bdf8';
    ctx.font = '600 22px Inter, sans-serif';
    ctx.fillText('Catalyst 1300', 16, 94);

    ctx.fillStyle = '#94a3b8';
    ctx.font = '18px monospace';
    ctx.fillText(modelText || 'C1300-24P-4G', 16, 122);

    ctx.fillStyle = '#64748b';
    ctx.font = '15px monospace';
    ctx.fillText(statusText || '24x GE PoE+ • 4x SFP', 16, 152);

    const tex = new THREE.CanvasTexture(canvas);
    tex.anisotropy = 8;
    tex.needsUpdate = true;
    return tex;
  }, [modelText, statusText]);
}

function usePortBankLabelTexture() {
  return useMemo(() => {
    const canvas = document.createElement('canvas');
    canvas.width = 1024;
    canvas.height = 128;
    const ctx = canvas.getContext('2d');
    ctx.clearRect(0, 0, canvas.width, canvas.height);

    ctx.fillStyle = '#cbd5e1';
    ctx.font = 'bold 20px monospace';
    ctx.textAlign = 'center';

    // Top row odd ports 1,3,...,23; Bottom row even ports 2,4,...,24
    for (let col = 0; col < 12; col += 1) {
      const blockOffset = col >= 6 ? 34 : 0;
      const x = 68 + col * 76 + blockOffset;
      ctx.fillText(String(col * 2 + 1), x, 30);
      ctx.fillText(String(col * 2 + 2), x, 112);
    }

    const tex = new THREE.CanvasTexture(canvas);
    tex.anisotropy = 8;
    tex.needsUpdate = true;
    return tex;
  }, []);
}

function PortLed({ ledState, hasTrafficActivity, position }) {
  const matRef = useRef();
  const baseColor = LED_HEX[ledState] || LED_HEX.grey;

  useFrame(({ clock }) => {
    if (!matRef.current) return;
    if (ledState === 'green' && hasTrafficActivity) {
      // Real traffic activity blink — driven strictly by backend counter delta > 0
      const pulse = 0.55 + 1.45 * Math.abs(Math.sin(clock.getElapsedTime() * 9.5));
      matRef.current.emissiveIntensity = pulse;
    } else if (ledState === 'grey') {
      matRef.current.emissiveIntensity = 0.05;
    } else {
      matRef.current.emissiveIntensity = 1.25;
    }
  });

  return (
    <mesh position={position}>
      <boxGeometry args={[0.075, 0.036, 0.03]} />
      <meshStandardMaterial
        ref={matRef}
        color={baseColor}
        emissive={baseColor}
        emissiveIntensity={ledState === 'grey' ? 0.05 : 1.2}
        roughness={0.25}
      />
    </mesh>
  );
}

function Rj45Port3D({ port, position, isTopRow, isSelected, onSelect }) {
  const [hovered, setHovered] = useState(false);

  const ledY = isTopRow ? 0.14 : -0.14;
  const tabY = isTopRow ? 0.068 : -0.068;

  return (
    <group
      position={position}
      onClick={(e) => {
        e.stopPropagation();
        onSelect(port);
      }}
      onPointerOver={(e) => {
        e.stopPropagation();
        setHovered(true);
        document.body.style.cursor = 'pointer';
      }}
      onPointerOut={() => {
        setHovered(false);
        document.body.style.cursor = 'auto';
      }}
    >
      {/* Metallic RJ45 outer shield collar */}
      <mesh position={[0, 0, 0.015]}>
        <boxGeometry args={[0.24, 0.21, 0.06]} />
        <meshStandardMaterial
          color={isSelected ? '#00bceb' : hovered ? '#94a3b8' : '#64748b'}
          metalness={0.85}
          roughness={0.28}
        />
      </mesh>

      {/* Dark recessed port cavity */}
      <mesh position={[0, 0, 0.035]}>
        <boxGeometry args={[0.19, 0.155, 0.04]} />
        <meshStandardMaterial color="#05080f" roughness={0.9} metalness={0.1} />
      </mesh>

      {/* RJ45 latch notch */}
      <mesh position={[0, tabY, 0.038]}>
        <boxGeometry args={[0.075, 0.035, 0.038]} />
        <meshStandardMaterial color="#020408" roughness={0.9} />
      </mesh>

      {/* Gold contact pins inside socket */}
      {[-0.05, -0.025, 0, 0.025, 0.05].map((px) => (
        <mesh key={px} position={[px, isTopRow ? -0.045 : 0.045, 0.045]}>
          <boxGeometry args={[0.01, 0.03, 0.02]} />
          <meshStandardMaterial color="#eab308" metalness={0.9} roughness={0.2} />
        </mesh>
      ))}

      {/* Selection outline glow */}
      {isSelected && (
        <mesh position={[0, 0, 0.05]}>
          <boxGeometry args={[0.26, 0.23, 0.01]} />
          <meshBasicMaterial color="#00bceb" wireframe />
        </mesh>
      )}

      {/* Real backend-driven status LED */}
      <PortLed
        ledState={port.ledState}
        hasTrafficActivity={port.hasTrafficActivity}
        position={[0, ledY, 0.045]}
      />

      {hovered && (
        <Html distanceFactor={8} position={[0, 0.34, 0.1]} center>
          <div className="pointer-events-none whitespace-nowrap rounded-lg bg-navy-950/95 border border-cisco-cyan/40 px-2.5 py-1.5 text-[11px] shadow-xl">
            <div className="font-semibold text-white">
              {port.name} <span className="text-slate-400">(#{port.portNumber})</span>
            </div>
            <div className="text-slate-300 font-mono text-[10px]">
              {port.operStatus?.toUpperCase()} • {formatSpeed(port.speedBps)} • ↓{formatBps(port.inBps)} ↑
              {formatBps(port.outBps)}
            </div>
          </div>
        </Html>
      )}
    </group>
  );
}

function SfpPort3D({ port, position, isSelected, onSelect }) {
  const [hovered, setHovered] = useState(false);

  return (
    <group
      position={position}
      onClick={(e) => {
        e.stopPropagation();
        onSelect(port);
      }}
      onPointerOver={(e) => {
        e.stopPropagation();
        setHovered(true);
        document.body.style.cursor = 'pointer';
      }}
      onPointerOut={() => {
        setHovered(false);
        document.body.style.cursor = 'auto';
      }}
    >
      {/* SFP cage housing */}
      <mesh position={[0, 0, 0.02]}>
        <boxGeometry args={[0.26, 0.22, 0.08]} />
        <meshStandardMaterial
          color={isSelected ? '#00bceb' : hovered ? '#cbd5e1' : '#94a3b8'}
          metalness={0.9}
          roughness={0.22}
        />
      </mesh>

      {/* SFP transceiver cavity */}
      <mesh position={[0, 0, 0.048]}>
        <boxGeometry args={[0.20, 0.16, 0.04]} />
        <meshStandardMaterial color="#070b14" roughness={0.85} />
      </mesh>

      {/* SFP bail latch bar */}
      <mesh position={[0, -0.075, 0.07]}>
        <boxGeometry args={[0.18, 0.02, 0.02]} />
        <meshStandardMaterial color="#00bceb" metalness={0.6} roughness={0.35} />
      </mesh>

      <PortLed
        ledState={port.ledState}
        hasTrafficActivity={port.hasTrafficActivity}
        position={[0, 0.155, 0.05]}
      />

      {hovered && (
        <Html distanceFactor={8} position={[0, 0.34, 0.1]} center>
          <div className="pointer-events-none whitespace-nowrap rounded-lg bg-navy-950/95 border border-cisco-cyan/40 px-2.5 py-1.5 text-[11px] shadow-xl">
            <div className="font-semibold text-white">
              SFP {port.name} <span className="text-cisco-cyan">(#{port.portNumber})</span>
            </div>
            <div className="text-slate-300 font-mono text-[10px]">
              {port.operStatus?.toUpperCase()} • {formatSpeed(port.speedBps)} • ↓{formatBps(port.inBps)}
            </div>
          </div>
        </Html>
      )}
    </group>
  );
}

function StatusIndicatorLed({ label, colorHex, position }) {
  return (
    <group position={position}>
      <mesh position={[0, 0, 0.02]}>
        <cylinderGeometry args={[0.032, 0.032, 0.02, 16]} rotation={[Math.PI / 2, 0, 0]} />
        <meshStandardMaterial
          color={colorHex}
          emissive={colorHex}
          emissiveIntensity={colorHex === '#475569' ? 0.1 : 1.4}
        />
      </mesh>
      <Html position={[0.16, 0, 0.02]} center distanceFactor={10}>
        <span className="text-[8px] font-mono text-slate-400 pointer-events-none select-none">
          {label}
        </span>
      </Html>
    </group>
  );
}

function CameraRig({ cameraPreset, controlsRef }) {
  const { camera } = useThree();

  useEffect(() => {
    const presets = {
      front: { pos: [0, 0.25, 6.4], target: [0, 0, 0] },
      angled: { pos: [3.2, 1.85, 6.2], target: [0.2, 0, 0] },
      sfp: { pos: [3.8, 0.4, 3.3], target: [3.7, 0, 0] },
    };
    const p = presets[cameraPreset] || presets.angled;
    camera.position.set(...p.pos);
    if (controlsRef.current) {
      controlsRef.current.target.set(...p.target);
      controlsRef.current.update();
    }
  }, [cameraPreset, camera, controlsRef]);

  return null;
}

function Catalyst1300Model({ switchData, ports, selectedIfIndex, onSelectPort }) {
  const brandTexture = useChassisLabelTexture(
    switchData?.model || 'C1300-24P-4G',
    switchData?.managementIp || ''
  );
  const portLabelsTexture = usePortBankLabelTexture();

  // Map 24 copper ethernet ports and 4 SFP ports into realistic physical slot layout
  const { ethernetPorts, sfpPorts } = useMemo(() => {
    const eth = [];
    const sfp = [];
    const physical = (ports || []).filter((p) => p.isPhysical);

    const byNum = new Map();
    for (const p of physical) {
      if (p.portNumber) byNum.set(p.portNumber, p);
    }

    for (let n = 1; n <= 24; n += 1) {
      eth.push(
        byNum.get(n) || {
          ifIndex: -n,
          portNumber: n,
          name: `gi${n}`,
          portType: 'ethernet',
          adminStatus: 'unknown',
          operStatus: 'unknown',
          ledState: 'grey',
          hasTrafficActivity: false,
          inBps: 0,
          outBps: 0,
          speedBps: 0,
          poe: { supported: false },
        }
      );
    }

    for (let n = 25; n <= 28; n += 1) {
      sfp.push(
        byNum.get(n) || {
          ifIndex: -n,
          portNumber: n,
          name: `gi${n}`,
          portType: 'sfp',
          adminStatus: 'unknown',
          operStatus: 'unknown',
          ledState: 'grey',
          hasTrafficActivity: false,
          inBps: 0,
          outBps: 0,
          speedBps: 0,
          poe: { supported: false },
        }
      );
    }

    return { ethernetPorts: eth, sfpPorts: sfp };
  }, [ports]);

  const sysLedColor =
    switchData?.status === 'online'
      ? '#10b981'
      : switchData?.status === 'offline'
      ? '#ef4444'
      : '#f59e0b';
  const poeLedColor =
    switchData?.health?.poeStatus === 'on' || switchData?.health?.poeStatus === 'available'
      ? '#10b981'
      : switchData?.health?.poeStatus === 'faulty'
      ? '#ef4444'
      : '#475569';

  return (
    <group>
      {/* Main 1U metallic chassis */}
      <RoundedBox args={[9.6, 0.96, 4.4]} radius={0.03} smoothness={4} castShadow receiveShadow>
        <meshStandardMaterial color="#1b2434" metalness={0.72} roughness={0.34} />
      </RoundedBox>

      {/* Recessed dark front faceplate */}
      <mesh position={[0, 0, 2.18]} receiveShadow>
        <boxGeometry args={[9.36, 0.86, 0.07]} />
        <meshStandardMaterial color="#0b111c" metalness={0.45} roughness={0.55} />
      </mesh>

      {/* Top Cisco cyan accent trim */}
      <mesh position={[0, 0.445, 2.21]}>
        <boxGeometry args={[9.36, 0.025, 0.04]} />
        <meshStandardMaterial color="#00bceb" emissive="#00bceb" emissiveIntensity={0.35} />
      </mesh>

      {/* Left & Right 19-inch Rackmount Ears with screw holes */}
      {[-4.98, 4.98].map((xPos, idx) => (
        <group key={xPos} position={[xPos, 0, 2.16]}>
          <mesh castShadow>
            <boxGeometry args={[0.38, 0.94, 0.08]} />
            <meshStandardMaterial color="#334155" metalness={0.85} roughness={0.28} />
          </mesh>
          {[-0.28, 0.28].map((yHole) => (
            <mesh key={yHole} position={[idx === 0 ? -0.08 : 0.08, yHole, 0.045]}>
              <cylinderGeometry args={[0.045, 0.045, 0.02, 16]} rotation={[Math.PI / 2, 0, 0]} />
              <meshStandardMaterial color="#020617" />
            </mesh>
          ))}
        </group>
      ))}

      {/* Left branding plate (Cisco Catalyst 1300) */}
      <mesh position={[-3.65, 0.04, 2.222]}>
        <planeGeometry args={[1.65, 0.62]} />
        <meshBasicMaterial map={brandTexture} transparent />
      </mesh>

      {/* Front-left ventilation slots */}
      {[-0.22, -0.1, 0.02, 0.14].map((vy) => (
        <mesh key={vy} position={[-2.58, vy, 2.215]}>
          <boxGeometry args={[0.42, 0.04, 0.02]} />
          <meshStandardMaterial color="#030712" />
        </mesh>
      ))}

      {/* System status LED column */}
      <StatusIndicatorLed label="SYS" colorHex={sysLedColor} position={[-2.18, 0.22, 2.21]} />
      <StatusIndicatorLed
        label="PWR"
        colorHex={switchData?.status === 'online' ? '#10b981' : '#475569'}
        position={[-2.18, 0.07, 2.21]}
      />
      <StatusIndicatorLed label="POE" colorHex={poeLedColor} position={[-2.18, -0.08, 2.21]} />
      <StatusIndicatorLed
        label="FAN"
        colorHex={switchData?.status === 'online' ? '#10b981' : '#475569'}
        position={[-2.18, -0.23, 2.21]}
      />

      {/* Port bank number silkscreen */}
      <mesh position={[0.42, 0, 2.22]}>
        <planeGeometry args={[4.4, 0.56]} />
        <meshBasicMaterial map={portLabelsTexture} transparent />
      </mesh>

      {/* 24 Gigabit Ethernet RJ-45 Ports (2 blocks of 12, top odd / bottom even) */}
      {ethernetPorts.map((port, idx) => {
        const col = Math.floor(idx / 2); // 0..11
        const isTopRow = idx % 2 === 0; // odd ports (1,3,5...) on top
        const blockGap = col >= 6 ? 0.16 : 0;
        const x = -1.52 + col * 0.325 + blockGap;
        const y = isTopRow ? 0.15 : -0.15;
        return (
          <Rj45Port3D
            key={port.portNumber || port.ifIndex}
            port={port}
            position={[x, y, 2.2]}
            isTopRow={isTopRow}
            isSelected={selectedIfIndex === port.ifIndex}
            onSelect={onSelectPort}
          />
        );
      })}

      {/* SFP Uplink Section Divider */}
      <mesh position={[2.62, 0, 2.215]}>
        <boxGeometry args={[0.02, 0.68, 0.02]} />
        <meshStandardMaterial color="#1e293b" />
      </mesh>

      {/* 4 SFP Uplink Ports (2x2 or 1x4 horizontal on right — C1300-24P-4G uses 4x1 row of SFP cages) */}
      {sfpPorts.map((port, idx) => {
        const x = 2.95 + idx * 0.42;
        return (
          <SfpPort3D
            key={port.portNumber || port.ifIndex}
            port={port}
            position={[x, 0, 2.2]}
            isSelected={selectedIfIndex === port.ifIndex}
            onSelect={onSelectPort}
          />
        );
      })}
    </group>
  );
}

export default function Switch3DViewer({ switchData, ports, selectedIfIndex, onSelectPort }) {
  const [cameraPreset, setCameraPreset] = useState('angled');
  const controlsRef = useRef();

  return (
    <div className="enterprise-panel overflow-hidden relative">
      <div className="px-5 py-3.5 border-b border-slate-800/80 flex flex-wrap items-center justify-between gap-3 bg-navy-900/70">
        <div>
          <h3 className="text-sm font-semibold text-white flex items-center gap-2">
            <span>3D Interactive Switch Chassis</span>
            <span className="text-xs font-mono px-2 py-0.5 rounded bg-cisco-cyan/15 text-cisco-cyan border border-cisco-cyan/30">
              {switchData?.model || 'C1300-24P-4G'}
            </span>
          </h3>
          <p className="text-xs text-slate-400 mt-0.5">
            Drag to rotate • Scroll to zoom • Click any RJ-45 or SFP port to inspect live SNMP metrics
          </p>
        </div>

        <div className="flex items-center gap-2">
          <div className="hidden md:flex items-center gap-3 mr-3 text-[11px] text-slate-400">
            <span className="flex items-center gap-1.5">
              <span className="w-2 h-2 rounded-full bg-emerald-400" /> Connected
            </span>
            <span className="flex items-center gap-1.5">
              <span className="w-2 h-2 rounded-full bg-red-500" /> Disconnected
            </span>
            <span className="flex items-center gap-1.5">
              <span className="w-2 h-2 rounded-full bg-amber-400" /> Warning
            </span>
            <span className="flex items-center gap-1.5">
              <span className="w-2 h-2 rounded-full bg-slate-500" /> Disabled
            </span>
          </div>

          {['front', 'angled', 'sfp'].map((preset) => (
            <button
              key={preset}
              type="button"
              onClick={() => setCameraPreset(preset)}
              className={`px-2.5 py-1 rounded text-xs font-medium capitalize transition ${
                cameraPreset === preset
                  ? 'bg-cisco-cyan/20 text-cisco-cyan border border-cisco-cyan/40'
                  : 'bg-slate-800/70 text-slate-300 border border-slate-700 hover:bg-slate-800'
              }`}
            >
              {preset === 'sfp' ? 'SFP Uplinks' : preset}
            </button>
          ))}
          <button
            type="button"
            onClick={() => setCameraPreset((p) => (p === 'angled' ? 'front' : 'angled'))}
            className="p-1.5 rounded bg-slate-800/70 border border-slate-700 text-slate-300 hover:text-white"
            title="Reset camera view"
          >
            <RotateCcw className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      <div className="h-[360px] md:h-[420px] w-full bg-gradient-to-b from-[#070d1a] via-[#0a1324] to-[#060a14] relative">
        <Canvas shadows dpr={[1, 2]} camera={{ position: [3.2, 1.85, 6.2], fov: 36 }}>
          <color attach="background" args={['#070d1a']} />
          <ambientLight intensity={0.7} />
          <directionalLight position={[5, 8, 7]} intensity={1.8} castShadow shadow-mapSize={[1024, 1024]} />
          <directionalLight position={[-6, 4, 5]} intensity={0.9} color="#38bdf8" />
          <pointLight position={[0, -2, 4]} intensity={0.45} color="#10b981" />

          <Catalyst1300Model
            switchData={switchData}
            ports={ports}
            selectedIfIndex={selectedIfIndex}
            onSelectPort={onSelectPort}
          />

          <ContactShadows position={[0, -0.75, 0]} opacity={0.55} scale={14} blur={2.4} far={3} />
          <OrbitControls
            ref={controlsRef}
            enableDamping
            dampingFactor={0.08}
            minDistance={2.2}
            maxDistance={12}
            maxPolarAngle={Math.PI * 0.62}
            minPolarAngle={Math.PI * 0.2}
          />
          <CameraRig cameraPreset={cameraPreset} controlsRef={controlsRef} />
        </Canvas>

        <div className="absolute bottom-3 left-4 flex items-center gap-2 text-[11px] text-slate-400 bg-navy-950/80 px-2.5 py-1 rounded border border-slate-800">
          <ZoomIn className="w-3.5 h-3.5 text-cisco-cyan" />
          <span>24x GE RJ-45 + 4x SFP Uplinks • Blinking LEDs indicate real counter delta &gt; 0</span>
        </div>
      </div>
    </div>
  );
}
