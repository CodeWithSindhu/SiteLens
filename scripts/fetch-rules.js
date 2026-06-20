import fs from 'fs';
import path from 'path';
import https from 'https';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Helper to download content as string
function fetchUrl(url) {
  return new Promise((resolve, reject) => {
    https.get(url, (res) => {
      if (res.statusCode < 200 || res.statusCode >= 300) {
        return reject(new Error(`Failed to fetch ${url}, status: ${res.statusCode}`));
      }
      let body = '';
      res.on('data', (chunk) => body += chunk);
      res.on('end', () => resolve(body));
    }).on('error', (err) => reject(err));
  });
}

// Custom parser to split Wappalyzer regex and its modifiers (confidence, version extract)
function parsePattern(patternStr) {
  if (typeof patternStr !== 'string') return patternStr;
  
  const parts = patternStr.split('\\;');
  const pattern = parts[0];
  let confidence = 1.0;
  let versionExtract = undefined;
  
  for (let i = 1; i < parts.length; i++) {
    const part = parts[i];
    if (part.startsWith('confidence:')) {
      const confVal = parseInt(part.slice(11), 10);
      if (!isNaN(confVal)) {
        confidence = confVal / 100;
      }
    } else if (part.startsWith('version:')) {
      versionExtract = part.slice(8).replace(/\\(\d+)/g, '$$$1');
    }
  }
  
  return { pattern, confidence, versionExtract };
}

function parsePatternsArray(patterns) {
  if (!patterns) return undefined;
  const arr = Array.isArray(patterns) ? patterns : [patterns];
  return arr.map(p => parsePattern(p));
}

function parseMeta(metaObj) {
  if (!metaObj) return undefined;
  const result = [];
  for (const [key, patterns] of Object.entries(metaObj)) {
    const arr = Array.isArray(patterns) ? patterns : [patterns];
    for (const p of arr) {
      const parsed = parsePattern(p);
      result.push({
        key,
        pattern: parsed.pattern,
        confidence: parsed.confidence,
        versionExtract: parsed.versionExtract
      });
    }
  }
  return result;
}

function parseHeaders(headersObj) {
  if (!headersObj) return undefined;
  const result = [];
  for (const [key, patterns] of Object.entries(headersObj)) {
    const arr = Array.isArray(patterns) ? patterns : [patterns];
    for (const p of arr) {
      const parsed = parsePattern(p);
      result.push({
        key: key.toLowerCase(),
        pattern: parsed.pattern,
        confidence: parsed.confidence,
        versionExtract: parsed.versionExtract
      });
    }
  }
  return result;
}

function parseCookies(cookiesObj) {
  if (!cookiesObj) return undefined;
  const result = [];
  for (const [key, patterns] of Object.entries(cookiesObj)) {
    const arr = Array.isArray(patterns) ? patterns : [patterns];
    for (const p of arr) {
      const parsed = parsePattern(p);
      result.push({
        key,
        pattern: parsed.pattern || undefined,
        confidence: parsed.confidence,
        versionExtract: parsed.versionExtract
      });
    }
  }
  return result;
}

function parseJs(jsObj) {
  if (!jsObj) return undefined;
  const result = [];
  for (const [path, patterns] of Object.entries(jsObj)) {
    const arr = Array.isArray(patterns) ? patterns : [patterns];
    for (const p of arr) {
      const parsed = parsePattern(p);
      result.push({
        path,
        exists: parsed.pattern ? undefined : true,
        value: parsed.pattern ? {
          pattern: parsed.pattern,
          confidence: parsed.confidence,
          versionExtract: parsed.versionExtract
        } : undefined,
        confidence: parsed.confidence
      });
    }
  }
  return result;
}

function parseDom(domObj) {
  if (!domObj) return undefined;
  const result = [];
  
  if (typeof domObj === 'string') {
    result.push({ selector: domObj, exists: true, confidence: 1.0 });
  } else if (Array.isArray(domObj)) {
    for (const selector of domObj) {
      if (typeof selector === 'string') {
        result.push({ selector, exists: true, confidence: 1.0 });
      }
    }
  } else if (typeof domObj === 'object') {
    for (const [selector, rules] of Object.entries(domObj)) {
      if (typeof rules === 'string') {
        result.push({ selector, exists: true, confidence: 1.0 });
      } else if (Array.isArray(rules)) {
        for (const rule of rules) {
          result.push({ selector, exists: true, confidence: 1.0 });
        }
      } else if (typeof rules === 'object') {
        const matcher = { selector };
        let hasConditions = false;
        
        if (rules.exists !== undefined) {
          matcher.exists = true;
          hasConditions = true;
        }
        if (rules.text) {
          const parsed = parsePattern(rules.text);
          matcher.text = {
            pattern: parsed.pattern,
            confidence: parsed.confidence,
            versionExtract: parsed.versionExtract
          };
          hasConditions = true;
        }
        if (rules.attributes) {
          matcher.attributes = {};
          for (const [attrName, patternStr] of Object.entries(rules.attributes)) {
            const parsed = parsePattern(patternStr);
            matcher.attributes[attrName] = {
              pattern: parsed.pattern,
              confidence: parsed.confidence,
              versionExtract: parsed.versionExtract
            };
          }
          hasConditions = true;
        }
        if (rules.properties) {
          matcher.attributes = matcher.attributes || {};
          for (const [propName, patternStr] of Object.entries(rules.properties)) {
            const parsed = parsePattern(patternStr);
            matcher.attributes[propName] = {
              pattern: parsed.pattern,
              confidence: parsed.confidence,
              versionExtract: parsed.versionExtract
            };
          }
          hasConditions = true;
        }
        
        if (!hasConditions) {
          matcher.exists = true;
        }
        result.push(matcher);
      }
    }
  }
  return result;
}

async function run() {
  console.log("=== Phase 1: Syncing with enthec/webappanalyzer ===");
  
  console.log("Fetching categories mapping...");
  const categoriesRaw = await fetchUrl("https://raw.githubusercontent.com/enthec/webappanalyzer/main/src/categories.json");
  const categoriesMap = JSON.parse(categoriesRaw);
  console.log(`Loaded ${Object.keys(categoriesMap).length} categories.`);

  const letters = ['_', 'a', 'b', 'c', 'd', 'e', 'f', 'g', 'h', 'i', 'j', 'k', 'l', 'm', 'n', 'o', 'p', 'q', 'r', 's', 't', 'u', 'v', 'w', 'x', 'y', 'z'];
  
  console.log("Fetching technology definition files in parallel...");
  const fetchPromises = letters.map(async (char) => {
    const url = `https://raw.githubusercontent.com/enthec/webappanalyzer/main/src/technologies/${char}.json`;
    try {
      const dataStr = await fetchUrl(url);
      const dataObj = JSON.parse(dataStr);
      console.log(`  Fetched ${char}.json (${Object.keys(dataObj).length} technologies)`);
      return dataObj;
    } catch (err) {
      console.error(`  Warning: failed to fetch ${char}.json:`, err.message);
      return {};
    }
  });

  const allChunks = await Promise.all(fetchPromises);
  
  const mergedTechs = {};
  for (const chunk of allChunks) {
    Object.assign(mergedTechs, chunk);
  }
  
  const techNames = Object.keys(mergedTechs);
  console.log(`Merged a total of ${techNames.length} technologies.`);

  console.log("Converting fingerprints and mapping assets...");
  const convertedTechs = [];

  for (const [name, tech] of Object.entries(mergedTechs)) {
    const categories = (tech.cats || []).map(catId => {
      const catObj = categoriesMap[String(catId)];
      return catObj ? catObj.name : "Other";
    });

    const id = name.toLowerCase().replace(/[^a-z0-9]/g, '-').replace(/-+/g, '-').replace(/^-|-$/g, '');

    const iconUrl = tech.icon 
      ? `https://www.wappalyzer.com/images/icons/${tech.icon}`
      : undefined;

    const fingerprints = {};

    if (tech.scriptSrc) {
      fingerprints.scripts = parsePatternsArray(tech.scriptSrc);
    }
    if (tech.css) {
      fingerprints.css = parsePatternsArray(tech.css);
    }
    if (tech.html) {
      fingerprints.html = parsePatternsArray(tech.html);
    }
    if (tech.meta) {
      fingerprints.meta = parseMeta(tech.meta);
    }
    if (tech.dom) {
      fingerprints.dom = parseDom(tech.dom);
    }
    if (tech.js) {
      fingerprints.window = parseJs(tech.js);
    }
    if (tech.headers) {
      fingerprints.headers = parseHeaders(tech.headers);
    }
    if (tech.cookies) {
      fingerprints.cookies = parseCookies(tech.cookies);
    }

    convertedTechs.push({
      id,
      name,
      categories,
      description: tech.description || undefined,
      website: tech.website || undefined,
      iconUrl,
      fingerprints,
      implies: tech.implies ? (Array.isArray(tech.implies) ? tech.implies : [tech.implies]) : undefined,
      excludes: tech.excludes ? (Array.isArray(tech.excludes) ? tech.excludes : [tech.excludes]) : undefined
    });
  }

  const targetPath = path.join(__dirname, '../src/services/detection/registry/wappalyzer-rules.json');
  const targetDir = path.dirname(targetPath);
  
  if (!fs.existsSync(targetDir)) {
    fs.mkdirSync(targetDir, { recursive: true });
  }

  fs.writeFileSync(targetPath, JSON.stringify(convertedTechs, null, 2), 'utf8');
  console.log(`Saved ${convertedTechs.length} parsed technology definitions to:`);
  console.log(`  ${targetPath}`);
  console.log("Sync complete! 🎉");
}

run().catch(err => {
  console.error("Critical failure during sync:", err);
  process.exit(1);
});
