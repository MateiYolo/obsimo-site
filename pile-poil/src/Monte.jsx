// Monte un module sans framework (src/salle) dans un écran React. Les données sont lues au montage : changer `key`
// pour repartir de zéro.
import { useEffect, useRef } from 'react';

export function Monte({ ouvrir, donnees, rappels, className }) {
  const el = useRef(null);
  const derniers = useRef(rappels);
  useEffect(() => { derniers.current = rappels; });
  useEffect(() => {
    const relais = Object.fromEntries(Object.keys(rappels).map((k) => [k, (...a) => derniers.current[k](...a)]));
    const module = ouvrir(el.current, donnees, relais);
    return () => module.detruire();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  return <div ref={el} className={className} />;
}
