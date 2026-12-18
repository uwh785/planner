import { fileURLToPath } from 'node:url';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

const extensions = ['.web.tsx', '.web.ts', '.web.js', '.tsx', '.ts', '.jsx', '.js', '.json'];
const here = (path: string) => fileURLToPath(new URL(path, import.meta.url));

// The phone app's code, compiled for the desktop webview. Native-only packages
// are swapped for shims backed by the browser or by Tauri commands.
export default defineConfig({
  plugins: [react()],
  define: {
    __DEV__: JSON.stringify(process.env.NODE_ENV !== 'production'),
  },
  resolve: {
    extensions,
    dedupe: ['react', 'react-dom', 'react-native-web'],
    alias: [
      { find: /^@\//, replacement: here('../native-client/src/') },
      { find: /^react-native\/Libraries\/.*/, replacement: here('src/shims/native-only.ts') },
      { find: /^react-native$/, replacement: here('src/shims/react-native.ts') },
      { find: /^@op-engineering\/op-sqlite$/, replacement: here('src/shims/op-sqlite.ts') },
      { find: /^react-native-keychain$/, replacement: here('src/shims/keychain.ts') },
      { find: /^@react-native-community\/netinfo$/, replacement: here('src/shims/netinfo.ts') },
      { find: /^@react-native-community\/datetimepicker$/, replacement: here('src/shims/datetimepicker.ts') },
      { find: /^@react-native-async-storage\/async-storage$/, replacement: here('src/shims/async-storage.ts') },
      { find: /^@react-native\/assets-registry\/registry$/, replacement: here('src/shims/assets-registry.ts') },
      { find: /^react-native-get-random-values$/, replacement: here('src/shims/empty.ts') },
    ],
  },
  // The dev pre-bundler resolves on its own; give it the .web files too.
  optimizeDeps: { rolldownOptions: { resolve: { extensions } } },
  server: { port: 1420, strictPort: true },
  clearScreen: false,
});
