type State = { isConnected: boolean };
export default {
  addEventListener(listener: (state: State) => void): () => void {
    const notify = () => listener({ isConnected: navigator.onLine });
    window.addEventListener('online', notify);
    window.addEventListener('offline', notify);
    notify();
    return () => {
      window.removeEventListener('online', notify);
      window.removeEventListener('offline', notify);
    };
  },
};
