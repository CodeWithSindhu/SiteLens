import { Technology } from '../../../types/detection';

export const cloudflare: Technology = {
  id: 'cloudflare',
  name: 'Cloudflare',
  categories: ['CDNs', 'Security Services'],
  description: 'Cloudflare is a global web infrastructure and security company providing CDN and DDoS mitigation.',
  website: 'https://www.cloudflare.com',
  fingerprints: {
    headers: [
      { key: 'server', pattern: /^cloudflare$/i, confidence: 0.8 },
      { key: 'cf-ray', pattern: /.*/, confidence: 1.0 },
      { key: 'cf-cache-status', pattern: /.*/, confidence: 0.9 }
    ],
    cdn: [
      { pattern: /cdnjs\.cloudflare\.com/i, confidence: 0.5 },
      { pattern: /cloudflare\.com/i, confidence: 0.6 }
    ]
  }
};
