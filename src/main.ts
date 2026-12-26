import { mount } from 'svelte';
import { registerSW } from 'virtual:pwa-register';
// Sous-ensemble latin seul (couvre le français, Œ compris) : moins de fichiers à mettre en cache hors ligne.
import '@fontsource/inter/latin-400.css';
import '@fontsource/inter/latin-600.css';
import '@fontsource/barlow-condensed/latin-600.css';
import '@fontsource/barlow-condensed/latin-700.css';
import './styles/tokens.css';
import './styles/base.css';
import './styles/components.css';
import './styles/print.css';
import { betrail } from './state/betrail.svelte';
import { course } from './state/course.svelte';
import App from './ui/App.svelte';

const target = document.getElementById('app');
if (!target) throw new Error('#app introuvable');

// Reprend la dernière course sauvegardée dans le navigateur.
course.restore();
betrail.restore();

// Hors ligne : met l'appli en cache. Une nouvelle version publiée s'installe d'elle-même et
// recharge la page (autoUpdate) ; la course reste, elle est dans le stockage local.
const UPDATE_EVERY_MS = 60 * 60 * 1000;
registerSW({
  immediate: true,
  // Le navigateur ne cherche une mise à jour qu'au chargement de la page. Un onglet resté
  // ouvert ou l'appli iPhone remise au premier plan garderaient l'ancienne version :
  // on vérifie donc aussi au retour sur l'appli et toutes les heures.
  onRegisteredSW(_url, registration) {
    if (!registration) return;
    const check = () => {
      if (navigator.onLine !== false) void registration.update().catch(() => {});
    };
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible') check();
    });
    setInterval(check, UPDATE_EVERY_MS);
  },
});

export default mount(App, { target });
