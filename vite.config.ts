import { defineConfig } from 'vite';

export default defineConfig({
  base: '/utilitytools/',
  build: {
    target: 'es2022',
    sourcemap: false,
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (id.includes('node_modules/heic-to')) {
            return 'heic-decoder';
          }
          if (id.includes('node_modules/fflate')) {
            return 'zip-packager';
          }
          if (id.includes('node_modules/pdf-lib') || id.includes('node_modules/@pdf-lib') || id.includes('node_modules/pako')) {
            return 'pdf-editor';
          }
          if (id.includes('node_modules/pdfjs-dist')) {
            return 'pdf-renderer';
          }
        },
      },
    },
  },
  worker: {
    format: 'es',
  },
});
