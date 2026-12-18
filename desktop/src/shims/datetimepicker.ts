// The phone's system date/time dialog, as a small modal with the webview's
// own <input type="date|time">. WebKitGTK has no popup picker, so the field
// stays visible and editable; Enter or OK sets, Escape, Cancel or a click
// outside dismisses.
type Event = { type: 'set' | 'dismissed' };
interface Options {
  value: Date;
  mode: 'date' | 'time';
  onChange: (event: Event, date?: Date) => void;
  onError?: (error: unknown) => void;
}

const pad = (n: number) => String(n).padStart(2, '0');
const spanish = () => !(localStorage.getItem('planner:planner.locale') ?? '').startsWith('en');

function parse(mode: 'date' | 'time', text: string, base: Date): Date | null {
  const date = new Date(base);
  const parts = text.split(mode === 'date' ? '-' : ':').map(Number);
  if (parts.some(Number.isNaN)) return null;
  if (mode === 'date') {
    if (parts.length !== 3) return null;
    date.setFullYear(parts[0]!, parts[1]! - 1, parts[2]!);
  } else {
    if (parts.length < 2) return null;
    date.setHours(parts[0]!, parts[1]!, 0, 0);
  }
  return Number.isNaN(date.getTime()) ? null : date;
}

export const DateTimePickerAndroid = {
  open({ value, mode, onChange, onError }: Options): void {
    try {
      const dark = matchMedia('(prefers-color-scheme: dark)').matches;
      const overlay = document.createElement('div');
      Object.assign(overlay.style, {
        position: 'fixed', inset: '0', background: 'rgba(0,0,0,0.5)', display: 'flex',
        alignItems: 'center', justifyContent: 'center', zIndex: '1000', font: '16px system-ui, sans-serif',
      });
      const box = document.createElement('div');
      box.setAttribute('role', 'dialog');
      box.setAttribute('aria-modal', 'true');
      Object.assign(box.style, {
        background: dark ? '#1c1c1e' : '#fff', color: dark ? '#fff' : '#000', padding: '20px',
        borderRadius: '12px', display: 'flex', flexDirection: 'column', gap: '16px', minWidth: '260px',
      });
      const input = document.createElement('input');
      input.type = mode;
      input.value =
        mode === 'date'
          ? `${value.getFullYear()}-${pad(value.getMonth() + 1)}-${pad(value.getDate())}`
          : `${pad(value.getHours())}:${pad(value.getMinutes())}`;
      input.setAttribute('aria-label', mode === 'date' ? (spanish() ? 'Fecha' : 'Date') : spanish() ? 'Hora' : 'Time');
      Object.assign(input.style, { font: 'inherit', padding: '10px', borderRadius: '8px', colorScheme: dark ? 'dark' : 'light' });
      const row = document.createElement('div');
      Object.assign(row.style, { display: 'flex', gap: '8px', justifyContent: 'flex-end' });
      const button = (label: string, primary: boolean) => {
        const b = document.createElement('button');
        b.textContent = label;
        Object.assign(b.style, {
          font: 'inherit', padding: '8px 16px', borderRadius: '8px', border: 'none', cursor: 'pointer',
          background: primary ? '#0a84ff' : 'transparent', color: primary ? '#fff' : 'inherit',
        });
        return b;
      };
      const cancel = button(spanish() ? 'Cancelar' : 'Cancel', false);
      const ok = button('OK', true);
      row.append(cancel, ok);
      box.append(input, row);
      overlay.append(box);

      const finish = (event: Event, date?: Date) => {
        overlay.remove();
        onChange(event, date);
      };
      const accept = () => {
        const date = parse(mode, input.value, value);
        if (date) finish({ type: 'set' }, date);
        else input.focus();
      };
      ok.addEventListener('click', accept);
      cancel.addEventListener('click', () => finish({ type: 'dismissed' }));
      overlay.addEventListener('click', e => e.target === overlay && finish({ type: 'dismissed' }));
      box.addEventListener('keydown', e => {
        if (e.key === 'Enter') accept();
        if (e.key === 'Escape') finish({ type: 'dismissed' });
      });
      document.body.append(overlay);
      input.focus();
    } catch (error) {
      onError?.(error);
    }
  },
};
