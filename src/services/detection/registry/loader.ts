import { Technology } from '../../../types/detection';
import { react } from './react';
import { nextjs } from './nextjs';
import { wordpress } from './wordpress';
import { elementor } from './elementor';
import { shopify } from './shopify';
import { googleAnalytics } from './google-analytics';
import { cloudflare } from './cloudflare';
import { jquery } from './jquery';
import { php } from './php';
import { apache } from './apache';

import wappalyzerRules from './wappalyzer-rules.json';

const customTechs: Technology[] = [
  react,
  nextjs,
  wordpress,
  elementor,
  shopify,
  googleAnalytics,
  cloudflare,
  jquery,
  php,
  apache
];

// Enrich custom technologies with relationship rules (implies, excludes) from Wappalyzer registry
for (const custom of customTechs) {
  const wappTech = wappalyzerRules.find(t => t.id.toLowerCase() === custom.id.toLowerCase());
  if (wappTech) {
    if (wappTech.implies && !custom.implies) {
      custom.implies = wappTech.implies;
    }
    if (wappTech.excludes && !custom.excludes) {
      custom.excludes = wappTech.excludes;
    }
    if (wappTech.categories && (!custom.categories || custom.categories.length === 0)) {
      custom.categories = wappTech.categories;
    }
  }
}

// Central Registry listing all modularly configured technologies.
const deduplicated = [...customTechs];
const customIds = new Set(customTechs.map(t => t.id.toLowerCase()));

for (const tech of wappalyzerRules) {
  if (!customIds.has(tech.id.toLowerCase())) {
    deduplicated.push(tech as unknown as Technology);
  }
}

export const ALL_TECHNOLOGIES: Technology[] = deduplicated;

// Helper to extract a dynamic list of nested window global variable paths to scan.
export function getRegistryWindowGlobals(): string[] {
  const globals = new Set<string>();
  for (const tech of ALL_TECHNOLOGIES) {
    if (tech.fingerprints.window) {
      for (const w of tech.fingerprints.window) {
        const rootKey = w.path.split('.')[0];
        globals.add(rootKey);
      }
    }
    if (tech.fingerprints.js) {
      for (const j of tech.fingerprints.js) {
        const rootKey = j.name.split('.')[0];
        globals.add(rootKey);
      }
    }
  }
  return Array.from(globals);
}
