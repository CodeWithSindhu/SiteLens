import { Technology } from '../../../types/detection';

export const shopify: Technology = {
  id: 'shopify',
  name: 'Shopify',
  categories: ['Ecommerce Platforms'],
  description: 'A complete commerce platform that lets you start, grow, and manage a business.',
  website: 'https://www.shopify.com',
  fingerprints: {
    dom: [
      { selector: 'link[href*="cdn.shopify.com"]', exists: true, confidence: 0.9 },
      { selector: 'form[action*="/cart/add"]', exists: true, confidence: 0.8 },
      { selector: '#shopify-features', exists: true, confidence: 0.95 }
    ],
    scripts: [
      { pattern: /shopify/i, confidence: 0.7 }
    ],
    cdn: [
      { pattern: /cdn\.shopify\.com/i, confidence: 0.95 }
    ],
    cookies: [
      { key: '_shopify_y', confidence: 0.98 },
      { key: '_shopify_s', confidence: 0.98 },
      { key: 'shopify_pay_redirect', confidence: 0.95 }
    ],
    window: [
      { path: 'Shopify', exists: true, confidence: 1.0 }
    ],
    headers: [
      { key: 'x-shopify-stage', pattern: /.*/, confidence: 1.0 },
      { key: 'server', pattern: /cloudflare/i, confidence: 0.1 } // generic
    ]
  }
};
