import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  base: '/surplusly/',
  resolve: {
    alias: {
      '@': decodeURIComponent(
        new URL('./src', import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1')
      ),
    },
  },
});
