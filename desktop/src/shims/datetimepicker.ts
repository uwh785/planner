// The phone's system date/time dialog, as the webview's own picker. A hidden
// <input type="date|time"> is opened with showPicker(); a change resolves as
// 'set', closing it without a change (cancel or blur) as 'dismissed'.
type Event = { type: 'set' | 'dismissed' };
interface Options {
  value: Date;
  mode: 'date' | 'time';
  onChange: (event: Event, date?: Date) => void;
  onError?: (error: unknown) => void;
}

const pad = (n: number) => String(n).padStart(2, '0');

export const DateTimePickerAndroid = {
  open({ value, mode, onChange, onError }: Options): void {
    const input = document.createElement('input');
    input.type = mode;
    input.value =
      mode === 'date'
        ? `${value.getFullYear()}-${pad(value.getMonth() + 1)}-${pad(value.getDate())}`
        : `${pad(value.getHours())}:${pad(value.getMinutes())}`;
    Object.assign(input.style, { position: 'fixed', left: '50%', top: '50%', opacity: '0', pointerEvents: 'none' });
    let settled = false;
    const finish = (event: Event, date?: Date) => {
      if (settled) return;
      settled = true;
      input.remove();
      onChange(event, date);
    };
    input.addEventListener('change', () => {
      if (!input.value) return finish({ type: 'dismissed' });
      const date = new Date(value);
      if (mode === 'date') {
        const [y, m, d] = input.value.split('-').map(Number);
        date.setFullYear(y!, m! - 1, d!);
      } else {
        const [h, min] = input.value.split(':').map(Number);
        date.setHours(h!, min!, 0, 0);
      }
      finish({ type: 'set' }, date);
    });
    input.addEventListener('cancel', () => finish({ type: 'dismissed' }));
    input.addEventListener('blur', () => setTimeout(() => finish({ type: 'dismissed' }), 300));
    document.body.appendChild(input);
    try {
      input.focus();
      input.showPicker();
    } catch (error) {
      input.remove();
      settled = true;
      onError?.(error);
    }
  },
};
