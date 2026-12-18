export function createAsyncStorage(name: string) {
  const key = (k: string) => `${name}:${k}`;
  return {
    getItem: async (k: string) => localStorage.getItem(key(k)),
    setItem: async (k: string, v: string) => localStorage.setItem(key(k), v),
    removeItem: async (k: string) => localStorage.removeItem(key(k)),
  };
}
export default createAsyncStorage('default');
