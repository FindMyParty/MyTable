import { useState } from 'react';
import { supabase } from '../supabase.js';
import { authMessage } from './messages.js';

const googleEnabled = import.meta.env.VITE_GOOGLE_LOGIN === '1';
const MIN_PASSWORD = 8;

// Links in e-mails come back with the outcome in the address.
function messageFromUrl() {
  const params = new URLSearchParams(window.location.search || window.location.hash.slice(1));
  const code = params.get('error_code');
  if (!code) return '';
  window.history.replaceState(null, '', '/');
  return authMessage({ code });
}

function Frame({ title, children }) {
  return (
    <main className="auth-screen">
      <div className="auth-box">
        <div className="auth-logo">⚔ MyTable</div>
        <h1>{title}</h1>
        {children}
      </div>
    </main>
  );
}

function Field({ label, ...input }) {
  return (
    <label className="form-group">
      <span className="form-label">{label}</span>
      <input className="form-input" required {...input} />
    </label>
  );
}

// Runs a submit handler, showing progress and any error it throws.
function useSubmit(action, initialError = '') {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(initialError);
  const submit = async (e) => {
    e.preventDefault();
    setBusy(true);
    setError('');
    const { error: failure } = await action(Object.fromEntries(new FormData(e.currentTarget)));
    setBusy(false);
    if (failure) setError(authMessage(failure));
  };
  return { busy, error, submit, setError };
}

const TITLES = { signin: 'Entrar', signup: 'Criar conta', forgot: 'Recuperar senha' };

export function AuthScreen() {
  const [mode, setMode] = useState('signin');
  const [sent, setSent] = useState(null); // { email, kind }
  const [initialError] = useState(messageFromUrl);

  const { busy, error, submit, setError } = useSubmit(async ({ email, password }) => {
    const home = `${window.location.origin}/`;
    if (mode === 'signin') return supabase.auth.signInWithPassword({ email, password });
    if (mode === 'forgot') {
      const result = await supabase.auth.resetPasswordForEmail(email, { redirectTo: `${home}?nova-senha` });
      if (!result.error) setSent({ email, kind: 'forgot' });
      return result;
    }
    const result = await supabase.auth.signUp({ email, password, options: { emailRedirectTo: home } });
    // An address that already has an account gets the same answer on purpose:
    // the server doesn't reveal who is registered.
    if (!result.error && !result.data.session) setSent({ email, kind: 'signup' });
    return result;
  }, initialError);

  const go = (next) => { setMode(next); setSent(null); setError(''); };

  if (sent) {
    return (
      <Frame title="Verifique seu e-mail">
        <p className="auth-text">
          Enviamos um link para <strong>{sent.email}</strong>.{' '}
          {sent.kind === 'signup' ? 'Abra-o para confirmar sua conta.' : 'Abra-o para escolher uma nova senha.'}
        </p>
        <p className="auth-text">Não chegou? Confira o spam. Se você já tem conta, use “Recuperar senha”.</p>
        <button className="btn btn-ghost" onClick={() => go('signin')}>Voltar para o login</button>
      </Frame>
    );
  }

  return (
    <Frame title={TITLES[mode]}>
      <form onSubmit={submit} key={mode}>
        <Field label="E-mail" name="email" type="email" autoComplete="email" autoFocus />
        {mode !== 'forgot' && (
          <Field
            label={mode === 'signup' ? `Senha (mínimo ${MIN_PASSWORD} caracteres)` : 'Senha'}
            name="password"
            type="password"
            minLength={mode === 'signup' ? MIN_PASSWORD : undefined}
            autoComplete={mode === 'signup' ? 'new-password' : 'current-password'}
          />
        )}
        {error && <p className="auth-error" role="alert">{error}</p>}
        <button className="btn btn-primary auth-submit" disabled={busy}>
          {busy ? 'Aguarde…' : mode === 'forgot' ? 'Enviar link' : TITLES[mode]}
        </button>
      </form>

      {googleEnabled && mode !== 'forgot' && (
        <button
          className="btn btn-ghost auth-submit"
          onClick={() => supabase.auth.signInWithOAuth({ provider: 'google', options: { redirectTo: `${window.location.origin}/` } })}
        >
          Continuar com Google
        </button>
      )}

      <div className="auth-links">
        {mode !== 'signin' && <button onClick={() => go('signin')}>Já tenho conta</button>}
        {mode !== 'signup' && <button onClick={() => go('signup')}>Criar conta</button>}
        {mode === 'signin' && <button onClick={() => go('forgot')}>Esqueci a senha</button>}
      </div>
    </Frame>
  );
}

export function NewPasswordScreen({ onDone }) {
  const { busy, error, submit } = useSubmit(async ({ password }) => {
    const result = await supabase.auth.updateUser({ password });
    if (!result.error) onDone();
    return result;
  });
  return (
    <Frame title="Nova senha">
      <form onSubmit={submit}>
        <Field label={`Nova senha (mínimo ${MIN_PASSWORD} caracteres)`} name="password" type="password" minLength={MIN_PASSWORD} autoComplete="new-password" autoFocus />
        {error && <p className="auth-error" role="alert">{error}</p>}
        <button className="btn btn-primary auth-submit" disabled={busy}>{busy ? 'Aguarde…' : 'Salvar senha'}</button>
      </form>
      <div className="auth-links"><button onClick={onDone}>Agora não</button></div>
    </Frame>
  );
}
