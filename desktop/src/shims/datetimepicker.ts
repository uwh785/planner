import { isDark, showDialog } from './dialog';

// The phone's system date/time dialog, as a modal with the webview's own
// <input type="date|time">. WebKitGTK has no popup picker, so the field stays
// visible and editable; Enter or OK sets, Escape, Cancel or a click outside
// dismisses.
type Event = { type: 'set' | 'dismissed' };
interface Options {
  value: Date;
  mode: 'date' | 'time';
  onChange: (event: Event, date?: Date) => void;
  onError?: (error: unknown) => void;
}

const pad = (n: number) => String(n).padStart(2, '0');
const spanish = () => !(localStorage.getItem('planner:planner.locale') ?? '').startsWith('en');

function parse(mode: 'date' | 'time', value: string, base: Date): Date | null {
  const date = new Date(base);
  const parts = value.split(mode === 'date' ? '-' : ':').map(Number);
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
      const input = document.createElement('input');
      input.type = mode;
      input.value =
        mode === 'date'
          ? `${value.getFullYear()}-${pad(value.getMonth() + 1)}-${pad(value.getDate())}`
          : `${pad(value.getHours())}:${pad(value.getMinutes())}`;
      input.setAttribute('aria-label', mode === 'date' ? (spanish() ? 'Fecha' : 'Date') : spanish() ? 'Hora' : 'Time');
      Object.assign(input.style, { font: 'inherit', padding: '10px', borderRadius: '8px', colorScheme: isDark() ? 'dark' : 'light' });
      let close = () => {};
      const accept = () => {
        const date = parse(mode, input.value, value);
        if (!date) return input.focus();
        close();
        onChange({ type: 'set' }, date);
      };
      input.addEventListener('keydown', e => e.key === 'Enter' && accept());
      close = showDialog(
        [input],
        [
          { text: spanish() ? 'Cancelar' : 'Cancel', kind: 'plain', onPress: () => (close(), onChange({ type: 'dismissed' })) },
          { text: 'OK', kind: 'primary', onPress: accept },
        ],
        () => onChange({ type: 'dismissed' }),
      );
    } catch (error) {
      onError?.(error);
    }
  },
};
