import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './App';
import { applyPrefs, loadPrefs } from './ui/prefs';
import './ui/tokens.css';
import './ui/app.css';
import { startServiceWorker } from './ui/swRegistration';

applyPrefs(loadPrefs());
startServiceWorker();
createRoot(document.getElementById('root')!).render(<StrictMode><App /></StrictMode>);
