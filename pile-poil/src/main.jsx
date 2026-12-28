// Pile Poil : www.obsimo.com/pile-poil. On parie sur les billets vendus, le plus proche gagne.
import { createRoot } from 'react-dom/client';
import '@fontsource/dela-gothic-one/latin-400.css';
import '@fontsource-variable/figtree';
import './style.css';
import { App } from './App.jsx';
import { Filet } from './Filet.jsx';

createRoot(document.getElementById('app')).render(<Filet><App /></Filet>);
