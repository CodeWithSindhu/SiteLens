import { Technology } from '../../../types/detection';

export const wordpress: Technology = {
  id: 'wordpress',
  name: 'WordPress',
  categories: ['CMS'],
  description: 'World\'s most popular self-hosted blogging and website content management tool.',
  website: 'https://wordpress.org',
  fingerprints: {
    meta: [
      { key: 'generator', pattern: /WordPress\s*([0-9.]+)?/i, confidence: 1.0, versionExtract: '$1' }
    ],
    dom: [
      { selector: 'link[href*="/wp-content/"]', exists: true, confidence: 0.8 },
      { selector: 'link[href*="/wp-includes/"]', exists: true, confidence: 0.8 },
      { selector: 'script[src*="/wp-includes/"]', exists: true, confidence: 0.85 },
      { selector: 'link[rel="https://api.w.org/"]', exists: true, confidence: 0.95 },
      { selector: 'body.wp-embed-responsive', exists: true, confidence: 0.9 }
    ],
    html: [
      { pattern: /wp-content\/themes/i, confidence: 0.75 },
      { pattern: /wp-content\/plugins/i, confidence: 0.75 }
    ],
    window: [
      { path: 'wpApiSettings', exists: true, confidence: 0.95 },
      { path: 'wp', exists: true, confidence: 0.8 }
    ],
    headers: [
      { key: 'x-pingback', pattern: /\/xmlrpc\.php/i, confidence: 0.95 },
      { key: 'link', pattern: /<https?:\/\/[^>]+wp-json\/[^>]+>;\s*rel="https:\/\/api\.w\.org\/"/i, confidence: 0.95 }
    ]
  }
};
