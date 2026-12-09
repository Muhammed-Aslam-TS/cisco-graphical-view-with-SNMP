import snmp from 'net-snmp';
import { env } from '../config/env.js';
import { logger } from '../utils/logger.js';
import { Switch } from '../models/Switch.js';
import { createAlert } from '../services/alertService.js';

let receiverInstance = null;

export function startTrapReceiver(io) {
  if (!env.snmpTrapEnabled) {
    logger.info('SNMP trap receiver disabled (SNMP_TRAP_ENABLED=false)');
    return null;
  }

  try {
    receiverInstance = snmp.createReceiver(
      {
        port: env.snmpTrapPort,
        disableAuthorization: false,
        transport: 'udp4',
      },
      async (error, notification) => {
        if (error) {
          logger.warn('SNMP trap error', { error: error.message });
          return;
        }
        const sourceIp = notification?.rinfo?.address;
        const varbinds = notification?.pdu?.varbinds || [];
        logger.info('Received SNMP trap', {
          sourceIp,
          varbindCount: varbinds.length,
        });

        const sw = sourceIp ? await Switch.findOne({ managementIp: sourceIp }).lean() : null;
        if (sw) {
          await createAlert(io, {
            switchId: sw._id,
            switchName: sw.name,
            type: 'PORT_DOWN',
            severity: 'info',
            title: `SNMP Trap received from ${sw.name}`,
            message: `Received ${varbinds.length} trap varbind(s) from ${sourceIp}`,
            metadata: {
              sourceIp,
              oids: varbinds.map((v) => v.oid),
            },
          });
        }
      }
    );

    logger.info(`SNMP trap receiver listening on UDP ${env.snmpTrapPort}`);
    return receiverInstance;
  } catch (err) {
    logger.warn('Failed to start SNMP trap receiver (port 162 may require CAP_NET_BIND_SERVICE)', {
      port: env.snmpTrapPort,
      error: err.message,
    });
    return null;
  }
}

export function stopTrapReceiver() {
  if (receiverInstance) {
    try {
      receiverInstance.close();
    } catch {
      // ignore
    }
    receiverInstance = null;
  }
}
