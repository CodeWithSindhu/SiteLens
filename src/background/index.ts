import { ExtensionMessage } from '../types/messaging';

// No in-memory map cache is used to prevent service worker suspension data loss.
// All cached analysis results and intercepted headers are stored in chrome.storage.local.

// Initialize extension events
chrome.runtime.onInstalled.addListener(() => {
  console.log("[SiteScope Background] Service worker initialized successfully.");
  
  // Set default configurations
  chrome.storage.local.set({
    theme: "dark",
    autoScan: true,
    exportFormat: "tailwind"
  });
});

// Configure Side Panel behavior
if ((chrome as any).sidePanel && (chrome as any).sidePanel.setProperties) {
  // Can assign default sidepanel properties if needed
}

// 1. Intercept and cache HTTP response headers for main webpage documents
if (chrome.webRequest && chrome.webRequest.onHeadersReceived) {
  try {
    chrome.webRequest.onHeadersReceived.addListener(
      (details) => {
        // Only track main document frames and valid active tabs
        if (details.tabId < 0 || details.type !== 'main_frame') return;

        const headers: Record<string, string> = {};
        if (details.responseHeaders) {
          for (const header of details.responseHeaders) {
            if (header.name && header.value !== undefined) {
              headers[header.name.toLowerCase()] = header.value;
            }
          }
        }

        // Cache or overwrite the main frame headers for this tab in chrome.storage.local
        const headersKey = `headers_${details.tabId}`;
        chrome.storage.local.set({ [headersKey]: headers });
      },
      { urls: ["<all_urls>"] },
      ["responseHeaders", "extraHeaders"]
    );
  } catch (err) {
    console.warn("[SiteScope Background] Header interception registration failed:", err);
  }
}

// Global runtime message coordination router
chrome.runtime.onMessage.addListener((
  message: ExtensionMessage<any>,
  _sender,
  sendResponse
) => {
  const { action, payload } = message;

  switch (action) {
    case "GET_TECH_STACK": {
      const forceRefresh = (payload as any)?.forceRefresh;

      // Query the active tab id
      chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
        const activeTab = tabs[0];
        if (!activeTab || !activeTab.id) {
          sendResponse({ success: false, error: "No active tab identified." });
          return;
        }

        const tabId = activeTab.id;
        const analysisKey = `analysis_${tabId}`;
        const headersKey = `headers_${tabId}`;

        // Retrieve both cached analysis and headers from storage asynchronously
        chrome.storage.local.get([analysisKey, headersKey], (result) => {
          const cachedAnalysis = result[analysisKey];
          const tabHeaders = result[headersKey] || {};

          if (!forceRefresh && cachedAnalysis) {
            sendResponse({ success: true, data: cachedAnalysis });
            return;
          }

          // Send scrape request to the content script of the active tab, passing headers
          chrome.tabs.sendMessage(
            tabId,
            {
              action: "TRIGGER_DOM_SCRAPE",
              payload: { 
                options: { assets: true, cssVars: true },
                headers: tabHeaders
              }
            },
            (response) => {
              if (chrome.runtime.lastError) {
                console.warn("[SiteScope Background] Content script messaging failed:", chrome.runtime.lastError);
                sendResponse({
                  success: false,
                  error: "Target webpage is not accessible. (Try reloading the tab)"
                });
                return;
              }

              if (response && response.success) {
                // Cache analysis result in storage
                chrome.storage.local.set({ [analysisKey]: response.data }, () => {
                  sendResponse({ success: true, data: response.data });
                });
              } else {
                sendResponse({
                  success: false,
                  error: response?.error || "Failed to analyze page contents."
                });
              }
            }
          );
        });
      });

      return true; // Keep channel open for async tabs query callback
    }

    default:
      return false;
  }
});

// Clear cached headers and analysis on navigation load to avoid cross-domain bleed
chrome.tabs.onUpdated.addListener((tabId, changeInfo) => {
  if (changeInfo.status === 'loading') {
    const analysisKey = `analysis_${tabId}`;
    const headersKey = `headers_${tabId}`;
    chrome.storage.local.remove([analysisKey, headersKey]);
  }
});

// Remove caches on tab closure
chrome.tabs.onRemoved.addListener((tabId) => {
  const analysisKey = `analysis_${tabId}`;
  const headersKey = `headers_${tabId}`;
  chrome.storage.local.remove([analysisKey, headersKey]);
});
