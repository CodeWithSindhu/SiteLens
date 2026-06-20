import { Technology } from '../../../types/detection';

export const apache: Technology = {
  id: 'apache',
  name: 'Apache HTTP Server',
  categories: ['Web Servers'],
  description: 'The Apache HTTP Server is a decentralized, secure, and commercial-grade open-source web server.',
  website: 'https://httpd.apache.org',
  fingerprints: {
    headers: [
      { key: 'server', pattern: /Apache\/?([0-9.]+)?/i, confidence: 1.0, versionExtract: '$1' }
    ]
  }
};
