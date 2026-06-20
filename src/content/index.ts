import { ExtensionMessage } from '../types/messaging';
import { SiteScopeDetector } from '../services/detection/detector';
import { getRegistryWindowGlobals } from '../services/detection/registry/loader';

// Reference to collected MAIN world window variables
let injectedPageGlobals: Record<string, any> = {};

// Listen for window message relays from our injected script
window.addEventListener("SITESCOPE_PAGE_VARS_RESULT", (event: any) => {
  if (event.detail) {
    injectedPageGlobals = event.detail;
  }
});

// CSS Inspector variables
let isInspectMode = false;
let highlightOverlay: HTMLDivElement | null = null;

function createHighlightOverlay() {
  if (highlightOverlay) return;
  highlightOverlay = document.createElement("div");
  highlightOverlay.id = "sitescope-highlight-overlay";
  highlightOverlay.style.position = "fixed";
  highlightOverlay.style.pointerEvents = "none";
  highlightOverlay.style.border = "1.5px solid #8b5cf6";
  highlightOverlay.style.backgroundColor = "rgba(139, 92, 246, 0.12)";
  highlightOverlay.style.transition = "all 0.08s ease-out";
  highlightOverlay.style.zIndex = "2147483647"; // Max z-index
  
  const label = document.createElement("div");
  label.id = "sitescope-highlight-label";
  label.style.position = "absolute";
  label.style.bottom = "-20px";
  label.style.left = "0";
  label.style.backgroundColor = "#8b5cf6";
  label.style.color = "#ffffff";
  label.style.fontSize = "9px";
  label.style.fontFamily = "monospace, sans-serif";
  label.style.fontWeight = "bold";
  label.style.padding = "2px 6px";
  label.style.borderRadius = "4px";
  label.style.whiteSpace = "nowrap";
  label.style.boxShadow = "0 2px 5px rgba(0,0,0,0.15)";
  label.style.pointerEvents = "none";
  
  highlightOverlay.appendChild(label);
  document.body.appendChild(highlightOverlay);
}

function removeHighlightOverlay() {
  if (highlightOverlay) {
    highlightOverlay.remove();
    highlightOverlay = null;
  }
}

function updateHighlight(rect: DOMRect, selectorText: string) {
  if (!highlightOverlay) createHighlightOverlay();
  if (highlightOverlay) {
    highlightOverlay.style.top = `${rect.top}px`;
    highlightOverlay.style.left = `${rect.left}px`;
    highlightOverlay.style.width = `${rect.width}px`;
    highlightOverlay.style.height = `${rect.height}px`;
    highlightOverlay.style.display = "block";
    
    const label = highlightOverlay.querySelector("#sitescope-highlight-label") as HTMLDivElement;
    if (label) {
      label.innerText = `${selectorText} | ${Math.round(rect.width)}px × ${Math.round(rect.height)}px`;
      if (rect.top < 30) {
        label.style.bottom = "auto";
        label.style.top = "-20px";
      } else {
        label.style.top = "auto";
        label.style.bottom = "-20px";
      }
    }
  }
}

function getSelector(el: HTMLElement): string {
  if (el.id) return `#${el.id}`;
  let path = el.tagName.toLowerCase();
  if (el.className && typeof el.className === "string") {
    const classes = el.className
      .split(/\s+/)
      .filter(c => c && !c.startsWith('sitescope') && !c.includes('hover') && c.length < 30)
      .slice(0, 3)
      .join('.');
    if (classes) path += `.${classes}`;
  }
  if (el.parentElement && el.parentElement.tagName !== 'BODY' && el.parentElement.tagName !== 'HTML') {
    let parentTag = el.parentElement.tagName.toLowerCase();
    if (el.parentElement.id) {
      parentTag = `#${el.parentElement.id}`;
    } else if (el.parentElement.className && typeof el.parentElement.className === "string") {
      const pClasses = el.parentElement.className.split(/\s+/).filter(c => c && !c.startsWith('sitescope')).slice(0, 1).join('.');
      if (pClasses) parentTag += `.${pClasses}`;
    }
    path = `${parentTag} > ${path}`;
  }
  return path;
}

function getElementStyles(target: HTMLElement) {
  const styles = window.getComputedStyle(target);
  return {
    color: styles.color,
    backgroundColor: styles.backgroundColor,
    
    fontFamily: styles.fontFamily,
    fontSize: styles.fontSize,
    fontWeight: styles.fontWeight,
    lineHeight: styles.lineHeight,
    
    display: styles.display,
    position: styles.position,
    width: styles.width,
    height: styles.height,
    zIndex: styles.zIndex,
    
    border: styles.border,
    borderRadius: styles.borderRadius,
    boxShadow: styles.boxShadow,
    
    paddingTop: styles.paddingTop,
    paddingRight: styles.paddingRight,
    paddingBottom: styles.paddingBottom,
    paddingLeft: styles.paddingLeft,
    marginTop: styles.marginTop,
    marginRight: styles.marginRight,
    marginBottom: styles.marginBottom,
    marginLeft: styles.marginLeft,
    borderTopWidth: styles.borderTopWidth,
    borderRightWidth: styles.borderRightWidth,
    borderBottomWidth: styles.borderBottomWidth,
    borderLeftWidth: styles.borderLeftWidth,

    // Layout Assist properties
    flexDirection: styles.flexDirection,
    flexWrap: styles.flexWrap,
    justifyContent: styles.justifyContent,
    alignItems: styles.alignItems,
    alignContent: styles.alignContent,
    gridTemplateColumns: styles.gridTemplateColumns,
    gridTemplateRows: styles.gridTemplateRows,
    gap: styles.gap || styles.gridGap,
  };
}

let lastHoveredElement: HTMLElement | null = null;
let currentHoveredElement: HTMLElement | null = null;

function compileElementPayload(target: HTMLElement) {
  const rect = target.getBoundingClientRect();
  const selector = getSelector(target);

  // Breadcrumbs: Tag names + classes of target up to body tag
  const breadcrumbs: Array<{ tag: string; selector: string }> = [];
  let current: HTMLElement | null = target;
  while (current && current.tagName !== 'BODY' && current.tagName !== 'HTML') {
    const s = getSelector(current);
    const classes = current.className && typeof current.className === 'string'
      ? current.className
          .split(/\s+/)
          .filter(c => c && !c.startsWith('sitescope') && !c.includes('hover') && c.length < 20)
          .slice(0, 1)
          .map(c => `.${c}`)
          .join('')
      : '';
    breadcrumbs.unshift({
      tag: current.tagName.toLowerCase() + classes,
      selector: s
    });
    current = current.parentElement;
  }

  // Children Color Palette: collect unique colors from element and descendants (up to 2 levels)
  const colors = new Set<string>();
  const elements = [target, ...Array.from(target.querySelectorAll('*')).slice(0, 20)] as HTMLElement[];
  for (const el of elements) {
    if (el.nodeType !== Node.ELEMENT_NODE) continue;
    const computed = window.getComputedStyle(el);
    const c = computed.color;
    const bg = computed.backgroundColor;

    if (c && c !== 'rgba(0, 0, 0, 0)' && c !== 'transparent') {
      colors.add(c);
    }
    if (bg && bg !== 'rgba(0, 0, 0, 0)' && bg !== 'transparent') {
      colors.add(bg);
    }
  }
  const colorPalette = Array.from(colors).slice(0, 8);

  return {
    selector,
    boundingBox: rect,
    computedStyles: getElementStyles(target),
    breadcrumbs,
    colorPalette,
    htmlCode: target.outerHTML.substring(0, 1000)
  };
}

function handleScrollResize() {
  if (!isInspectMode || !currentHoveredElement || !highlightOverlay) return;
  const rect = currentHoveredElement.getBoundingClientRect();
  const selector = getSelector(currentHoveredElement);
  updateHighlight(rect, selector);
}

function handleKeyDown(e: KeyboardEvent) {
  if (e.key === "Escape" && isInspectMode) {
    e.preventDefault();
    e.stopPropagation();
    stopInspectionLocal();
    chrome.runtime.sendMessage({ action: "INSPECTOR_CANCELLED" });
  }
}

function startInspectionLocal() {
  isInspectMode = true;
  chrome.storage.local.set({ isInspecting: true });
  document.addEventListener("mouseover", handleMouseOver);
  document.addEventListener("click", handleMouseClick, true);
  document.addEventListener("keydown", handleKeyDown, true);
  window.addEventListener("scroll", handleScrollResize, { passive: true });
  window.addEventListener("resize", handleScrollResize, { passive: true });
  createHighlightOverlay();
}

function stopInspectionLocal() {
  isInspectMode = false;
  chrome.storage.local.set({ isInspecting: false, lastSelectedElement: null });
  document.removeEventListener("mouseover", handleMouseOver);
  document.removeEventListener("click", handleMouseClick, true);
  document.removeEventListener("keydown", handleKeyDown, true);
  window.removeEventListener("scroll", handleScrollResize);
  window.removeEventListener("resize", handleScrollResize);
  lastHoveredElement = null;
  currentHoveredElement = null;
  removeHighlightOverlay();
}

function handleMouseOver(e: MouseEvent) {
  if (!isInspectMode) return;
  const target = e.target as HTMLElement;
  if (!target || target.id === "sitescope-highlight-overlay" || target.id === "sitescope-highlight-label") return;

  if (target === lastHoveredElement) return;
  lastHoveredElement = target;
  currentHoveredElement = target;

  const rect = target.getBoundingClientRect();
  const selector = getSelector(target);
  updateHighlight(rect, selector);

  chrome.runtime.sendMessage({
    action: "ELEMENT_HOVERED",
    payload: compileElementPayload(target)
  });
}

function handleMouseClick(e: MouseEvent) {
  if (!isInspectMode) return;
  const target = e.target as HTMLElement;
  if (!target || target.id === "sitescope-highlight-overlay" || target.id === "sitescope-highlight-label") return;

  e.preventDefault();
  e.stopPropagation();

  const payload = compileElementPayload(target);

  // Persist locked selection for popup session recovery
  chrome.storage.local.set({ lastSelectedElement: payload });

  chrome.runtime.sendMessage({
    action: "ELEMENT_SELECTED",
    payload
  });
}

// Setup dynamic runtime message router
chrome.runtime.onMessage.addListener((
  message: ExtensionMessage<any>,
  _sender,
  sendResponse
) => {
  const { action, payload } = message;

  switch (action) {
    case "TRIGGER_DOM_SCRAPE": {
      const windowKeysToScan = getRegistryWindowGlobals();
      
      window.dispatchEvent(new CustomEvent("SITESCOPE_GET_PAGE_VARS", {
        detail: { keys: windowKeysToScan }
      }));

      const headers = (payload as any)?.headers || {};

      setTimeout(() => {
        try {
          const analysis = SiteScopeDetector.analyzePage(document, injectedPageGlobals, headers);
          
          sendResponse({
            success: true,
            data: {
              url: window.location.href,
              title: document.title,
              ...analysis
            }
          });
        } catch (e) {
          console.error("[SiteScope Content] Error during page analysis:", e);
          sendResponse({ success: false, error: String(e) });
        }
      }, 50);
      
      return true;
    }

    case "START_INSPECTION": {
      startInspectionLocal();
      sendResponse({ success: true });
      return false;
    }

    case "STOP_INSPECTION": {
      stopInspectionLocal();
      sendResponse({ success: true });
      return false;
    }

    case "SELECT_ELEMENT_BY_SELECTOR": {
      const { selector } = payload;
      const el = document.querySelector(selector) as HTMLElement;
      if (el) {
        currentHoveredElement = el;
        const rect = el.getBoundingClientRect();
        updateHighlight(rect, selector);
        
        const selectionPayload = compileElementPayload(el);
        chrome.storage.local.set({ lastSelectedElement: selectionPayload });
        chrome.runtime.sendMessage({
          action: "ELEMENT_SELECTED",
          payload: selectionPayload
        });
        sendResponse({ success: true });
      } else {
        sendResponse({ success: false, error: "Element not found" });
      }
      return false;
    }

    case "UPDATE_ELEMENT_STYLE": {
      const { selector, styleName, styleValue } = payload;
      const el = document.querySelector(selector) as HTMLElement;
      if (el) {
        el.style[styleName as any] = styleValue;
        
        // Also update stored selection if this element was locked
        chrome.storage.local.get(['lastSelectedElement'], (result) => {
          if (result.lastSelectedElement && result.lastSelectedElement.selector === selector) {
            const updated = { ...result.lastSelectedElement };
            updated.computedStyles[styleName] = styleValue;
            chrome.storage.local.set({ lastSelectedElement: updated });
          }
        });

        sendResponse({ success: true });
      } else {
        sendResponse({ success: false, error: "Element not found" });
      }
      return false;
    }

    default:
      return false;
  }
});

console.log("[SiteScope Content] Script active & monitoring DOM environment with dynamic registry coupling.");
