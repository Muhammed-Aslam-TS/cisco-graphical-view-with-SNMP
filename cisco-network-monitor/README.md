# Cisco Network Monitoring & 3D Switch Visualization System

Enterprise network monitoring and interactive 3D hardware visualization platform built for **Cisco Catalyst 1300 Series (`C1300-24P-4G`)** switches using **SNMPv3 (`authPriv` SHA/AES)** and **SNMPv2c**, **Node.js / Express**, **MongoDB**, **Socket.IO**, **React**, **Three.js / React Three Fiber**, **React Flow**, and **Recharts**.

---

## Key Features

- **Zero-Mock Live Telemetry**: Every port LED, counter, VLAN, PoE wattage, LLDP neighbor, and alert comes directly from physical SNMP polling or is explicitly reported as `Unsupported` / `Unavailable`.
- **Interactive 3D Cisco Catalyst 1300 (`C1300-24P-4G`)**:
  - Accurate 1U rackmount metallic chassis with 24 RJ-45 Gigabit ports (2x12 dual-row layout) and 4 SFP uplink cages.
  - Real backend-driven LEDs (`Green` connected, `Red` disconnected, `Amber` warning/PoE fault, `Grey` disabled, blinking green strictly when octet deltas > 0).
  - Smooth orbit/zoom controls, camera presets, and click-to-inspect port telemetry drawer.
- **SNMPv3 & MIB Engine**:
  - `SNMPv3` (`authPriv` SHA/SHA-256 + AES-128/AES-256) and `SNMPv2c` read-only support.
  - Capability discovery & graceful handling of `IF-MIB`, `IF-X-MIB` (64-bit `ifHCInOctets`/`ifHCOutOctets`), `BRIDGE-MIB`, `Q-BRIDGE-MIB`, `LLDP-MIB`, `ENTITY-MIB`, `POWER-ETHERNET-MIB`, `IP-MIB`, and Cisco Catalyst 1300 enterprise OIDs.
  - Safe 32-bit counter rollover and reboot reset handling.
- **2D & 3D Network Topology**: React Flow 2D diagram with animated traffic links + Three.js 3D topology view, distinguishing direct LLDP/MAC evidence from inferred device types.
- **Security**: JWT authentication, bcrypt password hashing, RBAC (`admin`, `operator`, `viewer`), AES-256-GCM encryption for stored SNMP credentials, Helmet headers, rate limiting, Zod request validation, and audit logs. SNMP credentials are never returned to the frontend.

---

## Project Structure

```text
cisco-network-monitor/
├── backend/
│   ├── src/
│   │   ├── config/          # Env & MongoDB connection
│   │   ├── controllers/     # Auth, Switches, SNMP Configs, Network Telemetry
│   │   ├── discovery/       # MAC/ARP/LLDP device reconciliation
│   │   ├── middleware/      # JWT auth, RBAC, Zod validation, error handling
│   │   ├── models/          # Mongoose schemas & TTL retention indexes
│   │   ├── routes/          # Express REST API routes
│   │   ├── services/        # PollingManager & AlertService
│   │   ├── snmp/            # SnmpClient, SNMPv3, System/Interface/Traffic/VLAN/PoE/LLDP/MAC/Traps
│   │   ├── sockets/         # Authenticated Socket.IO server
│   │   ├── utils/           # AES-256-GCM crypto & redacted logger
│   │   └── server.js
│   ├── tests/
│   └── .env.example
├── frontend/
│   ├── src/
│   │   ├── components/      # Layout, Dashboard, 3D Switch, Port Panel, Add Switch Modal, Topology
│   │   ├── context/         # AuthContext & live Socket.IO NetworkContext
│   │   ├── pages/           # Overview, Switches, SwitchDetails, Topology, Ports, VLANs, PoE, Devices, Traffic, Alerts, SNMP Settings, System Settings
│   │   ├── services/        # Axios API & Socket.IO clients
│   │   └── utils/
│   └── .env.example
├── .gitignore
└── README.md
```

---

## Installation Guide (Ubuntu 22.04 / 24.04 / 25.10)

### 1. Install Prerequisites (Node.js 20+ & MongoDB)

```bash
# Ensure MongoDB is installed and running
sudo systemctl status mongod || sudo systemctl enable --now mongod

# Verify Node.js & npm
node -v
npm -v
```

### 2. Configure & Start Backend

```bash
cd cisco-network-monitor/backend
npm install
cp .env.example .env
```

Edit `backend/.env` and replace `JWT_SECRET`, `SNMP_CREDENTIAL_KEY`, and `ADMIN_PASSWORD` with strong values (for example using `openssl rand -hex 32`):

```bash
sed -i "s/^JWT_SECRET=.*/JWT_SECRET=$(openssl rand -hex 32)/" .env
sed -i "s/^SNMP_CREDENTIAL_KEY=.*/SNMP_CREDENTIAL_KEY=$(openssl rand -hex 32)/" .env
```

Start the backend:

```bash
npm run dev
# Or for production:
npm start
```

Backend runs on `http://localhost:5000` by default.

### 3. Configure & Start Frontend

```bash
cd ../frontend
npm install
npm run dev
```

Open `http://localhost:5173` in your browser and sign in with the `ADMIN_USERNAME` / `ADMIN_PASSWORD` from `backend/.env`.

For production build:

```bash
npm run build
```

---

## Cisco Catalyst 1300 (`C1300-24P-4G`) SNMP Configuration Guide

Connect to your Cisco Catalyst 1300 CLI (SSH or console) and configure read-only **SNMPv3 (`authPriv` SHA + AES)**:

```cisco
configure terminal
! Enable SNMP server
snmp-server server

! Create read-only SNMPv3 view and group
snmp-server view READ_ALL iso included
snmp-server group NETMON_GRP v3 priv read READ_ALL

! Create SNMPv3 user with SHA auth and AES-128 privacy
snmp-server user netmon_ro NETMON_GRP auth sha <YOUR_AUTH_PASSWORD> priv aes-128 <YOUR_PRIV_PASSWORD>

! Optional: configure LLDP and traps
lldp run
snmp-server host <MONITOR_SERVER_IP> traps version 3 priv netmon_ro

end
write memory
```

### Verify Real SNMP Connectivity from CLI (Phase 1 Validation)

Before adding the switch in the UI, you can test direct UDP 161 SNMP communication from the backend folder and compare directly against Catalyst 1300 CLI (`show interfaces status`, `show vlan`, `show power inline`, `show lldp neighbors`):

```bash
cd cisco-network-monitor/backend
npm run test:snmp -- \
  --ip <SWITCH_IP> \
  --version v3 \
  --user netmon_ro \
  --auth sha \
  --auth-pass <YOUR_AUTH_PASSWORD> \
  --priv aes \
  --priv-pass <YOUR_PRIV_PASSWORD>
```

---

## REST API & WebSocket Documentation

All `/api/*` endpoints (except `/api/health` and `/api/auth/login`) require `Authorization: Bearer <JWT>`.

### Authentication
- `POST /api/auth/login` — Authenticate and receive JWT
- `GET /api/auth/me` — Current authenticated user profile
- `GET /api/auth/users` — List users (`admin` only)
- `POST /api/auth/users` — Create user (`admin` only)

### Switches & SNMP
- `POST /api/switches/test-connection` — Test real SNMP connectivity before saving
- `GET /api/switches` — List monitored switches
- `POST /api/switches` — Add switch (verifies SNMP unless `saveOfflineConfig: true`)
- `GET /api/switches/:id` — Full switch telemetry (interfaces, VLANs, neighbors, devices, active alerts)
- `PUT /api/switches/:id` — Update switch settings or polling intervals
- `DELETE /api/switches/:id` — Remove switch & stop polling worker
- `POST /api/switches/:id/poll` — Trigger immediate SNMP poll
- `GET /api/switches/:id/ports` — Interface list for switch
- `GET /api/switches/:id/traffic?hours=24` — Historical traffic records
- `GET /api/snmp-configs` / `POST` / `PUT/:id` / `DELETE/:id` — Manage encrypted SNMP credential profiles

### Network-Wide Views
- `GET /api/network/summary` — Dashboard summary counts & switch fleet
- `GET /api/network/ports` — Cross-switch physical ports
- `GET /api/network/vlans` — Q-BRIDGE-MIB VLANs
- `GET /api/network/poe` — Power-over-Ethernet budget & per-port delivery
- `GET /api/network/devices` — LLDP neighbors & MAC/ARP endpoints
- `GET /api/network/traffic?hours=24` — Bandwidth timeline & top talkers
- `GET /api/network/topology` — 2D/3D topology nodes & links
- `GET /api/network/alerts` / `POST /api/network/alerts/:id/acknowledge` / `POST /api/network/alerts/:id/resolve`
- `GET /api/network/audit-logs` — Security audit log (`admin` only)

### Socket.IO Events (Authenticated with JWT in `auth.token`)
- `switch:update` — Switch reachability, health, PoE, and summary updates
- `switch:ports` — Live 5-second interface status, LED state, and traffic deltas
- `switch:topology` — LLDP/VLAN topology updates
- `alert:new` — Newly triggered network alert

---

## Troubleshooting Guide

- **SNMP request timed out**: Verify UDP port `161` is reachable from the server (`nc -uzv <SWITCH_IP> 161` or `ping <SWITCH_IP>`), check switch ACLs/management VLAN, and verify `snmp-server server` is enabled on Catalyst 1300.
- **SNMPv3 authentication/privacy failure**: Confirm `sha` vs `sha256` and `aes` (`aes-128`) match the Catalyst 1300 `snmp-server user` configuration, and passwords are at least 8 characters.
- **VLANs, PoE, or LLDP show "Unsupported"**: Verify `snmp-server view READ_ALL iso included` covers `1.3.6.1.2.1.17`, `1.3.6.1.2.1.105`, and `1.0.8802.1.1.2`, and ensure `lldp run` is enabled on the switch.
- **SNMP Traps (UDP 162)**: Binding to UDP port `162` on Linux requires root or `CAP_NET_BIND_SERVICE` (`sudo setcap 'cap_net_bind_service=+ep' $(which node)`), or set `SNMP_TRAP_ENABLED=false` (default) when using active SNMP polling only.
