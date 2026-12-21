import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// Public builds use a small allowlist. Fail the build if the app shell, seed,
// adapter or other data-bearing modules ever enter the dependency graph.
export default defineConfig({
  root: 'showcase',
  base: './',
  plugins: [react(), {
    name: 'limit-tour-imports',
    moduleParsed({id}) {
      const path = id.split('?')[0]!;
      if (path.includes('/node_modules/') || !path.includes('/src/')) return;
      const file = path.split('/src/').at(-1);
      if (!/^features\/spatial\/(architecture\.tsx|camera\.ts|scene\.tsx|ontology\.tsx|format\.ts|(scene|workspace|tokens)\.css)$/.test(file!)) {
        this.error('Unexpected source module in public tour: ' + path);
      }
    },
  }],
  build: { target:'es2022' },
});
