# Virtual TP-Link Omada Access Point Simulator (`tplink-ap-simulator`)

Standalone virtual TP-Link EAP660 HD Access Point simulator providing:
- **Web Management Portal & Auth (`HTTP :5200`)** with TP-Link Omada-style login (`admin / admin`), Bearer session & HTTP Basic Authentication, SSIDs, Dual 2.4GHz / 5GHz Radios, dynamic wireless clients, PoE+ wattage calculation, and event logs.
- **SNMPv2c / SNMPv3 Agent (`UDP :12161`)** serving `SNMPv2-MIB` system scalars and `IF-MIB` interfaces (`eth0`, `wlan0`, `wlan1`).
- Direct integration with **Cisco Network Monitor's Right-Click Device Portal**.

> Clearly identified as a virtual simulated Access Point (`isSimulated: true`).

## Quick Start

```bash
cd tplink-ap-simulator
npm run install:all
npm run build:frontend
npm start
```

- Web Portal URL: `http://localhost:5200` (or `http://<your-lan-ip>:5200`)
- Default Portal Login: `admin` / `admin` (configurable via `.env`)
- Dev UI hot-reload: `npm run dev:backend` and `npm run dev:frontend` (`http://localhost:5175`)

## Connecting from Cisco Network Monitor

1. In Cisco Network Monitor, open **Connected Devices** or **Network Topology**.
2. Right-click **`AP-FLOOR1-01`** -> **Access Device Portal (Auth)...**
3. Enter:
   - **Device IP**: Your host LAN IP (e.g. `192.168.1.31`)
   - **Protocol**: `HTTP`
   - **Port**: `5200`
   - **Path**: `/` (or `/basic-portal` to test HTTP Basic `401 -> 200` auth challenge)
   - **Username / Password**: `admin` / `admin`
4. Click **Verify & Authenticate** -> click **Inline View** or **Open Portal Tab**.

## Automated Tests

```bash
cd tplink-ap-simulator
npm test
```
