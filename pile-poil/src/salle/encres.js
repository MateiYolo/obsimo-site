// La sérigraphie : palettes, trame, nuit et projecteurs. Tout ce qui s'affiche en 3D passe par ces encres.
import * as THREE from 'three';
import { PALETTES } from '../palettes.js';

export let ink = PALETTES[0];

export const SPOTS = 3;
export const U = {
  uShade: { value: new THREE.Color() },
  uNoir: { value: new THREE.Color() },
  uPx: { value: 2 }, // pixels d'écran par point CSS
  uDot: { value: 1.6 }, // finesse de la trame
  uGrain: { value: 1 }, // les manques de l'encre ; 0 quand la caméra voyage, sinon on dirait de la poussière
  uNuit: { value: 0 }, // 0 plein jour, 1 salle éteinte
  uSpots: { value: [...Array(SPOTS)].map(() => new THREE.Vector4(0, 0, 0, 0)) }, // x, y, rayon (pixels d'écran), force
};

export function setInk(i) {
  ink = PALETTES[i] ?? PALETTES[0];
  U.uShade.value.set(ink.ombre);
  U.uNoir.value.set(ink.d).lerp(new THREE.Color(ink.ombre), 0.35);
}
setInk(0);

// Travaille avec une autre palette, en plein jour, puis rend les encres comme elles étaient.
export function avecEncres(i, faire) {
  const avant = PALETTES.indexOf(ink),
    px = U.uPx.value,
    nuit = U.uNuit.value;
  setInk(i);
  U.uNuit.value = 0;
  try {
    return faire();
  } finally {
    setInk(avant);
    U.uPx.value = px;
    U.uNuit.value = nuit;
  }
}

// Les ombres sont des points d'encre qui grossissent. La nuit est la même trame, qui avance jusqu'à tout couvrir,
// sauf sous les projecteurs.
const TRAME = `
  uniform vec3 uShade,uNoir; uniform float uPx,uDot,uNuit,uGrain; uniform vec4 uSpots[${SPOTS}];
  float hsh(vec2 p){return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453);}
  vec3 imprimer(vec3 encre,float tone){
    vec2 f=gl_FragCoord.xy/uPx, q=mat2(.866,-.5,.5,.866)*f*uDot;
    float dots=.5+.25*(cos(q.x)+cos(q.y));
    float k=smoothstep(-.09,.09,tone*1.12-.06-dots);
    vec3 c=encre*mix(vec3(1.),uShade,k);
    float jour=0.;
    for(int i=0;i<${SPOTS};i++){vec4 s=uSpots[i];jour=max(jour,s.w*(1.-smoothstep(s.z*.86,s.z*1.08,distance(gl_FragCoord.xy,s.xy))));}
    float n=clamp(uNuit*(1.-jour),0.,1.);
    vec2 q2=mat2(.966,.259,-.259,.966)*f*uDot*.8;
    float kn=smoothstep(-.09,.09,n*1.12-.06-(.5+.25*(cos(q2.x)+cos(q2.y))));
    c=mix(c,mix(c*uNoir*1.45,uNoir*dot(c,vec3(.3,.5,.2))*1.5,.5)+uNoir*.1,kn);
    // l'encre ne couvre jamais tout à fait le papier
    c=mix(c,vec3(1.,.95,.86),step(.985,hsh(floor(f*1.6)))*.3*(1.-.75*kn)*uGrain); c*=.975+.05*hsh(floor(f)+7.);
    return c; }`;

const brancher = (s) => Object.assign(s.uniforms, U);

// Volume : la lumière décide de la trame.
export function mat(color, opts = {}) {
  const m = new THREE.MeshLambertMaterial({ color, side: 2, ...opts });
  m.onBeforeCompile = (s) => {
    brancher(s);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\n${TRAME}`).replace(
      '#include <opaque_fragment>',
      `float base=max(max(diffuseColor.r,diffuseColor.g),max(diffuseColor.b,.02));
      float L=max(max(reflectedLight.directDiffuse.r,reflectedLight.directDiffuse.g),reflectedLight.directDiffuse.b)/base;
      outgoingLight=imprimer(diffuseColor.rgb,1.-smoothstep(.0,.6,L));
      #include <opaque_fragment>`,
    );
  };
  m.customProgramCacheKey = () => 'riso';
  return m;
}

// Aplat : soleil, rayons, fond. Pas d'ombre propre, mais il s'éteint avec la salle.
export function aplat(color, opts = {}) {
  const m = new THREE.MeshBasicMaterial({ color, side: 2, ...opts });
  m.onBeforeCompile = (s) => {
    brancher(s);
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', `#include <common>\n${TRAME}`)
      .replace('#include <opaque_fragment>', `outgoingLight=imprimer(diffuseColor.rgb,0.);\n#include <opaque_fragment>`);
  };
  m.customProgramCacheKey = () => 'riso-aplat';
  return m;
}

// Les rayons de la fête, derrière le soleil ou le billet. Rangés au départ : c'est leur échelle qui les fait jaillir.
export function rayonner(r, couleur, n = 18) {
  const g = new THREE.Group(),
    m = aplat(couleur),
    e = 0.075;
  for (let i = 0; i < n; i++) {
    const t = (i / n) * 2 * Math.PI,
      s = new THREE.Shape();
    for (const [k, [a, l]] of [
      [t - e * 0.5, r],
      [t - e, 40],
      [t + e, 40],
      [t + e * 0.5, r],
    ].entries())
      s[k ? 'lineTo' : 'moveTo'](Math.sin(a) * l, Math.cos(a) * l);
    g.add(new THREE.Mesh(new THREE.ShapeGeometry(s), m));
  }
  g.scale.setScalar(0.001);
  return g;
}
