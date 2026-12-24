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

// Hors ligne : met l'appli en cache ; une nouvelle version s'installe d'elle-même au prochain chargement.
registerSW({ immediate: true });

export default mount(App, { target });
