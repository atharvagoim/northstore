import { Link, useLocation, useNavigate } from 'react-router-dom';
import { useLoad, rupees, when, Status, Loading } from './lib.jsx';
import { AuthForm } from './auth-form.jsx';
import { Icon } from './icons.jsx';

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

export function Orders() {
  const { data, error } = useLoad('/orders');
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
    </>
  );
}
