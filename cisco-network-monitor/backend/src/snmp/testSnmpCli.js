#!/usr/bin/env node
import { SnmpClient } from './snmpClient.js';
import { pollSystemInfo } from './systemMonitor.js';
import { pollInterfaces } from './interfaceMonitor.js';
import { pollVlans } from './vlanMonitor.js';
import { pollPoe } from './poeMonitor.js';
import { pollLldpNeighbors } from './lldpMonitor.js';

function parseArgs(argv) {
  const args = {};
  for (let i = 2; i < argv.length; i += 1) {
    const key = argv[i];
    if (key.startsWith('--')) {
      const name = key.slice(2);
      const val = argv[i + 1] && !argv[i + 1].startsWith('--') ? argv[++i] : 'true';
      args[name] = val;
    }
  }
  return args;
}

async function main() {
  const args = parseArgs(process.argv);
  if (!args.ip) {
    console.log(`Usage:
  npm run test:snmp -- --ip <SWITCH_IP> --version v3 --user <USER> --auth sha --auth-pass <PASS> --priv aes --priv-pass <PASS>
  npm run test:snmp -- --ip <SWITCH_IP> --version v2c --community <COMMUNITY>
`);
    process.exit(1);
  }

  const version = args.version || 'v3';
  const config =
    version === 'v2c'
      ? {
          version: 'v2c',
          port: Number(args.port || 161),
          timeoutMs: Number(args.timeout || 4000),
          retries: 1,
          v2c: { community: args.community || 'public' },
        }
      : {
          version: 'v3',
          port: Number(args.port || 161),
          timeoutMs: Number(args.timeout || 4000),
          retries: 1,
          v3: {
            username: args.user,
            securityLevel: args.level || 'authPriv',
            authProtocol: args.auth || 'sha',
            authPassword: args['auth-pass'],
            privProtocol: args.priv || 'aes',
            privPassword: args['priv-pass'],
          },
        };

  const client = new SnmpClient(args.ip, config, { encrypted: false });
  console.log(`Testing SNMP${version} connection to ${args.ip}:${config.port}...`);

  const sysInfo = await pollSystemInfo(client);
  console.log('\n=== SYSTEM INFO ===');
  console.log(JSON.stringify(sysInfo, null, 2));

  const caps = await client.discoverCapabilities();
  console.log('\n=== CAPABILITIES ===');
  console.log(JSON.stringify(caps, null, 2));

  const { interfaces } = await pollInterfaces(client);
  console.log(`\n=== PHYSICAL INTERFACES (${interfaces.filter((i) => i.isPhysical).length}) ===`);
  for (const iface of interfaces.filter((i) => i.isPhysical)) {
    console.log(
      `Port ${String(iface.portNumber ?? '-').padStart(2)} | ${iface.name.padEnd(20)} | ${iface.portType.padEnd(8)} | admin=${iface.adminStatus.padEnd(4)} | oper=${iface.operStatus.padEnd(4)} | speed=${Math.round(iface.speedBps / 1e6)}Mbps | LED=${iface.ledState}`
    );
  }

  const vlanRes = await pollVlans(client, interfaces);
  console.log(`\n=== VLANS (supported=${vlanRes.supported}, count=${vlanRes.vlans.length}) ===`);
  for (const v of vlanRes.vlans) {
    console.log(`VLAN ${v.vlanId} (${v.name}) | untagged=[${v.untaggedPorts.join(',')}] | tagged=[${v.taggedPorts.join(',')}]`);
  }

  const poeRes = await pollPoe(client, interfaces);
  console.log('\n=== POE ===');
  console.log(JSON.stringify(poeRes.summary, null, 2));

  const lldpRes = await pollLldpNeighbors(client, interfaces);
  console.log(`\n=== LLDP NEIGHBORS (supported=${lldpRes.supported}, count=${lldpRes.neighbors.length}) ===`);
  console.log(JSON.stringify(lldpRes.neighbors, null, 2));
}

main().catch((err) => {
  console.error('SNMP test failed:', err.message);
  process.exit(1);
});
