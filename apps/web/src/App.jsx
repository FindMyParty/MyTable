import { Suspense, lazy, useEffect, useRef, useState } from 'react';
import { supabase } from './supabase.js';
import { AuthScreen, NewPasswordScreen } from './auth/AuthScreen.jsx';
import { closeAccount, openAccount } from './storage/index.js';

const loadWorkspace = () => import('./Workspace.jsx');
const Workspace = lazy(loadWorkspace);

function Splash({ children }) {
  return <div className="web-splash">{children || <span className="web-splash-mark">⚔</span>}</div>;
}

export default function App() {
  const [session, setSession] = useState(undefined); // undefined → still checking
  const [recovering, setRecovering] = useState(() => new URLSearchParams(window.location.search).has('nova-senha'));
  const [phase, setPhase] = useState('loading');     // 'loading' | 'ready' | 'failed'
  const [attempt, setAttempt] = useState(0);
  const userId = session?.user.id;

  useEffect(() => {
    loadWorkspace(); // download the app while the person signs in
    const { data } = supabase.auth.onAuthStateChange((event, next) => {
      if (event === 'PASSWORD_RECOVERY') setRecovering(true);
      setSession(next);
    });
    return () => data.subscription.unsubscribe();
  }, []);

  // Tokens refresh every hour; only a different user reopens the account.
  const opening = useRef(0);
  useEffect(() => {
    if (!userId) { closeAccount(); return; }
    const ticket = ++opening.current;
    setPhase('loading');
    openAccount(userId).then(
      () => { if (ticket === opening.current) setPhase('ready'); },
      (e) => {
        console.error('[MyTable] Could not open account:', e);
        if (ticket === opening.current) setPhase('failed');
      },
    );
  }, [userId, attempt]);

  if (session === undefined) return <Splash />;
  if (!session) return <AuthScreen />;
  if (recovering) {
    return (
      <NewPasswordScreen onDone={() => {
        window.history.replaceState(null, '', '/');
        setRecovering(false);
      }}
      />
    );
  }
  if (phase === 'failed') {
    return (
      <Splash>
        <p>Não foi possível carregar seus mundos. Verifique sua internet.</p>
        <button className="btn btn-primary" onClick={() => setAttempt((n) => n + 1)}>Tentar de novo</button>
        <button className="btn btn-ghost btn-sm" onClick={() => supabase.auth.signOut({ scope: 'local' })}>Sair</button>
      </Splash>
    );
  }
  if (phase === 'loading') return <Splash />;
  return <Suspense fallback={<Splash />}><Workspace user={session.user} /></Suspense>;
}
