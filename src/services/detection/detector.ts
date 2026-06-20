import { WebpageAnalysisData, PageSignals } from '../../types/detection';
import { TechnologyRuleEngine } from './rule-engine';

export class SiteScopeDetector {
  private static ruleEngine = new TechnologyRuleEngine();

  private static analysisCache: {
    url: string;
    signalsHash: string;
    results: Omit<WebpageAnalysisData, 'url' | 'title'>;
  } | null = null;

  public static analyzePage(
    doc: Document,
    injectedGlobals: Record<string, any> = {},
    headers: Record<string, string> = {}
  ): Omit<WebpageAnalysisData, 'url' | 'title'> {
    const cleanHeaders: Record<string, string> = {};
    for (const [k, v] of Object.entries(headers)) {
      cleanHeaders[k.toLowerCase()] = v;
    }
    const currentUrl = doc.location?.href || '';
    
    // 1. Gather resource URLs
    const scripts = Array.from(doc.querySelectorAll('script'))
      .map(s => s.src || s.getAttribute('data-src') || '')
      .filter(Boolean);

    const css = Array.from(doc.querySelectorAll('link[rel="stylesheet"]'))
      .map(l => (l as HTMLLinkElement).href || l.getAttribute('data-href') || '')
      .filter(Boolean);

    // 2. Parse and build Meta Tags map
    const metaTags: Record<string, string> = {};
    Array.from(doc.querySelectorAll('meta')).forEach(meta => {
      const name = meta.getAttribute('name') || meta.getAttribute('property');
      const content = meta.getAttribute('content');
      if (name && content) {
        metaTags[name.toLowerCase()] = content;
      }
    });

    // 3. Extract cookies securely
    const cookies = this.extractCookies(doc);

    // 4. Gather asset URLs
    const assetsList: string[] = [];
    doc.querySelectorAll('img').forEach(img => {
      const src = img.src || img.getAttribute('data-src') || img.getAttribute('lazy-src');
      if (src) assetsList.push(src);
    });

    // 5. Build raw HTML sample
    const htmlSample = doc.documentElement ? doc.documentElement.innerHTML.slice(0, 250000) : '';

    // Create unique state hash
    const signalsHash = [
      scripts.length,
      css.length,
      Object.keys(metaTags).length,
      Object.keys(injectedGlobals).length,
      Object.keys(headers).length,
      Object.keys(cookies).length,
      htmlSample.length
    ].join('-');

    if (
      this.analysisCache &&
      this.analysisCache.url === currentUrl &&
      this.analysisCache.signalsHash === signalsHash
    ) {
      return this.analysisCache.results;
    }

    // 6. Aggregate PageSignals
    const signals: PageSignals = {
      url: currentUrl,
      html: htmlSample,
      scripts,
      css,
      metaTags,
      windowGlobals: injectedGlobals,
      headers: cleanHeaders,
      cookies,
      assets: assetsList
    };

    // 7. Run technology signatures rule engine
    const technologies = this.ruleEngine.detect(signals, doc);

    // 8. Scrape design style tokens
    const colors = this.extractColorsFromDOM(doc);
    const fonts = this.extractFontsFromDOM(doc);
    const cssVariables = this.extractCSSVariables(doc);
    const assets = this.extractAssetsFromDOM(doc);

    // 9. Run deep audit engines
    const seo = this.extractSEO(doc);
    const links = this.extractLinks(doc, currentUrl);
    const security = this.extractSecurity(doc, cleanHeaders);
    const performance = this.extractPerformance(doc);

    const results: Omit<WebpageAnalysisData, 'url' | 'title'> = {
      technologies,
      colors,
      fonts,
      cssVariables,
      assets,
      seo,
      links,
      security,
      performance
    };

    this.analysisCache = {
      url: currentUrl,
      signalsHash,
      results
    };

    return results;
  }

  private static extractCookies(doc: Document): Record<string, string> {
    const cookies: Record<string, string> = {};
    try {
      if (doc.cookie) {
        const cookieArray = doc.cookie.split(';');
        for (const cookie of cookieArray) {
          const eqIdx = cookie.indexOf('=');
          if (eqIdx !== -1) {
            const key = cookie.substring(0, eqIdx).trim();
            const value = cookie.substring(eqIdx + 1).trim();
            if (key) {
              cookies[key] = decodeURIComponent(value);
            }
          }
        }
      }
    } catch {
      // ignore
    }
    return cookies;
  }

  private static extractColorsFromDOM(doc: Document) {
    const colorCounts: Record<string, number> = {};
    const elements = Array.from(doc.querySelectorAll('body, header, nav, footer, main, section, article, h1, h2, h3, p, a, button, div:nth-child(-n+50)'));
    
    elements.forEach(el => {
      try {
        const style = window.getComputedStyle(el);
        const bg = style.backgroundColor;
        const fg = style.color;
        const border = style.borderColor;

        [bg, fg, border].forEach(colorStr => {
          if (!colorStr || colorStr === 'rgba(0, 0, 0, 0)' || colorStr === 'transparent') return;
          const cleanColor = this.normalizeColor(colorStr);
          if (cleanColor) {
            colorCounts[cleanColor] = (colorCounts[cleanColor] || 0) + 1;
          }
        });
      } catch {
        // ignore
      }
    });

    return Object.entries(colorCounts)
      .map(([color, count]) => {
        let importance: 'primary' | 'secondary' | 'neutral' | 'accent' = 'neutral';
        return {
          hex: color.startsWith('#') ? color : this.rgbToHex(color) || color,
          rgb: color,
          count,
          importance
        };
      })
      .sort((a, b) => b.count - a.count)
      .slice(0, 8);
  }

  private static extractFontsFromDOM(doc: Document) {
    const fontCounts: Record<string, { count: number; sizes: Set<string>; weights: Set<string> }> = {};
    const elements = Array.from(doc.querySelectorAll('body, h1, h2, h3, h4, h5, h6, p, a, span, button, input'));

    elements.slice(0, 100).forEach(el => {
      try {
        const style = window.getComputedStyle(el);
        const rawFamily = style.fontFamily;
        if (!rawFamily) return;

        const family = rawFamily.split(',')[0].replace(/['"]/g, '').trim();
        if (!family) return;

        const size = style.fontSize;
        const weight = style.fontWeight;

        if (!fontCounts[family]) {
          fontCounts[family] = { count: 0, sizes: new Set(), weights: new Set() };
        }
        fontCounts[family].count++;
        if (size) fontCounts[family].sizes.add(size);
        if (weight) fontCounts[family].weights.add(weight);
      } catch {
        // ignore
      }
    });

    return Object.entries(fontCounts)
      .map(([family, data]) => ({
        family,
        size: Array.from(data.sizes)[0] || '16px',
        weight: Array.from(data.weights)[0] || '400',
        count: data.count
      }))
      .sort((a, b) => b.count - a.count)
      .slice(0, 4);
  }

  private static extractCSSVariables(doc: Document): Record<string, string> {
    const vars: Record<string, string> = {};
    try {
      const sheets = Array.from(doc.styleSheets);
      let count = 0;
      
      for (const sheet of sheets) {
        try {
          const sheetRules = sheet.cssRules || sheet.rules;
          if (!sheetRules) continue;
          const rules = Array.from(sheetRules);
          for (const rule of rules) {
            if (rule.type === CSSRule.STYLE_RULE) {
              const styleRule = rule as CSSStyleRule;
              const style = styleRule.style;
              for (let i = 0; i < style.length; i++) {
                const name = style[i];
                if (name.startsWith('--')) {
                  vars[name] = style.getPropertyValue(name).trim();
                  count++;
                  if (count > 50) return vars;
                }
              }
            }
          }
        } catch {
          // ignore CORS
        }
      }

      const rootStyle = window.getComputedStyle(doc.documentElement);
      const commonVars = ['--primary', '--secondary', '--accent', '--background', '--foreground', '--wp--preset--color--primary', '--elementor-color-primary'];
      commonVars.forEach(v => {
        const val = rootStyle.getPropertyValue(v).trim();
        if (val) vars[v] = val;
      });

    } catch (e) {
      console.warn("[SiteScope Detector] Failed to fetch CSS variables:", e);
    }
    return vars;
  }

  private static extractAssetsFromDOM(doc: Document) {
    const assets: { type: 'svg' | 'image' | 'video' | 'audio'; url: string }[] = [];
    
    doc.querySelectorAll('img').forEach(img => {
      const src = img.src || img.getAttribute('data-src');
      if (src && src.startsWith('http')) {
        assets.push({ type: 'image', url: src });
      }
    });

    doc.querySelectorAll('div, section, header').forEach(el => {
      try {
        const style = window.getComputedStyle(el);
        const bgImg = style.backgroundImage;
        if (bgImg && bgImg.startsWith('url(')) {
          const cleanUrl = bgImg.slice(4, -1).replace(/['"]/g, '');
          if (cleanUrl && cleanUrl.startsWith('http')) {
            assets.push({ type: 'image', url: cleanUrl });
          }
        }
      } catch {}
    });

    const uniqueUrls = new Set<string>();
    return assets.filter(item => {
      if (uniqueUrls.has(item.url)) return false;
      uniqueUrls.add(item.url);
      return true;
    }).slice(0, 15);
  }

  private static normalizeColor(color: string): string | null {
    if (color.startsWith('#')) return color;
    if (color.startsWith('rgb')) return color;
    return null;
  }

  private static rgbToHex(rgbStr: string): string | null {
    const match = rgbStr.match(/^rgba?\((\d+),\s*(\d+),\s*(\d+)(?:,\s*([\d.]+))?\)$/);
    if (!match) return null;
    
    const r = parseInt(match[1]);
    const g = parseInt(match[2]);
    const b = parseInt(match[3]);
    
    return "#" + ((1 << 24) + (r << 16) + (g << 8) + b).toString(16).slice(1);
  }

  // === Deep Auditing Scrapers ===

  private static extractSEO(doc: Document) {
    const headings: Record<string, number> = { h1: 0, h2: 0, h3: 0, h4: 0, h5: 0, h6: 0 };
    for (const h of ['h1', 'h2', 'h3', 'h4', 'h5', 'h6']) {
      headings[h] = doc.querySelectorAll(h).length;
    }

    let description = '';
    let canonical = '';
    let robots = '';
    const openGraph: Record<string, string> = {};
    const twitter: Record<string, string> = {};

    const metaTags = doc.querySelectorAll('meta');
    metaTags.forEach(meta => {
      const name = meta.getAttribute('name') || meta.getAttribute('property');
      const content = meta.getAttribute('content') || '';
      if (name) {
        const lowerName = name.toLowerCase();
        if (lowerName === 'description') description = content;
        if (lowerName === 'robots') robots = content;
        if (lowerName.startsWith('og:')) openGraph[name] = content;
        if (lowerName.startsWith('twitter:')) twitter[name] = content;
      }
    });

    const canonicalLink = doc.querySelector('link[rel="canonical"]');
    if (canonicalLink) {
      canonical = canonicalLink.getAttribute('href') || '';
    }

    return {
      description: description || undefined,
      canonical: canonical || undefined,
      headings,
      openGraph,
      twitter,
      robots: robots || undefined
    };
  }

  private static extractLinks(doc: Document, currentUrl: string) {
    let currentHost = '';
    try {
      currentHost = new URL(currentUrl).hostname;
    } catch {}

    const links = Array.from(doc.querySelectorAll('a[href]'));
    let internalCount = 0;
    let externalCount = 0;
    let brokenCount = 0;
    const social: { platform: string; url: string }[] = [];
    const internalUrls = new Set<string>();
    const externalUrls = new Set<string>();

    const socialPatterns = [
      { platform: 'Twitter/X', regex: /twitter\.com|x\.com/i },
      { platform: 'Facebook', regex: /facebook\.com/i },
      { platform: 'LinkedIn', regex: /linkedin\.com/i },
      { platform: 'Instagram', regex: /instagram\.com/i },
      { platform: 'YouTube', regex: /youtube\.com/i },
      { platform: 'GitHub', regex: /github\.com/i }
    ];

    links.forEach(a => {
      const href = a.getAttribute('href')?.trim() || '';
      
      if (!href || href === '#' || href.startsWith('javascript:')) {
        brokenCount++;
        return;
      }

      try {
        const resolvedUrl = new URL(href, doc.baseURI || currentUrl);
        const host = resolvedUrl.hostname;

        if (host === currentHost) {
          internalCount++;
          if (internalUrls.size < 20) internalUrls.add(resolvedUrl.href);
        } else {
          externalCount++;
          if (externalUrls.size < 20) externalUrls.add(resolvedUrl.href);

          for (const p of socialPatterns) {
            if (p.regex.test(resolvedUrl.href)) {
              if (!social.some(s => s.url === resolvedUrl.href)) {
                social.push({ platform: p.platform, url: resolvedUrl.href });
              }
              break;
            }
          }
        }
      } catch {
        brokenCount++;
      }
    });

    return {
      total: links.length,
      internalCount,
      externalCount,
      brokenCount,
      social,
      internal: Array.from(internalUrls),
      external: Array.from(externalUrls)
    };
  }

  private static extractSecurity(doc: Document, headers: Record<string, string>) {
    const https = (doc.location?.protocol === 'https:');
    
    const securityHeaders = [
      { name: 'Content-Security-Policy', key: 'content-security-policy', description: 'Prevents cross-site scripting (XSS) and code injection attacks.' },
      { name: 'Strict-Transport-Security', key: 'strict-transport-security', description: 'Forces secure HTTPS connections to the server.' },
      { name: 'X-Frame-Options', key: 'x-frame-options', description: 'Protects against clickjacking attacks by controlling iframe loading.' },
      { name: 'X-Content-Type-Options', key: 'x-content-type-options', description: 'Blocks MIME-type sniffing and forces defined stylesheets/scripts.' },
      { name: 'Referrer-Policy', key: 'referrer-policy', description: 'Controls how much referrer information is sent with requests.' },
      { name: 'Permissions-Policy', key: 'permissions-policy', description: 'Restricts browser features (like camera, camera, microphone) on the page.' }
    ];

    const headersAudit = securityHeaders.map(sh => {
      const val = headers[sh.key] || '';
      return {
        name: sh.name,
        value: val,
        status: val ? 'present' as const : 'missing' as const,
        description: sh.description
      };
    });

    const cookiesList: { name: string; value: string; secure: boolean; httpOnly: boolean; sameSite?: string }[] = [];
    try {
      if (doc.cookie) {
        const rawCookies = doc.cookie.split(';');
        for (const c of rawCookies) {
          const parts = c.split('=');
          const name = parts[0].trim();
          const value = parts.slice(1).join('=').trim();
          if (name) {
            cookiesList.push({
              name,
              value: decodeURIComponent(value),
              secure: https,
              httpOnly: false,
              sameSite: undefined
            });
          }
        }
      }
    } catch {}

    return {
      https,
      headers: headersAudit,
      cookies: cookiesList
    };
  }

  private static extractPerformance(doc: Document) {
    const scriptsCount = doc.querySelectorAll('script').length;
    const stylesheetsCount = doc.querySelectorAll('link[rel="stylesheet"]').length;
    
    const images = doc.querySelectorAll('img');
    let imagesMissingAlt = 0;
    images.forEach(img => {
      const alt = img.getAttribute('alt');
      if (alt === null || alt.trim() === '') {
        imagesMissingAlt++;
      }
    });

    const rawHtml = doc.documentElement ? doc.documentElement.innerHTML : '';
    const htmlSizeKb = Math.round((rawHtml.length * 2) / 1024 * 10) / 10;
    const pageSizeEstimate = htmlSizeKb > 0 ? `${htmlSizeKb} KB (HTML)` : 'Unknown';

    return {
      pageSizeEstimate,
      scriptsCount,
      stylesheetsCount,
      imagesCount: images.length,
      imagesMissingAlt
    };
  }
}
