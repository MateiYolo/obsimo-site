import { Component } from 'react';
import { adresse } from './outils.js';
import { encres } from './palettes.js';
import { leverRideau } from './rideau.js';

// Si un écran plante, on le dit et on propose de repartir, au lieu d'une page vide.
export class Filet extends Component {
  state = { panne: false };

  static getDerivedStateFromError() { return { panne: true }; }

  componentDidCatch() { leverRideau(); }

  render() {
    if (!this.state.panne) return this.props.children;
    return (
      <div className="app" style={encres(0)}>
        <main className="page"><h1>La page a planté</h1><p>C’est notre faute, pas la tienne. Tes paris enregistrés sont toujours là.</p><a className="gros-bouton" href={adresse('/')}>Revenir aux concerts</a></main>
      </div>
    );
  }
}
