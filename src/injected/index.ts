// SiteScope - Injected Script (world: MAIN)
// Runs in host page context to extract dynamic global window-level variables securely.

(() => {
  if ((window as any).__SITESCOPE_INJECTED__) return;
  (window as any).__SITESCOPE_INJECTED__ = true;

  /**
   * Safe serialization helper to bypass DOM boundary cloning limitations.
   * Copies nested primitive fields (like .version, .config.version, etc.) 
   * while filtering complex functions and heavy circular structures.
   */
  function serializeValue(val: any): any {
    if (val === null || val === undefined) return undefined;
    const type = typeof val;

    if (type === 'string' || type === 'number' || type === 'boolean') {
      return val;
    }
    if (type === 'function') {
      return { active: true, type: 'function' };
    }
    if (type === 'object') {
      const result: Record<string, any> = { active: true };
      
      // Common configuration or version fields to inspect safely
      const keysToScrape = ['version', 'active', 'fn', 'config', 'theme', 'sdk'];
      for (const key of keysToScrape) {
        try {
          if (key in val) {
            const innerVal = val[key];
            const innerType = typeof innerVal;

            if (innerType === 'string' || innerType === 'number' || innerType === 'boolean') {
              result[key] = innerVal;
            } else if (innerVal && innerType === 'object') {
              // Deep nesting check for secondary properties (e.g. config.version or fn.jquery)
              result[key] = { active: true };
              for (const subKey in innerVal) {
                try {
                  const subVal = innerVal[subKey];
                  const subType = typeof subVal;
                  if (subType === 'string' || subType === 'number' || subType === 'boolean') {
                    result[key][subKey] = subVal;
                  }
                } catch {
                  // Property getter exceptions
                }
              }
            }
          }
        } catch {
          // Property getter exceptions
        }
      }
      return result;
    }
    return undefined;
  }

  /**
   * Inspects window globals based on a combined list of default and dynamically passed keys.
   */
  function scrapeGlobalVariables(customKeys: string[] = []): Record<string, any> {
    const globals: Record<string, any> = {};
    
    // Baseline common globals for backwards compatibility
    const defaultKeys = [
      'React',
      'next',
      'Vue',
      'angular',
      'jQuery',
      'wp',
      'wpApiSettings',
      'elementorFrontend',
      'Webflow',
      'Shopify',
      'NuxtApp',
      '__NUXT__',
      'tailwind',
      'ga',
      'gtag',
      'GoogleAnalyticsObject'
    ];

    // Combine and deduplicate
    const keysToInspect = Array.from(new Set([...defaultKeys, ...customKeys]));

    for (const key of keysToInspect) {
      try {
        if (key in window) {
          const val = (window as any)[key];
          if (val !== undefined && val !== null) {
            globals[key] = serializeValue(val);
          }
        }
      } catch (e) {
        // Prevent cross-origin frame access or restricted host object exceptions
      }
    }
    return globals;
  }

  // Initial immediate scan
  setTimeout(() => {
    const data = scrapeGlobalVariables();
    const event = new CustomEvent("SITESCOPE_PAGE_VARS_RESULT", { detail: data });
    window.dispatchEvent(event);
  }, 300);

  // Dynamic listener for custom variable listings passed from isolated script
  window.addEventListener("SITESCOPE_GET_PAGE_VARS", (event: any) => {
    const customKeys = event.detail?.keys || [];
    const data = scrapeGlobalVariables(customKeys);
    const replyEvent = new CustomEvent("SITESCOPE_PAGE_VARS_RESULT", { detail: data });
    window.dispatchEvent(replyEvent);
  });
})();
