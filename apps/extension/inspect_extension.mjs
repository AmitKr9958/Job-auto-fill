import { chromium } from 'playwright';

(async () => {
  const browser = await chromium.connectOverCDP('http://127.0.0.1:9224');
  const page = await browser.newPage();

  // Listen for console messages and page errors
  const errors = [];
  page.on('console', (msg) => {
    const text = msg.text();
    const type = msg.type();
    if (type === 'error') errors.push('console.error: ' + text);
    else if (type === 'warning') errors.push('console.warn: ' + text);
  });
  page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));

  // Evaluate extension storage and state
  const evalResult = await page.evaluate(async () => {
    // Check if chrome.runtime is available
    const runtime = typeof chrome !== 'undefined' ? chrome : null;
    const storage = runtime?.storage;
    const result = {
      chromeAvailable: !!chrome,
      runtimeAvailable: !!runtime,
      storage: storage ? 'available' : 'missing',
      storageLocal: typeof storage?.local?.get === 'function' ? 'available' : 'missing',
      storageSync: typeof storage?.sync?.get === 'function' ? 'available' : 'missing',
    };
    // Check for background service worker
    try {
      result.background = await new Promise((resolve, reject) => {
        chrome.runtime.getManifest().then((m) => {
          resolve('service_worker: ' + m.background?.service_worker);
        }).catch((e) => reject(e));
      });
    } catch (e) {
      result.backgroundError = e.message;
    }
    // Check popup
    try {
      result.popup = await new Promise((resolve, reject) => {
        chrome.action.getPopup?.().then((p) => resolve(p || 'undefined')).catch((e) => reject(e));
      });
    } catch (e) {
      result.popupError = e.message;
    }
    return result;
  });

  console.log('=== Extension state ===');
  console.log('chrome API:', evalResult.chromeAvailable ? 'available' : 'missing');
  console.log('storage.local:', evalResult.storageLocal);
  console.log('storage.sync:', evalResult.storageSync);
  console.log('background service worker:', evalResult.background ?? evalResult.backgroundError);
  console.log('popup:', evalResult.popup ?? evalResult.popupError);

  if (errors.length > 0) {
    console.log('\n=== JavaScript errors ===');
    errors.forEach((e) => console.log(' -', e));
  } else {
    console.log('\nPASS | No JavaScript console errors');
  }

  await browser.close();
})();
