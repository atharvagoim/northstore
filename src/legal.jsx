import { useLoad, Loading } from './lib.jsx';

export function Legal({ page }) {
  const { data, error } = useLoad(`/legal/${page}`);
  if (!data) return <Loading error={error} />;
  return (
    <article className="legal">
      <h1>{data.title}</h1>
      {data.draft && <p className="notice bad"><b>Draft.</b> This page is still being reviewed and is not final.</p>}
      <p className="muted">Last updated: {data.updated}</p>
      {data.sections.map((s) => (
        <section key={s.title}>
          <h2>{s.title}</h2>
          {s.text && <p>{s.text}</p>}
          {s.list && <ul>{s.list.map((item) => <li key={item}>{item}</li>)}</ul>}
        </section>
      ))}
    </article>
  );
}
