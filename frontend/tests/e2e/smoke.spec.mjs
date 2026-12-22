// Playwright E2E Smoke Suite — verifies critical routes render with 0 uncaught errors.
// Run via: npx playwright test frontend/tests/e2e/smoke.spec.mjs
import { test, expect } from '@playwright/test';

const BASE_URL = process.env.E2E_BASE_URL || 'http://127.0.0.1:4173';
const CRITICAL_ROUTES = [
  '/',
  '/explorar?tab=acoes',
  '/explorar?tab=fiis',
  '/explorar?tab=dividendos',
  '/acoes/PETR4',
  '/inteligencia?tab=ranking',
  '/inteligencia?tab=destaques',
  '/inteligencia?tab=cenarios',
  '/inteligencia?tab=alertas',
  '/carteira?tab=resumo',
  '/carteira?tab=listas',
  '/carteira?tab=movimentacoes',
  '/comparar',
  '/planos',
  '/termos',
  '/privacidade',
  '/sobre',
  // Rotas antigas redirecionam para as novas seções
  '/acoes',
  '/recomendacoes',
  '/estudos',
  '/buscar',
];

for (const route of CRITICAL_ROUTES) {
  test(`route ${route} renders without ErrorBoundary or uncaught pageerror`, async ({ page }) => {
    const pageErrors = [];
    page.on('pageerror', (err) => pageErrors.push(err.message));

    await page.goto(`${BASE_URL}${route}`, { waitUntil: 'domcontentloaded', timeout: 20000 });
    await page.waitForTimeout(800);

    const bodyText = await page.locator('body').innerText();
    expect(bodyText).not.toContain('Algo deu errado nesta tela');
    expect(bodyText.trim().length).toBeGreaterThan(20);
    expect(pageErrors).toEqual([]);
  });
}
