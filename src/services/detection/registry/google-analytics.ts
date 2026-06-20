import { Technology } from '../../../types/detection';

export const googleAnalytics: Technology = {
  id: 'google-analytics',
  name: 'Google Analytics',
  categories: ['Analytics'],
  description: 'Google Analytics is a platform that spans web and app tracking to provide behavioral insights.',
  website: 'https://marketingplatform.google.com/about/analytics/',
  fingerprints: {
    scripts: [
      { pattern: /google-analytics\.com\/analytics\.js/i, confidence: 0.95 },
      { pattern: /googletagmanager\.com\/gtag\/js/i, confidence: 0.95 },
      { pattern: /gtag\/js/i, confidence: 0.9 }
    ],
    dom: [
      { selector: 'script[src*="google-analytics.com"]', exists: true, confidence: 0.95 },
      { selector: 'script[src*="googletagmanager.com/gtag/js"]', exists: true, confidence: 0.98 }
    ],
    window: [
      { path: 'GoogleAnalyticsObject', exists: true, confidence: 1.0 },
      { path: 'ga', exists: true, confidence: 0.95 },
      { path: 'gtag', exists: true, confidence: 0.98 }
    ]
  }
};
