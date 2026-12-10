import http from 'node:http';
import https from 'node:https';
import net from 'node:net';

function isAllowedTargetIp(ip) {
  if (!ip || net.isIPv4(ip) === false) return false;
  const octets = ip.split('.').map((n) => Number.parseInt(n, 10));
  if (octets.length !== 4 || octets.some((n) => Number.isNaN(n) || n < 0 || n > 255)) return false;

  const [a, b] = octets;
  // Block unspecified, loopback, link-local/metadata (169.254.0.0/16), multicast & reserved
  if (a === 0 || a === 127 || a >= 224) return false;
  if (a === 169 && b === 254) return false;
  return true;
}

function extractTitle(html) {
  if (!html) return null;
  const match = html.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
  if (!match) return null;
  return match[1].replace(/\s+/g, ' ').trim().slice(0, 120) || null;
}

function isEmbeddable(headers = {}) {
  const xfo = String(headers['x-frame-options'] || '').toLowerCase();
  if (xfo.includes('deny') || xfo.includes('sameorigin')) return false;

  const csp = String(headers['content-security-policy'] || '').toLowerCase();
  if (csp.includes('frame-ancestors')) {
    if (csp.includes("frame-ancestors 'none'") || csp.includes("frame-ancestors 'self'")) {
      return false;
    }
  }
  return true;
}

/**
 * Probes a discovered LAN network device web portal using Node http/https.
 * Never fabricates reachability or authentication success.
 */
export function probeDevicePortal({
  ipAddress,
  protocol = 'https',
  port,
  path = '/',
  username = '',
  password = '',
  timeoutMs = 4000,
}) {
  return new Promise((resolve) => {
    if (!isAllowedTargetIp(ipAddress)) {
      resolve({
        reachable: false,
        error: 'Target IP must be a valid unicast IPv4 network device address (loopback and link-local blocked)',
      });
      return;
    }

    const cleanProto = protocol === 'http' ? 'http' : 'https';
    const targetPort = port || (cleanProto === 'https' ? 443 : 80);
    const cleanPath = path.startsWith('/') ? path : `/${path}`;
    const defaultPort = cleanProto === 'https' ? 443 : 80;
    const portPart = targetPort === defaultPort ? '' : `:${targetPort}`;
    const url = `${cleanProto}://${ipAddress}${portPart}${cleanPath}`;

    const headers = {
      Accept: 'text/html,application/xhtml+xml,application/json;q=0.9,*/*;q=0.8',
      'User-Agent': 'CiscoNetMon-PortalCheck/1.0',
    };
    if (username) {
      const token = Buffer.from(`${username}:${password || ''}`).toString('base64');
      headers.Authorization = `Basic ${token}`;
    }

    const transport = cleanProto === 'https' ? https : http;
    let settled = false;
    const finish = (payload) => {
      if (settled) return;
      settled = true;
      resolve({ url, protocol: cleanProto, port: targetPort, ...payload });
    };

    const req = transport.request(
      {
        host: ipAddress,
        port: targetPort,
        path: cleanPath,
        method: 'GET',
        headers,
        timeout: timeoutMs,
        ...(cleanProto === 'https' ? { rejectUnauthorized: false } : {}),
      },
      (res) => {
        const chunks = [];
        let receivedBytes = 0;
        const selfSignedCert =
          cleanProto === 'https' ? res.socket?.authorized === false : false;

        res.on('data', (chunk) => {
          if (receivedBytes < 16384) {
            chunks.push(chunk);
            receivedBytes += chunk.length;
          }
        });

        res.on('end', () => {
          const body = Buffer.concat(chunks).toString('utf8');
          const statusCode = res.statusCode || 0;
          const wwwAuth = res.headers['www-authenticate']
            ? String(res.headers['www-authenticate'])
            : null;
          const authRequired = statusCode === 401 || statusCode === 403;
          const authenticated = Boolean(username) && statusCode >= 200 && statusCode < 400;

          finish({
            reachable: true,
            statusCode,
            statusMessage: res.statusMessage || '',
            serverHeader: res.headers.server ? String(res.headers.server) : null,
            pageTitle: extractTitle(body),
            authRequired,
            authScheme: wwwAuth,
            authenticated,
            canEmbedInIframe: isEmbeddable(res.headers),
            redirectLocation: res.headers.location ? String(res.headers.location) : null,
            selfSignedCert,
            error: null,
          });
        });
      }
    );

    req.on('timeout', () => {
      req.destroy(new Error(`Timed out connecting to ${ipAddress}:${targetPort} after ${timeoutMs}ms`));
    });

    req.on('error', (err) => {
      finish({
        reachable: false,
        statusCode: null,
        error: err.code ? `${err.code}: ${err.message}` : err.message,
      });
    });

    req.end();
  });
}
