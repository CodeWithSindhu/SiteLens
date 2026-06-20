export type TechCategory =
  | "CMS"
  | "Frontend Frameworks"
  | "Backend Frameworks"
  | "Programming Languages"
  | "Web Servers"
  | "CDNs"
  | "Analytics"
  | "Advertising"
  | "Marketing Automation"
  | "Payment Gateways"
  | "WordPress Plugins"
  | "WordPress Themes"
  | "UI Libraries"
  | "CSS Frameworks"
  | "Build Tools"
  | "Hosting Providers"
  | "Databases"
  | "Ecommerce Platforms"
  | "Security Services"
  | "Chat Widgets"
  | "A/B Testing Tools"
  | "SEO Tools"
  | "Video Platforms"
  | "Form Builders"
  | "Email Platforms"
  | "JavaScript libraries";

// Matcher Patterns can be a literal string or a compiled RegExp object.
export type Pattern = string | RegExp;

export interface BaseMatcher {
  pattern: Pattern;
  confidence?: number; // 0 to 1 (or 0 to 100). We will normalize to 0 to 1 internally. Default is 1.0.
  versionExtract?: string; // Regex capture group index or replacement template (e.g., "$1" or "\\d+\\.\\d+")
}

export interface MetaMatcher {
  key: string; // Meta name or property, e.g. "generator", "og:type"
  pattern: Pattern;
  confidence?: number;
  versionExtract?: string;
}

export interface DomMatcher {
  selector: string; // CSS selector e.g. "div.elementor", "app-root"
  exists?: boolean; // If true, matches simply if selector is present in DOM
  attributes?: {
    [attrName: string]: BaseMatcher; // Key is attribute name, value is pattern matcher
  };
  text?: BaseMatcher; // Matches inner text content of matched element
  confidence?: number; // Confidence score for this selector group matching
}

export interface WindowMatcher {
  path: string; // Nested lodash-style path, e.g., "React.version" or "elementorFrontend.config.version"
  exists?: boolean;
  value?: BaseMatcher; // Pattern matcher for the resolved value
  confidence?: number;
}

export interface HeaderMatcher {
  key: string; // Header key, e.g., "x-powered-by", "server"
  pattern: Pattern;
  confidence?: number;
  versionExtract?: string;
}

export interface CookieMatcher {
  key: string; // Cookie name, e.g., "wp-settings-", "_shopify_y"
  pattern?: Pattern; // Optional pattern for the cookie's value
  confidence?: number;
  versionExtract?: string;
}

export interface JsVariableMatcher {
  name: string; // Global variable path, e.g., "shopifyFeatures" or "wp.apiFetch"
  value?: BaseMatcher;
  confidence?: number;
}

export interface FingerprintGroup {
  scripts?: (Pattern | BaseMatcher)[];
  css?: (Pattern | BaseMatcher)[];
  html?: (Pattern | BaseMatcher)[];
  meta?: MetaMatcher[];
  dom?: DomMatcher[];
  window?: WindowMatcher[];
  headers?: HeaderMatcher[];
  cookies?: CookieMatcher[];
  js?: JsVariableMatcher[];
  assets?: (Pattern | BaseMatcher)[];
  cdn?: (Pattern | BaseMatcher)[];
}

export interface Technology {
  id: string;
  name: string;
  categories: TechCategory[];
  description?: string;
  website?: string;
  iconUrl?: string;
  fingerprints: FingerprintGroup;
  implies?: string[]; // Array of tech IDs that are implied to exist if this is detected
  excludes?: string[]; // Array of tech IDs that should be excluded if this is detected
}

export interface PageSignals {
  url: string;
  html: string;
  scripts: string[]; // List of script URLs (src attribute)
  css: string[]; // List of stylesheet URLs (href attribute)
  metaTags: Record<string, string>; // name/property -> content
  windowGlobals: Record<string, any>; // Serialized result of window property lookups
  headers: Record<string, string>; // HTTP Response headers (lowercased key)
  cookies: Record<string, string>; // Cookie name -> value
  assets: string[]; // Image src and background image URLs
}

export interface DetectionResult {
  category: TechCategory;
  name: string;
  version?: string;
  confidence: number; // 0 to 1
  metadata?: {
    description?: string;
    detectedBy?: string; // Information about which vectors triggered it
    matchedSignals?: string[]; // Descriptive list of matched signals (e.g. "DOM: [data-elementor-type]")
  };
  iconUrl?: string;
}

export interface WebpageAnalysisData {
  url: string;
  title: string;
  technologies: DetectionResult[];
  colors: {
    hex: string;
    rgb: string;
    count: number;
    importance: 'primary' | 'secondary' | 'neutral' | 'accent';
  }[];
  fonts: {
    family: string;
    size: string;
    weight: string;
    count: number;
  }[];
  cssVariables: Record<string, string>;
  assets: {
    type: 'svg' | 'image' | 'video' | 'audio';
    url: string;
    mimeType?: string;
    size?: number;
  }[];
  structure?: {
    headerCount: number;
    sections: { tagName: string; id: string; className: string; childrenCount: number }[];
  };
  seo?: {
    description?: string;
    canonical?: string;
    headings: Record<string, number>;
    openGraph: Record<string, string>;
    twitter: Record<string, string>;
    robots?: string;
  };
  links?: {
    total: number;
    internalCount: number;
    externalCount: number;
    brokenCount: number;
    social: { platform: string; url: string }[];
    internal: string[];
    external: string[];
  };
  security?: {
    https: boolean;
    headers: { name: string; value: string; status: 'present' | 'missing'; description: string }[];
    cookies: { name: string; value: string; secure: boolean; httpOnly: boolean; sameSite?: string }[];
  };
  performance?: {
    pageSizeEstimate?: string;
    scriptsCount: number;
    stylesheetsCount: number;
    imagesCount: number;
    imagesMissingAlt: number;
  };
}

export interface DetectionEngine {
  register(tech: Technology): void;
  detect(signals: PageSignals): DetectionResult[];
}
