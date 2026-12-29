const EASE = 'cubic-bezier(.2,.7,.2,1)';
// People who turn animations off on their device get none.
export const stillPreferred = () => Boolean(window.matchMedia?.('(prefers-reduced-motion: reduce)').matches);

// Fades a newly opened page in.
export function fadeInPage() {
  if (!stillPreferred()) document.querySelector('main')?.animate?.([{ opacity: 0 }, { opacity: 1 }], { duration: 350, easing: EASE });
}

// Plays a short exit, then closes the dialog. `to` is where it moves while fading.
export function closeSoftly(dialog, to = 'translateY(12px)') {
  if (!dialog?.open || dialog.dataset.closing) return;
  if (stillPreferred() || !dialog.animate) return dialog.close();
  dialog.dataset.closing = 'yes';
  const timing = { duration: 200, easing: 'ease-in', fill: 'forwards' };
  try { dialog.animate([{ opacity: 1 }, { opacity: 0 }], { ...timing, pseudoElement: '::backdrop' }); } catch { /* older browsers: only the dialog fades */ }
  const exit = dialog.animate([{ opacity: 1, transform: 'none' }, { opacity: 0, transform: to }], timing);
  exit.onfinish = exit.oncancel = () => { delete dialog.dataset.closing; dialog.close(); };
}
