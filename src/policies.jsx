import { useLoad, Loading } from './lib.jsx';

export function Policies() {
  const { data, error } = useLoad('/policies');
  if (!data) return <Loading error={error} />;
  return (
    <article className="policies">
      <h1>Returns and refunds</h1>
      {data.policies.map((p) => <section className="panel" key={p.title}><h2>{p.title}</h2><p>{p.text}</p></section>)}
      {data.email && <p className="notice">Contact us at <a href={`mailto:${data.email}`}>{data.email}</a></p>}
    </article>
  );
}
