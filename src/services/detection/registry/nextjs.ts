import { Technology } from '../../../types/detection';

export const nextjs: Technology = {
  id: 'nextjs',
  name: 'Next.js',
  categories: ['Frontend Frameworks'],
  description: 'The React framework for the web, created by Vercel.',
  website: 'https://nextjs.org',
  implies: ['react'], // If Next.js is found, React is also implied to be present!
  fingerprints: {
    scripts: [
      { pattern: /_next\/static/i, confidence: 0.95 }
    ],
    dom: [
      { selector: '#__NEXT_DATA__', exists: true, confidence: 1.0 },
      { selector: '[data-next-js-script]', exists: true, confidence: 0.95 },
      { selector: 'link[href*="/_next/static/"]', exists: true, confidence: 0.9 }
    ],
    window: [
      {
        path: 'next.version',
        exists: true,
        confidence: 1.0,
        value: { pattern: /^[0-9.]+/, versionExtract: '$0' }
      }
    ],
    headers: [
      { key: 'x-nextjs-cache', pattern: /.*/, confidence: 0.8 },
      { key: 'x-powered-by', pattern: /next\.js/i, confidence: 0.95 }
    ]
  }
};
