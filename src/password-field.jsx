import { useId, useState } from 'react';
import { Icon } from './icons.jsx';

// A password box with an eye button that shows or hides what was typed.
export function PasswordField({ label, error, ...props }) {
  const id = useId();
  const [shown, setShown] = useState(false);
  return (
    <div className="field">
      <label htmlFor={id}>{label}</label>
      <div className="password">
        <input id={id} {...props} type={shown ? 'text' : 'password'} autoCapitalize="none" spellCheck={false} aria-invalid={!!error} />
        <button type="button" aria-label="Show password" title={shown ? 'Hide password' : 'Show password'} aria-pressed={shown} onClick={() => setShown(!shown)}><Icon name={shown ? 'eyeOff' : 'eye'} /></button>
      </div>
      {error && <small className="err">{error}</small>}
    </div>
  );
}
