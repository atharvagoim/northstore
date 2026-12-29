import { Icon } from './icons.jsx';

// The − 1 + control.
export const Quantity = ({ value, max = 10, onChange, name }) => (
  <div className="quantity" role="group" aria-label={name ? `Quantity of ${name}` : 'Quantity'}>
    <button type="button" aria-label="One less" disabled={value <= 1} onClick={() => onChange(value - 1)}><Icon name="minus" /></button>
    <span aria-live="polite">{value}</span>
    <button type="button" aria-label="One more" disabled={value >= max} onClick={() => onChange(value + 1)}><Icon name="plus" /></button>
  </div>
);
