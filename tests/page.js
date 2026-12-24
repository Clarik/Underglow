/* Opens the real page straight from disk with the network off, and collects anything that goes wrong. */
const path = require('node:path'), { pathToFileURL } = require('node:url');
const { chromium } = require(process.env.PLAYWRIGHT || 'playwright-core');
exports.open = async ({ size = '1440x900', storage = {}, live = false, calm = false, shots, name }) => {
  const [width, height] = size.split('x').map(Number), bad = [];
  const b = await chromium.launch({ executablePath: process.env.CHROME, args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const ctx = await b.newContext({ viewport: { width, height }, offline: true, hasTouch: width <= 900, reducedMotion: calm ? 'reduce' : 'no-preference' }), p = await ctx.newPage(); p.setDefaultTimeout(12000); p.setDefaultNavigationTimeout(40000);
  p.on('pageerror', e => bad.push(e.stack.slice(0, 400))); p.on('console', m => m.type() === 'error' && bad.push(m.text())); p.on('request', r => { if (/^https?:/.test(r.url())) bad.push('network: ' + r.url()); });
  await p.addInitScript(o => { if (window.name !== 'started') { window.name = 'started'; /* outlives a reload, which sessionStorage does not on the first one */ for (const k in o) localStorage.setItem('underglow.' + k, JSON.stringify(o[k])); } }, storage);
  await p.goto(pathToFileURL(path.join(__dirname, '..', 'index.html')).href + (live ? '' : '?hq')); if (!live) await p.evaluate(() => UGScene.pause());
  const go = s => p.evaluate(x => UGScene.advance(x, false), s), say = m => console.log(`[${name} ${size}] ${m}`);
  return { b, p, bad, go, say, width, height, tabs: width < 600 || (width <= 900 && height > 560), // the upright phone layout shows one kind of card at a time
    state: () => p.evaluate(() => UGApp.state), reload: async () => { await p.waitForTimeout(300); await p.reload(); }, // a browser under load can miss what was stored an instant before
    check: (ok, m) => { if (!ok) bad.push(m); return ok; },
    shot: async n => { if (!shots) return; await p.evaluate(() => UGScene.advance(0)); await p.waitForTimeout(380); await p.screenshot({ path: path.join(shots, `${name}-${width}-${n}.png`) }); },
    finish: async m => { say(`${bad.length ? 'FAILED' : 'ok'}: ${m}`); bad.slice(0, 8).forEach(e => say('  ' + e)); await b.close(); process.exit(bad.length ? 1 : 0); } };
};
exports.run = fn => fn().catch(e => { console.log('CRASH ' + e.stack.slice(0, 700)); process.exit(1); });
