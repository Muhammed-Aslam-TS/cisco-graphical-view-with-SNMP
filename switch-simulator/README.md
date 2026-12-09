# Virtual Cisco Catalyst 1300 (`C1300-24P-4G`) SNMP Switch Simulator

A standalone virtual Cisco Catalyst 1300 (`C1300-24P-4G`) SNMPv3/SNMPv2c agent and React control panel designed for end-to-end testing of the **Cisco Network Monitoring** application without physical switch hardware.

> **Disclaimer**: This simulator explicitly identifies itself in `sysDescr` and `ENTITY-MIB` as a **Virtual Cisco Catalyst 1300 Simulator** and is **not** physical Cisco hardware.

---

## Architecture

```text
switch-simulator/
├── package.json              # Workspace runner scripts
├── .env.example              # Credentials, UDP port (1161), PoE budget, API key
├── README.md
├── backend/
│   ├── src/
│   │   ├── config/env.js
│   │   ├── engine/
│   │   │   ├── switchState.js      # 28 ports, 7 VLANs, PoE, MAC/ARP, LLDP
│   │   │   ├── trafficEngine.js    # Dynamic counter generator (idle/low/normal/heavy/custom)
│   │   │   └── scenarios.js        # 8 prebuilt test & failure scenarios
│   │   ├── snmp/
│   │   │   ├── mibRegistry.js      # Standard & SMB MIB tables + 64-bit/32-bit counters
│   │   │   └── snmpAgent.js        # net-snmp UDP agent (SNMPv3 authPriv + SNMPv2c)
│   │   ├── controllers/
│   │   ├── middleware/auth.js      # x-simulator-key / Bearer protection
│   │   ├── routes/
│   │   └── server.js
│   └── tests/simulator.test.js
└── frontend/                 # Dark navy & cyan simulator control panel (port 5174)
```

---

## Supported MIBs & Documented Unsupported Proprietary OIDs

### Implemented Standard & SMB MIBs
- **SNMPv2-MIB**: `sysDescr`, `sysObjectID`, `sysUpTime`, `sysContact`, `sysName`, `sysLocation`
- **IF-MIB**: `ifIndex`, `ifDescr`, `ifType`, `ifMtu`, `ifSpeed`, `ifPhysAddress`, `ifAdminStatus`, `ifOperStatus`, `ifLastChange`, `ifInOctets`, `ifInUcastPkts`, `ifInDiscards`, `ifInErrors`, `ifOutOctets`, `ifOutUcastPkts`, `ifOutDiscards`, `ifOutErrors`
- **IF-X-MIB**: `ifName`, `ifHCInOctets` (64-bit `Counter64`), `ifHCOutOctets` (64-bit `Counter64`), `ifHighSpeed`, `ifAlias`
- **EtherLike-MIB**: `dot3StatsDuplexStatus`
- **BRIDGE-MIB & Q-BRIDGE-MIB**: `dot1dBasePortIfIndex`, `dot1dTpFdb*`, `dot1qTpFdbPort`, `dot1qVlanStaticName`, `dot1qVlanStaticEgressPorts`, `dot1qVlanStaticUntaggedPorts`, `dot1qVlanStaticRowStatus`, `dot1qVlanCurrent*`, `dot1qPvid`
- **LLDP-MIB**: `lldpLocPortId`, `lldpLocPortDesc`, `lldpRem*`, `lldpRemManAddrIfSubtype`
- **ENTITY-MIB**: `entPhysicalDescr`, `entPhysicalClass`, `entPhysicalName`, `entPhysicalFirmwareRev`, `entPhysicalSoftwareRev`, `entPhysicalSerialNum`, `entPhysicalModelName`
- **POWER-ETHERNET-MIB**: `pethPsePortAdminEnable`, `pethPsePortDetectionStatus`, `pethPsePortPowerClassifications`, `pethMainPsePower`, `pethMainPseOperStatus`, `pethMainPseConsumptionPower`
- **IP-MIB**: `ipNetToMediaPhysAddress`, `ipNetToMediaNetAddress`
- **Catalyst 1300 / SMB Subset**: `rlCpuUtilDuringLastMinute` (`1.3.6.1.4.1.9.6.1.101.1.8.0`), `rlPhdUnitEnvParamTempSensorValue`, `rlPethPsePortPowerLimit`, `rlPethPsePortOutputPower`

### Documented Unsupported Proprietary OIDs
Full Cisco proprietary enterprise MIBs (such as `CISCO-CDP-MIB`, `CISCO-VTP-MIB`, `CISCO-CONFIG-MAN-MIB`, `CISCO-STACKWISE-MIB`, `CISCO-FLASH-MIB`, and `CISCO-PROCESS-MIB` memory pools) are **not** simulated. Requests to unsupported OIDs cleanly return `NoSuchObject` / `EndOfMibView`.

---

## Installation & Running

```bash
cd switch-simulator
npm run install:all
cp .env.example .env
cp .env.example backend/.env
```

Edit `switch-simulator/.env` (and `backend/.env`) to customize `SIMULATOR_API_KEY`, `SNMP_PORT` (default `1161`), and SNMPv3 credentials.

Start simulator backend (API `5100` + SNMP UDP `1161`):
```bash
npm run dev:backend
```

Start simulator React control panel (`http://localhost:5174`):
```bash
npm run dev:frontend
```

*(To listen on UDP port `161` on Ubuntu, set `SNMP_PORT=161` and grant Node bind capability: `sudo setcap 'cap_net_bind_service=+ep' $(which node)`.)*

---

## SNMP Testing Commands

### Test with `cisco-network-monitor` Backend CLI
```bash
cd ../cisco-network-monitor/backend

# SNMPv3 authPriv (SHA + AES)
npm run test:snmp -- \
  --ip 127.0.0.1 \
  --port 1161 \
  --version v3 \
  --user simulator \
  --auth sha \
  --auth-pass SimAuthPass123! \
  --priv aes \
  --priv-pass SimPrivPass123!

# SNMPv2c
npm run test:snmp -- --ip 127.0.0.1 --port 1161 --version v2c --community sim_readonly
```

### Test with `snmpwalk` (if `snmp` package is installed via `sudo apt install snmp`)
```bash
# SNMPv3 walk
snmpwalk -v3 -l authPriv -u simulator -a SHA -A SimAuthPass123! -x AES -X SimPrivPass123! 127.0.0.1:1161 1.3.6.1.2.1.31.1.1.1.1

# SNMPv2c walk
snmpwalk -v2c -c sim_readonly 127.0.0.1:1161 1.3.6.1.2.1.1
```

---

## Control REST API Documentation

All `/api/simulator/*` endpoints require header `x-simulator-key: <SIMULATOR_API_KEY>`.

| Method | Endpoint | Description |
| --- | --- | --- |
| `GET` | `/api/simulator/status` | Virtual switch status, agent state, port summary, PoE & traffic |
| `GET` | `/api/simulator/interfaces` | All 28 simulated interfaces and counters |
| `GET` | `/api/simulator/traffic` | Per-port live traffic rates & byte/error counters |
| `GET` | `/api/simulator/vlans` | Simulated VLAN table (1, 2, 3, 4, 5, 10, 24) |
| `GET` | `/api/simulator/poe` | PoE budget and 24-port power states |
| `POST` | `/api/simulator/start` | Start SNMP UDP agent & traffic engine |
| `POST` | `/api/simulator/stop` | Stop SNMP UDP agent (simulate unreachable switch) |
| `POST` | `/api/simulator/restart` | Reset uptime and restart SNMP UDP agent |
| `POST` | `/api/simulator/interfaces/:id/up` | Enable and connect port `1..28` |
| `POST` | `/api/simulator/interfaces/:id/down` | Disconnect (`{"mode":"disconnect"}`) or disable (`{"mode":"disable"}`) port |
| `POST` | `/api/simulator/interfaces/:id/traffic` | Set traffic profile (`idle`, `low`, `normal`, `heavy`, `custom`) |
| `POST` | `/api/simulator/interfaces/:id/reset` | Reset counters for port `1..28` |
| `PUT` | `/api/simulator/interfaces/:id` | Update speed, duplex, VLAN, PoE, errors, traffic |
| `POST` | `/api/simulator/scenarios/:id` | Trigger Scenario `1..8` |
