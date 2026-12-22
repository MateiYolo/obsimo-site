// npm run render            every ad
// npm run render -- flat-a  only the ones named
import { bundle } from '@remotion/bundler';
import { renderMedia, renderStill, selectComposition } from '@remotion/renderer';
import { ADS } from '../src/ads.js';

const path = (p) => new URL(p, new URL('..', import.meta.url)).pathname;
const want = process.argv.slice(2);
const unknown = want.filter((w) => !ADS.some((a) => a.id === w));
if (unknown.length) throw new Error(`Unknown ad: ${unknown.join(', ')}. Available: ${ADS.map((a) => a.id).join(', ')}`);
const browserExecutable = process.env.REMOTION_BROWSER || null; // a Chrome Headless Shell already on the machine
const serveUrl = await bundle({ entryPoint: path('src/index.jsx'), publicDir: path('public') });
for (const { id } of ADS.filter((a) => !want.length || want.includes(a.id))) {
  const composition = await selectComposition({ serveUrl, id, browserExecutable });
  await renderMedia({ serveUrl, composition, browserExecutable, codec: 'h264', crf: 17, audioBitrate: '256k', outputLocation: path(`out/${id}.mp4`) });
  await renderStill({ serveUrl, composition, browserExecutable, frame: 0, output: path(`out/${id}.png`) });
  console.log('✓', id);
}
