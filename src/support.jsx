import { useEffect, useRef, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { api, useStore } from './lib.jsx';
import { Icon } from './icons.jsx';

const IDEAS = ['What is your return policy?', 'How long does delivery take?', 'What do you have under ₹1,000?'];

export function Support() {
  const { config } = useStore();
  const { pathname } = useLocation();
  const [open, setOpen] = useState(false);
  const [messages, setMessages] = useState([]);
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const end = useRef(null);
  const box = useRef(null);
  useEffect(() => { end.current?.scrollIntoView({ block: 'nearest' }); }, [messages, busy, error, open]);
  useEffect(() => { if (open) box.current?.focus(); }, [open]);
  if (!config.support || pathname.startsWith('/admin')) return null;

  const send = async (content) => {
    if (!content.trim() || busy) return;
    const next = [...messages, { role: 'user', content: content.trim() }];
    setMessages(next); setText(''); setError(''); setBusy(true);
    try {
      const r = await api('/support/chat', { method: 'POST', body: {
        messages: next.slice(-9).map(({ role, content: c }) => ({ role, content: c })),
        productId: pathname.match(/^\/product\/([a-f0-9]{24})$/i)?.[1],
      } });
      setMessages([...next, { role: 'assistant', content: r.reply, products: r.products }]);
    } catch (e) { setError(e.message); setMessages(messages); setText(content); }
    setBusy(false);
  };

  if (!open) return <button className="support-open" onClick={() => setOpen(true)}>Help</button>;
  return (
    <section className="support" aria-label="Customer support chat" onKeyDown={(e) => e.key === 'Escape' && setOpen(false)}>
      <div className="row between support-head"><b>Northstore support</b><button className="icon support-close" aria-label="Close chat" title="Close" onClick={() => setOpen(false)}><Icon name="close" /></button></div>
      <div className="support-log" role="log" aria-live="polite">
        <p className="bubble">Hi! Ask me about our products, delivery, returns or refunds.</p>
        {!messages.length && <div className="support-ideas">{IDEAS.map((q) => <button key={q} disabled={busy} onClick={() => send(q)}>{q}</button>)}</div>}
        {messages.map((m, i) => (
          <div key={i} className={`bubble ${m.role === 'user' ? 'mine' : ''}`}>
            {m.content}
            {m.products?.length > 0 && <div className="support-ideas">{m.products.map((p) => <Link key={p.id} className="button" to={`/product/${p.id}`}>{p.name}</Link>)}</div>}
          </div>
        ))}
        {busy && <p className="muted">Typing…</p>}
        {error && <p className="err">{error}</p>}
        <div ref={end} />
      </div>
      <form className="row" onSubmit={(e) => { e.preventDefault(); send(text); }}>
        <input ref={box} value={text} maxLength={500} placeholder="Type your question" aria-label="Your question" onChange={(e) => setText(e.target.value)} />
        <button className="primary" disabled={busy || !text.trim()}>Send</button>
      </form>
    </section>
  );
}
