import { Technology } from '../../../types/detection';

export const elementor: Technology = {
  id: 'elementor',
  name: 'Elementor',
  categories: ['WordPress Plugins', 'CMS'],
  description: 'The leading website builder platform for professionals on WordPress.',
  website: 'https://elementor.com',
  implies: ['wordpress'], // Elementor is a WordPress plugin, so it implies WordPress!
  fingerprints: {
    dom: [
      { selector: '[data-elementor-type]', exists: true, confidence: 0.95 },
      { selector: '.elementor-default', exists: true, confidence: 0.8 },
      { selector: 'body.elementor-page', exists: true, confidence: 0.9 }
    ],
    scripts: [
      { pattern: /elementor\/assets\/js\/frontend/i, confidence: 0.7 },
      { pattern: /elementor-pro\/assets\/js\/frontend/i, confidence: 0.85 }
    ],
    css: [
      { pattern: /elementor\/assets\/css\/frontend/i, confidence: 0.7 }
    ],
    window: [
      {
        path: 'elementorFrontend.config.version',
        exists: true,
        confidence: 0.98,
        value: { pattern: /^[0-9.]+/, versionExtract: '$0' }
      }
    ]
  }
};
