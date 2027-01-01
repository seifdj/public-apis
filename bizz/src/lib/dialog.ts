import { Alert, Platform } from 'react-native';

/**
 * A word to the person, and a yes-or-no question before something that cannot be undone. On a phone these are the
 * system's own boxes. In a browser the phone's boxes do not exist (a call to them does nothing, so the action
 * behind « Retirer » never ran on the team site): the browser's own boxes are used there.
 */
export function say(message: string): void {
  if (Platform.OS === 'web') window.alert(message);
  else Alert.alert(message);
}

export function confirmAction(options: { title: string; message?: string; confirmLabel: string; cancelLabel: string; destructive?: boolean; onConfirm: () => void }): void {
  const { title, message, confirmLabel, cancelLabel, destructive = false, onConfirm } = options;
  if (Platform.OS === 'web') {
    if (window.confirm([title, message].filter(Boolean).join('\n\n'))) onConfirm();
    return;
  }
  Alert.alert(title, message, [
    { text: cancelLabel, style: 'cancel' },
    { text: confirmLabel, style: destructive ? 'destructive' : 'default', onPress: onConfirm },
  ]);
}
