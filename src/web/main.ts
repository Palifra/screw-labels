import '@fontsource/fira-sans/cyrillic-500.css';
import '@fontsource/fira-sans/cyrillic-700.css';
import '@fontsource/fira-sans/latin-ext-500.css';
import '@fontsource/fira-sans/latin-ext-700.css';
import '@fontsource/fira-sans/latin-500.css';
import '@fontsource/fira-sans/latin-700.css';
import './style.css';
import { loadState } from './api.ts';
import { followLanguage, t } from './lang.ts';
import { showNotice } from './notice.ts';
import { mountScreen } from './screen.ts';
import { receive } from './state.ts';
import { welcome } from './welcome.ts';

const { openSettings } = mountScreen(document.getElementById('app')!);

async function start() {
  try {
    const data = await loadState();
    receive(data);
    showNotice(null);
    if (!followLanguage(data.settings.language)) welcome(data.settings, () => openSettings(true));
  } catch (error) {
    showNotice({ kind: 'error', text: (error as Error).message, action: { text: t('error.retry'), run: () => void start() } });
  }
}
void start();

// Another device may have changed the settings or printed while the page was in the background.
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible' && !document.querySelector('dialog[open]'))
    loadState().then(receive).catch(console.error);
});
