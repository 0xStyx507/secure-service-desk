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
  const login = page.getByRole('heading', { name: 'Iniciar sesión en la demo' });
  const enter = page.getByRole('button', { name: 'Entrar como soporte' });
  const subject = 'Solicitud creada desde el móvil';
  await login.waitFor();
  const icon = await page.request.get(origin + base + 'shield.svg');
  assert.equal(icon.status(), 200);
  assert.match(icon.headers()['content-type'], /^image\/svg\+xml/);
  assert.match(await icon.text(), /#1FFF8A/);
  await page.waitForFunction(() => {
    const logo = document.querySelector('.auth-story img.brand__mark');
    return logo?.complete && logo.naturalWidth > 0;
  });
  assert.equal(await page.locator('input[type="password"]').count(), 0);
  await enter.click();
  await page.getByText('Demo · datos ficticios · guardado local si está disponible').waitFor();
  await page.getByText('Acceso al portal de soporte', { exact: true }).waitFor();
  assert.equal(await page.getByRole('button', { name: 'MCP Console' }).count(), 0);
  await page.waitForFunction(() => {
    const logo = document.querySelector('.sidebar img.brand__mark');
    return logo?.complete && logo.naturalWidth > 0;
  });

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
  await login.waitFor();
  await enter.click();
  await page.getByText(subject, { exact: true }).click();
  await page.getByRole('heading', { name: subject }).waitFor();
  await page.getByText('v1', { exact: true }).waitFor();
  await page.getByRole('listitem').filter({ hasText: 'Comentario de demostración' }).waitFor();

  // Returning to the login screen must not erase the saved changes.
  await page.getByRole('button', { name: 'Cerrar', exact: true }).click();
  await page.getByRole('button', { name: 'Cerrar sesión' }).click();
  await login.waitFor();
  await page.getByRole('button', { name: 'Restablecer demo' }).click();
  await page.getByRole('button', { name: 'Cancelar' }).click();
  await enter.click();
  await page.getByText(subject, { exact: true }).waitFor();

  await page.getByRole('button', { name: 'Cerrar sesión' }).click();
  await page.evaluate(() => localStorage.setItem('unrelated-app', 'keep'));
  await page.getByRole('button', { name: 'Restablecer demo' }).click();
  await page.getByRole('button', { name: 'Confirmar restablecimiento' }).click();
  await page.getByText('Demo restablecida.').waitFor();
  await page.reload();
  await enter.click();
  await page.getByText('Acceso al portal de soporte', { exact: true }).waitFor();
  assert.equal(await page.getByText(subject, { exact: true }).count(), 0);
  assert.equal(await page.evaluate(() => localStorage.getItem('unrelated-app')), 'keep');

  await page.evaluate(() =>
    localStorage.setItem('secure-service-desk:pages-demo:v1', '{malformed'),
  );
  await page.reload();
  await enter.click();
  await page.getByText('Acceso al portal de soporte', { exact: true }).waitFor();
  assert.deepEqual(blocked, []);
  console.log(
    'PASS simulated login, reload persistence, reset, invalid-data fallback, and zero API/external requests',
  );
} finally {
  await browser.close();
}
