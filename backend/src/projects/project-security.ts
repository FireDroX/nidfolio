import { ROBOTS_POLICY } from '../common/variables.global.js';

export const PROJECT_SANDBOX =
  'allow-scripts allow-forms allow-modals allow-pointer-lock';

const DENIED_FEATURES = [
  'camera',
  'microphone',
  'geolocation',
  'clipboard-read',
  'clipboard-write',
  'display-capture',
  'usb',
  'serial',
  'hid',
  'bluetooth',
  'midi',
  'payment',
];

const PERMISSIONS_POLICY = DENIED_FEATURES.map(
  (feature) => `${feature}=()`,
).join(', ');

interface ProjectPolicy {
  origin: string;
  ancestors: string;
  preview: boolean;
  fetchMetadata: boolean;
}

export function writeProjectHeaders({
  origin,
  ancestors,
  preview,
  fetchMetadata,
}: ProjectPolicy): Record<string, string> {
  return {
    'Content-Security-Policy': [
      `default-src ${origin} data: blob: 'unsafe-inline' 'unsafe-eval'`,
      "object-src 'none'",
      `base-uri ${origin}`,
      `form-action ${origin}`,
      `frame-ancestors ${ancestors}`,
      `sandbox ${PROJECT_SANDBOX}`,
    ].join('; '),
    'Permissions-Policy': PERMISSIONS_POLICY,
    ...(fetchMetadata && { 'Connection-Allowlist': '(response-origin)' }),
    'Access-Control-Allow-Origin': '*',
    'X-DNS-Prefetch-Control': 'off',
    'Origin-Agent-Cluster': '?1',
    'Referrer-Policy': 'no-referrer',
    'X-Content-Type-Options': 'nosniff',
    ...(preview && { 'X-Robots-Tag': ROBOTS_POLICY }),
  };
}
