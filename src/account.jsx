import { Link, useLocation, useNavigate } from 'react-router-dom';
import { useEffect, useState } from 'react';
import { api, useLoad, useStore, rupees, when, Status, Loading, Pager } from './lib.jsx';
import { AuthForm } from './auth-form.jsx';
import { Icon } from './icons.jsx';
import { PasswordField } from './password-field.jsx';

export function Login() {
  const navigate = useNavigate();
  const from = useLocation().state?.from || '/';
  const back = () => (window.history.state?.idx > 0 ? navigate(-1) : navigate('/')); // opened directly: go to the shop
  return (
    <div className="auth-page">
      <button type="button" className="auth-back" onClick={back}><Icon name="back" />Back</button>
      <img className="popup-logo" src="/img/logo-bold.png" alt="Northstore" width="780" height="202" />
      <AuthForm onDone={() => navigate(from, { replace: true })} />
    </div>
  );
}

// Opened from the link in the email. The code after the # is taken out of the address bar straight away.
export function ResetPassword() {
  const navigate = useNavigate();
  const { setUser } = useStore();
  const [token] = useState(() => window.location.hash.slice(1));
  const [password, setPassword] = useState('');
  const [error, setError] = useState(null);
  useEffect(() => { window.history.replaceState(window.history.state, '', window.location.pathname); }, []);
  const submit = async (e) => {
    e.preventDefault(); setError(null);
    try { setUser((await api('/auth/reset', { method: 'POST', body: { token, password } })).user); navigate('/', { replace: true }); } catch (err) { setError(err); }
  };
  return (
    <div className="auth-page">
      <img className="popup-logo" src="/img/logo-bold.png" alt="Northstore" width="780" height="202" />
      <form className="panel auth" onSubmit={submit} noValidate>
        <h1>Choose a new password</h1>
        {token ? (
          <>
            <PasswordField label="New password" autoComplete="new-password" value={password} error={error?.details?.password} onChange={(e) => setPassword(e.target.value)} />
            {error && <p className="notice bad">{error.message}</p>}
            <button className="primary">Save password</button>
          </>
        ) : <p className="notice bad">This link is not complete. Open it from the email again.</p>}
        <Link className="link" to="/login">Back to sign in</Link>
      </form>
    </div>
  );
}

export function Orders() {
  const [page, setPage] = useState(1);
  const { data, error } = useLoad(`/orders?page=${page}`);
  if (!data) return <Loading error={error} />;
  return (
    <>
      <h1>My orders</h1>
      {!data.orders.length && <p className="notice">No orders yet. <Link to="/">Start shopping</Link></p>}
      {data.orders.map((o) => (
        <Link key={o._id} to={`/orders/${o._id}`} className="line panel">
          <div className="grow"><b>{o.orderNo}</b><br /><span className="muted">{when(o.createdAt)} · {o.items.length} item(s)</span></div>
          <b>{rupees(o.total)}</b><Status value={o.status} />
        </Link>
      ))}
      <Pager data={data} onPage={setPage} />
    </>
  );
}
