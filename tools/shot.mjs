// Screenshot a page of the lab: node tools/shot.mjs <relative-url> <out.png> [width] [height] [waitMs] [fullPage]
import { openBrowser, newPage, fileUrl } from './browser.mjs';

const [rel, out, w = '1280', h = '900', wait = '600', full = '1'] = process.argv.slice(2);
const browser = await openBrowser();
const page = await newPage(browser, { viewport: { width: +w, height: +h } });
const [pathq, hash] = rel.split('#');
const [file, query] = pathq.split('?');
await page.goto(fileUrl(file) + (query ? '?' + query : '') + (hash ? '#' + hash : ''));
await page.waitForTimeout(+wait);
await page.screenshot({ path: out, fullPage: full === '1' });
if (page.errors.length) console.log(page.errors.filter((e) => !/ERR_FILE_NOT_FOUND|Failed to load resource/.test(e)).join('\n'));
await browser.close();
