import { Technology } from '../../../types/detection';

export const react: Technology = {
  id: 'react',
  name: 'React',
  categories: ['Frontend Frameworks'],
  description: 'A declarative, efficient, and flexible JavaScript library for building user interfaces.',
  website: 'https://react.dev',
  fingerprints: {
    scripts: [
      { pattern: /_react/i, confidence: 0.6 },
      { pattern: /react-dom/i, confidence: 0.8 },
      { pattern: /react\.(development|production)?\.min\.js/i, confidence: 0.9 }
    ],
    dom: [
      { selector: '[data-reactroot]', exists: true, confidence: 0.95 },
      { selector: '[data-react-helmet]', exists: true, confidence: 0.9 }
    ],
    window: [
      {
        path: 'React.version',
        exists: true,
        confidence: 1.0,
        value: { pattern: /^[0-9.]+/, versionExtract: '$0' }
      }
    ]
  }
};
