import { _electron } from 'playwright';
export async function launch(dir, now, extra = {}) {
  const app = await _electron.launch({ args: [process.env.HT_APP ?? '.', '--no-sandbox', '--ozone-platform=headless', '--force-device-scale-factor=1'], env: { ...process.env, HT_DATA_DIR: dir, HT_NOW: now, ...extra } });
  const page = await app.firstWindow(); const errors = []; page.setDefaultTimeout(5000);
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text())); page.on('pageerror', (e) => errors.push('PAGEERROR ' + e.message));
  await page.waitForSelector('h1', { timeout: 20000 });
  return { app, page, errors, go: async (r) => { await page.evaluate((x) => { location.hash = '#' + x; }, r); await page.waitForTimeout(450); } };
}
