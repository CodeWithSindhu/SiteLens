import { Technology } from '../../../types/detection';

export const jquery: Technology = {
  id: 'jquery',
  name: 'jQuery',
  categories: ['JavaScript libraries'],
  description: 'A fast, small, and feature-rich JavaScript library for DOM traversal and manipulation.',
  website: 'https://jquery.com',
  fingerprints: {
    scripts: [
      { pattern: /jquery[.-]([0-9.]+)/i, confidence: 0.8, versionExtract: '$1' },
      { pattern: /jquery\.(min\.)?js/i, confidence: 0.7 }
    ],
    window: [
      {
        path: 'jQuery.fn.jquery',
        exists: true,
        confidence: 1.0,
        value: { pattern: /^[0-9.]+/, versionExtract: '$0' }
      }
    ]
  }
};
