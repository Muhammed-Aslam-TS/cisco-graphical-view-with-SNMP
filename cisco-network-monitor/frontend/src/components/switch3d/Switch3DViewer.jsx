import { useEffect, useMemo, useRef, useState } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { ContactShadows, OrbitControls, RoundedBox } from '@react-three/drei';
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
    ctx.fillText(modelText || 'Unknown Model', 16, 122);

    ctx.fillStyle = '#64748b';
    ctx.font = '15px monospace';
    ctx.fillText(statusText || 'SNMP Monitor', 16, 152);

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

const NO_RAYCAST = () => null;

function hwStatusColor(status) {
  if (!status || status === 'unsupported' || status === 'notPresent' || status === 'offline') {
    return '#64748b';
  }
  if (status === 'normal' || status === 'ok' || status === 'on') return '#10b981';
  if (status === 'warning') return '#f59e0b';
  if (status === 'critical' || status === 'shutdown' || status === 'notFunctioning') return '#ef4444';
  return '#38bdf8';
}

function buildHardwareItems(health = {}, isOffline = false) {
  const psu = health?.powerSupplies?.[0] || null;
  const fan0 = health?.fans?.[0] || null;
  const fan1 = health?.fans?.[1] || null;
  const memPct = health?.memoryPercent ?? null;
  const storPct = health?.storagePercent ?? null;
  const cpuPct = health?.cpuPercent ?? null;
  const tempC = health?.temperatureC ?? null;

  const fanItem = (fan, idx) => ({
    id: `fan-${idx}`,
    label: `Fan ${idx + 1}`,
    title: fan?.name || `Fan ${idx + 1}`,
    status: isOffline ? 'Offline' : fan ? fan.status : 'Unsupported',
    detail: isOffline
      ? 'Switch unreachable via SNMP'
      : fan
      ? `SNMP EnvMon state: ${fan.status}`
      : 'Fan sensor OID not reported by device',
    color: isOffline ? '#64748b' : hwStatusColor(fan?.status),
  });

  return [
    {
      id: 'psu',
      label: 'Power Socket',
      title: psu?.name || 'Power Supply',
      status: isOffline ? 'Offline' : psu ? psu.status : 'Unsupported',
      detail: isOffline
        ? 'Switch unreachable via SNMP'
        : psu
        ? health?.poeConsumedWatts !== null && health?.poeConsumedWatts !== undefined
          ? `SNMP EnvMon: ${psu.status} • PoE: ${health.poeConsumedWatts} / ${health.poeBudgetWatts ?? 'Unknown'} W`
          : `SNMP EnvMon state: ${psu.status}`
        : 'Power supply OID not reported by device',
      color: isOffline ? '#64748b' : hwStatusColor(psu?.status),
    },
    fanItem(fan0, 0),
    fanItem(fan1, 1),
    {
      id: 'memory',
      label: 'RAM',
      title: 'System Memory',
      status: isOffline
        ? 'Offline'
        : memPct !== null && memPct !== undefined
        ? `${memPct}% Used`
        : 'Unsupported',
      detail: isOffline
        ? 'Switch unreachable via SNMP'
        : health?.memoryUsedMb !== null &&
          health?.memoryTotalMb !== null &&
          health?.memoryTotalMb !== undefined
        ? `${health.memoryUsedMb} MB / ${health.memoryTotalMb} MB`
        : 'Memory OID not reported by device',
      color: isOffline
        ? '#64748b'
        : memPct === null || memPct === undefined
        ? '#64748b'
        : memPct >= 90
        ? '#ef4444'
        : memPct >= 75
        ? '#f59e0b'
        : '#00bceb',
    },
    {
      id: 'storage',
      label: 'Storage',
      title: health?.storageDescr ? `Storage (${health.storageDescr})` : 'Storage',
      status: isOffline
        ? 'Offline'
        : storPct !== null && storPct !== undefined
        ? `${storPct}% Used`
        : 'Unsupported',
      detail: isOffline
        ? 'Switch unreachable via SNMP'
        : health?.storageUsedMb !== null &&
          health?.storageTotalMb !== null &&
          health?.storageTotalMb !== undefined
        ? `${health.storageUsedMb} MB / ${health.storageTotalMb} MB`
        : 'Storage OID not reported by device',
      color: isOffline
        ? '#64748b'
        : storPct === null || storPct === undefined
        ? '#64748b'
        : storPct >= 92
        ? '#ef4444'
        : storPct >= 80
        ? '#f59e0b'
        : '#10b981',
    },
    {
      id: 'cpu',
      label: 'CPU/ASIC',
      title: 'CPU & Thermal Sensor',
      status: isOffline
        ? 'Offline'
        : cpuPct !== null && cpuPct !== undefined
        ? `${cpuPct}% CPU${tempC !== null && tempC !== undefined ? ` • ${tempC}°C` : ''}`
        : tempC !== null && tempC !== undefined
        ? `${tempC}°C`
        : 'Unsupported',
      detail: isOffline
        ? 'Switch unreachable via SNMP'
        : cpuPct !== null || tempC !== null
        ? 'Live SNMP CPU / temperature sensor'
        : 'CPU & temperature OIDs not reported by device',
      color: isOffline
        ? '#64748b'
        : tempC !== null && tempC >= 65
        ? '#ef4444'
        : tempC !== null && tempC >= 50
        ? '#f59e0b'
        : cpuPct !== null || tempC !== null
        ? '#10b981'
        : '#64748b',
    },
  ];
}

function CoolingFan3D({ position, payload, fan, isOffline, isHighlighted, onHover, onSelect }) {
  const rotorRef = useRef();
  const downRef = useRef(null);
  const status = isOffline ? 'offline' : fan?.status || 'unsupported';
  const isSpinning = !isOffline && (status === 'normal' || status === 'warning');
  const speed = status === 'warning' ? 14 : 9.5;
  const statusColor = payload?.color || hwStatusColor(status);

  useFrame((_, delta) => {
    if (rotorRef.current && isSpinning) {
      rotorRef.current.rotation.z -= delta * speed;
    }
  });

  return (
    <group position={position}>
      {/* Hitbox for reliable hover & click */}
      <mesh
        onPointerDown={(e) => {
          e.stopPropagation();
          downRef.current = { x: e.clientX, y: e.clientY };
        }}
        onPointerUp={(e) => {
          e.stopPropagation();
          if (
            downRef.current &&
            Math.hypot(e.clientX - downRef.current.x, e.clientY - downRef.current.y) < 10
          ) {
            onSelect?.(payload);
          }
          downRef.current = null;
        }}
        onPointerOver={(e) => {
          e.stopPropagation();
          document.body.style.cursor = 'pointer';
          onHover?.(payload);
        }}
        onPointerOut={(e) => {
          e.stopPropagation();
          document.body.style.cursor = 'auto';
          onHover?.(null);
        }}
      >
        <boxGeometry args={[0.92, 0.62, 0.36]} />
        <meshBasicMaterial transparent opacity={0} depthWrite={false} />
      </mesh>

      {/* Outer fan frame */}
      <mesh raycast={NO_RAYCAST}>
        <boxGeometry args={[0.92, 0.6, 0.24]} />
        <meshStandardMaterial
          color="#334155"
          metalness={0.45}
          roughness={0.35}
          emissive={isHighlighted ? '#38bdf8' : '#0f172a'}
          emissiveIntensity={isHighlighted ? 0.45 : 0.25}
        />
      </mesh>

      {/* Circular shroud cutout */}
      <mesh rotation={[Math.PI / 2, 0, 0]} raycast={NO_RAYCAST}>
        <cylinderGeometry args={[0.25, 0.25, 0.26, 20]} />
        <meshStandardMaterial color="#020617" roughness={0.6} />
      </mesh>

      {/* Spinning fan blades */}
      <group ref={rotorRef}>
        <mesh rotation={[Math.PI / 2, 0, 0]} raycast={NO_RAYCAST}>
          <cylinderGeometry args={[0.08, 0.08, 0.18, 16]} />
          <meshStandardMaterial color="#64748b" metalness={0.5} roughness={0.3} />
        </mesh>
        {[0, 1, 2, 3, 4, 5].map((b) => (
          <mesh
            key={b}
            rotation={[0, 0, (b * Math.PI) / 3]}
            raycast={NO_RAYCAST}
          >
            <boxGeometry args={[0.44, 0.06, 0.03]} />
            <meshStandardMaterial color="#e2e8f0" emissive="#94a3b8" emissiveIntensity={0.22} metalness={0.25} roughness={0.35} />
          </mesh>
        ))}
      </group>

      {/* Status LED */}
      <mesh position={[0.34, 0.21, 0.13]} raycast={NO_RAYCAST}>
        <boxGeometry args={[0.09, 0.05, 0.03]} />
        <meshStandardMaterial color={statusColor} emissive={statusColor} emissiveIntensity={1.4} />
      </mesh>
    </group>
  );
}

function InternalHardwareAssembly({
  health,
  isOffline,
  hoveredHwId,
  selectedHwId,
  onHoverHw,
  onSelectHw,
}) {
  const downRef = useRef(null);
  const items = useMemo(() => buildHardwareItems(health, isOffline), [health, isOffline]);
  const byId = useMemo(() => new Map(items.map((item) => [item.id, item])), [items]);

  const psuPayload = byId.get('psu');
  const fan0Payload = byId.get('fan-0');
  const fan1Payload = byId.get('fan-1');
  const memPayload = byId.get('memory');
  const storPayload = byId.get('storage');
  const cpuPayload = byId.get('cpu');

  const fan0 = health?.fans?.[0] || null;
  const fan1 = health?.fans?.[1] || null;
  const psuColor = psuPayload.color;
  const memColor = memPayload.color;
  const storColor = storPayload.color;
  const cpuColor = cpuPayload.color;

  const makeInteractiveProps = (payload) => ({
    onPointerDown: (e) => {
      e.stopPropagation();
      downRef.current = { x: e.clientX, y: e.clientY };
    },
    onPointerUp: (e) => {
      e.stopPropagation();
      if (
        downRef.current &&
        Math.hypot(e.clientX - downRef.current.x, e.clientY - downRef.current.y) < 10
      ) {
        onSelectHw?.(payload);
      }
      downRef.current = null;
    },
    onPointerOver: (e) => {
      e.stopPropagation();
      document.body.style.cursor = 'pointer';
      onHoverHw?.(payload);
    },
    onPointerOut: (e) => {
      e.stopPropagation();
      document.body.style.cursor = 'auto';
      onHoverHw?.(null);
    },
  });

  const isHl = (id) => hoveredHwId === id || selectedHwId === id;

  return (
    <group>
      {/* Internal overhead illumination so components shine cleanly through transparent shell */}
      <pointLight position={[0, 1.9, 0.1]} intensity={3.8} distance={16} color="#e0f2fe" />

      {/* Main Motherboard PCB */}
      <mesh position={[0.45, -0.34, 0.12]} raycast={NO_RAYCAST}>
        <boxGeometry args={[8.1, 0.05, 3.65]} />
        <meshStandardMaterial
          color="#15803d"
          emissive="#064e3b"
          emissiveIntensity={0.45}
          metalness={0.25}
          roughness={0.55}
        />
      </mesh>

      {/* Copper PCIe / Switch Fabric Traces */}
      <mesh position={[0.15, -0.305, 0.32]} raycast={NO_RAYCAST}>
        <boxGeometry args={[6.1, 0.015, 0.22]} />
        <meshStandardMaterial color="#22c55e" emissive="#10b981" emissiveIntensity={0.45} />
      </mesh>
      <mesh position={[-0.2, -0.305, -0.55]} raycast={NO_RAYCAST}>
        <boxGeometry args={[4.4, 0.015, 0.14]} />
        <meshStandardMaterial color="#38bdf8" emissive="#0284c7" emissiveIntensity={0.4} />
      </mesh>

      {/* Internal PSU + Rear AC Power Socket (IEC C14) */}
      <group position={[-3.35, -0.05, -0.95]}>
        <mesh {...makeInteractiveProps(psuPayload)}>
          <boxGeometry args={[2.05, 0.58, 2.25]} />
          <meshStandardMaterial
            color="#64748b"
            metalness={0.6}
            roughness={0.32}
            emissive={isHl('psu') ? '#38bdf8' : '#1e293b'}
            emissiveIntensity={isHl('psu') ? 0.45 : 0.2}
          />
        </mesh>
        {/* PSU Transformer Coil accent visible on top */}
        <mesh position={[-0.2, 0.3, 0.1]} raycast={NO_RAYCAST}>
          <boxGeometry args={[0.7, 0.03, 0.7]} />
          <meshStandardMaterial color="#f59e0b" emissive="#d97706" emissiveIntensity={0.4} />
        </mesh>
        {/* PSU vent grille on top */}
        <mesh position={[0.45, 0.3, -0.25]} raycast={NO_RAYCAST}>
          <boxGeometry args={[0.65, 0.02, 1.1]} />
          <meshStandardMaterial color="#0f172a" />
        </mesh>
        {/* Rear IEC C14 AC Power Socket protruding at back wall */}
        <mesh position={[-0.3, 0, -1.2]} raycast={NO_RAYCAST}>
          <boxGeometry args={[0.78, 0.44, 0.22]} />
          <meshStandardMaterial color="#0f172a" emissive="#334155" emissiveIntensity={0.25} roughness={0.5} />
        </mesh>
        {/* 3 brass AC socket prongs */}
        {[-0.16, 0, 0.16].map((px, i) => (
          <mesh key={px} position={[-0.3 + px, i === 1 ? 0.07 : -0.05, -1.32]} raycast={NO_RAYCAST}>
            <boxGeometry args={[0.055, 0.095, 0.09]} />
            <meshStandardMaterial color="#facc15" emissive="#eab308" emissiveIntensity={0.4} metalness={0.85} roughness={0.2} />
          </mesh>
        ))}
        {/* Live PSU Status LED */}
        <mesh position={[0.8, 0.31, 0.85]} raycast={NO_RAYCAST}>
          <boxGeometry args={[0.18, 0.05, 0.18]} />
          <meshStandardMaterial color={psuColor} emissive={psuColor} emissiveIntensity={1.6} />
        </mesh>
        {/* Power Bus Bars from PSU to Mainboard */}
        <mesh position={[1.18, -0.18, 0.45]} raycast={NO_RAYCAST}>
          <boxGeometry args={[0.5, 0.07, 0.22]} />
          <meshStandardMaterial color="#fbbf24" emissive="#d97706" emissiveIntensity={0.35} metalness={0.8} roughness={0.25} />
        </mesh>
      </group>

      {/* Dual Cooling Fan Channel (Rear-Right) */}
      <CoolingFan3D
        position={[1.75, -0.06, -1.65]}
        payload={fan0Payload}
        fan={fan0}
        isOffline={isOffline}
        isHighlighted={isHl('fan-0')}
        onHover={onHoverHw}
        onSelect={onSelectHw}
      />
      <CoolingFan3D
        position={[3.15, -0.06, -1.65]}
        payload={fan1Payload}
        fan={fan1}
        isOffline={isOffline}
        isHighlighted={isHl('fan-1')}
        onHover={onHoverHw}
        onSelect={onSelectHw}
      />

      {/* RAM Memory DIMM Module */}
      <group position={[-0.65, -0.16, -0.55]}>
        <mesh {...makeInteractiveProps(memPayload)}>
          <boxGeometry args={[1.7, 0.26, 0.28]} />
          <meshStandardMaterial
            color="#1d4ed8"
            metalness={0.4}
            roughness={0.35}
            emissive={isHl('memory') ? '#38bdf8' : '#1e3a8a'}
            emissiveIntensity={isHl('memory') ? 0.5 : 0.25}
          />
        </mesh>
        {/* DRAM ICs */}
        {[-0.54, -0.27, 0, 0.27, 0.54].map((dx) => (
          <mesh key={dx} position={[dx, 0.01, 0.09]} raycast={NO_RAYCAST}>
            <boxGeometry args={[0.2, 0.15, 0.06]} />
            <meshStandardMaterial color="#0f172a" roughness={0.35} />
          </mesh>
        ))}
        {/* Live Memory Utilization Strip */}
        <mesh position={[0, 0.14, 0]} raycast={NO_RAYCAST}>
          <boxGeometry args={[1.6, 0.04, 0.12]} />
          <meshStandardMaterial color={memColor} emissive={memColor} emissiveIntensity={1.5} />
        </mesh>
      </group>

      {/* Flash Storage eMMC / NAND Module */}
      <group position={[1.05, -0.22, -0.55]}>
        <mesh {...makeInteractiveProps(storPayload)}>
          <boxGeometry args={[1.0, 0.16, 0.76]} />
          <meshStandardMaterial
            color="#334155"
            metalness={0.5}
            roughness={0.35}
            emissive={isHl('storage') ? '#38bdf8' : '#0f172a'}
            emissiveIntensity={isHl('storage') ? 0.45 : 0.2}
          />
        </mesh>
        <mesh position={[0, 0.09, 0]} raycast={NO_RAYCAST}>
          <boxGeometry args={[0.76, 0.035, 0.52]} />
          <meshStandardMaterial color={storColor} emissive={storColor} emissiveIntensity={1.25} />
        </mesh>
      </group>

      {/* Main Switch ASIC / CPU Finned Heatsink */}
      <group position={[0.35, -0.14, 0.55]}>
        <mesh {...makeInteractiveProps(cpuPayload)}>
          <boxGeometry args={[1.6, 0.28, 1.18]} />
          <meshStandardMaterial
            color="#94a3b8"
            metalness={0.75}
            roughness={0.25}
            emissive={isHl('cpu') ? '#38bdf8' : cpuColor}
            emissiveIntensity={isHl('cpu') ? 0.5 : 0.25}
          />
        </mesh>
        {[-0.55, -0.28, 0, 0.28, 0.55].map((fx) => (
          <mesh key={fx} position={[fx, 0.18, 0]} raycast={NO_RAYCAST}>
            <boxGeometry args={[0.09, 0.09, 1.12]} />
            <meshStandardMaterial color="#e2e8f0" metalness={0.8} roughness={0.2} />
          </mesh>
        ))}
      </group>
    </group>
  );
}

function ConsolePort3D({ position, isHighlighted, onHover, onSelect }) {
  const labelTex = useMemo(() => {
    const canvas = document.createElement('canvas');
    canvas.width = 96;
    canvas.height = 36;
    const ctx = canvas.getContext('2d');
    ctx.clearRect(0, 0, 96, 36);
    ctx.fillStyle = '#38bdf8';
    ctx.font = 'bold 20px monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('CON', 48, 18);
    const tex = new THREE.CanvasTexture(canvas);
    tex.needsUpdate = true;
    return tex;
  }, []);

  const payload = {
    id: 'console',
    kind: 'console',
    title: 'Console Port (RJ-45)',
    status: 'Serial RS-232',
    detail: 'Physical out-of-band serial console • Not monitored via SNMP',
    color: '#38bdf8',
  };

  return (
    <group position={position}>
      {/* Hitbox for reliable hover & click */}
      <mesh
        position={[0, 0, 0.06]}
        onPointerUp={(e) => {
          e.stopPropagation();
          onSelect?.(payload);
        }}
        onPointerOver={(e) => {
          e.stopPropagation();
          document.body.style.cursor = 'pointer';
          onHover?.(payload);
        }}
        onPointerOut={(e) => {
          e.stopPropagation();
          document.body.style.cursor = 'auto';
          onHover?.(null);
        }}
      >
        <boxGeometry args={[0.3, 0.34, 0.14]} />
        <meshBasicMaterial transparent opacity={0} depthWrite={false} />
      </mesh>

      {/* Cisco sky-blue console bezel */}
      <mesh position={[0, 0, 0.015]} raycast={NO_RAYCAST}>
        <boxGeometry args={[0.25, 0.21, 0.05]} />
        <meshStandardMaterial
          color={isHighlighted ? '#7dd3fc' : '#0284c7'}
          emissive="#0ea5e9"
          emissiveIntensity={isHighlighted ? 0.55 : 0.2}
          metalness={0.5}
          roughness={0.35}
        />
      </mesh>

      {/* Recessed RJ-45 jack opening */}
      <mesh position={[0, -0.005, 0.036]} raycast={NO_RAYCAST}>
        <boxGeometry args={[0.19, 0.15, 0.03]} />
        <meshStandardMaterial color="#050811" roughness={0.85} />
      </mesh>

      {/* Latch recess notch */}
      <mesh position={[0, 0.068, 0.036]} raycast={NO_RAYCAST}>
        <boxGeometry args={[0.075, 0.032, 0.03]} />
        <meshStandardMaterial color="#050811" />
      </mesh>

      {/* 8 gold RS-232 contact pins */}
      {[-0.06, -0.043, -0.026, -0.009, 0.009, 0.026, 0.043, 0.06].map((px) => (
        <mesh key={px} position={[px, -0.045, 0.045]} raycast={NO_RAYCAST}>
          <boxGeometry args={[0.009, 0.03, 0.02]} />
          <meshStandardMaterial color="#eab308" metalness={0.9} roughness={0.2} />
        </mesh>
      ))}

      {/* CON silkscreen label */}
      <mesh position={[0, 0.155, 0.025]} raycast={NO_RAYCAST}>
        <planeGeometry args={[0.24, 0.09]} />
        <meshBasicMaterial map={labelTex} transparent />
      </mesh>

      {isHighlighted && (
        <mesh position={[0, 0, 0.055]} raycast={NO_RAYCAST}>
          <boxGeometry args={[0.27, 0.24, 0.01]} />
          <meshBasicMaterial color="#38bdf8" wireframe />
        </mesh>
      )}
    </group>
  );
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
    <mesh position={position} raycast={NO_RAYCAST}>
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

function Rj45Port3D({ port, position, isTopRow, isSelected, isHovered, onHover, onSelect }) {
  const downRef = useRef(null);
  const ledY = isTopRow ? 0.14 : -0.14;
  const tabY = isTopRow ? 0.068 : -0.068;

  return (
    <group position={position}>
      {/* Single stable hitbox covering entire socket & LED; decorative children ignore raycasts */}
      <mesh
        position={[0, 0, 0.06]}
        onPointerDown={(e) => {
          e.stopPropagation();
          downRef.current = { x: e.clientX, y: e.clientY };
        }}
        onPointerUp={(e) => {
          e.stopPropagation();
          if (!downRef.current) return;
          const dx = e.clientX - downRef.current.x;
          const dy = e.clientY - downRef.current.y;
          downRef.current = null;
          if (Math.hypot(dx, dy) < 8) {
            onSelect(port);
          }
        }}
        onPointerOver={(e) => {
          e.stopPropagation();
          onHover(port);
          document.body.style.cursor = 'pointer';
        }}
        onPointerOut={(e) => {
          e.stopPropagation();
          onHover(null);
          document.body.style.cursor = 'auto';
        }}
      >
        <boxGeometry args={[0.29, 0.28, 0.14]} />
        <meshBasicMaterial transparent opacity={0} depthWrite={false} />
      </mesh>

      {/* Metallic RJ45 outer shield collar */}
      <mesh position={[0, 0, 0.015]} raycast={NO_RAYCAST}>
        <boxGeometry args={[0.24, 0.21, 0.06]} />
        <meshStandardMaterial
          color={isSelected ? '#00bceb' : isHovered ? '#bae6fd' : '#64748b'}
          emissive={isHovered || isSelected ? '#00bceb' : '#000000'}
          emissiveIntensity={isHovered ? 0.45 : isSelected ? 0.35 : 0}
          metalness={0.85}
          roughness={0.28}
        />
      </mesh>

      {/* Dark recessed port cavity */}
      <mesh position={[0, 0, 0.035]} raycast={NO_RAYCAST}>
        <boxGeometry args={[0.19, 0.155, 0.04]} />
        <meshStandardMaterial color="#05080f" roughness={0.9} metalness={0.1} />
      </mesh>

      {/* RJ45 latch notch */}
      <mesh position={[0, tabY, 0.038]} raycast={NO_RAYCAST}>
        <boxGeometry args={[0.075, 0.035, 0.038]} />
        <meshStandardMaterial color="#020408" roughness={0.9} />
      </mesh>

      {/* Gold contact pins inside socket */}
      {[-0.05, -0.025, 0, 0.025, 0.05].map((px) => (
        <mesh key={px} position={[px, isTopRow ? -0.045 : 0.045, 0.045]} raycast={NO_RAYCAST}>
          <boxGeometry args={[0.01, 0.03, 0.02]} />
          <meshStandardMaterial color="#eab308" metalness={0.9} roughness={0.2} />
        </mesh>
      ))}

      {/* Hover / Selection highlight frame */}
      {(isSelected || isHovered) && (
        <mesh position={[0, 0, 0.055]} raycast={NO_RAYCAST}>
          <boxGeometry args={[0.27, 0.24, 0.01]} />
          <meshBasicMaterial color={isSelected ? '#00bceb' : '#38bdf8'} wireframe />
        </mesh>
      )}

      {/* Real backend-driven status LED */}
      <PortLed
        ledState={port.ledState}
        hasTrafficActivity={port.hasTrafficActivity}
        position={[0, ledY, 0.045]}
      />
    </group>
  );
}

function SfpPort3D({ port, position, isSelected, isHovered, onHover, onSelect }) {
  const downRef = useRef(null);

  return (
    <group position={position}>
      {/* Single stable hitbox for SFP port */}
      <mesh
        position={[0, 0, 0.06]}
        onPointerDown={(e) => {
          e.stopPropagation();
          downRef.current = { x: e.clientX, y: e.clientY };
        }}
        onPointerUp={(e) => {
          e.stopPropagation();
          if (!downRef.current) return;
          const dx = e.clientX - downRef.current.x;
          const dy = e.clientY - downRef.current.y;
          downRef.current = null;
          if (Math.hypot(dx, dy) < 8) {
            onSelect(port);
          }
        }}
        onPointerOver={(e) => {
          e.stopPropagation();
          onHover(port);
          document.body.style.cursor = 'pointer';
        }}
        onPointerOut={(e) => {
          e.stopPropagation();
          onHover(null);
          document.body.style.cursor = 'auto';
        }}
      >
        <boxGeometry args={[0.34, 0.32, 0.16]} />
        <meshBasicMaterial transparent opacity={0} depthWrite={false} />
      </mesh>

      {/* SFP cage housing */}
      <mesh position={[0, 0, 0.02]} raycast={NO_RAYCAST}>
        <boxGeometry args={[0.26, 0.22, 0.08]} />
        <meshStandardMaterial
          color={isSelected ? '#00bceb' : isHovered ? '#e0f2fe' : '#94a3b8'}
          emissive={isHovered || isSelected ? '#00bceb' : '#000000'}
          emissiveIntensity={isHovered ? 0.45 : isSelected ? 0.35 : 0}
          metalness={0.9}
          roughness={0.22}
        />
      </mesh>

      {/* SFP transceiver cavity */}
      <mesh position={[0, 0, 0.048]} raycast={NO_RAYCAST}>
        <boxGeometry args={[0.20, 0.16, 0.04]} />
        <meshStandardMaterial color="#070b14" roughness={0.85} />
      </mesh>

      {/* SFP bail latch bar */}
      <mesh position={[0, -0.075, 0.07]} raycast={NO_RAYCAST}>
        <boxGeometry args={[0.18, 0.02, 0.02]} />
        <meshStandardMaterial color="#00bceb" metalness={0.6} roughness={0.35} />
      </mesh>

      {(isSelected || isHovered) && (
        <mesh position={[0, 0, 0.085]} raycast={NO_RAYCAST}>
          <boxGeometry args={[0.29, 0.25, 0.01]} />
          <meshBasicMaterial color={isSelected ? '#00bceb' : '#38bdf8'} wireframe />
        </mesh>
      )}

      <PortLed
        ledState={port.ledState}
        hasTrafficActivity={port.hasTrafficActivity}
        position={[0, 0.155, 0.05]}
      />
    </group>
  );
}

function StatusIndicatorLed({ label, colorHex, position }) {
  const labelTex = useMemo(() => {
    const canvas = document.createElement('canvas');
    canvas.width = 96;
    canvas.height = 36;
    const ctx = canvas.getContext('2d');
    ctx.clearRect(0, 0, 96, 36);
    ctx.fillStyle = '#94a3b8';
    ctx.font = 'bold 20px monospace';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText(label, 4, 18);
    const tex = new THREE.CanvasTexture(canvas);
    tex.needsUpdate = true;
    return tex;
  }, [label]);

  return (
    <group position={position}>
      <mesh position={[0, 0, 0.02]} raycast={NO_RAYCAST}>
        <cylinderGeometry args={[0.032, 0.032, 0.02, 16]} rotation={[Math.PI / 2, 0, 0]} />
        <meshStandardMaterial
          color={colorHex}
          emissive={colorHex}
          emissiveIntensity={colorHex === '#475569' ? 0.1 : 1.4}
        />
      </mesh>
      <mesh position={[0.17, 0, 0.022]} raycast={NO_RAYCAST}>
        <planeGeometry args={[0.24, 0.09]} />
        <meshBasicMaterial map={labelTex} transparent />
      </mesh>
    </group>
  );
}

function CameraRig({ cameraPreset, controlsRef }) {
  const { camera, size } = useThree();

  useEffect(() => {
    const aspect = size.width / Math.max(1, size.height);
    const halfFovRad = THREE.MathUtils.degToRad((camera.fov || 40) / 2);
    // Total switch width including rack ears is ~10.4; 5.55 half-width adds comfortable side margin
    const fitDistance = 5.55 / (Math.tan(halfFovRad) * Math.max(0.8, aspect));
    const fullFrontZ = Math.max(8.5, 2.25 + fitDistance);

    const presets = {
      front: { pos: [0, 0.15, fullFrontZ], target: [0, 0, 0.5] },
      angled: { pos: [2.2, 1.45, fullFrontZ * 1.04], target: [0, 0, 0.5] },
      sfp: { pos: [3.6, 0.35, 4.6], target: [3.6, 0, 1.5] },
      inside: { pos: [0.6, 4.4, 5.9], target: [0, -0.1, -0.25] },
    };
    const p = presets[cameraPreset] || presets.front;
    camera.position.set(...p.pos);
    if (controlsRef.current) {
      controlsRef.current.target.set(...p.target);
      controlsRef.current.update();
    }
  }, [cameraPreset, camera, controlsRef, size.width, size.height]);

  return null;
}

function Catalyst1300Model({
  switchData,
  ports,
  insideView,
  selectedIfIndex,
  hoveredIfIndex,
  hoveredHwId,
  selectedHwId,
  onHoverPort,
  onSelectPort,
  onHoverHw,
  onSelectHw,
}) {
  const isOffline = switchData?.status === 'offline';

  const brandTexture = useChassisLabelTexture(
    switchData?.systemInfo?.hardwareModelDetected || switchData?.model || 'Unknown Model',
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
      const effectivePort = isOffline
        ? { ...p, ledState: 'grey', hasTrafficActivity: false }
        : p;
      if (effectivePort.portNumber) byNum.set(effectivePort.portNumber, effectivePort);
    }

    for (let n = 1; n <= 24; n += 1) {
      eth.push(
        byNum.get(n) || {
          ifIndex: -n,
          portNumber: n,
          name: `Port ${n}`,
          portType: 'ethernet',
          adminStatus: 'unknown',
          operStatus: 'unreported',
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
          name: `Port ${n}`,
          portType: 'sfp',
          adminStatus: 'unknown',
          operStatus: 'unreported',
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
  }, [ports, isOffline]);

  const sysLedColor =
    switchData?.status === 'online'
      ? '#10b981'
      : isOffline
      ? '#ef4444'
      : '#475569';
  const poeLedColor =
    isOffline
      ? '#475569'
      : switchData?.health?.poeStatus === 'on' || switchData?.health?.poeStatus === 'available'
      ? '#10b981'
      : switchData?.health?.poeStatus === 'faulty'
      ? '#ef4444'
      : '#475569';

  const pwrLedColor =
    !isOffline && switchData?.health?.powerSupplies?.length > 0
      ? hwStatusColor(switchData.health.powerSupplies[0].status)
      : '#475569';
  const fanLedColor =
    !isOffline && switchData?.health?.fans?.length > 0
      ? switchData.health.fans.some((f) => f.status === 'critical' || f.status === 'shutdown')
        ? '#ef4444'
        : switchData.health.fans.some((f) => f.status === 'warning')
        ? '#f59e0b'
        : '#10b981'
      : '#475569';

  return (
    <group>
      {/* Main 1U chassis: opaque metallic shell vs crystal-clear glass + wireframe enclosure in Transparent/Inside mode */}
      {insideView ? (
        <group key="xray-shell">
          <mesh raycast={NO_RAYCAST}>
            <boxGeometry args={[9.6, 0.96, 4.4]} />
            <meshBasicMaterial
              color="#0ea5e9"
              transparent
              opacity={0.07}
              depthWrite={false}
              side={THREE.DoubleSide}
            />
          </mesh>
          <mesh raycast={NO_RAYCAST}>
            <boxGeometry args={[9.61, 0.965, 4.41]} />
            <meshBasicMaterial color="#38bdf8" wireframe transparent opacity={0.28} />
          </mesh>
        </group>
      ) : (
        <RoundedBox
          key="solid-shell"
          args={[9.6, 0.96, 4.4]}
          radius={0.03}
          smoothness={4}
          castShadow
          receiveShadow
        >
          <meshStandardMaterial color="#1b2434" metalness={0.72} roughness={0.34} />
        </RoundedBox>
      )}

      {insideView && (
        <InternalHardwareAssembly
          health={switchData?.health}
          isOffline={isOffline}
          hoveredHwId={hoveredHwId}
          selectedHwId={selectedHwId}
          onHoverHw={onHoverHw}
          onSelectHw={onSelectHw}
        />
      )}

      {/* Recessed dark front faceplate (semi-transparent when inspecting inside components) */}
      <mesh key={insideView ? 'fp-xray' : 'fp-solid'} position={[0, 0, 2.18]} receiveShadow raycast={insideView ? NO_RAYCAST : undefined}>
        <boxGeometry args={[9.36, 0.86, 0.07]} />
        <meshStandardMaterial
          color="#0b111c"
          metalness={0.45}
          roughness={0.55}
          transparent={insideView}
          opacity={insideView ? 0.25 : 1}
          depthWrite={!insideView}
        />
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
      <mesh position={[-3.82, 0.04, 2.222]} raycast={NO_RAYCAST}>
        <planeGeometry args={[1.55, 0.6]} />
        <meshBasicMaterial map={brandTexture} transparent />
      </mesh>

      {/* Front-left ventilation slots */}
      {[-0.22, -0.1, 0.02, 0.14].map((vy) => (
        <mesh key={vy} position={[-2.78, vy, 2.215]} raycast={NO_RAYCAST}>
          <boxGeometry args={[0.32, 0.04, 0.02]} />
          <meshStandardMaterial color="#030712" />
        </mesh>
      ))}

      {/* System status LED column */}
      <StatusIndicatorLed label="SYS" colorHex={sysLedColor} position={[-2.42, 0.22, 2.21]} />
      <StatusIndicatorLed label="PWR" colorHex={pwrLedColor} position={[-2.42, 0.07, 2.21]} />
      <StatusIndicatorLed label="POE" colorHex={poeLedColor} position={[-2.42, -0.08, 2.21]} />
      <StatusIndicatorLed label="FAN" colorHex={fanLedColor} position={[-2.42, -0.23, 2.21]} />

      {/* Out-of-band RJ-45 Console Port (Cisco blue CON port) */}
      <ConsolePort3D
        position={[-1.88, -0.02, 2.2]}
        isHighlighted={hoveredHwId === 'console' || selectedHwId === 'console'}
        onHover={onHoverHw}
        onSelect={onSelectHw}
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
            isHovered={hoveredIfIndex === port.ifIndex}
            onHover={onHoverPort}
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
            isHovered={hoveredIfIndex === port.ifIndex}
            onHover={onHoverPort}
            onSelect={onSelectPort}
          />
        );
      })}
    </group>
  );
}

export default function Switch3DViewer({ switchData, ports, selectedIfIndex, onSelectPort }) {
  const [cameraPreset, setCameraPreset] = useState('front');
  const [transparentShell, setTransparentShell] = useState(false);
  const [hoveredPort, setHoveredPort] = useState(null);
  const [hoveredHw, setHoveredHw] = useState(null);
  const [selectedHw, setSelectedHw] = useState(null);
  const controlsRef = useRef();

  const insideView = transparentShell || cameraPreset === 'inside';
  const isOffline = switchData?.status === 'offline';

  const hardwareItems = useMemo(
    () => buildHardwareItems(switchData?.health, isOffline),
    [switchData?.health, isOffline]
  );

  const activeHw = useMemo(() => {
    const target = hoveredHw || (insideView || selectedHw?.id === 'console' ? selectedHw : null);
    if (!target) return null;
    return hardwareItems.find((h) => h.id === target.id) || target;
  }, [hoveredHw, selectedHw, insideView, hardwareItems]);

  const handleToggleHw = (hw) => {
    setSelectedHw((prev) => (prev?.id === hw?.id ? null : hw));
  };

  const physicalPorts = useMemo(
    () =>
      (ports || [])
        .filter((p) => p.isPhysical)
        .sort((a, b) => (a.portNumber ?? a.ifIndex) - (b.portNumber ?? b.ifIndex)),
    [ports]
  );

  const portCounts = useMemo(() => {
    let copper = 0;
    let sfp = 0;
    for (const p of physicalPorts) {
      if (p.portType === 'sfp') sfp += 1;
      else copper += 1;
    }
    return { copper, sfp };
  }, [physicalPorts]);

  const liveHovered = hoveredPort
    ? physicalPorts.find((p) => p.ifIndex === hoveredPort.ifIndex) || hoveredPort
    : null;

  return (
    <div className="enterprise-panel overflow-hidden relative">
      <div className="px-5 py-3.5 border-b border-slate-800/80 flex flex-wrap items-center justify-between gap-3 bg-navy-900/70">
        <div>
          <h3 className="text-sm font-semibold text-white flex items-center gap-2">
            <span>3D Interactive Switch Chassis</span>
            <span className="text-xs font-mono px-2 py-0.5 rounded bg-cisco-cyan/15 text-cisco-cyan border border-cisco-cyan/30">
              {switchData?.systemInfo?.hardwareModelDetected || switchData?.model || 'Unknown'}
            </span>
          </h3>
          <p className="text-xs text-slate-400 mt-0.5">
            Drag to rotate • Scroll to zoom • Click any RJ-45 or SFP port to inspect live SNMP metrics
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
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

          {['front', 'angled', 'sfp', 'inside'].map((preset) => (
            <button
              key={preset}
              type="button"
              onClick={() => {
                setCameraPreset(preset);
                if (preset === 'inside') {
                  setTransparentShell(true);
                }
              }}
              className={`px-2.5 py-1 rounded text-xs font-medium capitalize transition ${
                cameraPreset === preset
                  ? 'bg-cisco-cyan/20 text-cisco-cyan border border-cisco-cyan/40'
                  : 'bg-slate-800/70 text-slate-300 border border-slate-700 hover:bg-slate-800'
              }`}
            >
              {preset === 'sfp' ? 'SFP Uplinks' : preset === 'inside' ? 'Inside 3D' : preset}
            </button>
          ))}
          <button
            type="button"
            onClick={() => {
              setTransparentShell((v) => {
                const next = !v;
                if (!next && cameraPreset === 'inside') {
                  setCameraPreset('angled');
                  setHoveredHw(null);
                  setSelectedHw(null);
                }
                return next;
              });
            }}
            className={`px-2.5 py-1 rounded text-xs font-medium transition ${
              insideView
                ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40'
                : 'bg-slate-800/70 text-slate-300 border border-slate-700 hover:bg-slate-800'
            }`}
            title="Toggle transparent chassis shell to view internal parts from any angle"
          >
            {insideView ? 'Transparent: ON' : 'Transparent'}
          </button>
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
        {/* Non-blocking HUD readout in top-left corner so hovered tooltips never obscure neighboring ports */}
        {liveHovered ? (
          <div className="pointer-events-none absolute top-3 left-4 z-10 rounded-lg bg-navy-950/95 border border-cisco-cyan/50 px-3 py-2 text-xs shadow-xl backdrop-blur-sm">
            <div className="flex items-center gap-2 font-semibold text-white">
              <span
                className="w-2 h-2 rounded-full"
                style={{ backgroundColor: LED_HEX[liveHovered.ledState] || LED_HEX.grey }}
              />
              <span>
                {liveHovered.portType === 'sfp' ? 'SFP ' : ''}
                {liveHovered.name}
              </span>
              <span className="text-slate-400 font-mono">(#{liveHovered.portNumber})</span>
              {liveHovered.connectedHostnames?.[0] && (
                <span className="text-cisco-cyan font-normal">• {liveHovered.connectedHostnames[0]}</span>
              )}
            </div>
            <div className="text-slate-300 font-mono text-[11px] mt-0.5">
              {liveHovered.operStatus?.toUpperCase()} • {formatSpeed(liveHovered.speedBps)} • ↓
              {formatBps(liveHovered.inBps)} ↑{formatBps(liveHovered.outBps)}
            </div>
            <div className="text-[11px] font-mono text-sky-300 mt-0.5">
              {liveHovered.interfaceIp ? `Port IP: ${liveHovered.interfaceIp} • ` : ''}
              IP:{' '}
              {liveHovered.connectedIps?.length
                ? liveHovered.connectedIps.join(', ')
                : 'None learned'}
            </div>
          </div>
        ) : activeHw ? (
          <div className="pointer-events-none absolute top-3 left-4 z-10 rounded-lg bg-navy-950/95 border border-cisco-cyan/50 px-3 py-2 text-xs shadow-xl backdrop-blur-sm">
            <div className="flex items-center gap-2 font-semibold text-white">
              <span className="w-2 h-2 rounded-full" style={{ backgroundColor: activeHw.color }} />
              <span>{activeHw.title}</span>
              <span className="text-cisco-cyan font-mono uppercase">{activeHw.status}</span>
            </div>
            <div className="text-slate-300 font-mono text-[11px] mt-0.5">{activeHw.detail}</div>
          </div>
        ) : null}

        <Canvas shadows dpr={[1, 2]} camera={{ position: [0, 0.15, 9.2], fov: 40 }}>
          <color attach="background" args={['#070d1a']} />
          <ambientLight intensity={0.7} />
          <directionalLight position={[5, 8, 7]} intensity={1.8} castShadow shadow-mapSize={[1024, 1024]} />
          <directionalLight position={[-6, 4, 5]} intensity={0.9} color="#38bdf8" />
          <pointLight position={[0, -2, 4]} intensity={0.45} color="#10b981" />

          <Catalyst1300Model
            switchData={switchData}
            ports={ports}
            insideView={insideView}
            selectedIfIndex={selectedIfIndex}
            hoveredIfIndex={liveHovered?.ifIndex ?? null}
            hoveredHwId={hoveredHw?.id ?? null}
            selectedHwId={selectedHw?.id ?? null}
            onHoverPort={setHoveredPort}
            onSelectPort={onSelectPort}
            onHoverHw={setHoveredHw}
            onSelectHw={handleToggleHw}
          />

          <ContactShadows position={[0, -0.75, 0]} opacity={0.55} scale={14} blur={2.4} far={3} />
          <OrbitControls
            ref={controlsRef}
            enableDamping
            dampingFactor={0.08}
            minDistance={2.2}
            maxDistance={20}
            maxPolarAngle={Math.PI * 0.72}
            minPolarAngle={0.08}
          />
          <CameraRig cameraPreset={cameraPreset} controlsRef={controlsRef} />
        </Canvas>

        <div className="pointer-events-none absolute bottom-3 left-4 flex items-center gap-2 text-[11px] text-slate-400 bg-navy-950/80 px-2.5 py-1 rounded border border-slate-800">
          <ZoomIn className="w-3.5 h-3.5 text-cisco-cyan" />
          <span>
            {physicalPorts.length > 0
              ? `${portCounts.copper}x GE RJ-45 + ${portCounts.sfp}x SFP Uplinks`
              : 'Waiting for physical SNMP port poll'}{' '}
            • Blinking LEDs indicate real counter delta &gt; 0
          </span>
        </div>
      </div>

      {/* Internal Hardware Quick Inspector when Inside 3D is active */}
      {insideView && (
        <div className="px-4 py-2 border-t border-slate-800/80 bg-navy-950/70 flex flex-wrap items-center gap-2">
          <span className="text-[10px] font-mono uppercase text-cisco-cyan mr-1">Inside Hardware:</span>
          {hardwareItems.map((hw) => {
            const isSel = selectedHw?.id === hw.id;
            const isHov = hoveredHw?.id === hw.id;
            return (
              <button
                key={hw.id}
                type="button"
                onMouseEnter={() => setHoveredHw(hw)}
                onMouseLeave={() => setHoveredHw(null)}
                onClick={() => handleToggleHw(hw)}
                className={`px-2.5 py-1 rounded text-[11px] font-mono flex items-center gap-1.5 border transition ${
                  isSel
                    ? 'bg-cisco-cyan/20 text-cisco-cyan border-cisco-cyan/60'
                    : isHov
                    ? 'bg-slate-800 text-white border-sky-400/50'
                    : 'bg-charcoal-900 text-slate-300 border-slate-800 hover:border-slate-600'
                }`}
              >
                <span className="w-2 h-2 rounded-full" style={{ backgroundColor: hw.color }} />
                <span>{hw.label}:</span>
                <span className="text-white">{hw.status}</span>
              </button>
            );
          })}
        </div>
      )}

      {/* Quick 28-port selector bar for effortless 1-click selection */}
      {physicalPorts.length > 0 && (
        <div className="px-4 py-2.5 border-t border-slate-800/80 bg-navy-900/60 flex flex-wrap items-center gap-1.5">
          <span className="text-[10px] font-mono uppercase text-slate-400 mr-1">Quick Select:</span>
          {physicalPorts.map((p) => {
            const isSel = selectedIfIndex === p.ifIndex;
            const isHov = liveHovered?.ifIndex === p.ifIndex;
            const dotColor = LED_HEX[p.ledState] || LED_HEX.grey;
            return (
              <button
                key={p.ifIndex}
                type="button"
                onMouseEnter={() => setHoveredPort(p)}
                onMouseLeave={() => setHoveredPort(null)}
                onClick={() => onSelectPort(p)}
                title={`${p.name} • ${p.operStatus} • ${p.interfaceIp || p.connectedIp || 'No IP'}`}
                className={`px-2 py-1 rounded text-[11px] font-mono flex items-center gap-1 border transition ${
                  isSel
                    ? 'bg-cisco-cyan/20 text-cisco-cyan border-cisco-cyan/60'
                    : isHov
                    ? 'bg-slate-800 text-white border-sky-400/50'
                    : 'bg-charcoal-900 text-slate-300 border-slate-800 hover:border-slate-600'
                }`}
              >
                <span className="w-1.5 h-1.5 rounded-full" style={{ backgroundColor: dotColor }} />
                <span>{p.portType === 'sfp' ? `S${p.portNumber}` : p.portNumber ?? p.name}</span>
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
