// shortcut: spike only, keeps the session in localStorage; Task 4 moves it to the system keyring.
export async function getGenericPassword({ service }: { service: string }) {
  const password = localStorage.getItem(service);
  return password === null ? false : { username: 'session', password, service };
}
export async function setGenericPassword(_username: string, password: string, { service }: { service: string }) {
  localStorage.setItem(service, password);
  return true;
}
export async function resetGenericPassword({ service }: { service: string }) {
  localStorage.removeItem(service);
  return true;
}
