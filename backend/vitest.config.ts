import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    projects: [
      {
        test: {
          name: 'api',
          environment: 'node',
          include: ['src/**/*.test.ts', 'test/**/*.test.ts'],
          exclude: ['test/integration/**'],
          // Roda antes do api:integration: os dois juntos disputavam CPU e disco e
          // estouravam o tempo do primeiro teste de test/api/* (P4 de docs/08).
          sequence: { groupOrder: 0 },
          // Rede de proteção para pressão de fora (antivírus, outro programa); a
          // correção é a sequência acima.
          testTimeout: 15_000,
        },
      },
      {
        // Precisa do Docker: sobe um PostgreSQL de verdade com o Testcontainers.
        test: {
          name: 'api:integration',
          environment: 'node',
          include: ['test/integration/**/*.test.ts'],
          globalSetup: ['test/integration/global-setup.ts'],
          sequence: { groupOrder: 1 },
          testTimeout: 30_000,
          hookTimeout: 120_000,
          fileParallelism: false,
        },
      },
    ],
  },
});
