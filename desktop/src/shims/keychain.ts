import { invoke } from '@tauri-apps/api/core';

// react-native-keychain's surface that KeychainSessionStore uses, over the
// system keyring commands in src-tauri.
export async function getGenericPassword({ service }: { service: string }) {
  const password = await invoke<string | null>('secret_get', { service });
  return password === null ? false : { username: 'session', password, service };
}

export async function setGenericPassword(_username: string, password: string, { service }: { service: string }) {
  await invoke('secret_set', { service, value: password });
  return true;
}

export async function resetGenericPassword({ service }: { service: string }) {
  await invoke('secret_delete', { service });
  return true;
}
