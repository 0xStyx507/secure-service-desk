import assert from 'node:assert/strict';
import { chromium } from 'playwright';

const origin = 'http://127.0.0.1:3001';
const base = '/secure-service-desk/';
const browser = await chromium.launch({ executablePath: process.env.SSD_CHROMIUM_EXECUTABLE });
const blocked = [];

try {
  const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
  page.setDefaultTimeout(10000);
  await page.route('**/*', async (route) => {
    const request = route.request();
    const url = new URL(request.url());
    if (
      url.origin !== origin ||
      request.method() !== 'GET' ||
      !(
        url.pathname === base ||
        url.pathname === `${base}shield.svg` ||
        url.pathname.startsWith(`${base}assets/`)
      )
    ) {
      blocked.push(`${request.method()} ${request.url()}`);
      await route.abort();
      return;
    }
    await route.continue();
  });

  const response = await page.goto(origin + base);
  assert.equal(response.status(), 200);
  await page.getByText('Demo · datos ficticios · cambios temporales').waitFor();
  await page.getByText('Acceso al portal de soporte', { exact: true }).waitFor();
  assert.equal(await page.getByRole('button', { name: 'MCP Console' }).count(), 0);

  await page.getByRole('button', { name: 'Nuevo ticket' }).click();
  await page.getByLabel('Asunto').fill('Solicitud creada desde el móvil');
  await page.getByLabel('Descripción').fill('Datos ficticios para probar GitHub Pages.');
  await page.getByRole('button', { name: 'Crear ticket' }).click();
  await page.getByRole('heading', { name: 'Solicitud creada desde el móvil' }).waitFor();

  await page.getByLabel('Comentario', { exact: true }).fill('Comentario de demostración');
  await page.getByRole('button', { name: 'Agregar comentario' }).click();
  await page.getByRole('listitem').filter({ hasText: 'Comentario de demostración' }).waitFor();
  await page.getByLabel('Nuevo estado').selectOption('IN_PROGRESS');
  await page.getByRole('button', { name: 'Guardar estado' }).click();
  await page.getByText('v1', { exact: true }).waitFor();

  await page.reload();
  await page.getByText('Acceso al portal de soporte', { exact: true }).waitFor();
  assert.equal(await page.getByText('Solicitud creada desde el móvil', { exact: true }).count(), 0);
  assert.deepEqual(blocked, []);
  console.log('PASS Pages subpath, mobile workflow, reset, and zero API/external requests');
} finally {
  await browser.close();
}
