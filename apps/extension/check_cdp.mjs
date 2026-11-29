import { chromium } from 'playwright';

(async () => {
  try {
    const conn = await chromium.connectOverCDP('http://127.0.0.1:9224');
    console.log('CDP connected OK');
    const pages = await conn.target().pages();
    console.log('pages:', pages.length);
    const [page] = pages;
    if (page) {
      const title = await page.title();
      console.log('page title:', title);
      const content = await page.content();
      console.log('content length:', content.length);
      console.log('contains "JobPilot":', content.includes('JobPilot'));
    }
    await conn.disconnect();
  } catch (e) {
    console.log('CDP connect failed:', e.message);
  }
})();
