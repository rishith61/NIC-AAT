import { createRoot } from 'react-dom/client';
import App from './App.jsx';
import './styles.css';

// No <StrictMode>: the engine owns long-lived canvases, Plotly plots and a
// requestAnimationFrame loop, and must be mounted exactly once.
createRoot(document.getElementById('root')).render(<App />);
