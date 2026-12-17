import { defineConfig } from 'vitest/config';

/* The tests cover pure game logic and need no DOM. */
export default defineConfig({
    test: {
        environment: 'node',
        include: ['src/**/*.test.ts'],
    },
});
