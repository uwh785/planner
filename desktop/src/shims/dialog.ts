// A small modal the shims share: the phone's system dialogs (Alert, the date
// and time pickers) drawn in the webview. Escape or a click outside runs
// `onDismiss`.
export interface DialogButton {
  text: string;
  kind?: 'primary' | 'destructive' | 'plain';
  onPress: () => void;
}

export function showDialog(content: HTMLElement[], buttons: DialogButton[], onDismiss: () => void): () => void {
  const dark = matchMedia('(prefers-color-scheme: dark)').matches;
  const overlay = document.createElement('div');
  Object.assign(overlay.style, {
    position: 'fixed', inset: '0', background: 'rgba(0,0,0,0.5)', display: 'flex',
    alignItems: 'center', justifyContent: 'center', zIndex: '1000', font: '16px system-ui, sans-serif',
  });
  const box = document.createElement('div');
  box.setAttribute('role', 'alertdialog');
  box.setAttribute('aria-modal', 'true');
  Object.assign(box.style, {
    background: dark ? '#1c1c1e' : '#fff', color: dark ? '#fff' : '#000', padding: '20px',
    borderRadius: '12px', display: 'flex', flexDirection: 'column', gap: '16px', minWidth: '260px', maxWidth: '420px',
  });
  const row = document.createElement('div');
  Object.assign(row.style, { display: 'flex', gap: '8px', justifyContent: 'flex-end', flexWrap: 'wrap' });
  const close = () => overlay.remove();
  for (const b of buttons) {
    const el = document.createElement('button');
    el.textContent = b.text;
    Object.assign(el.style, {
      font: 'inherit', padding: '8px 16px', borderRadius: '8px', border: 'none', cursor: 'pointer',
      background: b.kind === 'primary' ? '#0a84ff' : b.kind === 'destructive' ? '#ff453a' : 'transparent',
      color: b.kind === 'primary' || b.kind === 'destructive' ? '#fff' : 'inherit',
    });
    el.addEventListener('click', () => b.onPress());
    row.append(el);
  }
  box.append(...content, row);
  overlay.append(box);
  overlay.addEventListener('click', e => {
    if (e.target === overlay) {
      close();
      onDismiss();
    }
  });
  box.addEventListener('keydown', e => {
    if (e.key === 'Escape') {
      close();
      onDismiss();
    }
  });
  document.body.append(overlay);
  (content.find(el => el instanceof HTMLInputElement) ?? (row.lastElementChild as HTMLElement | null))?.focus();
  return close;
}

export function text(value: string, bold: boolean): HTMLElement {
  const el = document.createElement('div');
  el.textContent = value;
  if (bold) el.style.fontWeight = '600';
  return el;
}

export const isDark = () => matchMedia('(prefers-color-scheme: dark)').matches;
