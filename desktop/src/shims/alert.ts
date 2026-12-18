import { showDialog, text, type DialogButton } from './dialog';

interface AlertButton {
  text?: string;
  style?: 'default' | 'cancel' | 'destructive';
  onPress?: () => void;
}

// React Native's Alert, which react-native-web leaves as a no-op. Buttons keep
// their order; Escape or a click outside acts as the cancel button.
export const Alert = {
  alert(title: string, message?: string, buttons: AlertButton[] = [{ text: 'OK' }]): void {
    const cancel = buttons.find(b => b.style === 'cancel');
    let close = () => {};
    const run = (b?: AlertButton) => {
      close();
      b?.onPress?.();
    };
    const mapped: DialogButton[] = buttons.map(b => ({
      text: b.text ?? 'OK',
      kind: b.style === 'destructive' ? 'destructive' : b.style === 'cancel' ? 'plain' : 'primary',
      onPress: () => run(b),
    }));
    const content = [text(title, true), ...(message ? [text(message, false)] : [])];
    close = showDialog(content, mapped, () => cancel?.onPress?.());
  },
};
