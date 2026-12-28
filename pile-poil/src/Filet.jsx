import { Component } from 'react';
import { adresse } from './outils.js';
import { encres } from './palettes.js';

// Si un écran plante, on le dit et on propose de repartir, au lieu d'une page vide.
export class Filet extends Component {
  state = { panne: false };

  static getDerivedStateFromError() { return { panne: true }; }

  render() {
    if (!this.state.panne) return this.props.children;
    return (
      <div className="app" style={encres(0)}>
        <main className="page"><h1>Ça a planté</h1><p>C’est notre faute, pas la tienne. Ce qui était déjà enregistré l’est toujours.</p><a className="gros-bouton" href={adresse('/')}>Revenir aux concerts</a></main>
      </div>
    );
  }
}
