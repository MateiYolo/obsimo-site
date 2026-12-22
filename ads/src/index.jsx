import React from 'react';
import { Composition, continueRender, delayRender, registerRoot } from 'remotion';
import regular from '@fontsource/space-mono/files/space-mono-latin-400-normal.woff2';
import bold from '@fontsource/space-mono/files/space-mono-latin-700-normal.woff2';
import { ADS, CONCEPTS, FPS, barFrames, totalBars } from './ads.js';
import { Ad } from './Ad.jsx';

const wait = delayRender('fonts');
Promise.all([[regular, '400'], [bold, '700']].map(([url, weight]) =>
  new FontFace('Space Mono', `url(${url})`, { weight }).load().then((f) => document.fonts.add(f)))).then(() => continueRender(wait));

registerRoot(() => ADS.map(({ id, concept, hook }) => (
  <Composition key={id} id={id} component={Ad} defaultProps={{ concept, hook }} width={1080} height={1920} fps={FPS}
    durationInFrames={Math.floor(totalBars(CONCEPTS[concept]) * barFrames(CONCEPTS[concept]))} />
)));
