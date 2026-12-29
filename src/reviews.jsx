import { useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { api, useLoad, useStore, when, Field, Loading, Pager } from './lib.jsx';

export const Stars = ({ value }) => <span className="stars" role="img" aria-label={`${value} out of 5 stars`}>{'★'.repeat(Math.round(value))}{'☆'.repeat(5 - Math.round(value))}</span>;

function ReviewForm({ productId, mine, onSaved }) {
  const [form, setForm] = useState({ rating: String(mine?.rating || ''), comment: mine?.comment || '' });
  const [problem, setProblem] = useState(null);
  const [busy, setBusy] = useState(false);
  const send = async (method, body) => {
    setProblem(null); setBusy(true);
    try { await api(`/products/${productId}/reviews`, { method, body }); await onSaved(); } catch (e) { setProblem(e); }
    setBusy(false);
  };
  const remove = () => window.confirm('Delete your review?') && send('DELETE');
  return (
    <form className="review-form" onSubmit={(e) => { e.preventDefault(); send('POST', { rating: Number(form.rating), comment: form.comment }); }} noValidate>
      <h3>{mine ? 'Your review' : 'Write a review'}</h3>
      <Field label="Rating" as="select" value={form.rating} error={problem?.details?.rating} onChange={(e) => setForm({ ...form, rating: e.target.value })}>
        <option value="">Choose…</option>{[5, 4, 3, 2, 1].map((n) => <option key={n} value={n}>{n} star{n > 1 && 's'}</option>)}
      </Field>
      <Field label="Comment" as="textarea" rows="3" maxLength={1000} value={form.comment} error={problem?.details?.comment} onChange={(e) => setForm({ ...form, comment: e.target.value })} />
      {problem && <p className="notice bad">{problem.message}</p>}
      <div className="row"><button className="primary" disabled={busy}>{mine ? 'Update review' : 'Post review'}</button>{mine && <button type="button" className="danger" disabled={busy} onClick={remove}>Delete</button>}</div>
    </form>
  );
}

export function Reviews({ productId }) {
  const { user } = useStore();
  const { pathname } = useLocation();
  const [page, setPage] = useState(1);
  const { data, error, reload } = useLoad(`/products/${productId}/reviews?page=${page}`);
  return (
    <section className="reviews">
      <h2>Reviews</h2>
      {!data ? <Loading error={error} /> : (
        <>
          {data.count ? <p><Stars value={data.average} /> <b>{data.average}</b> <span className="muted">from {data.count} review{data.count > 1 && 's'}</span></p> : <p className="muted">No reviews yet.</p>}
          {data.canReview ? <ReviewForm key={data.mine ? 'edit' : 'new'} productId={productId} mine={data.mine} onSaved={reload} />
            : !user && <p className="muted">Bought this? <Link to="/login" state={{ from: pathname }}>Sign in</Link> to review it.</p>}
          {data.reviews.map((r) => (
            <div className="review" key={r.id}>
              <div className="row between"><span><Stars value={r.rating} /> <b>{r.name}</b> {r.sample && <span className="pill">Sample review</span>}</span><span className="muted">{when(r.createdAt)}</span></div>
              <p className="comment">{r.comment}</p>
            </div>
          ))}
          <Pager data={data} onPage={setPage} stay />
        </>
      )}
    </section>
  );
}
