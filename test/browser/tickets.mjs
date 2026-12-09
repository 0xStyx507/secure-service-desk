import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import { chromium } from 'playwright';

const URL = 'http://127.0.0.1:3001';
const adminEmail = process.env.SSD_BROWSER_ADMIN_EMAIL;
const adminPassword = process.env.SSD_BROWSER_ADMIN_PASSWORD;
assert(adminEmail && adminPassword, 'Set the disposable stack admin credentials before testing.');

async function enter(page, email, password, register = false) {
  await page.goto(URL);
  if (register) await page.getByRole('tab', { name: 'Registrarme' }).click();
  await page.getByLabel('Correo electrónico').fill(email);
  await page.getByLabel('Contraseña').fill(password);
  await page
    .getByRole('button', { name: register ? 'Crear cuenta' : 'Entrar a la consola' })
    .click();
  await page.getByRole('button', { name: 'Nuevo ticket' }).waitFor();
}

async function openTicket(page, subject) {
  await page.getByRole('button', { name: /^Tickets/ }).click();
  await page.getByRole('button', { name: new RegExp(subject) }).click();
  await page.getByRole('heading', { name: subject, exact: true }).waitFor();
}

async function changeStatus(page, status, resolution) {
  await page.getByLabel('Nuevo estado').selectOption(status);
  if (resolution) await page.getByLabel('Resolución').fill(resolution);
  await page.getByRole('button', { name: 'Guardar estado' }).click();
}

async function addComment(page, body, internal = false) {
  if (internal) await page.getByLabel('Visibilidad').selectOption('INTERNAL');
  await page.getByLabel('Comentario', { exact: true }).fill(body);
  await page.getByRole('button', { name: 'Agregar comentario' }).click();
  await page.getByText(body, { exact: true }).waitFor();
}

async function createTicket(page, subject) {
  await page.getByRole('button', { name: 'Nuevo ticket' }).click();
  await page.getByLabel('Asunto').fill(subject);
  await page.getByLabel('Descripción').fill('Ticket ficticio para validar el flujo de la demo.');
  await page.getByRole('button', { name: 'Crear ticket' }).click();
  await page.getByRole('heading', { name: subject, exact: true }).waitFor();
}

const browser = await chromium.launch({ executablePath: process.env.SSD_CHROMIUM_EXECUTABLE });
const suffix = randomBytes(5).toString('hex');
const subject = `Sprint ticket ${suffix}`;
const publicComment = `Comentario público ${suffix}`;
const internalComment = `Nota restringida ${suffix}`;
const resolution = `Servicio restablecido ${suffix}`;

try {
  // browser.newPage creates an independent browser context for each session.
  const requester = await browser.newPage();
  await enter(
    requester,
    `requester-${suffix}@example.com`,
    `DemoUser${randomBytes(16).toString('hex')}`,
    true,
  );
  await createTicket(requester, subject);
  await addComment(requester, publicComment);
  assert.equal(await requester.getByLabel('Nuevo estado').count(), 0);
  console.log('PASS USER creates a ticket and posts a public comment');

  const staff = await browser.newPage();
  const stale = await browser.newPage();
  await enter(staff, adminEmail, adminPassword);
  await enter(stale, adminEmail, adminPassword);
  await openTicket(staff, subject);
  await openTicket(stale, subject);
  await addComment(staff, internalComment, true);

  await changeStatus(staff, 'IN_PROGRESS');
  await staff.getByText('v1', { exact: true }).waitFor();
  await changeStatus(stale, 'IN_PROGRESS');
  await stale.getByText('El ticket cambió.', { exact: false }).waitFor();
  await stale.getByRole('button', { name: 'Recargar ticket' }).click();
  await stale.getByText('v1', { exact: true }).waitFor();
  console.log('PASS ADMIN posts an internal note and stale updates require a reload');

  await requester.getByRole('button', { name: 'Cerrar', exact: true }).click();
  await openTicket(requester, subject);
  await requester.getByText('v1', { exact: true }).waitFor();
  await requester.getByText(publicComment, { exact: true }).waitFor();
  assert.equal(await requester.getByText(internalComment, { exact: true }).count(), 0);
  assert.equal(await requester.getByLabel('Visibilidad').count(), 0);
  console.log('PASS USER sees the public comment and updated status, not the internal note');

  await changeStatus(staff, 'RESOLVED', resolution);
  await staff.getByText(resolution, { exact: true }).waitFor();
  await changeStatus(staff, 'CLOSED');
  await staff.getByText('Reabre el ticket para agregar comentarios.').waitFor();
  assert.equal(await staff.getByRole('button', { name: 'Agregar comentario' }).count(), 0);
  await staff.getByText(internalComment, { exact: true }).waitFor();
  console.log('PASS ADMIN resolves and closes; existing comments stay readable');
} finally {
  await browser.close();
}
