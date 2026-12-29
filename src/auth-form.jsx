import { useEffect, useRef, useState } from 'react';
import { useLocation } from 'react-router-dom';
import { api, useStore, Field } from './lib.jsx';
import { Icon } from './icons.jsx';
import { PasswordField } from './password-field.jsx';
import { closeSoftly } from './motion.js';

// Shared by the login page and the popup.
export function AuthForm({ startWithSignup = false, heading: Heading = 'h1', onDone }) {
  const { setUser, config } = useStore();
  const [forgot, setForgot] = useState(false);
  const [sent, setSent] = useState(false);
  const [signup, setSignup] = useState(startWithSignup);
  const [form, setForm] = useState({ name: '', email: '', password: '' });
  const [error, setError] = useState(null);
  const input = (k) => ({ value: form[k], error: error?.details?.[k], onChange: (e) => setForm({ ...form, [k]: e.target.value }) });
  const submit = async (e) => {
    e.preventDefault(); setError(null);
    if (forgot) return api('/auth/forgot', { method: 'POST', body: { email: form.email } }).then(() => setSent(true), setError);
    const body = signup ? form : { email: form.email, password: form.password };
    try { const d = await api(`/auth/${signup ? 'register' : 'login'}`, { method: 'POST', body }); setUser(d.user); onDone?.(); }
    catch (err) { setError(err); }
  };
  const backToSignIn = <button type="button" className="link" onClick={() => { setForgot(false); setSent(false); setError(null); }}>Back to sign in</button>;
  if (forgot) return (
    <form className="panel auth" onSubmit={submit} noValidate>
      <Heading>Forgot your password?</Heading>
      {sent ? <p role="status">If there is an account for {form.email}, we have sent it a link to choose a new password. It works for one hour.</p> : (
        <>
          <p className="muted">Enter your email and we will send you a link to choose a new one.</p>
          <Field label="Email" type="email" autoComplete="email" {...input('email')} />
          {error && <p className="notice bad">{error.message}</p>}
          <button className="primary">Send link</button>
        </>
      )}
      {backToSignIn}
    </form>
  );
  return (
    <form className="panel auth" onSubmit={submit} noValidate>
      <Heading>{signup ? 'Create account' : 'Sign in'}</Heading>
      {signup && <Field label="Name" autoComplete="name" {...input('name')} />}
      <Field label="Email" type="email" autoComplete="email" {...input('email')} />
      <PasswordField label="Password" autoComplete={signup ? 'new-password' : 'current-password'} {...input('password')} />
      {signup && <p className="muted">See how we use your details in our <a href="/privacy" target="_blank" rel="noopener">privacy policy</a>.</p>}
      {error && <p className="notice bad">{error.message}</p>}
      <button className="primary">{signup ? 'Create account' : 'Sign in'}</button>
      {!signup && config.passwordReset && <button type="button" className="link" onClick={() => { setForgot(true); setError(null); }}>Forgot password?</button>}
      <button type="button" className="link" onClick={() => { setSignup(!signup); setError(null); }}>
        {signup ? 'I already have an account' : 'New here? Create an account'}
      </button>
    </form>
  );
}

const seen = () => { try { return sessionStorage.getItem('authPopup') === 'seen'; } catch { return false; } };
const markSeen = () => { try { sessionStorage.setItem('authPopup', 'seen'); } catch {} };

// Appears once per visit for signed-out visitors. Closing it lets them keep browsing.
export function AuthPopup() {
  const { user, config } = useStore();
  const { pathname } = useLocation();
  const [open, setOpen] = useState(false);
  const dialog = useRef(null);
  const due = user === null && config.popup?.enabled && !['/login', '/reset-password'].includes(pathname);
  useEffect(() => { if (user) { markSeen(); setOpen(false); } }, [user]);
  useEffect(() => {
    if (!due || open || seen()) return;
    // Wait while someone is typing, so a search or chat message is not interrupted.
    const t = setInterval(() => { if (!document.activeElement?.matches('input,textarea,select')) { clearInterval(t); setOpen(true); } }, 2000);
    return () => clearInterval(t);
  }, [due, open]);
  const show = due && open;
  useEffect(() => { if (show) { dialog.current?.showModal(); dialog.current?.focus(); } }, [show]);
  if (!show) return null;
  const closed = () => { markSeen(); setOpen(false); };
  const close = () => closeSoftly(dialog.current);
  return (
    <dialog ref={dialog} tabIndex={-1} className="auth-popup" aria-labelledby="popup-title" onClose={closed} onClick={(e) => e.target === dialog.current && close()}>
      <button type="button" className="popup-close" aria-label="Close" title="Close" onClick={close}><Icon name="close" /></button>
      <img className="popup-logo" src="/img/logo-bold.png" alt="Northstore" width="780" height="202" />
      <h2 id="popup-title">{config.popup.title}</h2>
      {config.popup.text && <p className="muted">{config.popup.text}</p>}
      <AuthForm startWithSignup heading="h3" />
      <button type="button" className="link later" onClick={close}>Continue browsing</button>
    </dialog>
  );
}
