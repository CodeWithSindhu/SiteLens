import { useEffect, useState } from 'react';
import { WebpageAnalysisData, DetectionResult } from '../types/detection';
import { ALL_TECHNOLOGIES } from '../services/detection/registry/loader';
import { 
  RefreshCw, ChevronRight, Info, 
  ArrowRight, LayoutGrid, Shield, Search,
  Sun, Moon, Globe, Lock, Unlock, AlertTriangle, Cpu, MousePointerClick, Check, Copy
} from 'lucide-react';

type PopupTab = 'technologies' | 'quickAudit' | 'cssInspector';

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
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [data, setData] = useState<WebpageAnalysisData | null>(null);
  const [activeTab, setActiveTab] = useState<PopupTab>('technologies');
  const [searchQuery, setSearchQuery] = useState('');
  const [theme, setTheme] = useState<'light' | 'dark'>('dark');

  // Inspector States
  const [isInspecting, setIsInspecting] = useState(false);
  const [hoveredElement, setHoveredElement] = useState<any | null>(null);
  const [selectedElement, setSelectedElement] = useState<any | null>(null);
  const [copySuccess, setCopySuccess] = useState<string | null>(null);
  const [styleSearchQuery, setStyleSearchQuery] = useState('');

  const handleCopy = (text: string, label: string) => {
    navigator.clipboard.writeText(text);
    setCopySuccess(label);
    setTimeout(() => setCopySuccess(null), 1500);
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
          setError("Unable to connect to service worker.");
          return;
        }

        if (response && response.success) {
          setData(response.data);
        } else {
          setError(response?.error || "Failed to analyze page.");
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

  useEffect(() => {
    if (theme === 'dark') {
      document.documentElement.classList.add('dark');
    } else {
      document.documentElement.classList.remove('dark');
    }
  }, [theme]);

  useEffect(() => {
    // Load initial storage states
    chrome.storage.local.get(['isInspecting', 'lastSelectedElement'], (result) => {
      setIsInspecting(!!result.isInspecting);
      if (result.lastSelectedElement) {
        setSelectedElement(result.lastSelectedElement);
      }
    });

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

    const handleStorageChange = (changes: { [key: string]: chrome.storage.StorageChange }) => {
      if (changes.isInspecting) {
        setIsInspecting(!!changes.isInspecting.newValue);
      }
      if (changes.lastSelectedElement) {
        setSelectedElement(changes.lastSelectedElement.newValue || null);
      }
    };
    chrome.storage.onChanged.addListener(handleStorageChange);

    return () => {
      chrome.runtime.onMessage.removeListener(handleRuntimeMessage);
      chrome.storage.onChanged.removeListener(handleStorageChange);
    };
  }, [selectedElement]);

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
          setSelectedElement(null);
          setHoveredElement(null);
        });
      }
    });
  };

  const toggleTheme = () => {
    const nextTheme = theme === 'dark' ? 'light' : 'dark';
    setTheme(nextTheme);
    chrome.storage.local.set({ theme: nextTheme });
  };

  const openSidepanel = () => {
    chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
      const activeTab = tabs[0];
      if (activeTab && activeTab.id) {
        if ((chrome as any).sidePanel && (chrome as any).sidePanel.open) {
          (chrome as any).sidePanel.open({ tabId: activeTab.id });
          window.close();
        } else {
          alert("Please open Chrome's Side Panel manually from the toolbar dropdown.");
        }
      }
    });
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

  const renderCategoryGrid = (grouped: Record<string, DetectionResult[]>) => {
    const entries = Object.entries(grouped);
    if (entries.length === 0) {
      return (
        <div className="text-center py-12 text-theme-muted text-sm flex flex-col items-center justify-center gap-2">
          <Info className="h-6 w-6 text-theme-muted opacity-60" />
          <span>No stack signatures detected.</span>
        </div>
      );
    }

    return (
      <div className="flex flex-col gap-5">
        {entries.map(([cat, techs]) => (
          <div key={cat} className="flex flex-col gap-2">
            <h3 className="text-[10px] font-black text-violet-600 dark:text-violet-400 uppercase tracking-widest pl-2 border-l-2 border-violet-500/80">
              {cat}
            </h3>
            <ul className="flex flex-col gap-1.5">
              {techs.map((tech, idx) => (
                <li 
                  key={idx} 
                  className="flex items-center gap-3 p-2 bg-slate-100/30 dark:bg-slate-900/40 hover:bg-slate-100/80 dark:hover:bg-slate-800/60 rounded-xl transition-all duration-200 border border-slate-200/40 dark:border-slate-800/40 hover:border-slate-300 dark:hover:border-slate-700 group hover:translate-x-0.5"
                >
                  <TechIcon tech={tech} />
                  <div className="flex flex-col justify-center flex-1 min-w-0 pr-1 gap-0.5">
                    <div className="flex items-baseline justify-between w-full">
                      <span className="text-xs font-bold text-slate-800 dark:text-slate-205 group-hover:text-violet-600 dark:group-hover:text-violet-400 transition-colors truncate">
                        {tech.name}
                      </span>
                      {tech.version && (
                        <span className="text-[9px] text-theme-muted font-mono ml-2 shrink-0 bg-white/60 dark:bg-slate-900/50 border border-slate-200 dark:border-slate-800 px-1.5 py-0.5 rounded-md">
                          v{tech.version}
                        </span>
                      )}
                    </div>
                    {/* Tiny visual confidence bar */}
                    <div className="w-full bg-slate-200/60 dark:bg-slate-800/60 h-1 rounded-full overflow-hidden mt-0.5" title={`Confidence: ${Math.round(tech.confidence * 100)}%`}>
                      <div 
                        className={`h-full rounded-full bg-gradient-to-r from-violet-500 to-indigo-500`} 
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
    );
  };

  return (
    <div className={`w-full h-full bg-theme-main text-theme-main flex flex-col font-sans antialiased shadow-2xl select-none overflow-hidden ${theme === 'dark' ? 'dark' : ''}`}>
      
      {/* Premium Glassmorphic Header */}
      <header className="bg-white/80 dark:bg-slate-900/80 backdrop-blur-md border-b border-slate-200/50 dark:border-slate-800/50 px-4 py-2.5 flex items-center justify-between shadow-sm shrink-0 z-10">
        <div className="flex items-center gap-2.5">
          <img src="/icon-128.png" className="h-8 w-8 object-contain rounded-lg shadow-md shadow-violet-500/10 border border-slate-200/50 dark:border-slate-800/50 bg-white dark:bg-slate-900 p-1" alt="SiteLens" />
          <div>
            <span className="text-xs font-black tracking-widest uppercase text-slate-800 dark:text-white block">SiteLens</span>
            <span className="text-[8px] font-bold text-violet-500 uppercase tracking-widest block -mt-0.5">Scraper Driver</span>
          </div>
        </div>
        
        <div className="flex items-center gap-1.5">
          <button 
            onClick={toggleTheme}
            className="h-7 w-7 rounded-lg bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-100 hover:border-slate-300 dark:hover:border-slate-700 active:scale-95 transition-all flex items-center justify-center"
            title={theme === 'dark' ? 'Switch to Light Mode' : 'Switch to Dark Mode'}
          >
            {theme === 'dark' ? <Sun className="h-3.5 w-3.5" /> : <Moon className="h-3.5 w-3.5" />}
          </button>
          <button 
            onClick={() => fetchAnalysis(true)} 
            className="h-7 w-7 rounded-lg bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-100 hover:border-slate-300 dark:hover:border-slate-700 active:scale-95 transition-all flex items-center justify-center" 
            title="Rescan Page"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
          </button>
        </div>
      </header>

      {/* Tabs Navigation */}
      <div className="bg-white/40 dark:bg-slate-900/30 border-b border-slate-200/30 dark:border-slate-800/30 px-4 py-2 flex items-center justify-between text-xs shrink-0">
        <div className="flex p-0.5 bg-slate-100/80 dark:bg-slate-900/60 rounded-xl border border-slate-200/60 dark:border-slate-800/80">
          <button
            onClick={() => setActiveTab('technologies')}
            className={`py-1.5 px-3 font-bold uppercase tracking-wider text-[10px] transition-all rounded-lg flex items-center gap-1.5 ${
              activeTab === 'technologies'
                ? 'text-violet-600 dark:text-white bg-white dark:bg-slate-900 shadow-sm border border-slate-200/50 dark:border-slate-800/50'
                : 'text-slate-400 hover:text-slate-700 dark:hover:text-slate-300'
            }`}
          >
            <LayoutGrid className="h-3.5 w-3.5" />
            Stack
          </button>
          <button
            onClick={() => setActiveTab('quickAudit')}
            className={`py-1.5 px-3 font-bold uppercase tracking-wider text-[10px] transition-all rounded-lg flex items-center gap-1.5 ${
              activeTab === 'quickAudit'
                ? 'text-violet-600 dark:text-white bg-white dark:bg-slate-900 shadow-sm border border-slate-200/50 dark:border-slate-800/50'
                : 'text-slate-400 hover:text-slate-700 dark:hover:text-slate-300'
            }`}
          >
            <Shield className="h-3.5 w-3.5" />
            Audit
          </button>
          <button
            onClick={() => setActiveTab('cssInspector')}
            className={`py-1.5 px-3 font-bold uppercase tracking-wider text-[10px] transition-all rounded-lg flex items-center gap-1.5 ${
              activeTab === 'cssInspector'
                ? 'text-violet-600 dark:text-white bg-white dark:bg-slate-900 shadow-sm border border-slate-200/50 dark:border-slate-800/50'
                : 'text-slate-400 hover:text-slate-700 dark:hover:text-slate-300'
            }`}
          >
            <MousePointerClick className="h-3.5 w-3.5" />
            Inspect
          </button>
        </div>
        
        <button 
          onClick={openSidepanel}
          className="border border-violet-500/20 text-violet-600 dark:text-violet-400 font-bold text-[9px] uppercase tracking-wider rounded-xl px-3 py-1.5 bg-violet-500/10 hover:bg-violet-500/20 active:scale-95 transition-all flex items-center gap-1 shadow-sm"
        >
          Dashboard
          <ChevronRight className="h-3.5 w-3.5" />
        </button>
      </div>

      {/* Main Content Area */}
      <main className="flex-1 overflow-y-auto bg-slate-50 dark:bg-slate-950 relative">
        {loading ? (
          <div className="absolute inset-0 flex flex-col items-center justify-center p-6 bg-slate-50 dark:bg-slate-950 z-20">
            {/* Visual radar scanning container */}
            <div className="relative h-24 w-24 rounded-full border border-slate-200 dark:border-slate-800 flex items-center justify-center overflow-hidden mb-5 bg-white dark:bg-slate-900 shadow-sm">
              <div className="absolute top-0 left-0 w-full h-[2px] bg-gradient-to-r from-transparent via-violet-500 to-transparent scanning-beam" />
              <Cpu className="h-10 w-10 text-violet-500/60 animate-pulse" />
            </div>
            <p className="text-[10px] text-violet-600 dark:text-violet-400 font-black uppercase tracking-widest animate-pulse">Running Session Scan...</p>
            <p className="text-[9px] text-theme-muted font-mono mt-1 select-none">Analyzing DOM components</p>
          </div>
        ) : error ? (
          <div className="p-6 text-center text-xs flex flex-col items-center justify-center h-full gap-3">
            <div className="h-12 w-12 rounded-full bg-rose-500/10 border border-rose-500/20 flex items-center justify-center mb-1">
              <AlertTriangle className="h-6 w-6 text-rose-500" />
            </div>
            <span className="text-slate-700 dark:text-slate-350 font-medium px-4">{error}</span>
            <button 
              onClick={() => fetchAnalysis(true)} 
              className="mt-2 px-4 py-2 bg-gradient-to-r from-violet-600 to-indigo-600 hover:from-violet-700 hover:to-indigo-700 text-white rounded-xl font-bold transition-all text-xs border border-violet-500 shadow-md active:scale-95"
            >
              Retry Rescan
            </button>
          </div>
        ) : data ? (
          <div className="flex flex-col gap-4 p-4">
            
            {/* Active Target Info Card */}
            <div className="p-3.5 bg-white dark:bg-slate-900 border border-slate-200/70 dark:border-slate-800 rounded-2xl flex items-center gap-3.5 shadow-sm relative overflow-hidden">
              <div className="absolute right-0 top-0 h-16 w-16 bg-violet-600/5 dark:bg-violet-400/5 rounded-bl-full pointer-events-none" />
              
              {/* Domain Favicon or fallback */}
              {(() => {
                const favUrl = getFavicon(data.url);
                return favUrl ? (
                  <div className="h-10 w-10 bg-slate-100 dark:bg-slate-900 rounded-xl border border-slate-200/80 dark:border-slate-800 p-2 flex items-center justify-center shrink-0">
                    <img 
                      src={favUrl} 
                      alt="favicon" 
                      className="h-full w-full object-contain"
                      onError={(e) => { (e.target as HTMLElement).style.display = 'none'; }}
                    />
                  </div>
                ) : (
                  <div className="h-10 w-10 bg-violet-500/10 rounded-xl border border-violet-500/20 p-2 flex items-center justify-center shrink-0">
                    <Globe className="h-5 w-5 text-violet-500" />
                  </div>
                );
              })()}

              <div className="flex flex-col min-w-0 flex-1">
                <div className="flex items-center gap-1.5">
                  <span className="text-[8px] font-black text-emerald-500 dark:text-emerald-400 uppercase tracking-widest bg-emerald-500/10 px-1.5 py-0.5 rounded">
                    Active Scrape
                  </span>
                </div>
                <h3 className="text-xs font-bold text-slate-800 dark:text-slate-100 truncate pr-4 mt-1" title={data.title}>{data.title}</h3>
                <p className="text-[10px] text-theme-muted font-mono truncate select-all">{data.url}</p>
              </div>
            </div>

            {/* TAB CONTENT: Technologies Grid */}
            {activeTab === 'technologies' && (
              <div className="flex flex-col gap-4">
                
                {/* Search Bar */}
                <div className="relative">
                  <input
                    type="text"
                    placeholder="Search signature name or category..."
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    className="w-full pl-9 pr-8 py-2 text-xs bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 focus:border-violet-500 focus:ring-1 focus:ring-violet-500/20 focus:outline-none rounded-xl text-slate-800 dark:text-slate-200 transition-all font-medium shadow-sm"
                  />
                  <Search className="absolute left-3 top-2.5 h-3.5 w-3.5 text-slate-400 dark:text-slate-500" />
                  {searchQuery && (
                    <button 
                      onClick={() => setSearchQuery('')}
                      className="absolute right-2.5 top-2 py-0.5 px-1.5 text-[9px] text-slate-400 hover:text-slate-650 dark:hover:text-slate-200 bg-slate-100 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded"
                    >
                      Clear
                    </button>
                  )}
                </div>

                <div className="p-1">
                  {renderCategoryGrid(getFilteredAndGroupedTechs(data.technologies))}
                </div>
              </div>
            )}

            {/* TAB CONTENT: Quick Audit */}
            {activeTab === 'quickAudit' && (
              <div className="flex flex-col gap-4 text-xs text-theme-muted">
                
                {/* Connection SSL Panel */}
                <div className={`p-4 rounded-2xl border flex items-center justify-between shadow-sm relative overflow-hidden transition-all duration-300 ${
                  data.security?.https 
                    ? 'bg-emerald-500/5 border-emerald-500/25'
                    : 'bg-rose-500/5 border-rose-500/25'
                }`}>
                  <div className="flex items-center gap-3">
                    <div className={`h-10 w-10 rounded-xl flex items-center justify-center ${
                      data.security?.https ? 'bg-emerald-500/15 text-emerald-550' : 'bg-rose-500/15 text-rose-500'
                    }`}>
                      {data.security?.https ? <Lock className="h-5 w-5" /> : <Unlock className="h-5 w-5" />}
                    </div>
                    <div>
                      <h4 className="font-bold text-slate-800 dark:text-slate-100 text-xs">Security Protocol</h4>
                      <p className="text-[10px] text-theme-muted mt-0.5 font-medium">
                        {data.security?.https ? 'Secure HTTPS connection' : 'Plaintext HTTP connection'}
                      </p>
                    </div>
                  </div>
                  <span className={`text-[9px] font-black uppercase tracking-wider px-2 py-1 rounded-lg ${
                    data.security?.https ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-450' : 'bg-rose-500/15 text-rose-600 dark:text-rose-450'
                  }`}>
                    {data.security?.https ? 'Secure' : 'Unsecured'}
                  </span>
                </div>

                {/* Resource Stats Grid */}
                <div className="grid grid-cols-2 gap-3.5">
                  <div className="p-3 bg-white dark:bg-slate-900 border border-slate-200/70 dark:border-slate-800 rounded-2xl flex flex-col shadow-sm">
                    <span className="text-[9px] text-slate-400 dark:text-slate-500 font-bold uppercase tracking-wider block">DOM Hyperlinks</span>
                    <div className="flex items-baseline gap-1 mt-1">
                      <span className="text-xl font-black text-slate-800 dark:text-slate-100 leading-tight">
                        {data.links?.total || 0}
                      </span>
                      <span className="text-[9px] text-slate-400 font-medium">anchors</span>
                    </div>
                  </div>
                  
                  <div className="p-3 bg-white dark:bg-slate-900 border border-slate-200/70 dark:border-slate-800 rounded-2xl flex flex-col shadow-sm">
                    <span className="text-[9px] text-slate-400 dark:text-slate-500 font-bold uppercase tracking-wider block">Alt Warnings</span>
                    <div className="flex items-baseline gap-1 mt-1">
                      <span className={`text-xl font-black leading-tight ${
                        (data.performance?.imagesMissingAlt || 0) > 0 ? 'text-amber-500' : 'text-slate-800 dark:text-slate-100'
                      }`}>
                        {data.performance?.imagesMissingAlt || 0}
                      </span>
                      <span className="text-[9px] text-slate-405 font-medium">images</span>
                    </div>
                  </div>
                </div>

                {/* Headings segmented distribution bar chart */}
                {data.seo && (
                  <div className="p-4 bg-white dark:bg-slate-900 border border-slate-200/70 dark:border-slate-800 rounded-2xl flex flex-col gap-3 shadow-sm">
                    <span className="text-[9px] text-slate-400 dark:text-slate-500 font-bold uppercase tracking-wider block">Headings Distribution</span>
                    
                    {(() => {
                      const headings = data.seo.headings;
                      const h1 = headings.h1 || 0;
                      const h2 = headings.h2 || 0;
                      const h3 = headings.h3 || 0;
                      const h4 = headings.h4 || 0;
                      const h5 = headings.h5 || 0;
                      const h6 = headings.h6 || 0;
                      const total = h1 + h2 + h3 + h4 + h5 + h6;

                      if (total === 0) {
                        return (
                          <div className="text-center py-2 text-[10px] text-slate-400 dark:text-slate-500 font-medium">
                            No heading tags detected in document structure.
                          </div>
                        );
                      }

                      return (
                        <div className="flex flex-col gap-3">
                          {/* Segmented bar */}
                          <div className="h-2.5 w-full bg-slate-100 dark:bg-slate-950 rounded-full flex overflow-hidden border border-slate-200/40 dark:border-slate-900">
                            {h1 > 0 && <div className="bg-violet-500" style={{ width: `${(h1 / total) * 100}%` }} title={`H1: ${h1}`} />}
                            {h2 > 0 && <div className="bg-indigo-500" style={{ width: `${(h2 / total) * 100}%` }} title={`H2: ${h2}`} />}
                            {h3 > 0 && <div className="bg-cyan-500" style={{ width: `${(h3 / total) * 100}%` }} title={`H3: ${h3}`} />}
                            {h4 > 0 && <div className="bg-emerald-500" style={{ width: `${(h4 / total) * 100}%` }} title={`H4: ${h4}`} />}
                            {h5 > 0 && <div className="bg-amber-500" style={{ width: `${(h5 / total) * 100}%` }} title={`H5: ${h5}`} />}
                            {h6 > 0 && <div className="bg-rose-500" style={{ width: `${(h6 / total) * 100}%` }} title={`H6: ${h6}`} />}
                          </div>

                          {/* Legend / details */}
                          <div className="grid grid-cols-6 gap-1 font-mono text-[9px] text-slate-500 dark:text-slate-400">
                            {[
                              { label: 'H1', count: h1, bg: 'bg-violet-500' },
                              { label: 'H2', count: h2, bg: 'bg-indigo-500' },
                              { label: 'H3', count: h3, bg: 'bg-cyan-500' },
                              { label: 'H4', count: h4, bg: 'bg-emerald-500' },
                              { label: 'H5', count: h5, bg: 'bg-amber-500' },
                              { label: 'H6', count: h6, bg: 'bg-rose-500' }
                            ].map((hItem) => (
                              <div key={hItem.label} className="flex flex-col items-center p-1 bg-slate-100 dark:bg-slate-950 border border-slate-200/30 dark:border-slate-800 rounded-lg">
                                <div className="flex items-center gap-1 font-bold">
                                  <span className={`h-1.5 w-1.5 rounded-full ${hItem.bg}`} />
                                  <span>{hItem.label}</span>
                                </div>
                                <span className="text-[10px] font-black text-slate-700 dark:text-slate-300 mt-0.5">{hItem.count}</span>
                              </div>
                            ))}
                          </div>
                        </div>
                      );
                    })()}
                  </div>
                )}
              </div>
            )}

            {/* TAB CONTENT: CSS Element Inspector */}
            {activeTab === 'cssInspector' && (
              <div className="flex flex-col gap-4 text-xs text-theme-muted">
                
                {/* Inspect Mode Panel Controller */}
                <div className={`p-3.5 rounded-2xl border flex items-center justify-between gap-4 shadow-sm transition-all duration-300 ${
                  isInspecting 
                    ? 'bg-violet-500/5 border-violet-500/25 dark:bg-violet-500/5 dark:border-violet-500/10'
                    : 'bg-white border-slate-200 dark:bg-slate-900 dark:border-slate-800'
                }`}>
                  <div className="flex items-center gap-2.5">
                    <div className={`h-8 w-8 rounded-lg flex items-center justify-center shrink-0 ${
                      isInspecting ? 'bg-violet-500/15 text-violet-600 dark:text-violet-400 animate-pulse' : 'bg-slate-100 text-slate-400 dark:bg-slate-800'
                    }`}>
                      <MousePointerClick className="h-4.5 w-4.5" />
                    </div>
                    <div className="flex flex-col">
                      <h4 className="font-bold text-slate-800 dark:text-slate-100 text-xs">Live CSS Inspector</h4>
                      <span className="text-[9px] text-theme-muted mt-0.5 font-medium">
                        {isInspecting ? 'Highlighting active target...' : 'Inspector is currently idle'}
                      </span>
                    </div>
                  </div>

                  <button 
                    onClick={isInspecting ? stopWebpageInspection : startWebpageInspection}
                    className={`px-3 py-1.5 rounded-lg font-bold transition-all text-[10px] uppercase tracking-wider shadow active:scale-95 flex items-center gap-1 ${
                      isInspecting 
                        ? 'bg-rose-500 hover:bg-rose-600 text-white border border-rose-500'
                        : 'bg-gradient-to-r from-violet-600 to-indigo-600 hover:from-violet-700 hover:to-indigo-700 text-white border border-violet-500'
                    }`}
                  >
                    {isInspecting ? 'Stop' : 'Start'}
                  </button>
                </div>

                {/* Scraped Result view block */}
                {!(selectedElement || hoveredElement) ? (
                  <div className="text-center py-10 text-slate-400 bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/50 dark:border-slate-800/50 flex flex-col items-center justify-center gap-2 shadow-sm">
                    <MousePointerClick className="h-7 w-7 text-slate-300 dark:text-slate-700 animate-bounce" />
                    <span className="font-bold text-xs mt-1">
                      {isInspecting ? 'Move Mouse Over Page Elements' : 'CSS Inspector is Idle'}
                    </span>
                    <p className="text-[9px] text-slate-400 max-w-[240px] leading-relaxed">
                      {isInspecting 
                        ? 'Move your cursor onto components on the active web page tab to inspect styles.' 
                        : 'Click "Start" above to begin web page computed style extraction.'}
                    </p>
                  </div>
                ) : (
                  (() => {
                    const activeEl = selectedElement || hoveredElement;
                    const styles = activeEl.computedStyles;
                    const isLocked = !!selectedElement;

                    return (
                      <div className="flex flex-col gap-3.5 animate-in fade-in duration-200">
                        
                        {/* Selector Header Card */}
                        <div className="p-3 bg-white dark:bg-slate-900 border border-slate-200/60 dark:border-slate-800 rounded-2xl flex flex-col gap-2 shadow-sm">
                          <div className="flex items-center justify-between">
                            <span className="text-[8px] font-black text-violet-600 dark:text-violet-400 uppercase tracking-widest">
                              {isLocked ? '🔒 Locked Selection' : '⚡ Live Scanned Node'}
                            </span>
                            {isLocked && (
                              <button 
                                onClick={() => setSelectedElement(null)}
                                className="text-[8px] font-black text-rose-500 hover:underline uppercase"
                              >
                                Unlock
                              </button>
                            )}
                          </div>
                          <div className="p-2 bg-slate-50 dark:bg-slate-950 border border-slate-200/40 dark:border-slate-800/60 rounded-lg font-mono text-[10px] text-violet-600 dark:text-violet-400 font-bold select-all break-all leading-normal">
                            {activeEl.selector}
                          </div>

                          {/* DOM Hierarchy Breadcrumbs */}
                          {activeEl.breadcrumbs && activeEl.breadcrumbs.length > 0 && (
                            <div className="mt-2 border-t border-slate-100 dark:border-slate-805 pt-2 flex flex-wrap gap-1 items-center text-[9px] font-medium text-slate-500 select-none">
                              <span className="text-[7.5px] font-bold uppercase tracking-wider text-slate-400 mr-0.5">Hierarchy:</span>
                              <div className="flex flex-wrap gap-0.5 items-center">
                                {activeEl.breadcrumbs.map((crumb: any, idx: number) => (
                                  <div key={idx} className="flex items-center gap-0.5">
                                    {idx > 0 && <span className="text-slate-350 dark:text-slate-700 font-bold text-[7px]">›</span>}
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
                                      className="px-1 py-0.5 bg-slate-100/60 hover:bg-violet-100 dark:bg-slate-950/45 dark:hover:bg-violet-900/20 text-slate-600 hover:text-violet-650 dark:text-slate-400 dark:hover:text-violet-400 rounded transition-colors text-[8.5px] font-mono font-bold"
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

                        {/* Interactive Box Model Diagram */}
                        <div className="p-3 bg-white dark:bg-slate-900 border border-slate-200/60 dark:border-slate-800 rounded-2xl flex flex-col gap-2.5 shadow-sm select-none">
                          <span className="text-[8px] text-slate-400 dark:text-slate-500 font-bold uppercase tracking-wider block">Box Model Dimensions</span>
                          
                          <div className="flex items-center justify-center p-2 bg-slate-50 dark:bg-slate-955 rounded-xl border border-slate-200/40 dark:border-slate-800/60 font-mono text-[8px] w-full">
                            {/* Margin Box */}
                            <div className="relative border border-dashed border-amber-600/40 bg-amber-500/5 p-4 rounded-md flex flex-col items-center justify-center w-full min-h-[100px]">
                              <span className="absolute top-0.5 left-1 text-[7px] text-amber-600 dark:text-amber-500 font-bold uppercase">Margin</span>
                              <span className="absolute top-0.5">{styles.marginTop || '0px'}</span>
                              <span className="absolute bottom-0.5">{styles.marginBottom || '0px'}</span>
                              <span className="absolute left-0.5">{styles.marginLeft || '0px'}</span>
                              <span className="absolute right-0.5">{styles.marginRight || '0px'}</span>

                              {/* Border Box */}
                              <div className="relative border border-amber-500/25 bg-yellow-500/5 p-3 rounded flex flex-col items-center justify-center w-full h-full">
                                <span className="absolute top-0.5 left-1 text-[7px] text-yellow-600 dark:text-yellow-500 font-bold uppercase">Border</span>
                                <span className="absolute top-0.5">{styles.borderTopWidth || '0px'}</span>
                                <span className="absolute bottom-0.5">{styles.borderBottomWidth || '0px'}</span>
                                <span className="absolute left-0.5">{styles.borderLeftWidth || '0px'}</span>
                                <span className="absolute right-0.5">{styles.borderRightWidth || '0px'}</span>

                                {/* Padding Box */}
                                <div className="relative border border-emerald-500/30 bg-emerald-500/5 p-3 rounded flex flex-col items-center justify-center w-full h-full">
                                  <span className="absolute top-0.5 left-1 text-[7px] text-emerald-600 dark:text-emerald-500 font-bold uppercase">Padding</span>
                                  <span className="absolute top-0.5">{styles.paddingTop || '0px'}</span>
                                  <span className="absolute bottom-0.5">{styles.paddingBottom || '0px'}</span>
                                  <span className="absolute left-0.5">{styles.paddingLeft || '0px'}</span>
                                  <span className="absolute right-0.5">{styles.paddingRight || '0px'}</span>

                                  {/* Width x Height Center Box */}
                                  <div className="bg-slate-200/60 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 px-1.5 py-0.5 rounded text-[8px] font-black text-slate-800 dark:text-slate-100 shadow-sm">
                                    {styles.width} × {styles.height}
                                  </div>
                                </div>
                              </div>
                            </div>
                          </div>
                        </div>

                        {/* Flex/Grid Visual Assist Card */}
                        {(styles.display === 'flex' || styles.display === 'grid' || styles.display === 'inline-flex' || styles.display === 'inline-grid') && (
                          <div className="p-3 bg-white dark:bg-slate-900 border border-slate-200/60 dark:border-slate-800 rounded-2xl flex flex-col gap-2 shadow-sm select-none">
                            <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-805 pb-1 flex-wrap">
                              <span className="text-[8px] text-violet-605 dark:text-violet-400 font-black uppercase tracking-wider block">
                                ⚡ Layout Assist ({styles.display})
                              </span>
                              <span className="text-[7px] font-bold uppercase tracking-widest text-slate-400 bg-slate-50 dark:bg-slate-950 px-1 py-0.5 rounded border border-slate-150/60 dark:border-slate-805/60">
                                Active
                              </span>
                            </div>

                            <div className="grid grid-cols-2 gap-1.5 text-[9px] mt-0.5">
                              {styles.display.includes('flex') ? (
                                <>
                                  <div className="flex flex-col gap-0.5 p-1 bg-slate-50 dark:bg-slate-950 rounded border border-slate-100 dark:border-slate-850">
                                    <span className="text-[7px] font-bold uppercase text-slate-400 tracking-wider">Direction</span>
                                    <span className="font-mono text-slate-700 dark:text-slate-350 font-bold">{styles.flexDirection || 'row'}</span>
                                  </div>
                                  <div className="flex flex-col gap-0.5 p-1 bg-slate-50 dark:bg-slate-955 rounded border border-slate-100 dark:border-slate-850">
                                    <span className="text-[7px] font-bold uppercase text-slate-400 tracking-wider">Wrap</span>
                                    <span className="font-mono text-slate-700 dark:text-slate-350 font-bold">{styles.flexWrap || 'nowrap'}</span>
                                  </div>
                                  <div className="flex flex-col gap-0.5 p-1 bg-slate-50 dark:bg-slate-955 rounded border border-slate-100 dark:border-slate-850 col-span-2">
                                    <span className="text-[7px] font-bold uppercase text-slate-400 tracking-wider">Justify Content</span>
                                    <span className="font-mono text-slate-700 dark:text-slate-355 font-bold truncate">{styles.justifyContent || 'normal'}</span>
                                  </div>
                                  <div className="flex flex-col gap-0.5 p-1 bg-slate-50 dark:bg-slate-955 rounded border border-slate-100 dark:border-slate-850 col-span-2">
                                    <span className="text-[7px] font-bold uppercase text-slate-400 tracking-wider">Align Items</span>
                                    <span className="font-mono text-slate-700 dark:text-slate-355 font-bold truncate">{styles.alignItems || 'normal'}</span>
                                  </div>
                                </>
                              ) : (
                                <>
                                  <div className="flex flex-col gap-0.5 p-1 bg-slate-50 dark:bg-slate-955 rounded border border-slate-100 dark:border-slate-850 col-span-2">
                                    <span className="text-[7px] font-bold uppercase text-slate-400 tracking-wider">Grid Columns</span>
                                    <span className="font-mono text-slate-700 dark:text-slate-300 font-bold truncate" title={styles.gridTemplateColumns}>{styles.gridTemplateColumns || 'none'}</span>
                                  </div>
                                  <div className="flex flex-col gap-0.5 p-1 bg-slate-50 dark:bg-slate-955 rounded border border-slate-100 dark:border-slate-850 col-span-2">
                                    <span className="text-[7px] font-bold uppercase text-slate-400 tracking-wider">Grid Rows</span>
                                    <span className="font-mono text-slate-700 dark:text-slate-300 font-bold truncate" title={styles.gridTemplateRows}>{styles.gridTemplateRows || 'none'}</span>
                                  </div>
                                  <div className="flex flex-col gap-0.5 p-1 bg-slate-50 dark:bg-slate-955 rounded border border-slate-100 dark:border-slate-850 col-span-2">
                                    <span className="text-[7px] font-bold uppercase text-slate-400 tracking-wider">Gap / Grid Gap</span>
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
                            <div className="p-3 bg-white dark:bg-slate-900 border border-slate-200/60 dark:border-slate-800 rounded-2xl flex items-center justify-between shadow-sm select-none">
                              <div className="flex flex-col gap-0.5">
                                <span className="text-[8px] text-slate-400 dark:text-slate-500 font-bold uppercase tracking-wider block">Contrast Ratio</span>
                                <span className="text-xs font-black text-slate-855 dark:text-slate-100 font-mono">
                                  {ratio.toFixed(2)} : 1
                                </span>
                              </div>
                              <span className={`text-[8px] font-black uppercase px-2 py-1 rounded-lg border ${statusColor}`}>
                                {rating}
                              </span>
                            </div>
                          );
                        })()}

                        {/* Extracted Color Palette Card */}
                        {activeEl.colorPalette && activeEl.colorPalette.length > 0 && (
                          <div className="p-3 bg-white dark:bg-slate-900 border border-slate-200/60 dark:border-slate-800 rounded-2xl flex flex-col gap-2 shadow-sm">
                            <div className="flex items-center justify-between">
                              <span className="text-[8px] text-slate-400 dark:text-slate-500 font-bold uppercase tracking-wider block">Node Color Palette</span>
                              <span className="text-[7px] text-slate-450 uppercase tracking-widest font-mono font-bold">click color</span>
                            </div>
                            <div className="flex flex-wrap gap-1.5 mt-0.5">
                              {activeEl.colorPalette.map((color: string, idx: number) => (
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
                                  className="h-6 w-6 rounded-lg border border-slate-200/60 dark:border-slate-805 shadow-sm active:scale-90 hover:scale-105 transition-all relative group flex items-center justify-center shrink-0 cursor-pointer overflow-hidden"
                                  style={{ backgroundColor: color }}
                                  title={`Copy ${color}`}
                                >
                                  <span className="absolute inset-0 bg-black/10 opacity-0 group-hover:opacity-100 transition-opacity" />
                                  {copySuccess === `copy-color-${idx}` ? (
                                    <Check className="h-2.5 w-2.5 text-white mix-blend-difference" />
                                  ) : (
                                    <Copy className="h-2.5 w-2.5 text-white mix-blend-difference opacity-0 group-hover:opacity-100 transition-opacity" />
                                  )}
                                </button>
                              ))}
                            </div>
                          </div>
                        )}

                        {/* Tailwind CSS Classes Converter */}
                        <div className="p-3 bg-white dark:bg-slate-900 border border-slate-200/60 dark:border-slate-800 rounded-2xl flex flex-col gap-2.5 shadow-sm">
                          <div className="flex items-center justify-between">
                            <span className="text-[8px] text-slate-400 dark:text-slate-500 font-bold uppercase tracking-wider block">Tailwind Utility Classes</span>
                            <button
                              onClick={() => handleCopy(convertToTailwind(styles), 'copy-tailwind')}
                              className="text-[9px] text-violet-650 dark:text-violet-400 font-bold hover:underline flex items-center gap-1.5"
                            >
                              {copySuccess === 'copy-tailwind' ? <Check className="h-3 w-3 text-emerald-500" /> : <Copy className="h-3 w-3" />}
                              <span>{copySuccess === 'copy-tailwind' ? 'Copied' : 'Copy Classes'}</span>
                            </button>
                          </div>
                          <div className="p-2.5 bg-slate-50 dark:bg-slate-950 border border-slate-200/40 dark:border-slate-800/40 rounded-xl font-mono text-[9px] text-slate-700 dark:text-slate-355 font-bold break-all leading-normal select-all">
                            {convertToTailwind(styles)}
                          </div>
                        </div>

                        {/* Live CSS Style Tweaker (only for locked/selected elements) */}
                        {isLocked && (
                          <div className="p-3 bg-white dark:bg-slate-900 border border-slate-200/60 dark:border-slate-800 rounded-2xl flex flex-col gap-3 shadow-sm select-none">
                            <span className="text-[8px] text-slate-400 dark:text-slate-500 font-bold uppercase tracking-wider block">Interactive Style Tweaker</span>
                            
                            <div className="flex flex-col gap-2 text-[10px]">
                              {/* Font Size slider */}
                              <div className="flex flex-col gap-1">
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
                              <div className="flex flex-col gap-1 mt-1">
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
                              <div className="flex flex-col gap-1 mt-1">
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
                              <div className="flex items-center justify-between gap-3 mt-1.5 pt-1.5 border-t border-slate-100 dark:border-slate-805">
                                <span className="font-bold text-slate-500">Text Color</span>
                                <input 
                                  type="color" 
                                  value={styles.color.startsWith('rgb') ? (() => {
                                    const rgb = parseRGB(styles.color);
                                    if (!rgb) return '#000000';
                                    return '#' + rgb.map(x => x.toString(16).padStart(2, '0')).join('');
                                  })() : '#000000'}
                                  onChange={(e) => updateElementStyleOnPage(activeEl.selector, 'color', e.target.value)}
                                  className="h-6 w-10 border border-slate-200 dark:border-slate-750 bg-transparent rounded cursor-pointer"
                                />
                              </div>

                              {/* Background Color picker */}
                              <div className="flex items-center justify-between gap-3 mt-1">
                                <span className="font-bold text-slate-500">Background Color</span>
                                <input 
                                  type="color" 
                                  value={styles.backgroundColor.startsWith('rgb') ? (() => {
                                    const rgb = parseRGB(styles.backgroundColor);
                                    if (!rgb) return '#ffffff';
                                    return '#' + rgb.map(x => x.toString(16).padStart(2, '0')).join('');
                                  })() : '#ffffff'}
                                  onChange={(e) => updateElementStyleOnPage(activeEl.selector, 'backgroundColor', e.target.value)}
                                  className="h-6 w-10 border border-slate-200 dark:border-slate-750 bg-transparent rounded cursor-pointer"
                                />
                              </div>
                            </div>
                          </div>
                        )}

                        {/* Styles Categories Group */}
                        <div className="p-3 bg-white dark:bg-slate-900 border border-slate-200/60 dark:border-slate-800 rounded-2xl flex flex-col gap-3 shadow-sm text-[11px]">
                          
                          {/* Filter Search Input */}
                          <div className="relative">
                            <input
                              type="text"
                              placeholder="Filter computed style rules..."
                              value={styleSearchQuery}
                              onChange={(e) => setStyleSearchQuery(e.target.value)}
                              className="w-full pl-7 pr-10 py-1 text-[10px] bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-855 focus:border-violet-500 focus:ring-1 focus:ring-violet-500/10 focus:outline-none rounded-xl text-slate-755 dark:text-slate-350 font-semibold shadow-sm transition-all"
                            />
                            <Search className="absolute left-2.5 top-2 h-3.5 w-3.5 text-slate-400 dark:text-slate-500" />
                            {styleSearchQuery && (
                              <button 
                                onClick={() => setStyleSearchQuery('')}
                                className="absolute right-2 top-1 py-0.5 px-1.5 text-[8px] text-slate-450 hover:text-slate-600 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded font-bold"
                              >
                                Clear
                              </button>
                            )}
                          </div>

                          {(() => {
                            const typography = getStyleGroup(styles, 'typography').filter((st: any) => 
                              st.name.toLowerCase().includes(styleSearchQuery.toLowerCase()) || 
                              (st.value || '').toLowerCase().includes(styleSearchQuery.toLowerCase())
                            );
                            const layout = getStyleGroup(styles, 'layout').filter((st: any) => 
                              st.name.toLowerCase().includes(styleSearchQuery.toLowerCase()) || 
                              (st.value || '').toLowerCase().includes(styleSearchQuery.toLowerCase())
                            );
                            const box = getStyleGroup(styles, 'box').filter((st: any) => 
                              st.name.toLowerCase().includes(styleSearchQuery.toLowerCase()) || 
                              (st.value || '').toLowerCase().includes(styleSearchQuery.toLowerCase())
                            );

                            if (typography.length === 0 && layout.length === 0 && box.length === 0) {
                              return (
                                <div className="text-center py-4 text-[10px] font-bold text-slate-400 dark:text-slate-500 flex flex-col items-center justify-center gap-1">
                                  <span>No styles match filter query</span>
                                </div>
                              );
                            }

                            return (
                              <>
                                {/* Typography */}
                                {typography.length > 0 && (
                                  <div className="flex flex-col gap-1.5">
                                    <h4 className="text-[8px] font-black text-violet-600 dark:text-violet-400 uppercase tracking-widest pl-1 border-l-2 border-violet-500">Typography</h4>
                                    <div className="grid grid-cols-1 gap-1">
                                      {typography.map((st: any) => (
                                        <div key={st.key} className="flex items-center justify-between p-1.5 bg-slate-50 dark:bg-slate-950 border border-slate-200/30 dark:border-slate-800/30 rounded-lg">
                                          <span className="text-slate-450 dark:text-slate-500 font-bold text-[9px]">{st.name}</span>
                                          {renderStyleValue(st.value)}
                                        </div>
                                      ))}
                                    </div>
                                  </div>
                                )}

                                {/* Layout */}
                                {layout.length > 0 && (
                                  <div className="flex flex-col gap-1.5">
                                    <h4 className="text-[8px] font-black text-violet-600 dark:text-violet-400 uppercase tracking-widest pl-1 border-l-2 border-violet-500">Layout & Placement</h4>
                                    <div className="grid grid-cols-1 gap-1">
                                      {layout.map((st: any) => (
                                        <div key={st.key} className="flex items-center justify-between p-1.5 bg-slate-50 dark:bg-slate-955 border border-slate-200/30 dark:border-slate-800/30 rounded-lg">
                                          <span className="text-slate-450 dark:text-slate-500 font-bold text-[9px]">{st.name}</span>
                                          {renderStyleValue(st.value)}
                                        </div>
                                      ))}
                                    </div>
                                  </div>
                                )}

                                {/* Box borders */}
                                {box.length > 0 && (
                                  <div className="flex flex-col gap-1.5">
                                    <h4 className="text-[8px] font-black text-violet-600 dark:text-violet-400 uppercase tracking-widest pl-1 border-l-2 border-violet-500">Box & Borders</h4>
                                    <div className="grid grid-cols-1 gap-1">
                                      {box.map((st: any) => (
                                        <div key={st.key} className="flex items-center justify-between p-1.5 bg-slate-50 dark:bg-slate-955 border border-slate-200/30 dark:border-slate-800/30 rounded-lg">
                                          <span className="text-slate-450 dark:text-slate-500 font-bold text-[9px]">{st.name}</span>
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
                        <div className="p-3 bg-white dark:bg-slate-900 border border-slate-200/60 dark:border-slate-800 rounded-2xl flex flex-col gap-2.5 shadow-sm">
                          <div className="flex items-center justify-between flex-wrap gap-2">
                            <span className="text-[8px] text-slate-400 dark:text-slate-500 font-bold uppercase tracking-wider block">Generated Codes</span>
                            <div className="flex items-center gap-2">
                              <button
                                onClick={() => handleCopy(getStyleBlockString(styles), 'copy-css-rules')}
                                className="text-[9px] text-violet-605 dark:text-violet-400 font-bold hover:underline flex items-center gap-1"
                              >
                                {copySuccess === 'copy-css-rules' ? <Check className="h-3 w-3 text-emerald-500" /> : <Copy className="h-3 w-3" />}
                                <span>{copySuccess === 'copy-css-rules' ? 'Copied CSS' : 'CSS'}</span>
                              </button>
                              <span className="text-slate-200 dark:text-slate-800">|</span>
                              <button
                                onClick={() => handleCopy(getStyledComponentString(activeEl.selector, styles), 'copy-styled-comp')}
                                className="text-[9px] text-violet-650 dark:text-violet-400 font-bold hover:underline flex items-center gap-1"
                              >
                                {copySuccess === 'copy-styled-comp' ? <Check className="h-3 w-3 text-emerald-500" /> : <Copy className="h-3 w-3" />}
                                <span>{copySuccess === 'copy-styled-comp' ? 'Copied Styled' : 'Styled'}</span>
                              </button>
                            </div>
                          </div>
                          
                          <pre className="p-2 bg-slate-900 text-slate-305 font-mono text-[9px] rounded-lg border border-slate-800 overflow-x-auto leading-relaxed select-text max-h-24">
                            {activeEl.selector.split(' > ').pop() || 'element'} {'{\n'}{getStyleBlockString(styles)}{'\n}'}
                          </pre>

                          {/* Show selected HTML Code (if Locked click state is active) */}
                          {isLocked && activeEl.htmlCode && (
                            <div className="mt-1 flex flex-col gap-1.5 border-t border-slate-100 dark:border-slate-805 pt-2">
                              <div className="flex items-center justify-between">
                                <span className="text-[8px] font-black text-slate-450 dark:text-slate-500 uppercase tracking-wider block">Selected HTML Segment</span>
                                <button
                                  onClick={() => handleCopy(activeEl.htmlCode || '', 'copy-html')}
                                  className="text-[9px] text-violet-600 dark:text-violet-450 font-bold hover:underline flex items-center gap-1"
                                >
                                  {copySuccess === 'copy-html' ? <Check className="h-3 w-3 text-emerald-500" /> : <Copy className="h-3 w-3" />}
                                  <span>{copySuccess === 'copy-html' ? 'Copied HTML' : 'Copy HTML'}</span>
                                </button>
                              </div>
                              <pre className="p-2 bg-slate-955 text-slate-450 font-mono text-[9px] rounded-lg border border-slate-900 overflow-x-auto leading-relaxed select-text max-h-20 truncate">
                                {activeEl.htmlCode}
                              </pre>
                            </div>
                          )}
                        </div>

                      </div>
                    );
                  })()
                )}
              </div>
            )}
          </div>
        ) : null}
      </main>

      {/* Premium Dashboard Footer trigger */}
      <footer 
        onClick={openSidepanel} 
        className="bg-white hover:bg-slate-50 dark:bg-slate-900 dark:hover:bg-slate-800 border-t border-slate-200/60 dark:border-slate-800 px-4 py-3 flex justify-between items-center text-[10px] text-slate-500 hover:text-violet-600 dark:text-slate-405 dark:hover:text-violet-400 font-black uppercase tracking-widest cursor-pointer transition-colors duration-200 shrink-0 group relative overflow-hidden"
      >
        <div className="absolute left-0 top-0 h-[1px] w-full bg-gradient-to-r from-transparent via-violet-500/40 to-transparent opacity-0 group-hover:opacity-100 transition-opacity" />
        <span>Open Advanced Auditing Dashboard</span>
        <div className="flex items-center gap-0.5">
          <span className="text-[9px] opacity-0 group-hover:opacity-100 translate-x-2 group-hover:translate-x-0 transition-all duration-300 font-bold">Launch</span>
          <ArrowRight className="h-4 w-4 transform group-hover:translate-x-1 transition-transform duration-300 text-violet-500" />
        </div>
      </footer>
    </div>
  );
}
