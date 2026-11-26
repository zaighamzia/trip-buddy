import { createRoot } from 'react-dom/client';
import '@fontsource-variable/plus-jakarta-sans';
import './styles.css';
import { init, useStore } from './lib/store.js';
import { useRoute, ToastHost } from './ui.jsx';
import { Home, NewTrip, Settings } from './screens/home.jsx';
import { Trip } from './screens/trip.jsx';

function App() {
  const st = useStore();
  const r = useRoute();
  if (!st.ready) return <div className="boot">Trip Buddy</div>;
  if (r[0] === 'new') return <NewTrip st={st} />;
  if (r[0] === 'settings') return <Settings st={st} />;
  if (r[0] === 'trip' && st.trips[r[1]]) return <Trip st={st} trip={st.trips[r[1]]} mode={r[2]} section={r[3]} />;
  return <Home st={st} />;
}

init();
createRoot(document.getElementById('root')).render(<ToastHost><App /></ToastHost>);
