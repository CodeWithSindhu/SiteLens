import {
  Technology,
  PageSignals,
  DetectionResult,
  DetectionEngine,
  Pattern,
  BaseMatcher
} from '../../types/detection';
import { ALL_TECHNOLOGIES } from './registry/loader';

export class TechnologyRuleEngine implements DetectionEngine {
  private techRegistry = new Map<string, Technology>();
  private regexCache = new Map<string, RegExp>();

  // Page DOM index cache to avoid layout thrashing during querySelector
  private static documentTags: Set<string> | null = null;
  private static documentClasses: Set<string> | null = null;
  private static documentIds: Set<string> | null = null;

  constructor(customTechnologies?: Technology[]) {
    const techs = customTechnologies || ALL_TECHNOLOGIES;
    for (const tech of techs) {
      this.register(tech);
    }
  }

  public register(tech: Technology): void {
    this.techRegistry.set(tech.id.toLowerCase(), tech);
    this.techRegistry.set(tech.name.toLowerCase(), tech);
  }

  public getRegisteredTechnologies(): Technology[] {
    const uniqueTechs = new Map<string, Technology>();
    for (const [_, tech] of this.techRegistry) {
      uniqueTechs.set(tech.id, tech);
    }
    return Array.from(uniqueTechs.values());
  }

  /**
   * Lazily compiles and caches patterns as RegExp instances.
   */
  private getRegExp(pattern: Pattern): RegExp | null {
    if (pattern instanceof RegExp) return pattern;
    if (typeof pattern !== 'string') return null;

    let cached = this.regexCache.get(pattern);
    if (!cached) {
      try {
        // Compile with case-insensitive search by default
        cached = new RegExp(pattern, 'i');
        this.regexCache.set(pattern, cached);
      } catch {
        return null;
      }
    }
    return cached;
  }

  private testPattern(str: string | undefined, pattern: Pattern): boolean {
    if (str === undefined || str === null) return false;
    const regex = this.getRegExp(pattern);
    return regex ? regex.test(str) : false;
  }

  private getNestedProperty(obj: any, path: string): any {
    if (!obj) return undefined;
    const parts = path.split('.');
    let current = obj;
    for (const part of parts) {
      if (current === null || current === undefined) return undefined;
      current = current[part];
    }
    return current;
  }

  private extractVersion(matchedStr: string, pattern: Pattern, versionExtract?: string): string | undefined {
    if (!versionExtract) return undefined;
    try {
      const regex = this.getRegExp(pattern);
      if (!regex) return undefined;
      
      const match = matchedStr.match(regex);
      if (!match) return undefined;

      if (versionExtract.includes('$')) {
        return versionExtract.replace(/\$(\d+)/g, (_, groupIndex) => {
          return match[parseInt(groupIndex)] || '';
        }).trim();
      }

      const parsedInt = parseInt(versionExtract);
      if (!isNaN(parsedInt)) {
        return match[parsedInt] || undefined;
      }

      if (versionExtract === '$0') {
        return match[0] || undefined;
      }

      return versionExtract;
    } catch {
      return undefined;
    }
  }

  /**
   * Indexes tags, classes, and IDs on the page to prevent querySelector overhead.
   */
  private static initializePageIndices(doc: Document) {
    const tags = new Set<string>();
    const classes = new Set<string>();
    const ids = new Set<string>();

    try {
      const elements = doc.querySelectorAll('*');
      for (let i = 0; i < elements.length; i++) {
        const el = elements[i];
        tags.add(el.tagName.toLowerCase());
        if (el.id) ids.add(el.id.toLowerCase());
        if (el.className && typeof el.className === 'string') {
          const classNames = el.className.split(/\s+/);
          for (const cls of classNames) {
            if (cls) classes.add(cls.toLowerCase());
          }
        }
      }
    } catch {}

    this.documentTags = tags;
    this.documentClasses = classes;
    this.documentIds = ids;
  }

  /**
   * Quick filter to check if a selector can exist on the page.
   */
  private shouldQuerySelector(selector: string): boolean {
    if (!TechnologyRuleEngine.documentTags) return true;

    const clean = selector.toLowerCase().trim();

    // Check for ID presence
    const idMatch = clean.match(/#([a-z0-9_-]+)/);
    if (idMatch && idMatch[1]) {
      if (!TechnologyRuleEngine.documentIds?.has(idMatch[1])) {
        return false;
      }
    }

    // Check for class presence
    const classMatches = clean.matchAll(/\.([a-z0-9_-]+)/g);
    for (const match of classMatches) {
      if (match[1]) {
        if (!TechnologyRuleEngine.documentClasses?.has(match[1])) {
          return false;
        }
      }
    }

    // Check for custom tag presence
    if (/^[a-z0-9_-]+$/.test(clean)) {
      if (!TechnologyRuleEngine.documentTags?.has(clean)) {
        return false;
      }
    }

    return true;
  }

  /**
   * Runs the multi-vector fingerprint scanners against gathered PageSignals.
   */
  public detect(signals: PageSignals, doc?: Document): DetectionResult[] {
    const detectedMap = new Map<string, DetectionResult & { matchedIds: Set<string> }>();

    // 1. Initialize DOM Indices for quick selector skipping
    if (doc) {
      TechnologyRuleEngine.initializePageIndices(doc);
    } else {
      TechnologyRuleEngine.documentTags = null;
      TechnologyRuleEngine.documentClasses = null;
      TechnologyRuleEngine.documentIds = null;
    }

    // 2. Pre-cache joined strings to perform single-pass regex tests
    const scriptsJoined = signals.scripts.join('\n');
    const cssJoined = signals.css.join('\n');
    const assetsJoined = signals.assets.join('\n');
    const allUrlsJoined = [...signals.scripts, ...signals.css, ...signals.assets].join('\n');

    for (const [_, tech] of this.techRegistry) {
      if (detectedMap.has(tech.name.toLowerCase())) continue;

      const matchedConfidences: number[] = [];
      const matchedSignals: string[] = [];
      const versionsDetected = new Set<string>();

      const fingerprints = tech.fingerprints;

      // 1. Script URLs Matching (Single-pass test)
      if (fingerprints.scripts) {
        for (const scriptMatcher of fingerprints.scripts) {
          const isBase = typeof scriptMatcher !== 'string' && 'pattern' in scriptMatcher;
          const pattern = isBase ? (scriptMatcher as BaseMatcher).pattern : (scriptMatcher as Pattern);
          const conf = isBase ? ((scriptMatcher as BaseMatcher).confidence ?? 1.0) : 1.0;
          const vExtract = isBase ? (scriptMatcher as BaseMatcher).versionExtract : undefined;

          const regex = this.getRegExp(pattern);
          if (regex && regex.test(scriptsJoined)) {
            matchedConfidences.push(conf);
            matchedSignals.push(`Script URL: ${pattern.toString()}`);
            
            // Extract version from the matching URL
            for (const src of signals.scripts) {
              if (regex.test(src)) {
                const v = this.extractVersion(src, pattern, vExtract);
                if (v) versionsDetected.add(v);
                break;
              }
            }
          }
        }
      }

      // 2. CSS URLs Matching (Single-pass test)
      if (fingerprints.css) {
        for (const cssMatcher of fingerprints.css) {
          const isBase = typeof cssMatcher !== 'string' && 'pattern' in cssMatcher;
          const pattern = isBase ? (cssMatcher as BaseMatcher).pattern : (cssMatcher as Pattern);
          const conf = isBase ? ((cssMatcher as BaseMatcher).confidence ?? 1.0) : 1.0;
          const vExtract = isBase ? (cssMatcher as BaseMatcher).versionExtract : undefined;

          const regex = this.getRegExp(pattern);
          if (regex && regex.test(cssJoined)) {
            matchedConfidences.push(conf);
            matchedSignals.push(`CSS URL: ${pattern.toString()}`);

            for (const href of signals.css) {
              if (regex.test(href)) {
                const v = this.extractVersion(href, pattern, vExtract);
                if (v) versionsDetected.add(v);
                break;
              }
            }
          }
        }
      }

      // 3. HTML Content Matching
      if (fingerprints.html && signals.html) {
        for (const htmlMatcher of fingerprints.html) {
          const isBase = typeof htmlMatcher !== 'string' && 'pattern' in htmlMatcher;
          const pattern = isBase ? (htmlMatcher as BaseMatcher).pattern : (htmlMatcher as Pattern);
          const conf = isBase ? ((htmlMatcher as BaseMatcher).confidence ?? 1.0) : 1.0;
          const vExtract = isBase ? (htmlMatcher as BaseMatcher).versionExtract : undefined;

          const regex = this.getRegExp(pattern);
          if (regex && regex.test(signals.html)) {
            matchedConfidences.push(conf);
            matchedSignals.push(`HTML pattern match`);
            const v = this.extractVersion(signals.html, pattern, vExtract);
            if (v) versionsDetected.add(v);
          }
        }
      }

      // 4. Meta Tag Matching (Direct Key Lookup O(1))
      if (fingerprints.meta && signals.metaTags) {
        for (const m of fingerprints.meta) {
          const content = signals.metaTags[m.key.toLowerCase()];
          if (content && this.testPattern(content, m.pattern)) {
            matchedConfidences.push(m.confidence ?? 1.0);
            matchedSignals.push(`Meta Tag: ${m.key}`);
            const v = this.extractVersion(content, m.pattern, m.versionExtract);
            if (v) versionsDetected.add(v);
          }
        }
      }

      // 5. DOM Selector Matching (Optimized with indices lookup)
      if (fingerprints.dom && doc) {
        for (const d of fingerprints.dom) {
          try {
            if (!this.shouldQuerySelector(d.selector)) continue;
            
            const el = doc.querySelector(d.selector);
            if (el) {
              let attributesMatched = true;

              if (d.attributes) {
                for (const [attrName, matcher] of Object.entries(d.attributes)) {
                  const val = el.getAttribute(attrName) ?? undefined;
                  if (val && this.testPattern(val, matcher.pattern)) {
                    matchedConfidences.push(matcher.confidence ?? d.confidence ?? 1.0);
                    matchedSignals.push(`DOM Attribute: ${d.selector}[${attrName}]`);
                    const v = this.extractVersion(val, matcher.pattern, matcher.versionExtract);
                    if (v) versionsDetected.add(v);
                  } else {
                    attributesMatched = false;
                  }
                }
              }

              if (d.text) {
                const text = el.textContent ?? '';
                if (this.testPattern(text, d.text.pattern)) {
                  matchedConfidences.push(d.text.confidence ?? d.confidence ?? 1.0);
                  matchedSignals.push(`DOM Text: ${d.selector}`);
                  const v = this.extractVersion(text, d.text.pattern, d.text.versionExtract);
                  if (v) versionsDetected.add(v);
                } else {
                  attributesMatched = false;
                }
              }

              if ((d.exists || (!d.attributes && !d.text)) && attributesMatched) {
                matchedConfidences.push(d.confidence ?? 1.0);
                matchedSignals.push(`DOM Selector: ${d.selector}`);
              }
            }
          } catch {
            // querySelector syntax safety
          }
        }
      }

      // 6. Window Object Matching (Direct Key Lookup O(1))
      if (fingerprints.window && signals.windowGlobals) {
        for (const w of fingerprints.window) {
          const resolved = this.getNestedProperty(signals.windowGlobals, w.path);
          if (resolved !== undefined) {
            if (w.exists || !w.value) {
              matchedConfidences.push(w.confidence ?? 1.0);
              matchedSignals.push(`Window Variable: window.${w.path}`);
              if (typeof resolved === 'string' || typeof resolved === 'number') {
                versionsDetected.add(String(resolved));
              }
            } else if (w.value) {
              const valStr = typeof resolved === 'object' ? JSON.stringify(resolved) : String(resolved);
              if (this.testPattern(valStr, w.value.pattern)) {
                matchedConfidences.push(w.confidence ?? w.value.confidence ?? 1.0);
                matchedSignals.push(`Window Value: window.${w.path}`);
                const v = this.extractVersion(valStr, w.value.pattern, w.value.versionExtract);
                if (v) versionsDetected.add(v);
              }
            }
          }
        }
      }

      // 7. HTTP Response Headers Matching (Direct Key Lookup O(1))
      if (fingerprints.headers && signals.headers) {
        for (const h of fingerprints.headers) {
          const val = signals.headers[h.key.toLowerCase()];
          if (val && this.testPattern(val, h.pattern)) {
            matchedConfidences.push(h.confidence ?? 1.0);
            matchedSignals.push(`HTTP Header: ${h.key}`);
            const v = this.extractVersion(val, h.pattern, h.versionExtract);
            if (v) versionsDetected.add(v);
          }
        }
      }

      // 8. Cookies Matching (Direct Key Lookup O(1))
      if (fingerprints.cookies && signals.cookies) {
        for (const c of fingerprints.cookies) {
          const val = signals.cookies[c.key];
          if (val !== undefined) {
            if (!c.pattern) {
              matchedConfidences.push(c.confidence ?? 1.0);
              matchedSignals.push(`Cookie present: ${c.key}`);
            } else if (this.testPattern(val, c.pattern)) {
              matchedConfidences.push(c.confidence ?? 1.0);
              matchedSignals.push(`Cookie value: ${c.key}`);
              const v = this.extractVersion(val, c.pattern, c.versionExtract);
              if (v) versionsDetected.add(v);
            }
          }
        }
      }

      // 9. JavaScript Variable Matching (Direct Key Lookup O(1))
      if (fingerprints.js && signals.windowGlobals) {
        for (const j of fingerprints.js) {
          const resolved = this.getNestedProperty(signals.windowGlobals, j.name);
          if (resolved !== undefined) {
            if (!j.value) {
              matchedConfidences.push(j.confidence ?? 1.0);
              matchedSignals.push(`JS Variable: ${j.name}`);
            } else {
              const valStr = typeof resolved === 'object' ? JSON.stringify(resolved) : String(resolved);
              if (this.testPattern(valStr, j.value.pattern)) {
                matchedConfidences.push(j.confidence ?? j.value.confidence ?? 1.0);
                matchedSignals.push(`JS Variable Value: ${j.name}`);
                const v = this.extractVersion(valStr, j.value.pattern, j.value.versionExtract);
                if (v) versionsDetected.add(v);
              }
            }
          }
        }
      }

      // 10. Asset Paths Matching (Single-pass test)
      if (fingerprints.assets && signals.assets) {
        for (const assetMatcher of fingerprints.assets) {
          const isBase = typeof assetMatcher !== 'string' && 'pattern' in assetMatcher;
          const pattern = isBase ? (assetMatcher as BaseMatcher).pattern : (assetMatcher as Pattern);
          const conf = isBase ? ((assetMatcher as BaseMatcher).confidence ?? 1.0) : 1.0;
          const vExtract = isBase ? (assetMatcher as BaseMatcher).versionExtract : undefined;

          const regex = this.getRegExp(pattern);
          if (regex && regex.test(assetsJoined)) {
            matchedConfidences.push(conf);
            matchedSignals.push(`Asset Path: ${pattern.toString()}`);

            for (const asset of signals.assets) {
              if (regex.test(asset)) {
                const v = this.extractVersion(asset, pattern, vExtract);
                if (v) versionsDetected.add(v);
                break;
              }
            }
          }
        }
      }

      // 11. CDN Matcher (Single-pass test)
      if (fingerprints.cdn) {
        for (const cdnMatcher of fingerprints.cdn) {
          const isBase = typeof cdnMatcher !== 'string' && 'pattern' in cdnMatcher;
          const pattern = isBase ? (cdnMatcher as BaseMatcher).pattern : (cdnMatcher as Pattern);
          const conf = isBase ? ((cdnMatcher as BaseMatcher).confidence ?? 1.0) : 1.0;
          const vExtract = isBase ? (cdnMatcher as BaseMatcher).versionExtract : undefined;

          const regex = this.getRegExp(pattern);
          if (regex && regex.test(allUrlsJoined)) {
            matchedConfidences.push(conf);
            matchedSignals.push(`CDN host matched: ${pattern.toString()}`);

            const urls = [...signals.scripts, ...signals.css, ...signals.assets];
            for (const url of urls) {
              if (regex.test(url)) {
                const v = this.extractVersion(url, pattern, vExtract);
                if (v) versionsDetected.add(v);
                break;
              }
            }
          }
        }
      }

      // Probability Accumulation formula (P = 1 - (1 - p1) * (1 - p2) * ...)
      if (matchedConfidences.length > 0) {
        let q = 1.0;
        for (const p of matchedConfidences) {
          const normP = p > 1 ? p / 100 : p;
          q *= (1.0 - normP);
        }
        const accumulatedConfidence = 1.0 - q;

        const versions = Array.from(versionsDetected).filter(v => v && v !== 'detected');
        const resolvedVersion = versions.length > 0 ? versions[0] : undefined;

        detectedMap.set(tech.name.toLowerCase(), {
          category: tech.categories[0],
          name: tech.name,
          version: resolvedVersion,
          confidence: accumulatedConfidence,
          metadata: {
            description: tech.description,
            detectedBy: matchedSignals.length > 0 ? matchedSignals[0].split(':')[0] : 'pattern',
            matchedSignals: matchedSignals
          },
          iconUrl: tech.iconUrl,
          matchedIds: new Set([tech.id.toLowerCase()])
        });
      }
    }

    // Post-Process: Implies & Excludes Relationship Resolution
    let changed = true;
    let iterations = 0;
    const maxIterations = 5;

    while (changed && iterations < maxIterations) {
      changed = false;
      iterations++;

      for (const result of Array.from(detectedMap.values())) {
        const tech = this.techRegistry.get(result.name.toLowerCase());
        if (tech && tech.implies) {
          for (const impliedId of tech.implies) {
            const impliedTech = this.techRegistry.get(impliedId.toLowerCase());
            if (impliedTech) {
              const lowerName = impliedTech.name.toLowerCase();
              const existingResult = detectedMap.get(lowerName);

              if (!existingResult) {
                detectedMap.set(lowerName, {
                  category: impliedTech.categories[0],
                  name: impliedTech.name,
                  confidence: result.confidence,
                  metadata: {
                    description: impliedTech.description,
                    detectedBy: 'implies',
                    matchedSignals: [`Implied by ${tech.name}`]
                  },
                  iconUrl: impliedTech.iconUrl,
                  matchedIds: new Set([impliedTech.id.toLowerCase()])
                });
                changed = true;
              } else if (!existingResult.matchedIds.has(impliedTech.id.toLowerCase())) {
                const newConf = 1.0 - ((1.0 - existingResult.confidence) * (1.0 - result.confidence));
                existingResult.confidence = newConf;
                existingResult.metadata?.matchedSignals?.push(`Implied by ${tech.name}`);
                existingResult.matchedIds.add(impliedTech.id.toLowerCase());
                changed = true;
              }
            }
          }
        }
      }
    }

    // Resolve Excludes
    for (const result of Array.from(detectedMap.values())) {
      const tech = this.techRegistry.get(result.name.toLowerCase());
      if (tech && tech.excludes) {
        for (const excludedId of tech.excludes) {
          const excludedTech = this.techRegistry.get(excludedId.toLowerCase());
          if (excludedTech) {
            const lowerName = excludedTech.name.toLowerCase();
            const excludedResult = detectedMap.get(lowerName);
            if (excludedResult && result.confidence > 0.5) {
              detectedMap.delete(lowerName);
            }
          }
        }
      }
    }

    return Array.from(detectedMap.values()).map(r => ({
      category: r.category,
      name: r.name,
      version: r.version,
      confidence: Math.round(r.confidence * 100) / 100,
      metadata: {
        description: r.metadata?.description,
        detectedBy: r.metadata?.detectedBy,
        matchedSignals: r.metadata?.matchedSignals
      },
      iconUrl: r.iconUrl
    }));
  }
}
