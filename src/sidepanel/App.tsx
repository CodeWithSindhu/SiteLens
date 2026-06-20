import { useEffect, useState } from 'react';
import { WebpageAnalysisData, DetectionResult } from '../types/detection';
import { ALL_TECHNOLOGIES } from '../services/detection/registry/loader';
import { 
  Globe, LayoutGrid, Palette, Image as ImageIcon, FileJson, 
  ExternalLink, Copy, Check, RefreshCw, Search, Shield, AlertTriangle, 
  ShieldCheck, AlertCircle, Sparkles,
  Sun, Moon, Lock, Unlock, FileText, ChevronDown, ChevronUp, Link as LinkIcon,
  HelpCircle, EyeOff, MousePointerClick
} from 'lucide-react';

type ActiveTab = 'overview' | 'inspector' | 'seo' | 'links' | 'security' | 'designTokens' | 'assets' | 'export';

interface InspectedElement {
  selector: string;
  computedStyles: Record<string, string>;
  htmlCode?: string;
  breadcrumbs?: Array<{ tag: string; selector: string }>;
  colorPalette?: string[];
}

const getFavicon = (urlStr: string) => {
  try {
    const url = new URL(urlStr);
    return `https://www.google.com/s2/favicons?sz=64&domain=${url.hostname}`;
  } catch (e) {
    return null;
  }
};

const TechIcon = ({ tech }: { tech: DetectionResult }) => {
  const [error, setError] = useState(false);

  if (!tech.iconUrl || error) {
    let hash = 0;
    for (let i = 0; i < tech.name.length; i++) {
      hash = tech.name.charCodeAt(i) + ((hash << 5) - hash);
    }
    const colors = [
      'bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 border-indigo-500/20',
      'bg-violet-500/10 text-violet-600 dark:text-violet-400 border-violet-500/20',
      'bg-purple-500/10 text-purple-600 dark:text-purple-400 border-purple-500/20',
      'bg-pink-500/10 text-pink-600 dark:text-pink-400 border-pink-500/20',
      'bg-cyan-500/10 text-cyan-600 dark:text-cyan-400 border-cyan-500/20',
      'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/20',
      'bg-amber-500/10 text-amber-600 dark:text-amber-400 border-amber-500/20',
      'bg-rose-500/10 text-rose-600 dark:text-rose-400 border-rose-500/20'
    ];
    const colorClass = colors[Math.abs(hash) % colors.length];
    
    return (
      <div className={`h-8 w-8 rounded-lg border flex items-center justify-center font-bold text-xs shrink-0 uppercase select-none ${colorClass}`}>
        {tech.name[0]}
      </div>
    );
  }

  return (
    <div className="h-8 w-8 flex items-center justify-center bg-slate-100 dark:bg-slate-800 rounded-lg border border-slate-200/80 dark:border-slate-700/60 shrink-0 select-none p-1.5">
      <img 
        src={tech.iconUrl} 
        alt={tech.name} 
        className="h-full w-full object-contain"
        loading="lazy"
        onError={() => setError(true)}
      />
    </div>
  );
};

export default function App() {
  const [activeTab, setActiveTab] = useState<ActiveTab>('overview');
  const [isDropdownOpen, setIsDropdownOpen] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [data, setData] = useState<WebpageAnalysisData | null>(null);
  const [copySuccess, setCopySuccess] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [theme, setTheme] = useState<'light' | 'dark'>('dark');

  // Inspector States
  const [isInspecting, setIsInspecting] = useState(false);
  const [hoveredElement, setHoveredElement] = useState<InspectedElement | null>(null);
  const [selectedElement, setSelectedElement] = useState<InspectedElement | null>(null);
  const [styleSearchQuery, setStyleSearchQuery] = useState('');

  // Sub-filters & states
  const [linksFilter, setLinksFilter] = useState<'internal' | 'external'>('internal');
  const [linksSearch, setLinksSearch] = useState('');
  const [expandedHeaders, setExpandedHeaders] = useState<Record<string, boolean>>({});
  const [liveTypographyText, setLiveTypographyText] = useState("The quick brown fox jumps over the lazy dog");
  const [variablesSearch, setVariablesSearch] = useState('');

  const fetchAnalysis = (force = false) => {
    setLoading(true);
    setError(null);

    chrome.runtime.sendMessage(
      {
        action: "GET_TECH_STACK",
        payload: { forceRefresh: force }
      },
      (response) => {
        setLoading(false);
        if (chrome.runtime.lastError) {
          setError("Unable to connect to background coordinator.");
          return;
        }

        if (response && response.success) {
          setData(response.data);
        } else {
          setError(response?.error || "Failed to parse webpage.");
        }
      }
    );
  };

  useEffect(() => {
    fetchAnalysis(false);

    chrome.storage.local.get(['theme'], (result) => {
      if (result.theme === 'light' || result.theme === 'dark') {
        setTheme(result.theme);
      }
    });

    const handleStorageChange = (changes: { [key: string]: chrome.storage.StorageChange }) => {
      if (changes.theme) {
        setTheme(changes.theme.newValue);
      }
    };
    chrome.storage.onChanged.addListener(handleStorageChange);
    return () => chrome.storage.onChanged.removeListener(handleStorageChange);
  }, []);

  // Sync Tailwind documentElement class
  useEffect(() => {
    if (theme === 'dark') {
      document.documentElement.classList.add('dark');
    } else {
      document.documentElement.classList.remove('dark');
    }
  }, [theme]);

  // CSS Inspector Message Listener
  useEffect(() => {
    const handleRuntimeMessage = (message: any) => {
      if (message.action === "ELEMENT_HOVERED") {
        if (!selectedElement) {
          setHoveredElement(message.payload);
        }
      } else if (message.action === "ELEMENT_SELECTED") {
        setSelectedElement(message.payload);
        setHoveredElement(null);
      } else if (message.action === "INSPECTOR_CANCELLED") {
        setIsInspecting(false);
        setSelectedElement(null);
        setHoveredElement(null);
      }
    };

    chrome.runtime.onMessage.addListener(handleRuntimeMessage);

    return () => {
      chrome.runtime.onMessage.removeListener(handleRuntimeMessage);
      stopWebpageInspection();
    };
  }, [selectedElement]);

  // Stop inspection automatically when leaving the inspector tab
  useEffect(() => {
    if (activeTab !== 'inspector' && isInspecting) {
      stopWebpageInspection();
    }
  }, [activeTab]);

  const toggleTheme = () => {
    const nextTheme = theme === 'dark' ? 'light' : 'dark';
    setTheme(nextTheme);
    chrome.storage.local.set({ theme: nextTheme });
  };

  const handleCopy = (text: string, label: string) => {
    navigator.clipboard.writeText(text);
    setCopySuccess(label);
    setTimeout(() => setCopySuccess(null), 1500);
  };

  const startWebpageInspection = () => {
    chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
      const activeTab = tabs[0];
      if (activeTab && activeTab.id) {
        chrome.tabs.sendMessage(activeTab.id, { action: "START_INSPECTION" }, () => {
          setIsInspecting(true);
          setSelectedElement(null);
          setHoveredElement(null);
        });
      }
    });
  };

  const stopWebpageInspection = () => {
    chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
      const activeTab = tabs[0];
      if (activeTab && activeTab.id) {
        chrome.tabs.sendMessage(activeTab.id, { action: "STOP_INSPECTION" }, () => {
          setIsInspecting(false);
        });
      }
    });
  };

  const toggleHeaderExpand = (headerName: string) => {
    setExpandedHeaders(prev => ({
      ...prev,
      [headerName]: !prev[headerName]
    }));
  };

  const generateTailwindConfig = (analysis: WebpageAnalysisData): string => {
    const colorsMap = analysis.colors.reduce((acc, c, idx) => {
      acc[`brand-${idx + 1}`] = c.hex;
      return acc;
    }, {} as Record<string, string>);

    const fontsMap = analysis.fonts.reduce((acc, f, idx) => {
      acc[`custom-${idx + 1}`] = [f.family, 'sans-serif'];
      return acc;
    }, {} as Record<string, string[]>);

    const config = {
      theme: {
        extend: {
          colors: colorsMap,
          fontFamily: fontsMap
        }
      }
    };

    return `/** @type {import('tailwindcss').Config} */\nmodule.exports = ${JSON.stringify(config, null, 2)};`;
  };

  const getFilteredAndGroupedTechs = (techs: DetectionResult[]) => {
    const filtered = techs.filter(tech => {
      const query = searchQuery.toLowerCase().trim();
      if (!query) return true;
      return (
        tech.name.toLowerCase().includes(query) ||
        tech.category.toLowerCase().includes(query)
      );
    });

    const grouped: Record<string, DetectionResult[]> = {};
    for (const tech of filtered) {
      const regTech = ALL_TECHNOLOGIES.find(t => t.name.toLowerCase() === tech.name.toLowerCase());
      const categories = regTech ? regTech.categories : [tech.category];
      
      for (const cat of categories) {
        if (!grouped[cat]) grouped[cat] = [];
        if (!grouped[cat].some(t => t.name === tech.name)) {
          grouped[cat].push(tech);
        }
      }
    }
    return grouped;
  };

  const isColorValue = (val: string) => {
    const s = val.trim().toLowerCase();
    return s.startsWith('#') || s.startsWith('rgb') || s.startsWith('hsl') || s.startsWith('rgba') || s.startsWith('hsla');
  };

  const renderStyleValue = (value: string) => {
    if (!value) return <span className="text-slate-400 italic">none</span>;
    const isCol = isColorValue(value);
    return (
      <div className="flex items-center gap-1.5 min-w-0">
        {isCol && (
          <span className="h-3 w-3 rounded border border-slate-300 dark:border-slate-700 shrink-0" style={{ backgroundColor: value }} />
        )}
        <span className="truncate select-all text-slate-800 dark:text-slate-200 font-mono">{value}</span>
      </div>
    );
  };

  const getStyleGroup = (styles: Record<string, string> | undefined, groupType: 'typography' | 'layout' | 'box') => {
    if (!styles) return [];
    switch (groupType) {
      case 'typography':
        return [
          { name: 'Font Family', value: styles.fontFamily, key: 'fontFamily' },
          { name: 'Font Size', value: styles.fontSize, key: 'fontSize' },
          { name: 'Font Weight', value: styles.fontWeight, key: 'fontWeight' },
          { name: 'Line Height', value: styles.lineHeight, key: 'lineHeight' },
          { name: 'Text Color', value: styles.color, key: 'color' },
        ];
      case 'layout':
        return [
          { name: 'Display', value: styles.display, key: 'display' },
          { name: 'Position', value: styles.position, key: 'position' },
          { name: 'Z-Index', value: styles.zIndex, key: 'zIndex' },
          { name: 'Width', value: styles.width, key: 'width' },
          { name: 'Height', value: styles.height, key: 'height' },
        ];
      case 'box':
        return [
          { name: 'Background', value: styles.backgroundColor, key: 'backgroundColor' },
          { name: 'Border', value: styles.border, key: 'border' },
          { name: 'Border Radius', value: styles.borderRadius, key: 'borderRadius' },
          { name: 'Box Shadow', value: styles.boxShadow, key: 'boxShadow' },
        ];
      default:
        return [];
    }
  };

  const getStyleBlockString = (styles: Record<string, string> | undefined): string => {
    if (!styles) return '';
    return Object.entries(styles)
      .filter(([key]) => !['paddingTop', 'paddingRight', 'paddingBottom', 'paddingLeft', 'marginTop', 'marginRight', 'marginBottom', 'marginLeft', 'borderTopWidth', 'borderRightWidth', 'borderBottomWidth', 'borderLeftWidth'].includes(key))
      .map(([key, val]) => {
        const cssKey = key.replace(/([A-Z])/g, "-$1").toLowerCase();
        return `  ${cssKey}: ${val};`;
      })
      .join('\n');
  };

  const getStyledComponentString = (selector: string, styles: Record<string, string> | undefined): string => {
    if (!styles) return '';
    const tag = selector.split(' > ').pop()?.split(/[.#]/)[0] || 'div';
    const camelToKebab = (str: string) => str.replace(/([A-Z])/g, "-$1").toLowerCase();
    const rulesStr = Object.entries(styles)
      .filter(([key]) => !['paddingTop', 'paddingRight', 'paddingBottom', 'paddingLeft', 'marginTop', 'marginRight', 'marginBottom', 'marginLeft', 'borderTopWidth', 'borderRightWidth', 'borderBottomWidth', 'borderLeftWidth'].includes(key))
      .map(([key, val]) => `  ${camelToKebab(key)}: ${val};`)
      .join('\n');
    return `const StyledElement = styled.${tag}\`\n${rulesStr}\n\`;`;
  };

  const parseRGB = (colorStr: string): [number, number, number] | null => {
    if (!colorStr) return null;
    const match = colorStr.match(/rgba?\((\d+),\s*(\d+),\s*(\d+)/);
    if (match) {
      return [parseInt(match[1]), parseInt(match[2]), parseInt(match[3])];
    }
    if (colorStr.startsWith('#')) {
      const hex = colorStr.slice(1);
      if (hex.length === 3) {
        return [
          parseInt(hex[0] + hex[0], 16),
          parseInt(hex[1] + hex[1], 16),
          parseInt(hex[2] + hex[2], 16)
        ];
      }
      if (hex.length >= 6) {
        return [
          parseInt(hex.slice(0, 2), 16),
          parseInt(hex.slice(2, 4), 16),
          parseInt(hex.slice(4, 6), 16)
        ];
      }
    }
    return null;
  };

  const getLuminance = (r: number, g: number, b: number): number => {
    const a = [r, g, b].map((v) => {
      v /= 255;
      return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4);
    });
    return a[0] * 0.2126 + a[1] * 0.7152 + a[2] * 0.0722;
  };

  const getContrastRatio = (color1: string, color2: string): number => {
    const rgb1 = parseRGB(color1);
    let bg = color2;
    if (bg === 'rgba(0, 0, 0, 0)' || bg === 'transparent') {
      bg = theme === 'dark' ? 'rgb(15, 23, 42)' : 'rgb(255, 255, 255)';
    }
    const rgb2 = parseRGB(bg);
    if (!rgb1 || !rgb2) return 1;
    const l1 = getLuminance(rgb1[0], rgb1[1], rgb1[2]);
    const l2 = getLuminance(rgb2[0], rgb2[1], rgb2[2]);
    return l1 > l2 ? (l1 + 0.05) / (l2 + 0.05) : (l2 + 0.05) / (l1 + 0.05);
  };

  const convertToTailwind = (styles: Record<string, string>): string => {
    const classes: string[] = [];
    
    // Display
    if (styles.display === 'flex') classes.push('flex');
    else if (styles.display === 'grid') classes.push('grid');
    else if (styles.display === 'block') classes.push('block');
    else if (styles.display === 'inline-block') classes.push('inline-block');
    
    // Position
    if (styles.position === 'absolute') classes.push('absolute');
    else if (styles.position === 'relative') classes.push('relative');
    else if (styles.position === 'fixed') classes.push('fixed');
    
    // Font weight
    const fw = parseInt(styles.fontWeight) || 400;
    if (fw >= 900) classes.push('font-black');
    else if (fw >= 800) classes.push('font-extrabold');
    else if (fw >= 700) classes.push('font-bold');
    else if (fw >= 600) classes.push('font-semibold');
    else if (fw >= 500) classes.push('font-medium');
    else if (fw >= 300) classes.push('font-light');
    
    // Font size
    const fs = parseFloat(styles.fontSize);
    if (fs) {
      if (fs <= 12) classes.push('text-xs');
      else if (fs <= 14) classes.push('text-sm');
      else if (fs <= 16) classes.push('text-base');
      else if (fs <= 18) classes.push('text-lg');
      else if (fs <= 20) classes.push('text-xl');
      else if (fs <= 24) classes.push('text-2xl');
      else if (fs <= 30) classes.push('text-3xl');
      else classes.push('text-4xl');
    }
    
    // Border Radius
    const br = parseFloat(styles.borderRadius);
    if (br > 0) {
      if (br <= 4) classes.push('rounded-sm');
      else if (br <= 8) classes.push('rounded');
      else if (br <= 12) classes.push('rounded-lg');
      else if (br <= 16) classes.push('rounded-xl');
      else if (br <= 24) classes.push('rounded-2xl');
      else classes.push('rounded-full');
    }

    // Border Width
    const bw = parseFloat(styles.border);
    if (bw > 0) classes.push('border');
    
    // Box shadow
    if (styles.boxShadow && styles.boxShadow !== 'none') classes.push('shadow');

    return classes.join(' ') || 'no-utilities-detected';
  };

  const updateElementStyleOnPage = (selector: string, styleName: string, styleValue: string) => {
    chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
      const activeTab = tabs[0];
      if (activeTab && activeTab.id) {
        chrome.tabs.sendMessage(activeTab.id, {
          action: "UPDATE_ELEMENT_STYLE",
          payload: { selector, styleName, styleValue }
        });
      }
    });

    // Also update local state
    const updateLocalState = (prev: any) => {
      if (!prev || prev.selector !== selector) return prev;
      const updated = { ...prev };
      updated.computedStyles = { ...prev.computedStyles, [styleName]: styleValue };
      return updated;
    };
    setSelectedElement((prev: any) => updateLocalState(prev));
    setHoveredElement((prev: any) => updateLocalState(prev));
  };

  const tabConfig = [
    { id: 'overview', label: 'Stack Signature', icon: LayoutGrid },
    { id: 'inspector', label: 'CSS Element Inspector', icon: MousePointerClick },
    { id: 'seo', label: 'SEO & Socials', icon: Globe },
    { id: 'links', label: 'Hyperlinks Auditor', icon: LinkIcon },
    { id: 'security', label: 'Security Checklist', icon: Shield },
    { id: 'designTokens', label: 'Design Tokens', icon: Palette },
    { id: 'assets', label: 'Images & Assets', icon: ImageIcon },
    { id: 'export', label: 'Export Config', icon: FileJson }
  ];

  const currentTabInfo = tabConfig.find(t => t.id === activeTab) || tabConfig[0];
  const CurrentIcon = currentTabInfo.icon;

  return (
    <div className={`h-full bg-slate-50 dark:bg-slate-955 text-slate-800 dark:text-slate-100 flex flex-col font-sans select-none antialiased overflow-hidden ${theme === 'dark' ? 'dark' : ''}`}>
      
      {/* Premium Header */}
      <header className="bg-white/90 dark:bg-slate-900/90 backdrop-blur-md border-b border-slate-200/50 dark:border-slate-805 px-4 py-3 flex items-center justify-between sticky top-0 z-20 shrink-0 shadow-sm">
        <div className="flex items-center gap-2.5">
          <img src="/icon-128.png" className="h-9 w-9 object-contain rounded-lg shadow-md shadow-violet-500/10 border border-slate-200/50 dark:border-slate-800/50 bg-white dark:bg-slate-900 p-1" alt="SiteLens" />
          <div>
            <h1 className="text-xs font-black uppercase tracking-widest text-slate-800 dark:text-white flex items-center gap-1.5 leading-none">
              SiteLens
              <span className="text-[8px] font-bold text-violet-500 dark:text-violet-400 bg-violet-500/10 border border-violet-500/20 px-1.5 py-0.5 rounded-full select-none normal-case tracking-normal">v1.0 Stable</span>
            </h1>
            <span className="text-[8px] text-slate-400 dark:text-slate-500 font-bold tracking-widest uppercase">Reverse Engineer Console</span>
          </div>
        </div>

        <div className="flex items-center gap-1.5">
          <button 
            onClick={toggleTheme}
            className="h-8 w-8 rounded-lg bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-100 active:scale-95 transition-all flex items-center justify-center"
            title={theme === 'dark' ? 'Switch to Light Mode' : 'Switch to Dark Mode'}
          >
            {theme === 'dark' ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
          </button>
          <button 
            onClick={() => fetchAnalysis(true)}
            disabled={loading}
            className="h-8 w-8 rounded-lg bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-100 active:scale-95 transition-all flex items-center justify-center disabled:opacity-50"
            title="Rescan Target page"
          >
            <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
          </button>
        </div>
      </header>

      {/* Category Dropdown Navigation */}
      <div className="bg-white dark:bg-slate-900 border-b border-slate-200/60 dark:border-slate-800 px-4 py-2.5 shrink-0 relative z-30">
        <div className="relative">
          <button
            onClick={() => setIsDropdownOpen(!isDropdownOpen)}
            className="w-full flex items-center justify-between px-3.5 py-2 bg-slate-100/60 dark:bg-slate-950/40 hover:bg-slate-100/80 dark:hover:bg-slate-955 border border-slate-200/80 dark:border-slate-800 rounded-xl transition-all font-bold text-xs select-none active:scale-[0.99] h-11"
            aria-expanded={isDropdownOpen}
          >
            <div className="flex items-center gap-2.5 text-slate-800 dark:text-slate-100">
              <CurrentIcon className="h-4.5 w-4.5 text-violet-500 shrink-0" />
              <div className="flex flex-col items-start leading-none gap-0.5">
                <span className="text-[7.5px] text-slate-400 dark:text-slate-500 uppercase tracking-widest font-black block">Active Auditing Tool</span>
                <span className="text-xs font-black block">{currentTabInfo.label}</span>
              </div>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <ChevronDown className={`h-4.5 w-4.5 text-slate-400 dark:text-slate-500 transition-transform duration-200 ${isDropdownOpen ? 'rotate-180' : ''}`} />
            </div>
          </button>

          {/* Dropdown Options Overlay */}
          {isDropdownOpen && (
            <>
              {/* Click-away backdrop */}
              <div 
                className="fixed inset-0 z-40" 
                onClick={() => setIsDropdownOpen(false)} 
              />
              
              {/* Floating Menu Card */}
              <div className="absolute top-full left-0 right-0 mt-1.5 p-2 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-xl z-50 animate-in fade-in slide-in-from-top-2 duration-150 grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                {tabConfig.map((tab) => {
                  const Icon = tab.icon;
                  const isSelected = activeTab === tab.id;
                  return (
                    <button
                      key={tab.id}
                      onClick={() => {
                        setActiveTab(tab.id as ActiveTab);
                        setIsDropdownOpen(false);
                      }}
                      className={`flex items-center gap-3 p-2.5 rounded-xl border text-left transition-all ${
                        isSelected
                          ? 'bg-violet-500/10 text-violet-650 border-violet-500/20 dark:bg-violet-500/20 dark:text-white dark:border-violet-500/30 font-black'
                          : 'bg-slate-50 dark:bg-slate-950 hover:bg-slate-100 dark:hover:bg-slate-900 border-slate-200/40 dark:border-slate-800/40 text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200 font-bold'
                      }`}
                    >
                      <div className={`h-7 w-7 rounded-lg flex items-center justify-center shrink-0 border transition-all ${
                        isSelected 
                          ? 'bg-violet-500/10 border-violet-500/30 text-violet-500' 
                          : 'bg-white dark:bg-slate-900 border-slate-200/50 dark:border-slate-850 text-slate-400 dark:text-slate-500'
                      }`}>
                        <Icon className="h-4 w-4" />
                      </div>
                      <div className="flex flex-col min-w-0 flex-1 gap-0.5">
                        <span className="text-[11px] truncate leading-none">{tab.label}</span>
                        <span className="text-[7.5px] text-slate-400 dark:text-slate-500 font-mono tracking-wider uppercase truncate leading-none">
                          {tab.id === 'overview' ? 'Detected Stack' :
                           tab.id === 'inspector' ? 'Style Scraper' :
                           tab.id === 'seo' ? 'Search & Feeds' :
                           tab.id === 'links' ? 'DOM Anchors' :
                           tab.id === 'security' ? 'Compliance' :
                           tab.id === 'designTokens' ? 'Color & Fonts' :
                           tab.id === 'assets' ? 'Gallery' : 'Export Tailwind'}
                        </span>
                      </div>
                    </button>
                  );
                })}
              </div>
            </>
          )}
        </div>
      </div>

      {/* Main Viewport Container */}
      <main className="flex-1 overflow-y-auto p-4 bg-slate-50 dark:bg-slate-950 flex flex-col relative">
        {loading ? (
          <div className="flex-1 flex flex-col items-center justify-center py-20 gap-3.5">
            <div className="relative h-20 w-20 rounded-full border border-slate-200 dark:border-slate-805 flex items-center justify-center overflow-hidden bg-white dark:bg-slate-900 shadow-sm">
              <div className="absolute top-0 left-0 w-full h-[2px] bg-gradient-to-r from-transparent via-violet-500 to-transparent scanning-beam" />
              <LayoutGrid className="h-8 w-8 text-violet-500/50 animate-pulse" />
            </div>
            <p className="text-[10px] text-violet-600 dark:text-violet-400 font-black uppercase tracking-widest animate-pulse">Scanning webpage node DOM...</p>
            <p className="text-[9px] text-theme-muted font-mono select-none">Compiling structures and styling assets</p>
          </div>
        ) : error ? (
          <div className="flex-1 flex flex-col items-center justify-center text-center p-6 bg-rose-500/5 border border-rose-500/10 rounded-2xl gap-3.5">
            <div className="h-12 w-12 rounded-full bg-rose-500/10 border border-rose-500/20 flex items-center justify-center">
              <AlertTriangle className="h-6 w-6 text-rose-500" />
            </div>
            <p className="text-xs font-semibold text-slate-700 dark:text-slate-300 px-4">{error}</p>
            <button 
              onClick={() => fetchAnalysis(true)}
              className="px-4 py-2 bg-gradient-to-r from-violet-600 to-indigo-650 hover:from-violet-800 hover:to-indigo-800 text-white rounded-xl font-bold transition-all text-xs border border-violet-500 shadow-md active:scale-95"
            >
              Retry Scrape Session
            </button>
          </div>
        ) : data ? (
          <div className="flex flex-col gap-4 pb-12 w-full">
            
            {/* Target URL Address Card */}
            <div className="p-4 bg-white dark:bg-slate-900 border border-slate-200/60 dark:border-slate-800 rounded-2xl flex flex-col gap-1 shadow-sm relative overflow-hidden group">
              <div className="absolute right-0 top-0 h-16 w-16 bg-violet-600/5 dark:bg-violet-400/5 rounded-bl-full pointer-events-none" />
              
              <div className="flex items-center gap-2">
                {(() => {
                  const favUrl = getFavicon(data.url);
                  return favUrl ? (
                    <img 
                      src={favUrl} 
                      alt="favicon" 
                      className="h-4.5 w-4.5 object-contain"
                      onError={(e) => { (e.target as HTMLElement).style.display = 'none'; }}
                    />
                  ) : (
                    <Globe className="h-4.5 w-4.5 text-violet-500" />
                  );
                })()}
                <span className="text-[9px] font-black text-violet-600 dark:text-violet-400 uppercase tracking-widest">Target Webpage Profile</span>
              </div>
              <h3 className="text-base font-bold text-slate-850 dark:text-slate-100 truncate pr-6 mt-1.5">{data.title}</h3>
              
              <div 
                onClick={() => handleCopy(data.url, 'url')}
                className="flex items-center justify-between gap-3 text-[10px] text-theme-muted font-mono truncate hover:text-violet-600 dark:hover:text-violet-400 cursor-pointer mt-0.5 bg-slate-50 dark:bg-slate-900 p-2 rounded-xl border border-slate-200/40 dark:border-slate-800/40 transition-colors"
                title="Click to copy page URL"
              >
                <span className="truncate flex-1">{data.url}</span>
                {copySuccess === 'url' ? <Check className="h-3.5 w-3.5 text-emerald-500 shrink-0" /> : <Copy className="h-3.5 w-3.5 text-slate-400 dark:text-slate-500 shrink-0 opacity-0 group-hover:opacity-100 transition-opacity" />}
              </div>
            </div>

            {/* TAB CONTENT: Tech Stack Overview */}
            {activeTab === 'overview' && (
              <div className="flex flex-col gap-4">
                
                {/* Search Bar */}
                <div className="relative">
                  <input
                    type="text"
                    placeholder="Search stack signature name, category or version..."
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    className="w-full pl-9 pr-8 py-2 text-xs bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 focus:border-violet-500 focus:ring-1 focus:ring-violet-500/20 focus:outline-none rounded-xl text-slate-800 dark:text-slate-200 transition-all font-semibold shadow-sm"
                  />
                  <Search className="absolute left-3 top-2.5 h-3.5 w-3.5 text-slate-400 dark:text-slate-500" />
                  {searchQuery && (
                    <button 
                      onClick={() => setSearchQuery('')}
                      className="absolute right-2.5 top-2 py-0.5 px-1.5 text-[9px] text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded"
                    >
                      Clear
                    </button>
                  )}
                </div>

                {/* Categories Responsive Grid */}
                {Object.keys(getFilteredAndGroupedTechs(data.technologies)).length === 0 ? (
                  <div className="text-center py-12 text-theme-muted text-sm bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/50 dark:border-slate-800/50 flex flex-col items-center justify-center gap-2 shadow-sm">
                    <AlertCircle className="h-7 w-7 text-slate-400 opacity-60" />
                    <span>No technologies identified matching query.</span>
                  </div>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                    {Object.entries(getFilteredAndGroupedTechs(data.technologies)).map(([cat, techs]) => (
                      <div key={cat} className="p-4 bg-white dark:bg-slate-900 border border-slate-200/60 dark:border-slate-800 rounded-2xl shadow-sm flex flex-col gap-3">
                        <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-2">
                          <h3 className="text-xs font-black text-slate-800 dark:text-slate-200 uppercase tracking-wider pl-1.5 border-l-2 border-violet-500/80">{cat}</h3>
                          <span className="text-[10px] font-bold text-violet-600 dark:text-violet-400 bg-violet-500/10 px-2 py-0.5 rounded-full">{techs.length}</span>
                        </div>
                        
                        <ul className="flex flex-col gap-2">
                          {techs.map((tech, idx) => (
                            <li 
                              key={idx} 
                              className="flex items-center gap-3 p-2 bg-slate-50 dark:bg-slate-900/40 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-xl transition-all border border-slate-200/30 dark:border-slate-800/30 hover:border-slate-300 dark:hover:border-slate-700 group"
                            >
                              <TechIcon tech={tech} />
                              <div className="flex flex-col justify-center flex-1 min-w-0 pr-1 gap-0.5">
                                <div className="flex items-baseline justify-between w-full">
                                  <span className="text-xs font-bold text-slate-800 dark:text-slate-200 group-hover:text-violet-600 dark:group-hover:text-violet-400 transition-colors truncate">
                                    {tech.name}
                                  </span>
                                  {tech.version && (
                                    <span className="text-[9px] text-theme-muted font-mono ml-2 shrink-0 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 px-1.5 py-0.5 rounded-md">
                                      v{tech.version}
                                    </span>
                                  )}
                                </div>
                                {/* Visual confidence meter */}
                                <div className="w-full bg-slate-200/60 dark:bg-slate-805 h-1 rounded-full overflow-hidden mt-0.5" title={`Confidence: ${Math.round(tech.confidence * 100)}%`}>
                                  <div 
                                    className="h-full rounded-full bg-gradient-to-r from-violet-500 to-indigo-500" 
                                    style={{ width: `${Math.round(tech.confidence * 100)}%` }} 
                                  />
                                </div>
                              </div>
                            </li>
                          ))}
                        </ul>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            {/* TAB CONTENT: CSS Element Inspector */}
            {activeTab === 'inspector' && (
              <div className="flex flex-col gap-4">
                
                {/* Inspect Mode Panel Controller */}
                <div className={`p-4 rounded-2xl border flex flex-col sm:flex-row sm:items-center justify-between gap-4 shadow-sm transition-all duration-300 ${
                  isInspecting 
                    ? 'bg-violet-500/5 border-violet-500/25 dark:bg-violet-500/5 dark:border-violet-500/10'
                    : 'bg-white border-slate-200 dark:bg-slate-900 dark:border-slate-800'
                }`}>
                  <div className="flex items-start gap-3">
                    <div className={`h-11 w-11 rounded-xl flex items-center justify-center shrink-0 ${
                      isInspecting ? 'bg-violet-500/15 text-violet-600 dark:text-violet-400 animate-pulse' : 'bg-slate-105 text-slate-400 dark:bg-slate-900'
                    }`}>
                      <MousePointerClick className="h-5.5 w-5.5" />
                    </div>
                    <div className="flex flex-col">
                      <h3 className="font-bold text-slate-800 dark:text-slate-100 text-sm">CSS Element Inspector</h3>
                      <p className="text-[10.5px] text-slate-500 dark:text-slate-400 leading-relaxed mt-0.5 font-medium">
                        {isInspecting 
                          ? 'Mouse-over elements on the webpage to scan. Click any element to freeze and copy.' 
                          : 'Activate inspector mode to scrape computed inline styles and DOM dimensions.'}
                      </p>
                    </div>
                  </div>

                  <div className="shrink-0 flex items-center gap-2 select-none">
                    {isInspecting ? (
                      <button 
                        onClick={stopWebpageInspection}
                        className="px-4 py-2 bg-rose-500 hover:bg-rose-600 text-white rounded-xl font-bold transition-all text-xs border border-rose-500 shadow-sm active:scale-95 flex items-center gap-1.5"
                      >
                        <EyeOff className="h-4 w-4" />
                        Stop Inspector
                      </button>
                    ) : (
                      <button 
                        onClick={startWebpageInspection}
                        className="px-4 py-2 bg-gradient-to-r from-violet-600 to-indigo-600 hover:from-violet-700 hover:to-indigo-700 text-white rounded-xl font-bold transition-all text-xs border border-violet-500 shadow-md active:scale-95 flex items-center gap-1.5"
                      >
                        <MousePointerClick className="h-4 w-4" />
                        Start Inspector
                      </button>
                    )}
                  </div>
                </div>

                {/* Inspect Results Layout */}
                {(() => {
                  const activeEl = selectedElement || hoveredElement;
                  if (!activeEl) {
                    return (
                      <div className="text-center py-16 text-slate-400 bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/50 dark:border-slate-800/50 flex flex-col items-center justify-center gap-2 shadow-sm">
                        <MousePointerClick className="h-8 w-8 text-slate-300 dark:text-slate-700 animate-bounce" />
                        <span className="font-bold text-xs mt-1">
                          {isInspecting 
                            ? 'Awaiting Page Hover Signal...' 
                            : 'CSS Inspector is Currently Idle.'}
                        </span>
                        <p className="text-[10px] text-slate-400 max-w-[250px] leading-relaxed">
                          {isInspecting 
                            ? 'Hover elements on the page to view styling metrics here.' 
                            : 'Click the "Start Inspector" button above to activate.'}
                        </p>
                      </div>
                    );
                  }

                  const styles = activeEl.computedStyles;
                  const isLocked = !!selectedElement;

                  return (
                    <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
                      
                      {/* Left: Element Selector & Box Model visual */}
                      <div className="flex flex-col gap-4 lg:col-span-1 animate-in fade-in slide-in-from-left-3 duration-200">
                        
                        {/* Selector Header Card */}
                        <div className="p-4 bg-white dark:bg-slate-900 border border-slate-200/60 dark:border-slate-800 rounded-2xl flex flex-col gap-2.5 shadow-sm">
                          <div className="flex items-center justify-between">
                            <span className="text-[9px] font-black text-violet-600 dark:text-violet-400 uppercase tracking-widest">
                              {isLocked ? '🔒 Locked Selection' : '⚡ Live Scanned Node'}
                            </span>
                            {isLocked && (
                              <button 
                                onClick={() => setSelectedElement(null)}
                                className="text-[9px] font-black text-rose-500 hover:underline uppercase"
                              >
                                Unlock
                              </button>
                            )}
                          </div>
                          
                          <div className="p-2.5 bg-slate-50 dark:bg-slate-950 border border-slate-200/40 dark:border-slate-800/60 rounded-xl font-mono text-xs text-violet-600 dark:text-violet-400 font-bold select-all break-all leading-normal">
                            {activeEl.selector}
                          </div>

                          {/* DOM Hierarchy Breadcrumbs */}
                          {activeEl.breadcrumbs && activeEl.breadcrumbs.length > 0 && (
                            <div className="mt-2.5 border-t border-slate-100 dark:border-slate-805 pt-2 flex flex-wrap gap-1 items-center text-[10px] font-medium text-slate-500 select-none">
                              <span className="text-[8px] font-black uppercase tracking-wider text-slate-400 mr-1 block">Hierarchy:</span>
                              <div className="flex flex-wrap gap-1 items-center">
                                {activeEl.breadcrumbs.map((crumb, idx) => (
                                  <div key={idx} className="flex items-center gap-1">
                                    {idx > 0 && <span className="text-slate-350 dark:text-slate-700 font-bold text-[8px]">›</span>}
                                    <button
                                      onClick={() => {
                                        chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
                                          const activeTab = tabs[0];
                                          if (activeTab && activeTab.id) {
                                            chrome.tabs.sendMessage(activeTab.id, {
                                              action: "SELECT_ELEMENT_BY_SELECTOR",
                                              payload: { selector: crumb.selector }
                                            });
                                          }
                                        });
                                      }}
                                      className="px-1.5 py-0.5 bg-slate-100/80 hover:bg-violet-100 dark:bg-slate-950/60 dark:hover:bg-violet-900/30 text-slate-600 hover:text-violet-600 dark:text-slate-400 dark:hover:text-violet-400 rounded transition-colors text-[9px] font-mono font-bold"
                                      title={`Inspect ${crumb.selector}`}
                                    >
                                      {crumb.tag}
                                    </button>
                                  </div>
                                ))}
                              </div>
                            </div>
                          )}
                        </div>

                        {/* Interactive Box Model Diagram (Chrome DevTools style) */}
                        <div className="p-4 bg-white dark:bg-slate-900 border border-slate-200/60 dark:border-slate-800 rounded-2xl flex flex-col gap-3 shadow-sm select-none">
                          <span className="text-[9px] text-slate-400 dark:text-slate-500 font-bold uppercase tracking-wider block">Box Model Dimensions</span>
                          
                          {/* Box Diagram Container */}
                          <div className="flex items-center justify-center p-3 bg-slate-50 dark:bg-slate-950 rounded-xl border border-slate-200/40 dark:border-slate-800/60 font-mono text-[9px] w-full">
                            
                            {/* Margin Box */}
                            <div className="relative border border-dashed border-amber-600/40 bg-amber-500/5 p-5 rounded-lg flex flex-col items-center justify-center w-full min-h-[140px]">
                              <span className="absolute top-1 left-1.5 text-[8px] text-amber-600 dark:text-amber-500 font-bold uppercase">Margin</span>
                              <span className="absolute top-1 select-all">{styles.marginTop || '0px'}</span>
                              <span className="absolute bottom-1 select-all">{styles.marginBottom || '0px'}</span>
                              <span className="absolute left-1 select-all">{styles.marginLeft || '0px'}</span>
                              <span className="absolute right-1 select-all">{styles.marginRight || '0px'}</span>

                              {/* Border Box */}
                              <div className="relative border border-amber-500/25 bg-yellow-500/5 p-4 rounded flex flex-col items-center justify-center w-full h-full">
                                <span className="absolute top-1 left-1.5 text-[8px] text-yellow-600 dark:text-yellow-500 font-bold uppercase">Border</span>
                                <span className="absolute top-0.5 select-all">{styles.borderTopWidth || '0px'}</span>
                                <span className="absolute bottom-0.5 select-all">{styles.borderBottomWidth || '0px'}</span>
                                <span className="absolute left-0.5 select-all">{styles.borderLeftWidth || '0px'}</span>
                                <span className="absolute right-0.5 select-all">{styles.borderRightWidth || '0px'}</span>

                                {/* Padding Box */}
                                <div className="relative border border-emerald-500/30 bg-emerald-500/5 p-4 rounded flex flex-col items-center justify-center w-full h-full">
                                  <span className="absolute top-0.5 left-1 text-[8px] text-emerald-600 dark:text-emerald-500 font-bold uppercase">Padding</span>
                                  <span className="absolute top-0.5 select-all">{styles.paddingTop || '0px'}</span>
                                  <span className="absolute bottom-0.5 select-all">{styles.paddingBottom || '0px'}</span>
                                  <span className="absolute left-0.5 select-all">{styles.paddingLeft || '0px'}</span>
                                  <span className="absolute right-0.5 select-all">{styles.paddingRight || '0px'}</span>

                                  {/* Width x Height Center Box */}
                                  <div className="bg-slate-200/60 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 px-2.5 py-1.5 rounded text-[10px] font-black text-slate-800 dark:text-slate-100 select-all shadow-sm">
                                    {styles.width} × {styles.height}
                                  </div>

                                </div>
                              </div>
                            </div>

                          </div>
                        </div>

                        {/* Flex/Grid Visual Assist Card */}
                        {(styles.display === 'flex' || styles.display === 'grid' || styles.display === 'inline-flex' || styles.display === 'inline-grid') && (
                          <div className="p-4 bg-white dark:bg-slate-900 border border-slate-200/60 dark:border-slate-800 rounded-2xl flex flex-col gap-3 shadow-sm select-none">
                            <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-805 pb-1.5">
                              <span className="text-[9px] text-violet-605 dark:text-violet-400 font-black uppercase tracking-wider block">
                                ⚡ Layout Assist ({styles.display})
                              </span>
                              <span className="text-[8px] font-bold uppercase tracking-widest text-slate-400 bg-slate-50 dark:bg-slate-950 px-1.5 py-0.5 rounded border border-slate-150 dark:border-slate-805">
                                Active
                              </span>
                            </div>

                            <div className="grid grid-cols-2 gap-2 text-[10px]">
                              {styles.display.includes('flex') ? (
                                <>
                                  <div className="flex flex-col gap-0.5 p-1.5 bg-slate-50 dark:bg-slate-950 rounded-xl border border-slate-150/40 dark:border-slate-805/40">
                                    <span className="text-[7.5px] font-black uppercase text-slate-400 tracking-wider">Direction</span>
                                    <span className="font-mono text-slate-700 dark:text-slate-300 font-bold">{styles.flexDirection || 'row'}</span>
                                  </div>
                                  <div className="flex flex-col gap-0.5 p-1.5 bg-slate-50 dark:bg-slate-950 rounded-xl border border-slate-150/40 dark:border-slate-805/40">
                                    <span className="text-[7.5px] font-black uppercase text-slate-400 tracking-wider">Wrap</span>
                                    <span className="font-mono text-slate-700 dark:text-slate-300 font-bold">{styles.flexWrap || 'nowrap'}</span>
                                  </div>
                                  <div className="flex flex-col gap-0.5 p-1.5 bg-slate-50 dark:bg-slate-950 rounded-xl border border-slate-150/40 dark:border-slate-805/40 col-span-2">
                                    <span className="text-[7.5px] font-black uppercase text-slate-400 tracking-wider">Justify Content</span>
                                    <span className="font-mono text-slate-700 dark:text-slate-305 font-bold">{styles.justifyContent || 'normal'}</span>
                                  </div>
                                  <div className="flex flex-col gap-0.5 p-1.5 bg-slate-50 dark:bg-slate-950 rounded-xl border border-slate-150/40 dark:border-slate-805/40 col-span-2">
                                    <span className="text-[7.5px] font-black uppercase text-slate-400 tracking-wider">Align Items</span>
                                    <span className="font-mono text-slate-700 dark:text-slate-305 font-bold">{styles.alignItems || 'normal'}</span>
                                  </div>
                                </>
                              ) : (
                                <>
                                  <div className="flex flex-col gap-0.5 p-1.5 bg-slate-50 dark:bg-slate-950 rounded-xl border border-slate-150/40 dark:border-slate-805/40 col-span-2">
                                    <span className="text-[7.5px] font-black uppercase text-slate-400 tracking-wider">Grid Columns</span>
                                    <span className="font-mono text-slate-700 dark:text-slate-300 font-bold truncate" title={styles.gridTemplateColumns}>{styles.gridTemplateColumns || 'none'}</span>
                                  </div>
                                  <div className="flex flex-col gap-0.5 p-1.5 bg-slate-50 dark:bg-slate-955 rounded-xl border border-slate-150/40 dark:border-slate-805/40 col-span-2">
                                    <span className="text-[7.5px] font-black uppercase text-slate-400 tracking-wider">Grid Rows</span>
                                    <span className="font-mono text-slate-700 dark:text-slate-300 font-bold truncate" title={styles.gridTemplateRows}>{styles.gridTemplateRows || 'none'}</span>
                                  </div>
                                  <div className="flex flex-col gap-0.5 p-1.5 bg-slate-50 dark:bg-slate-955 rounded-xl border border-slate-150/40 dark:border-slate-805/40 col-span-2">
                                    <span className="text-[7.5px] font-black uppercase text-slate-400 tracking-wider">Gap / Grid Gap</span>
                                    <span className="font-mono text-slate-700 dark:text-slate-300 font-bold">{styles.gap || '0px'}</span>
                                  </div>
                                </>
                              )}
                            </div>
                          </div>
                        )}

                        {/* Contrast & Accessibility Check */}
                        {(() => {
                          const ratio = getContrastRatio(styles.color, styles.backgroundColor);
                          let statusColor = 'text-rose-500 bg-rose-500/10 border-rose-500/20';
                          let rating = 'Poor (Fail)';
                          if (ratio >= 7) {
                            statusColor = 'text-emerald-600 dark:text-emerald-400 bg-emerald-500/10 border-emerald-500/25';
                            rating = 'AAA Pass (Excellent)';
                          } else if (ratio >= 4.5) {
                            statusColor = 'text-teal-600 dark:text-teal-400 bg-teal-500/10 border-teal-500/25';
                            rating = 'AA Pass (Optimal)';
                          } else if (ratio >= 3) {
                            statusColor = 'text-amber-500 bg-amber-500/10 border-amber-500/20';
                            rating = 'Large Text Only (AA)';
                          }

                          return (
                            <div className="p-4 bg-white dark:bg-slate-900 border border-slate-200/60 dark:border-slate-800 rounded-2xl flex items-center justify-between shadow-sm select-none">
                              <div className="flex flex-col gap-0.5">
                                <span className="text-[9px] text-slate-400 dark:text-slate-500 font-bold uppercase tracking-wider block">Contrast Ratio</span>
                                <span className="text-sm font-black text-slate-850 dark:text-slate-100 font-mono">
                                  {ratio.toFixed(2)} : 1
                                </span>
                              </div>
                              <span className={`text-[9px] font-black uppercase px-2 py-1 rounded-lg border ${statusColor}`}>
                                {rating}
                              </span>
                            </div>
                          );
                        })()}

                        {/* Extracted Color Palette Card */}
                        {activeEl.colorPalette && activeEl.colorPalette.length > 0 && (
                          <div className="p-4 bg-white dark:bg-slate-900 border border-slate-200/60 dark:border-slate-800 rounded-2xl flex flex-col gap-2.5 shadow-sm">
                            <div className="flex items-center justify-between">
                              <span className="text-[9px] text-slate-400 dark:text-slate-500 font-bold uppercase tracking-wider block">Element Color Palette</span>
                              <span className="text-[7.5px] text-slate-450 uppercase tracking-widest font-mono font-bold">click to copy</span>
                            </div>
                            <div className="flex flex-wrap gap-2 mt-1">
                              {activeEl.colorPalette.map((color, idx) => (
                                <button
                                  key={idx}
                                  onClick={() => {
                                    let copyVal = color;
                                    if (color.startsWith('rgb')) {
                                      const rgb = parseRGB(color);
                                      if (rgb) {
                                        copyVal = '#' + rgb.map(x => x.toString(16).padStart(2, '0')).join('');
                                      }
                                    }
                                    handleCopy(copyVal, `copy-color-${idx}`);
                                  }}
                                  className="h-8 w-8 rounded-xl border border-slate-200/60 dark:border-slate-805 shadow-sm active:scale-90 hover:scale-105 transition-all relative group flex items-center justify-center shrink-0 cursor-pointer overflow-hidden"
                                  style={{ backgroundColor: color }}
                                  title={`Copy ${color}`}
                                >
                                  <span className="absolute inset-0 bg-black/10 opacity-0 group-hover:opacity-100 transition-opacity" />
                                  {copySuccess === `copy-color-${idx}` ? (
                                    <Check className="h-3 w-3 text-white mix-blend-difference" />
                                  ) : (
                                    <Copy className="h-3 w-3 text-white mix-blend-difference opacity-0 group-hover:opacity-100 transition-opacity" />
                                  )}
                                </button>
                              ))}
                            </div>
                          </div>
                        )}

                        {/* Tailwind CSS Classes Converter */}
                        <div className="p-4 bg-white dark:bg-slate-900 border border-slate-200/60 dark:border-slate-800 rounded-2xl flex flex-col gap-2.5 shadow-sm">
                          <div className="flex items-center justify-between">
                            <span className="text-[9px] text-slate-400 dark:text-slate-500 font-bold uppercase tracking-wider block">Tailwind Utility Classes</span>
                            <button
                              onClick={() => handleCopy(convertToTailwind(styles), 'copy-tailwind')}
                              className="text-[10px] text-violet-655 dark:text-violet-400 font-bold hover:underline flex items-center gap-1.5"
                            >
                              {copySuccess === 'copy-tailwind' ? <Check className="h-3.5 w-3.5 text-emerald-500" /> : <Copy className="h-3.5 w-3.5" />}
                              <span>{copySuccess === 'copy-tailwind' ? 'Copied' : 'Copy Classes'}</span>
                            </button>
                          </div>
                          <div className="p-3 bg-slate-50 dark:bg-slate-950 border border-slate-200/40 dark:border-slate-800/40 rounded-xl font-mono text-[10px] text-slate-700 dark:text-slate-350 font-bold break-all leading-normal select-all">
                            {convertToTailwind(styles)}
                          </div>
                        </div>

                        {/* Live CSS Style Tweaker (only for locked/selected elements) */}
                        {isLocked && (
                          <div className="p-4 bg-white dark:bg-slate-900 border border-slate-200/60 dark:border-slate-800 rounded-2xl flex flex-col gap-3.5 shadow-sm select-none">
                            <span className="text-[9px] text-slate-400 dark:text-slate-500 font-bold uppercase tracking-wider block">Interactive Style Tweaker</span>
                            
                            <div className="flex flex-col gap-3 text-xs">
                              {/* Font Size slider */}
                              <div className="flex flex-col gap-1.5">
                                <div className="flex justify-between font-bold text-slate-500">
                                  <span>Font Size</span>
                                  <span className="font-mono text-slate-700 dark:text-slate-300">{styles.fontSize || '16px'}</span>
                                </div>
                                <input 
                                  type="range" 
                                  min="10" 
                                  max="48" 
                                  value={parseInt(styles.fontSize) || 16}
                                  onChange={(e) => updateElementStyleOnPage(activeEl.selector, 'fontSize', `${e.target.value}px`)}
                                  className="w-full accent-violet-500 cursor-pointer"
                                />
                              </div>

                              {/* Padding slider */}
                              <div className="flex flex-col gap-1.5 mt-1">
                                <div className="flex justify-between font-bold text-slate-500">
                                  <span>Padding (All)</span>
                                  <span className="font-mono text-slate-700 dark:text-slate-300">{styles.paddingTop || '0px'}</span>
                                </div>
                                <input 
                                  type="range" 
                                  min="0" 
                                  max="64" 
                                  value={parseInt(styles.paddingTop) || 0}
                                  onChange={(e) => {
                                    const val = `${e.target.value}px`;
                                    updateElementStyleOnPage(activeEl.selector, 'paddingTop', val);
                                    updateElementStyleOnPage(activeEl.selector, 'paddingBottom', val);
                                    updateElementStyleOnPage(activeEl.selector, 'paddingLeft', val);
                                    updateElementStyleOnPage(activeEl.selector, 'paddingRight', val);
                                  }}
                                  className="w-full accent-violet-500 cursor-pointer"
                                />
                              </div>

                              {/* Border Radius slider */}
                              <div className="flex flex-col gap-1.5 mt-1">
                                <div className="flex justify-between font-bold text-slate-500">
                                  <span>Border Radius</span>
                                  <span className="font-mono text-slate-700 dark:text-slate-300">{styles.borderRadius || '0px'}</span>
                                </div>
                                <input 
                                  type="range" 
                                  min="0" 
                                  max="32" 
                                  value={parseInt(styles.borderRadius) || 0}
                                  onChange={(e) => updateElementStyleOnPage(activeEl.selector, 'borderRadius', `${e.target.value}px`)}
                                  className="w-full accent-violet-500 cursor-pointer"
                                />
                              </div>

                              {/* Color picker */}
                              <div className="flex items-center justify-between gap-3 mt-2 pt-2.5 border-t border-slate-100 dark:border-slate-805">
                                <span className="font-bold text-slate-500">Text Color</span>
                                <input 
                                  type="color" 
                                  value={styles.color.startsWith('rgb') ? (() => {
                                    const rgb = parseRGB(styles.color);
                                    if (!rgb) return '#000000';
                                    return '#' + rgb.map(x => x.toString(16).padStart(2, '0')).join('');
                                  })() : '#000000'}
                                  onChange={(e) => updateElementStyleOnPage(activeEl.selector, 'color', e.target.value)}
                                  className="h-7 w-12 border border-slate-200 dark:border-slate-750 bg-transparent rounded cursor-pointer"
                                />
                              </div>

                              {/* Background Color picker */}
                              <div className="flex items-center justify-between gap-3 mt-1.5">
                                <span className="font-bold text-slate-500">Background Color</span>
                                <input 
                                  type="color" 
                                  value={styles.backgroundColor.startsWith('rgb') ? (() => {
                                    const rgb = parseRGB(styles.backgroundColor);
                                    if (!rgb) return '#ffffff';
                                    return '#' + rgb.map(x => x.toString(16).padStart(2, '0')).join('');
                                  })() : '#ffffff'}
                                  onChange={(e) => updateElementStyleOnPage(activeEl.selector, 'backgroundColor', e.target.value)}
                                  className="h-7 w-12 border border-slate-200 dark:border-slate-750 bg-transparent rounded cursor-pointer"
                                />
                              </div>
                            </div>
                          </div>
                        )}

                      </div>

                      {/* Right: Categorized computed styles list & copy box */}
                      <div className="flex flex-col gap-4 lg:col-span-2 animate-in fade-in slide-in-from-right-3 duration-200">
                        
                        {/* Styles Categories Group */}
                        <div className="p-4 bg-white dark:bg-slate-900 border border-slate-200/60 dark:border-slate-800 rounded-2xl flex flex-col gap-4.5 shadow-sm">
                          
                          {/* Filter Search Input */}
                          <div className="relative">
                            <input
                              type="text"
                              placeholder="Search computed styles by key or value..."
                              value={styleSearchQuery}
                              onChange={(e) => setStyleSearchQuery(e.target.value)}
                              className="w-full pl-8 pr-12 py-1.5 text-[11px] bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 focus:border-violet-500 focus:ring-1 focus:ring-violet-500/10 focus:outline-none rounded-xl text-slate-700 dark:text-slate-300 font-semibold shadow-sm transition-all"
                            />
                            <Search className="absolute left-2.5 top-2.5 h-3.5 w-3.5 text-slate-400 dark:text-slate-500" />
                            {styleSearchQuery && (
                              <button 
                                onClick={() => setStyleSearchQuery('')}
                                className="absolute right-2 top-1.5 py-0.5 px-1.5 text-[8px] text-slate-400 hover:text-slate-650 dark:hover:text-slate-200 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded font-bold"
                              >
                                Clear
                              </button>
                            )}
                          </div>

                          {(() => {
                            const typography = getStyleGroup(styles, 'typography').filter(st => 
                              st.name.toLowerCase().includes(styleSearchQuery.toLowerCase()) || 
                              (st.value || '').toLowerCase().includes(styleSearchQuery.toLowerCase())
                            );
                            const layout = getStyleGroup(styles, 'layout').filter(st => 
                              st.name.toLowerCase().includes(styleSearchQuery.toLowerCase()) || 
                              (st.value || '').toLowerCase().includes(styleSearchQuery.toLowerCase())
                            );
                            const box = getStyleGroup(styles, 'box').filter(st => 
                              st.name.toLowerCase().includes(styleSearchQuery.toLowerCase()) || 
                              (st.value || '').toLowerCase().includes(styleSearchQuery.toLowerCase())
                            );

                            if (typography.length === 0 && layout.length === 0 && box.length === 0) {
                              return (
                                <div className="text-center py-8 text-[11px] font-bold text-slate-400 dark:text-slate-500 flex flex-col items-center justify-center gap-1">
                                  <span>No styling rules match filter search criteria.</span>
                                </div>
                              );
                            }

                            return (
                              <>
                                {/* Typography */}
                                {typography.length > 0 && (
                                  <div className="flex flex-col gap-2.5">
                                    <h4 className="text-[10px] font-black text-violet-600 dark:text-violet-400 uppercase tracking-widest pl-1.5 border-l-2 border-violet-500/80">Typography Rules</h4>
                                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
                                      {typography.map((st) => (
                                        <div key={st.key} className="flex items-center justify-between p-2 bg-slate-50 dark:bg-slate-950 border border-slate-200/40 dark:border-slate-800/40 rounded-xl">
                                          <span className="text-slate-400 dark:text-slate-500 font-medium">{st.name}</span>
                                          {renderStyleValue(st.value)}
                                        </div>
                                      ))}
                                    </div>
                                  </div>
                                )}

                                {/* Layout */}
                                {layout.length > 0 && (
                                  <div className="flex flex-col gap-2.5">
                                    <h4 className="text-[10px] font-black text-violet-600 dark:text-violet-400 uppercase tracking-widest pl-1.5 border-l-2 border-violet-500/80">Layout & Placement</h4>
                                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
                                      {layout.map((st) => (
                                        <div key={st.key} className="flex items-center justify-between p-2 bg-slate-50 dark:bg-slate-955 border border-slate-200/40 dark:border-slate-800/40 rounded-xl">
                                          <span className="text-slate-400 dark:text-slate-500 font-medium">{st.name}</span>
                                          {renderStyleValue(st.value)}
                                        </div>
                                      ))}
                                    </div>
                                  </div>
                                )}

                                {/* Box borders */}
                                {box.length > 0 && (
                                  <div className="flex flex-col gap-2.5">
                                    <h4 className="text-[10px] font-black text-violet-600 dark:text-violet-400 uppercase tracking-widest pl-1.5 border-l-2 border-violet-500/80">Box & Borders</h4>
                                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
                                      {box.map((st) => (
                                        <div key={st.key} className="flex items-center justify-between p-2 bg-slate-50 dark:bg-slate-955 border border-slate-200/40 dark:border-slate-800/40 rounded-xl">
                                          <span className="text-slate-400 dark:text-slate-500 font-medium">{st.name}</span>
                                          {renderStyleValue(st.value)}
                                        </div>
                                      ))}
                                    </div>
                                  </div>
                                )}
                              </>
                            );
                          })()}

                        </div>

                        {/* Export block visual */}
                        <div className="p-4 bg-white dark:bg-slate-900 border border-slate-200/60 dark:border-slate-800 rounded-2xl flex flex-col gap-3 shadow-sm">
                          <div className="flex items-center justify-between">
                            <span className="text-[9px] text-slate-400 dark:text-slate-500 font-bold uppercase tracking-wider block">Generated Codes Exporter</span>
                            <div className="flex items-center gap-2">
                              <button
                                onClick={() => handleCopy(getStyleBlockString(styles), 'copy-css-rules')}
                                className="text-[10px] text-violet-600 dark:text-violet-400 font-bold hover:underline flex items-center gap-1.5"
                              >
                                {copySuccess === 'copy-css-rules' ? <Check className="h-3.5 w-3.5 text-emerald-500" /> : <Copy className="h-3.5 w-3.5" />}
                                <span>{copySuccess === 'copy-css-rules' ? 'Copied CSS' : 'Copy CSS'}</span>
                              </button>
                              <span className="text-slate-200 dark:text-slate-800">|</span>
                              <button
                                onClick={() => handleCopy(getStyledComponentString(activeEl.selector, styles), 'copy-styled-comp')}
                                className="text-[10px] text-violet-600 dark:text-violet-400 font-bold hover:underline flex items-center gap-1.5"
                              >
                                {copySuccess === 'copy-styled-comp' ? <Check className="h-3.5 w-3.5 text-emerald-500" /> : <Copy className="h-3.5 w-3.5" />}
                                <span>{copySuccess === 'copy-styled-comp' ? 'Copied Styled' : 'Copy Styled Component'}</span>
                              </button>
                            </div>
                          </div>
                          
                          <pre className="p-3 bg-slate-900 text-slate-300 font-mono text-[10px] rounded-xl border border-slate-800 overflow-x-auto leading-relaxed select-text">
                            {activeEl.selector.split(' > ').pop() || 'element'} {'{\n'}{getStyleBlockString(styles)}{'\n}'}
                          </pre>

                          {/* Show selected HTML Code (if Locked click state is active) */}
                          {isLocked && activeEl.htmlCode && (
                            <div className="mt-2 flex flex-col gap-2 border-t border-slate-100 dark:border-slate-805 pt-2.5">
                              <div className="flex items-center justify-between">
                                <span className="text-[8px] font-black text-slate-400 dark:text-slate-500 uppercase tracking-wider block">Selected HTML Segment</span>
                                <button
                                  onClick={() => handleCopy(activeEl.htmlCode || '', 'copy-html')}
                                  className="text-[9px] text-violet-600 dark:text-violet-400 font-bold hover:underline flex items-center gap-1"
                                >
                                  {copySuccess === 'copy-html' ? <Check className="h-3 w-3 text-emerald-500" /> : <Copy className="h-3 w-3" />}
                                  <span>{copySuccess === 'copy-html' ? 'Copied HTML' : 'Copy HTML'}</span>
                                </button>
                              </div>
                              <pre className="p-3 bg-slate-955 text-slate-400 font-mono text-[10px] rounded-xl border border-slate-900 overflow-x-auto leading-relaxed select-text truncate">
                                {activeEl.htmlCode}
                              </pre>
                            </div>
                          )}
                        </div>

                      </div>

                    </div>
                  );
                })()}

              </div>
            )}

            {/* TAB CONTENT: SEO & Layout */}
            {activeTab === 'seo' && data.seo && (
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                
                {/* Left Side: Meta info and Headings check */}
                <div className="flex flex-col gap-4">
                  {/* Meta description card */}
                  <div className="p-4 bg-white dark:bg-slate-900 border border-slate-200/60 dark:border-slate-800 rounded-2xl flex flex-col gap-3 shadow-sm">
                    <h3 className="text-xs font-black text-slate-400 dark:text-slate-500 uppercase tracking-widest flex items-center gap-1.5">
                      <FileText className="h-4 w-4" />
                      Document Metadata
                    </h3>
                    
                    <div className="flex flex-col gap-3">
                      <div className="p-3 bg-slate-50 dark:bg-slate-950 rounded-xl border border-slate-200/40 dark:border-slate-800/40">
                        <span className="text-[9px] font-black text-slate-400 dark:text-slate-500 uppercase block tracking-wider mb-1">Description</span>
                        <p className="text-xs text-slate-700 dark:text-slate-350 leading-relaxed font-medium italic">
                          "{data.seo.description || 'Missing: Page contains no meta description.'}"
                        </p>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
                        <div className="p-2.5 bg-slate-50 dark:bg-slate-950 border border-slate-200/40 dark:border-slate-800/40 rounded-xl flex flex-col">
                          <span className="text-[8px] font-black text-slate-400 dark:text-slate-500 uppercase tracking-wider block">Canonical Address</span>
                          <span className="text-slate-700 dark:text-slate-300 font-medium truncate mt-1 font-mono" title={data.seo.canonical}>{data.seo.canonical || 'Not configured'}</span>
                        </div>
                        <div className="p-2.5 bg-slate-50 dark:bg-slate-955 border border-slate-200/40 dark:border-slate-800/40 rounded-xl flex flex-col">
                          <span className="text-[8px] font-black text-slate-400 dark:text-slate-500 uppercase tracking-wider block">Robots Directives</span>
                          <span className="text-slate-700 dark:text-slate-300 font-mono mt-1 select-all">{data.seo.robots || 'None'}</span>
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* Headings breakdown */}
                  <div className="p-4 bg-white dark:bg-slate-900 border border-slate-200/60 dark:border-slate-800 rounded-2xl flex flex-col gap-4.5 shadow-sm">
                    <h3 className="text-xs font-black text-slate-400 dark:text-slate-500 uppercase tracking-widest">Headings Outline Analyzer</h3>
                    
                    {/* Visual Audit Stats */}
                    {(() => {
                      const h1Count = data.seo.headings.h1 || 0;
                      let h1Status = 'optimal';
                      let h1Msg = 'Exactly one H1 found.';
                      if (h1Count === 0) {
                        h1Status = 'critical';
                        h1Msg = 'Missing H1 tag. Crucial for SEO.';
                      } else if (h1Count > 1) {
                        h1Status = 'warning';
                        h1Msg = 'Multiple H1 tags. Best practice is exactly one.';
                      }

                      return (
                        <div className="flex flex-col gap-3.5">
                          {/* SSL-style checklist card */}
                          <div className={`p-3 rounded-xl border flex items-center justify-between text-xs ${
                            h1Status === 'optimal' ? 'bg-emerald-500/5 border-emerald-500/15 text-emerald-600 dark:text-emerald-400' :
                            h1Status === 'warning' ? 'bg-amber-500/5 border-amber-500/15 text-amber-600 dark:text-amber-450' :
                            'bg-rose-500/5 border-rose-500/15 text-rose-605 dark:text-rose-450'
                          }`}>
                            <div className="flex items-center gap-2 font-medium">
                              <ShieldCheck className="h-4.5 w-4.5" />
                              <span>H1 Status: <strong>{h1Msg}</strong></span>
                            </div>
                            <span className="font-bold uppercase text-[9px] tracking-wider select-none">H1 tag</span>
                          </div>

                          {/* Meter layout */}
                          <div className="flex flex-col gap-2">
                            {Object.entries(data.seo.headings).map(([h, count]) => (
                              <div key={h} className="flex items-center justify-between p-2.5 bg-slate-50 dark:bg-slate-950 border border-slate-200/40 dark:border-slate-800/40 rounded-xl">
                                <div className="flex items-center gap-2 font-mono">
                                  <span className="text-xs font-bold text-violet-500 dark:text-violet-400 uppercase">{h}</span>
                                  <span className="text-[10px] text-slate-400">Heading Tag</span>
                                </div>
                                <div className="flex items-center gap-3">
                                  {/* Progress bar visual */}
                                  <div className="w-24 bg-slate-200/60 dark:bg-slate-800 h-1.5 rounded-full overflow-hidden select-none">
                                    <div className="h-full rounded-full bg-violet-500" style={{ width: `${Math.min((count / 20) * 100, 100)}%` }} />
                                  </div>
                                  <span className="text-xs font-black text-slate-800 dark:text-slate-200 font-mono w-4 text-right">{count}</span>
                                </div>
                              </div>
                            ))}
                          </div>
                        </div>
                      );
                    })()}
                  </div>
                </div>

                {/* Right Side: Social Media Snippet Previews */}
                <div className="flex flex-col gap-4">
                  <div className="p-4 bg-white dark:bg-slate-900 border border-slate-200/60 dark:border-slate-800 rounded-2xl flex flex-col gap-4.5 shadow-sm">
                    <div>
                      <h3 className="text-xs font-black text-slate-400 dark:text-slate-500 uppercase tracking-widest">Mock Social Share Previews</h3>
                      <p className="text-[9px] text-theme-muted mt-0.5 font-medium">Inspect how search bots render your page on feeds</p>
                    </div>

                    {/* Pre-calculate parameters */}
                    {(() => {
                      const ogTitle = data.seo?.openGraph['og:title'] || data.title;
                      const ogDesc = data.seo?.openGraph['og:description'] || data.seo?.description || 'No description meta found.';
                      const ogSiteName = data.seo?.openGraph['og:site_name'] || new URL(data.url).hostname;
                      const twitterTitle = data.seo?.twitter['twitter:title'] || data.title;
                      const twitterDesc = data.seo?.twitter['twitter:description'] || data.seo?.description || 'No description meta found.';

                      return (
                        <div className="flex flex-col gap-4">
                          
                          {/* Facebook / OpenGraph Mock Card */}
                          <div className="flex flex-col gap-1.5">
                            <span className="text-[8px] font-black text-slate-400 dark:text-slate-550 uppercase tracking-widest pl-1">Facebook Share Card</span>
                            <div className="border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950 rounded-xl overflow-hidden shadow-sm flex flex-col text-xs">
                              {/* Card simulated image header */}
                              <div className="h-32 bg-gradient-to-tr from-violet-500/10 to-indigo-500/10 border-b border-slate-200/60 dark:border-slate-800/60 flex items-center justify-center relative overflow-hidden select-none">
                                <Globe className="h-10 w-10 text-violet-500/30 animate-pulse" />
                                <span className="absolute bottom-2 right-2 text-[9px] font-mono font-bold bg-slate-900/80 text-white rounded px-1.5 py-0.5 shadow">og:image</span>
                              </div>
                              {/* Card meta text */}
                              <div className="p-3 flex flex-col gap-1 select-text">
                                <span className="text-[9px] text-slate-400 dark:text-slate-500 font-mono uppercase tracking-wider">{ogSiteName}</span>
                                <h4 className="font-bold text-slate-800 dark:text-slate-100 truncate mt-0.5">{ogTitle}</h4>
                                <p className="text-[10px] text-slate-500 dark:text-slate-400 line-clamp-2 mt-0.5 leading-relaxed">{ogDesc}</p>
                              </div>
                            </div>
                          </div>

                          {/* Twitter summary card with large image */}
                          <div className="flex flex-col gap-1.5">
                            <span className="text-[8px] font-black text-slate-400 dark:text-slate-500 uppercase tracking-widest pl-1">Twitter / X Summary Card</span>
                            <div className="border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950 rounded-xl overflow-hidden shadow-sm flex flex-col text-xs">
                              <div className="h-28 bg-gradient-to-tr from-cyan-600/10 to-indigo-500/10 border-b border-slate-200/60 dark:border-slate-800/60 flex items-center justify-center relative overflow-hidden select-none">
                                <Sparkles className="h-9 w-9 text-cyan-500/30 animate-pulse" />
                                <span className="absolute bottom-2 right-2 text-[9px] font-mono font-bold bg-slate-900/80 text-white rounded px-1.5 py-0.5 shadow">twitter:image</span>
                              </div>
                              <div className="p-3 flex flex-col gap-1 select-text">
                                <span className="text-[9px] text-slate-400 dark:text-slate-500 font-mono">{new URL(data.url).hostname}</span>
                                <h4 className="font-bold text-slate-805 dark:text-slate-100 truncate mt-0.5">{twitterTitle}</h4>
                                <p className="text-[10px] text-slate-500 dark:text-slate-400 line-clamp-2 mt-0.5 leading-relaxed">{twitterDesc}</p>
                              </div>
                            </div>
                          </div>

                        </div>
                      );
                    })()}
                  </div>
                </div>

              </div>
            )}

            {/* TAB CONTENT: Link Auditor */}
            {activeTab === 'links' && data.links && (
              <div className="flex flex-col gap-4">
                
                {/* Stats Cards Row */}
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3.5">
                  <div className="p-3 bg-white dark:bg-slate-900 border border-slate-200/60 dark:border-slate-800 rounded-2xl shadow-sm">
                    <span className="text-[9px] text-slate-400 dark:text-slate-500 font-bold uppercase tracking-wider block">Internal Links</span>
                    <span className="text-xl font-black text-slate-850 dark:text-slate-100 block mt-1 leading-tight">{data.links.internalCount}</span>
                  </div>
                  <div className="p-3 bg-white dark:bg-slate-900 border border-slate-200/60 dark:border-slate-800 rounded-2xl shadow-sm">
                    <span className="text-[9px] text-slate-400 dark:text-slate-500 font-bold uppercase tracking-wider block">External Links</span>
                    <span className="text-xl font-black text-slate-850 dark:text-slate-100 block mt-1 leading-tight">{data.links.externalCount}</span>
                  </div>
                  <div className="p-3 bg-white dark:bg-slate-900 border border-slate-200/60 dark:border-slate-800 rounded-2xl shadow-sm">
                    <span className="text-[9px] text-slate-400 dark:text-slate-500 font-bold uppercase tracking-wider block">Broken / Empty</span>
                    <span className={`text-xl font-black block mt-1 leading-tight ${data.links.brokenCount > 0 ? 'text-amber-500' : 'text-slate-800 dark:text-slate-100'}`}>
                      {data.links.brokenCount}
                    </span>
                  </div>
                  <div className="p-3 bg-white dark:bg-slate-900 border border-slate-200/60 dark:border-slate-800 rounded-2xl shadow-sm">
                    <span className="text-[9px] text-slate-400 dark:text-slate-500 font-bold uppercase tracking-wider block">Social Channels</span>
                    <span className="text-xl font-black text-slate-850 dark:text-slate-100 block mt-1 leading-tight">{data.links.social.length}</span>
                  </div>
                </div>

                {/* Social widgets */}
                {data.links.social.length > 0 && (
                  <div className="p-4 bg-white dark:bg-slate-900 border border-slate-200/60 dark:border-slate-800 rounded-2xl flex flex-col gap-3.5 shadow-sm">
                    <h3 className="text-xs font-black text-slate-400 dark:text-slate-500 uppercase tracking-widest">Identified Social Channels</h3>
                    <div className="flex flex-wrap gap-2.5">
                      {data.links.social.map((s, idx) => {
                        const plat = s.platform.toLowerCase();
                        let badgeColor = 'bg-slate-100 text-slate-700 border-slate-200 dark:bg-slate-950 dark:text-slate-400 dark:border-slate-800';
                        if (plat.includes('twitter') || plat.includes('x')) {
                          badgeColor = 'bg-slate-950 text-white border-slate-800 hover:bg-black';
                        } else if (plat.includes('facebook') || plat.includes('fb')) {
                          badgeColor = 'bg-blue-600/10 text-blue-600 border-blue-600/25 dark:bg-blue-500/10 dark:text-blue-400 dark:border-blue-500/20';
                        } else if (plat.includes('youtube') || plat.includes('yt')) {
                          badgeColor = 'bg-red-600/10 text-red-600 border-red-600/25 dark:bg-red-500/10 dark:text-red-400 dark:border-red-500/20';
                        } else if (plat.includes('linkedin') || plat.includes('ln')) {
                          badgeColor = 'bg-blue-700/10 text-blue-700 border-blue-700/25 dark:bg-blue-600/10 dark:text-blue-400 dark:border-blue-600/20';
                        } else if (plat.includes('instagram') || plat.includes('ig')) {
                          badgeColor = 'bg-pink-600/10 text-pink-600 border-pink-650/25 dark:bg-pink-500/10 dark:text-pink-400 dark:border-pink-500/20';
                        } else if (plat.includes('github') || plat.includes('git')) {
                          badgeColor = 'bg-zinc-800/10 text-zinc-700 border-zinc-800/25 dark:bg-zinc-100/10 dark:text-zinc-300 dark:border-zinc-100/20';
                        }
                        
                        return (
                          <a 
                            key={idx} 
                            href={s.url} 
                            target="_blank" 
                            rel="noreferrer"
                            className={`px-3 py-1.5 border rounded-xl text-xs flex items-center gap-2 font-bold transition-all hover:-translate-y-0.5 ${badgeColor}`}
                          >
                            <ExternalLink className="h-3.5 w-3.5 shrink-0 opacity-70" />
                            <span>{s.platform}:</span>
                            <span className="font-mono text-[10px] opacity-85 truncate max-w-[150px]">{s.url.split('/').pop() || 'profile'}</span>
                          </a>
                        );
                      })}
                    </div>
                  </div>
                )}

                {/* Link filtering explorer */}
                <div className="p-4 bg-white dark:bg-slate-900 border border-slate-200/60 dark:border-slate-800 rounded-2xl flex flex-col gap-4 shadow-sm">
                  
                  {/* Sub navigations */}
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-100 dark:border-slate-800 pb-3">
                    <div className="flex p-0.5 bg-slate-100 dark:bg-slate-950 rounded-xl border border-slate-200/50 dark:border-slate-800 max-w-xs">
                      <button 
                        onClick={() => setLinksFilter('internal')}
                        className={`px-4 py-1.5 text-center text-[10px] uppercase tracking-wider font-black rounded-lg transition-all ${
                          linksFilter === 'internal' 
                            ? 'bg-white dark:bg-slate-900 text-slate-800 dark:text-white shadow-sm border border-slate-200/50 dark:border-slate-800' 
                            : 'text-slate-400 hover:text-slate-700 dark:hover:text-slate-300'
                        }`}
                      >
                        Internal ({data.links.internal.length})
                      </button>
                      <button 
                        onClick={() => setLinksFilter('external')}
                        className={`px-4 py-1.5 text-center text-[10px] uppercase tracking-wider font-black rounded-lg transition-all ${
                          linksFilter === 'external' 
                            ? 'bg-white dark:bg-slate-900 text-slate-800 dark:text-white shadow-sm border border-slate-200/50 dark:border-slate-800' 
                            : 'text-slate-400 hover:text-slate-700 dark:hover:text-slate-300'
                        }`}
                      >
                        External ({data.links.external.length})
                      </button>
                    </div>

                    <div className="relative flex-1 max-w-sm">
                      <input
                        type="text"
                        placeholder="Search link URLs..."
                        value={linksSearch}
                        onChange={(e) => setLinksSearch(e.target.value)}
                        className="w-full pl-9 pr-4 py-1.5 text-xs bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 focus:border-violet-500 focus:outline-none rounded-xl text-slate-800 dark:text-slate-200 transition-all font-semibold"
                      />
                      <Search className="absolute left-3 top-2.5 h-3.5 w-3.5 text-slate-400" />
                    </div>
                  </div>

                  {/* List viewport */}
                  <div className="max-h-[350px] overflow-y-auto pr-1 flex flex-col gap-2">
                    {(() => {
                      const list = linksFilter === 'internal' ? data.links.internal : data.links.external;
                      const filteredList = list.filter(url => url.toLowerCase().includes(linksSearch.toLowerCase()));

                      if (filteredList.length === 0) {
                        return (
                          <div className="text-center py-12 text-slate-400 dark:text-slate-500 font-semibold flex flex-col items-center gap-2">
                            <AlertCircle className="h-6 w-6" />
                            <span>No matching links found.</span>
                          </div>
                        );
                      }

                      return filteredList.map((url, idx) => (
                        <div 
                          key={idx} 
                          className="p-3 bg-slate-50 dark:bg-slate-900 border border-slate-200/40 dark:border-slate-800 rounded-xl flex items-center justify-between gap-4 text-xs group hover:bg-slate-100 dark:hover:bg-slate-900/60 transition-colors"
                        >
                          <div className="min-w-0 flex-1 flex flex-col gap-0.5">
                            {/* hostname badge */}
                            {(() => {
                              try {
                                const parsed = new URL(url);
                                return (
                                  <span className="text-[8px] font-bold text-slate-400 dark:text-slate-500 font-mono truncate max-w-xs">
                                    {parsed.hostname}
                                  </span>
                                );
                              } catch {
                                return null;
                              }
                            })()}
                            <span className="truncate text-slate-700 dark:text-slate-300 font-mono" title={url}>{url}</span>
                          </div>
                          
                          <div className="flex gap-1.5 shrink-0 select-none opacity-50 group-hover:opacity-100 transition-opacity">
                            <button
                              onClick={() => handleCopy(url, `link-${idx}`)}
                              className="h-7 w-7 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-805 text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200 flex items-center justify-center"
                              title="Copy Link URL"
                            >
                              {copySuccess === `link-${idx}` ? <Check className="h-3.5 w-3.5 text-emerald-500" /> : <Copy className="h-3.5 w-3.5" />}
                            </button>
                            <a 
                              href={url} 
                              target="_blank" 
                              rel="noreferrer" 
                              className="h-7 w-7 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-805 text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200 flex items-center justify-center"
                              title="Visit URL"
                            >
                              <ExternalLink className="h-3.5 w-3.5" />
                            </a>
                          </div>
                        </div>
                      ));
                    })()}
                  </div>
                </div>

              </div>
            )}

            {/* TAB CONTENT: Security & Headers */}
            {activeTab === 'security' && data.security && (
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                
                {/* Connection Status and Security Checklist */}
                <div className="flex flex-col gap-4">
                  {/* SSL Protocol Card */}
                  <div className={`p-4 rounded-2xl border flex items-center justify-between shadow-sm relative overflow-hidden transition-all duration-350 ${
                    data.security.https 
                      ? 'bg-emerald-500/5 border-emerald-500/20'
                      : 'bg-rose-500/5 border-rose-500/20'
                  }`}>
                    <div className="flex items-center gap-3">
                      <div className={`h-11 w-11 rounded-xl flex items-center justify-center ${
                        data.security.https ? 'bg-emerald-500/15 text-emerald-500' : 'bg-rose-500/15 text-rose-500'
                      }`}>
                        {data.security.https ? <Lock className="h-6 w-6 animate-pulse" /> : <Unlock className="h-6 w-6" />}
                      </div>
                      <div>
                        <h3 className="font-bold text-slate-805 dark:text-slate-100 text-sm">SSL Handshake</h3>
                        <p className="text-[10px] text-theme-muted mt-0.5 font-medium">
                          {data.security.https ? 'Domain traffic encrypted' : 'Traffic vulnerable to wiretapping'}
                        </p>
                      </div>
                    </div>
                    <span className={`text-[10px] font-black uppercase tracking-wider px-2.5 py-1 rounded-lg ${
                      data.security.https ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400' : 'bg-rose-500/15 text-rose-605 dark:text-rose-400'
                    }`}>
                      {data.security.https ? 'Verified Secure' : 'Plaintext unprotected'}
                    </span>
                  </div>

                  {/* Security Headers checklist */}
                  <div className="p-4 bg-white dark:bg-slate-900 border border-slate-200/60 dark:border-slate-800 rounded-2xl flex flex-col gap-3.5 shadow-sm">
                    <div>
                      <h3 className="text-xs font-black text-slate-800 dark:text-slate-205 uppercase tracking-widest">HTTP Security Headers</h3>
                      <p className="text-[9px] text-theme-muted mt-0.5 font-medium">Inspect standard server response defense headers</p>
                    </div>

                    <div className="flex flex-col gap-2.5">
                      {data.security.headers.map((sh, idx) => {
                        const isPresent = sh.status === 'present';
                        const isExpanded = !!expandedHeaders[sh.name];
                        return (
                          <div 
                            key={idx} 
                            className={`border rounded-xl transition-all duration-200 ${
                              isPresent 
                                ? 'bg-slate-50/50 border-slate-200/50 dark:bg-slate-900/20 dark:border-slate-800/60' 
                                : 'bg-slate-50/20 border-slate-200/30 dark:bg-slate-900/10 dark:border-slate-800/30'
                            }`}
                          >
                            {/* Header row title summary */}
                            <div 
                              onClick={() => toggleHeaderExpand(sh.name)}
                              className="p-3.5 flex items-center justify-between cursor-pointer select-none"
                            >
                              <div className="flex items-center gap-2.5 min-w-0 flex-1">
                                <div className={`h-2 w-2 rounded-full shrink-0 ${isPresent ? 'bg-emerald-500' : 'bg-slate-300 dark:bg-slate-700'}`} />
                                <span className={`text-xs font-bold truncate ${isPresent ? 'text-slate-800 dark:text-slate-200' : 'text-slate-400 dark:text-slate-500'}`}>{sh.name}</span>
                              </div>
                              
                              <div className="flex items-center gap-3 shrink-0">
                                <span className={`text-[8px] font-black uppercase px-2 py-0.5 rounded ${
                                  isPresent ? 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400' : 'bg-slate-100 text-slate-400 dark:bg-slate-900 dark:text-slate-550'
                                }`}>
                                  {isPresent ? 'Present' : 'Missing'}
                                </span>
                                {isExpanded ? <ChevronUp className="h-3.5 w-3.5 text-slate-400" /> : <ChevronDown className="h-3.5 w-3.5 text-slate-400" />}
                              </div>
                            </div>

                            {/* Expanded details */}
                            {isExpanded && (
                              <div className="px-3.5 pb-3.5 pt-0 border-t border-slate-100 dark:border-slate-800 flex flex-col gap-2 text-xs text-slate-550 dark:text-slate-400 select-text">
                                <p className="leading-relaxed mt-2 text-[11px] font-medium">{sh.description}</p>
                                {sh.value ? (
                                  <div className="p-2.5 bg-white dark:bg-slate-900 rounded-xl border border-slate-200/60 dark:border-slate-800 font-mono text-[10px] text-slate-655 dark:text-slate-400 break-all relative group/val">
                                    <span className="block pr-6">{sh.value}</span>
                                    <button
                                      onClick={(e) => {
                                        e.stopPropagation();
                                        handleCopy(sh.value, `h-val-${idx}`);
                                      }}
                                      className="absolute right-2 top-2 p-1 rounded bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-400 hover:text-slate-600 opacity-0 group-hover/val:opacity-100 transition-opacity"
                                      title="Copy Header Value"
                                    >
                                      {copySuccess === `h-val-${idx}` ? <Check className="h-3 w-3 text-emerald-500" /> : <Copy className="h-3 w-3" />}
                                    </button>
                                  </div>
                                ) : (
                                  <span className="text-[10px] text-amber-500 font-bold italic">Warning: Missing headers could expose page to scripting/clickjacking vectors.</span>
                                )}
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  </div>
                </div>

                {/* Right Side: Audited Cookies list */}
                <div className="p-4 bg-white dark:bg-slate-900 border border-slate-200/60 dark:border-slate-800 rounded-2xl flex flex-col gap-3.5 shadow-sm">
                  <div>
                    <h3 className="text-xs font-black text-slate-800 dark:text-slate-200 uppercase tracking-widest">Client Cookies Jar</h3>
                    <p className="text-[9px] text-theme-muted mt-0.5 font-medium">Scraped browser context client cookies</p>
                  </div>

                  {data.security.cookies.length === 0 ? (
                    <div className="text-center py-12 text-slate-400 dark:text-slate-500 font-semibold flex flex-col items-center justify-center gap-2">
                      <HelpCircle className="h-7 w-7 opacity-60" />
                      <span>No active client cookies observed on inspect.</span>
                    </div>
                  ) : (
                    <div className="flex flex-col gap-2.5 max-h-[480px] overflow-y-auto pr-1">
                      {data.security.cookies.map((c, idx) => (
                        <div 
                          key={idx} 
                          className="p-3 bg-slate-50 dark:bg-slate-950 border border-slate-200/40 dark:border-slate-800/40 rounded-2xl flex flex-col gap-2 font-mono text-[10px] relative group/cook"
                        >
                          <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-1.5">
                            <span className="font-bold text-violet-605 dark:text-violet-400 truncate max-w-[180px] select-text" title={c.name}>{c.name}</span>
                            <div className="flex gap-1.5 shrink-0">
                              {c.secure && <span className="bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 text-[8px] font-black px-1.5 rounded uppercase border border-emerald-500/20">Secure</span>}
                              {c.httpOnly && <span className="bg-indigo-500/10 text-indigo-650 dark:text-indigo-400 text-[8px] font-black px-1.5 rounded uppercase border border-indigo-500/20">HttpOnly</span>}
                            </div>
                          </div>
                          
                          <div className="flex items-start justify-between gap-3 text-slate-600 dark:text-slate-400 select-all pr-6 break-all">
                            <span>{c.value}</span>
                            <button
                              onClick={() => handleCopy(c.value, `c-val-${idx}`)}
                              className="absolute right-2.5 bottom-2.5 p-1 rounded bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-400 hover:text-slate-600 opacity-0 group-hover/cook:opacity-100 transition-opacity"
                              title="Copy Cookie Value"
                            >
                              {copySuccess === `c-val-${idx}` ? <Check className="h-3 w-3 text-emerald-500" /> : <Copy className="h-3 w-3" />}
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

              </div>
            )}

            {/* TAB CONTENT: Design Tokens */}
            {activeTab === 'designTokens' && (
              <div className="flex flex-col gap-4">
                
                {/* 1. Color Palette Swatches */}
                <div className="p-4 bg-white dark:bg-slate-900 border border-slate-200/60 dark:border-slate-800 rounded-2xl flex flex-col gap-3.5 shadow-sm">
                  <div>
                    <h3 className="text-xs font-black text-slate-805 dark:text-slate-200 uppercase tracking-widest">Color Palette Swatches</h3>
                    <p className="text-[9px] text-theme-muted mt-0.5 font-medium">Click a swatch hex to copy color token</p>
                  </div>

                  <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-3">
                    {data.colors.map((color, idx) => (
                      <div 
                        key={idx} 
                        onClick={() => handleCopy(color.hex, `col-${idx}`)}
                        className="p-2 bg-slate-50 dark:bg-slate-950 border border-slate-200/40 dark:border-slate-800/40 rounded-xl flex flex-col gap-2 cursor-pointer hover:border-violet-500 dark:hover:border-violet-500 transition-all group/swatch hover:-translate-y-0.5"
                      >
                        {/* Swatch color block */}
                        <div 
                          className="h-14 rounded-lg shadow-inner border border-slate-200/40 dark:border-slate-800 flex items-center justify-center text-[10px]" 
                          style={{ backgroundColor: color.hex }}
                        >
                          {copySuccess === `col-${idx}` && (
                            <span className="bg-slate-900/85 text-white rounded-lg px-2 py-0.5 text-[8px] font-bold shadow animate-pulse">Copied</span>
                          )}
                        </div>
                        {/* Swatch codes */}
                        <div className="flex flex-col min-w-0 font-mono text-[9px]">
                          <span className="font-bold text-slate-800 dark:text-slate-200 uppercase flex items-center justify-between">
                            {color.hex}
                            <span className="text-[7px] text-slate-400 font-bold bg-slate-200/60 dark:bg-slate-900 px-1 py-0.5 rounded uppercase shrink-0">{color.importance}</span>
                          </span>
                          <span className="text-slate-400 dark:text-slate-500 truncate mt-0.5">{color.rgb}</span>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>

                {/* 2. Typography Inspector with Live Custom Text Input */}
                <div className="p-4 bg-white dark:bg-slate-900 border border-slate-200/60 dark:border-slate-800 rounded-2xl flex flex-col gap-4 shadow-sm">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-100 dark:border-slate-800 pb-3">
                    <div>
                      <h3 className="text-xs font-black text-slate-800 dark:text-slate-200 uppercase tracking-widest">Typography Inspector</h3>
                      <p className="text-[9px] text-theme-muted mt-0.5 font-medium">Dynamic previewer for matched layout font families</p>
                    </div>
                    {/* Live typography typing preview */}
                    <div className="flex-1 max-w-sm">
                      <input 
                        type="text" 
                        placeholder="Type text to test typography preview..." 
                        value={liveTypographyText}
                        onChange={(e) => setLiveTypographyText(e.target.value || "The quick brown fox jumps over the lazy dog")}
                        className="w-full pl-3 pr-8 py-1.5 text-xs bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 focus:border-violet-500 focus:outline-none rounded-xl text-slate-800 dark:text-slate-200 font-semibold transition-all shadow-inner"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    {data.fonts.map((font, idx) => (
                      <div 
                        key={idx} 
                        className="p-4 bg-slate-50 dark:bg-slate-950 border border-slate-200/40 dark:border-slate-800/40 rounded-2xl flex flex-col gap-2.5"
                      >
                        <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 pb-2">
                          <div>
                            <h4 className="text-xs font-black text-slate-800 dark:text-slate-100">{font.family}</h4>
                            <div className="flex gap-3 text-[9px] text-slate-400 font-mono mt-0.5">
                              <span>Weight: {font.weight}</span>
                              <span>Size: {font.size}</span>
                            </div>
                          </div>
                          <button
                            onClick={() => handleCopy(font.family, `font-${idx}`)}
                            className="text-[9px] text-violet-600 dark:text-violet-400 font-black uppercase tracking-wider hover:underline"
                          >
                            {copySuccess === `font-${idx}` ? 'Copied' : 'Copy Family'}
                          </button>
                        </div>
                        {/* Live rendering container */}
                        <p 
                          className="text-xl text-slate-850 dark:text-slate-200 py-2 overflow-x-auto whitespace-pre-wrap leading-relaxed select-text"
                          style={{ fontFamily: font.family }}
                        >
                          {liveTypographyText}
                        </p>
                      </div>
                    ))}
                  </div>
                </div>

                {/* 3. CSS Variables Root Extractor */}
                <div className="p-4 bg-white dark:bg-slate-900 border border-slate-200/60 dark:border-slate-800 rounded-2xl flex flex-col gap-4 shadow-sm">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-100 dark:border-slate-800 pb-3">
                    <div>
                      <h3 className="text-xs font-black text-slate-805 dark:text-slate-200 uppercase tracking-widest">CSS :root Custom Properties</h3>
                      <p className="text-[9px] text-theme-muted mt-0.5 font-medium">Scraped variables matching the document theme</p>
                    </div>
                    {/* Search variables filter */}
                    <div className="flex-1 max-w-sm">
                      <input 
                        type="text" 
                        placeholder="Search variables (e.g., --color)..." 
                        value={variablesSearch}
                        onChange={(e) => setVariablesSearch(e.target.value)}
                        className="w-full pl-3 pr-4 py-1.5 text-xs bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 focus:border-violet-500 focus:outline-none rounded-xl text-slate-805 dark:text-slate-200 font-semibold"
                      />
                    </div>
                  </div>

                  {Object.keys(data.cssVariables).length === 0 ? (
                    <div className="text-center py-12 text-slate-400 dark:text-slate-500 font-semibold flex flex-col items-center justify-center gap-2">
                      <HelpCircle className="h-7 w-7 opacity-60" />
                      <span>No CSS variables identified in document scope.</span>
                    </div>
                  ) : (
                    <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3 max-h-[300px] overflow-y-auto pr-1">
                      {Object.entries(data.cssVariables)
                        .filter(([key, val]) => key.toLowerCase().includes(variablesSearch.toLowerCase()) || val.toLowerCase().includes(variablesSearch.toLowerCase()))
                        .map(([key, val], idx) => {
                          const isColor = isColorValue(val);
                          return (
                            <div 
                              key={idx} 
                              className="p-3 bg-slate-50 dark:bg-slate-950 border border-slate-200/40 dark:border-slate-800/40 rounded-xl flex items-center justify-between font-mono text-[10px] group/var"
                            >
                              <div className="min-w-0 pr-3 flex items-center gap-2 flex-1">
                                {isColor && (
                                  <div className="h-6 w-6 rounded border border-slate-200 dark:border-slate-800 shadow-sm shrink-0" style={{ backgroundColor: val }} />
                                )}
                                <div className="min-w-0 flex-1">
                                  <span className="text-violet-605 dark:text-violet-400 font-bold truncate block select-all">{key}</span>
                                  <span className="text-slate-400 dark:text-slate-500 block mt-0.5 truncate select-all">{val}</span>
                                </div>
                              </div>
                              <button
                                onClick={() => handleCopy(`${key}: ${val};`, `css-${idx}`)}
                                className="h-7 w-7 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-400 hover:text-slate-800 dark:hover:text-slate-200 flex items-center justify-center shrink-0 opacity-0 group-hover/var:opacity-100 transition-opacity"
                                title="Copy CSS Rule"
                              >
                                {copySuccess === `css-${idx}` ? <Check className="h-3.5 w-3.5 text-emerald-500" /> : <Copy className="h-3.5 w-3.5" />}
                              </button>
                            </div>
                          );
                        })}
                    </div>
                  )}
                </div>

              </div>
            )}

            {/* TAB CONTENT: Assets Gallery */}
            {activeTab === 'assets' && (
              <div className="flex flex-col gap-4">
                
                {/* Performance Metrics Counts */}
                {data.performance && (
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-3.5">
                    <div className="p-3.5 bg-white dark:bg-slate-900 border border-slate-200/60 dark:border-slate-800 rounded-2xl shadow-sm text-center">
                      <span className="text-[9px] text-slate-400 dark:text-slate-500 font-bold uppercase tracking-wider block">Scripts Loaded</span>
                      <span className="text-xl font-black text-slate-800 dark:text-slate-100 block mt-1">{data.performance.scriptsCount}</span>
                    </div>
                    <div className="p-3.5 bg-white dark:bg-slate-900 border border-slate-200/60 dark:border-slate-800 rounded-2xl shadow-sm text-center">
                      <span className="text-[9px] text-slate-400 dark:text-slate-500 font-bold uppercase tracking-wider block">Stylesheets</span>
                      <span className="text-xl font-black text-slate-800 dark:text-slate-100 block mt-1">{data.performance.stylesheetsCount}</span>
                    </div>
                    <div className="p-3.5 bg-white dark:bg-slate-900 border border-slate-200/60 dark:border-slate-800 rounded-2xl shadow-sm text-center">
                      <span className="text-[9px] text-slate-400 dark:text-slate-500 font-bold uppercase tracking-wider block">Images Discovered</span>
                      <span className="text-xl font-black text-slate-800 dark:text-slate-100 block mt-1">{data.performance.imagesCount}</span>
                    </div>
                    <div className="p-3.5 bg-white dark:bg-slate-900 border border-slate-200/60 dark:border-slate-800 rounded-2xl shadow-sm text-center">
                      <span className="text-[9px] text-slate-400 dark:text-slate-500 font-bold uppercase tracking-wider block">Page Size Est.</span>
                      <span className="text-xl font-black text-slate-800 dark:text-slate-100 block mt-1 font-mono">{data.performance.pageSizeEstimate || 'Unknown'}</span>
                    </div>
                  </div>
                )}

                {/* Alt accessibility warnings */}
                {data.performance && data.performance.imagesMissingAlt > 0 && (
                  <div className="p-4 bg-amber-500/5 border border-amber-500/15 rounded-2xl flex items-start gap-3 shadow-sm">
                    <AlertTriangle className="h-5.5 w-5.5 text-amber-500 shrink-0 mt-0.5" />
                    <div>
                      <h4 className="text-xs font-black text-amber-600 dark:text-amber-400 uppercase tracking-wide">Image Alt Accessibility Warning</h4>
                      <p className="text-xs text-slate-600 dark:text-slate-400 mt-1 leading-relaxed">
                        Detected <strong>{data.performance.imagesMissingAlt}</strong> images missing their <code>alt</code> tag descriptions out of {data.performance.imagesCount} total images.
                      </p>
                    </div>
                  </div>
                )}

                {/* Images assets gallery responsive grid */}
                <div className="p-4 bg-white dark:bg-slate-900 border border-slate-200/60 dark:border-slate-800 rounded-2xl flex flex-col gap-3.5 shadow-sm">
                  <div>
                    <h3 className="text-xs font-black text-slate-850 dark:text-slate-200 uppercase tracking-widest">Scraped Document Media ({data.assets.length})</h3>
                    <p className="text-[9px] text-theme-muted mt-0.5 font-medium">Double-click image to inspect original address</p>
                  </div>

                  {data.assets.length === 0 ? (
                    <div className="text-center py-12 text-slate-400 dark:text-slate-500 font-semibold flex flex-col items-center justify-center gap-2">
                      <ImageIcon className="h-7 w-7 opacity-60" />
                      <span>No visual assets located in page context.</span>
                    </div>
                  ) : (
                    <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6 gap-4">
                      {data.assets.map((asset, idx) => (
                        <div 
                          key={idx} 
                          className="group relative rounded-2xl overflow-hidden bg-slate-50 dark:bg-slate-950 border border-slate-200/40 dark:border-slate-800/40 flex flex-col h-40 hover:border-violet-500 dark:hover:border-violet-500 transition-all shadow-sm"
                        >
                          {/* Image Box */}
                          <div className="flex-1 flex items-center justify-center overflow-hidden p-2 relative select-none">
                            <img 
                              src={asset.url} 
                              alt="media asset" 
                              className="max-h-full max-w-full object-contain group-hover:scale-105 transition-transform duration-300 pointer-events-none"
                              loading="lazy"
                            />
                            {/* Hover Actions overlay */}
                            <div className="absolute inset-0 bg-slate-950/40 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center gap-2 z-10">
                              <a 
                                href={asset.url} 
                                target="_blank" 
                                rel="noreferrer" 
                                className="h-8 w-8 rounded-lg bg-white hover:bg-slate-100 text-slate-700 flex items-center justify-center shadow-md active:scale-90 transition-all"
                                title="Open Media Link"
                              >
                                <ExternalLink className="h-4 w-4" />
                              </a>
                              <button
                                onClick={() => handleCopy(asset.url, `asset-${idx}`)}
                                className="h-8 w-8 rounded-lg bg-white hover:bg-slate-100 text-slate-700 flex items-center justify-center shadow-md active:scale-90 transition-all"
                                title="Copy Media Address"
                              >
                                {copySuccess === `asset-${idx}` ? <Check className="h-4 w-4 text-emerald-500" /> : <Copy className="h-4 w-4" />}
                              </button>
                            </div>
                          </div>
                          {/* Asset Name Label */}
                          <div className="p-2.5 bg-white dark:bg-slate-900 border-t border-slate-100 dark:border-slate-800 text-[9px] flex items-center justify-between font-mono shrink-0 select-text">
                            <span className="text-slate-550 dark:text-slate-400 truncate max-w-[80px]" title={asset.url.split('/').pop() || 'image'}>
                              {asset.url.split('/').pop() || 'media'}
                            </span>
                            <span className="text-slate-400 font-bold uppercase text-[8px] bg-slate-105 dark:bg-slate-950 px-1 py-0.5 rounded shrink-0">
                              {asset.type}
                            </span>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

              </div>
            )}

            {/* TAB CONTENT: Export configuration code snippet */}
            {activeTab === 'export' && (
              <div className="p-4 bg-white dark:bg-slate-900 border border-slate-200/60 dark:border-slate-800 rounded-2xl flex flex-col gap-4 shadow-sm">
                <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-3">
                  <div>
                    <h3 className="text-xs font-black text-slate-850 dark:text-slate-205 uppercase tracking-widest">Tailwind Configuration Exporter</h3>
                    <p className="text-[9px] text-theme-muted mt-0.5 font-medium">Export extracted typography and color swatch variables</p>
                  </div>
                  
                  <button
                    onClick={() => handleCopy(generateTailwindConfig(data), 'tailwind-copy')}
                    className="h-8 px-3.5 rounded-lg bg-violet-500/10 hover:bg-violet-500/20 text-violet-605 dark:text-violet-405 font-bold text-xs flex items-center gap-1.5 border border-violet-500/20 active:scale-95 transition-all"
                  >
                    {copySuccess === 'tailwind-copy' ? <Check className="h-4 w-4 text-emerald-500" /> : <Copy className="h-4 w-4" />}
                    <span>{copySuccess === 'tailwind-copy' ? 'Copied Config' : 'Copy Code'}</span>
                  </button>
                </div>
                
                <div className="relative rounded-2xl overflow-hidden border border-slate-200 dark:border-slate-805">
                  <div className="absolute right-3 top-3 select-none flex items-center gap-1.5 bg-slate-900/60 px-2 py-0.5 rounded text-[9px] font-mono text-slate-400">
                    <span className="h-1.5 w-1.5 rounded-full bg-violet-400 animate-pulse" />
                    <span>tailwind.config.js</span>
                  </div>
                  
                  <pre className="p-4 bg-slate-900 text-slate-300 font-mono text-xs overflow-x-auto leading-relaxed max-h-[420px] select-text">
                    {generateTailwindConfig(data)}
                  </pre>
                </div>
              </div>
            )}

          </div>
        ) : null}
      </main>
    </div>
  );
}
