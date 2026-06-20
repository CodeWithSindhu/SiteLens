import { Technology } from '../../../types/detection';

export const php: Technology = {
  id: 'php',
  name: 'PHP',
  categories: ['Programming Languages'],
  description: 'A popular general-purpose scripting language that is especially suited to web development.',
  website: 'https://www.php.net',
  fingerprints: {
    headers: [
      { key: 'x-powered-by', pattern: /php\/?([0-9.]+)?/i, confidence: 1.0, versionExtract: '$1' },
      { key: 'server', pattern: /php\/?([0-9.]+)?/i, confidence: 0.9, versionExtract: '$1' }
    ],
    cookies: [
      { key: 'PHPSESSID', confidence: 0.95 }
    ]
  }
};
