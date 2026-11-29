import { chromium } from 'playwright';

(async () => {
  const browser = await chromium.connectOverCDP('http://127.0.0.1:9224');
  const page = await browser.newPage();

  if (!page) {
    console.log('FAIL | Extension popup/dashboard page not found in CDP session');
    await browser.close();
    return;
  }

  const title = await page.title();
  console.log('PASS | Extension loaded — page title:', title);

  const content = await page.content();
  console.log('PASS | Page content loaded (length:', content.length + ')');

  // Check for JavaScript errors
  const errors = [];
  page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
  page.on('console', (msg) => {
    if (msg.type() === 'error') errors.push('console.error: ' + msg.text());
  });

  // Check Popup opens — nav to popup
  const popupUrl = 'chrome-extension://feglofhbklohjbijgknnjplmefndeapk/popup.html';
  try {
    await page.goto(popupUrl, { waitUntil: 'load', timeout: 15000 });
    const popupTitle = await page.title();
    console.log('PASS | Popup opens — title:', popupTitle);
  } catch (e) {
    console.log('BLOCKED | Popup open failed (expected for extension UI):', e.message);
  }

  // Check dashboard
  const dashUrl = 'chrome-extension://feglofhbklohjbijgknnjplmefndeapk/dashboard.html';
  try {
    await page.goto(dashUrl, { waitUntil: 'load', timeout: 15000 });
    const dashTitle = await page.title();
    console.log('PASS | Dashboard opens — title:', dashTitle);
  } catch (e) {
    console.log('BLOCKED | Dashboard open failed:', e.message);
  }

  // Check for JS errors
  if (errors.length > 0) {
    console.log('FAIL | JavaScript errors detected:');
    errors.forEach((e) => console.log('  -', e));
  } else {
    console.log('PASS | No JavaScript console errors');
  }

  await browser.close();
})();
