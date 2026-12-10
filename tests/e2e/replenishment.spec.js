const { test, expect } = require('@playwright/test');

test('Rezept, Bestellung und Teillieferung im Nachschub verfolgen', async ({ request, page }, testInfo) => {
  const email = `nachschub-${testInfo.project.name}-${Date.now()}@example.test`;
  const password = 'SicheresPasswort123!';
  expect((await request.post('/api/auth/register', { data: { email, password } })).ok()).toBeTruthy();
  const login = await request.post('/api/auth/login', { data: { email, password } });
  const { token } = await login.json();
  const headers = { Authorization: `Bearer ${token}` };
  for (const name of ['Präparat A', 'Präparat B', 'Präparat C', 'Präparat D']) {
    const created = await request.post('/api/medications', {
      headers,
      data: { name, dosage_morning: 1, tablets_per_package: 30, current_stock: name === 'Präparat D' ? 30 : 3 }
    });
    expect(created.ok()).toBeTruthy();
  }

  await page.goto('/login');
  await page.getByLabel('E-Mail').fill(email);
  await page.getByLabel('Passwort').fill(password);
  await page.getByRole('button', { name: 'Login' }).click();

  await page.getByRole('navigation', { name: 'Hauptnavigation' }).getByRole('link', { name: 'Nachschub' }).click();
  const nachschub = page.getByRole('region', { name: 'Nachschub' });
  const row = name => nachschub.getByRole('listitem').filter({ hasText: name });
  await expect(nachschub).toBeVisible();
  await row('Präparat A').getByRole('checkbox').check();
  await row('Präparat C').getByRole('checkbox').check();
  await nachschub.getByRole('button', { name: 'Weitere Medikamente anzeigen' }).click();
  await row('Präparat D').getByRole('checkbox').check();
  await nachschub.getByRole('button', { name: 'Rezept erhalten (3)' }).click();
  await expect(nachschub.getByRole('status')).toHaveText('Rezepterhalt für 3 Medikamente erfasst.');
  await expect(row('Präparat B').getByRole('button', { name: 'Nachschub einplanen' })).toBeVisible();
  await row('Präparat C').getByRole('button', { name: 'Weitere Aktionen' }).click();
  await row('Präparat C').getByRole('menuitem', { name: 'Rezepterhalt zurücknehmen' }).click();
  await expect(nachschub.getByRole('heading', { name: /Rezept besorgen/ }).locator('..').getByText('Präparat C')).toBeVisible();
  await row('Präparat A').getByRole('button', { name: 'Bei der Apotheke bestellt' }).click();
  await row('Präparat A').getByRole('button', { name: 'Weitere Aktionen' }).click();
  await row('Präparat A').getByRole('menuitem', { name: 'Bestellung zurücksetzen' }).click();
  await row('Präparat A').getByRole('button', { name: 'Bei der Apotheke bestellt' }).click();
  await row('Präparat A').getByRole('button', { name: 'Packung hinzufügen' }).click();
  const modal = page.getByRole('dialog', { name: 'Packung hinzufügen' });
  await modal.getByLabel('Weitere Packungen stehen aus').check();
  await modal.getByRole('button', { name: 'Bestätigen' }).click();
  await expect(modal).toBeHidden();
  await page.reload();
  await expect(row('Präparat A')).toContainText('33');
  await expect(nachschub.getByRole('heading', { name: /Bei der Apotheke bestellt/ }).locator('..').getByText('Präparat A')).toBeVisible();
  await row('Präparat A').getByRole('link', { name: 'Präparat A' }).click();
  await expect(page.getByRole('heading', { name: 'Präparat A', level: 1 })).toBeVisible();
  await page.getByRole('button', { name: /Zurück/ }).click();
  await expect(page).toHaveURL(/\/replenishment$/);
  await row('Präparat A').getByRole('button', { name: 'Weitere Aktionen' }).click();
  await row('Präparat A').getByRole('menuitem', { name: 'Besorgung beenden' }).click();
  await expect(row('Präparat A')).toHaveCount(0);

  const direct = row('Präparat D');
  const detail = await direct.getByRole('link', { name: 'Präparat D' }).getAttribute('href');
  await direct.getByRole('button', { name: 'Packung hinzufügen' }).click();
  const packageSize = modal.getByLabel('Packungsgröße (Tabletten)');
  await packageSize.fill('10000');
  await modal.getByRole('button', { name: 'Bestätigen' }).click();
  await expect(modal.getByRole('alert')).toHaveText('Bestand darf 10000 nicht überschreiten');
  await packageSize.fill('30');
  const bookingUrl = `**/api${detail}/stock`.replace('/medication/', '/medications/');
  await page.route(bookingUrl, async route => {
    const response = await route.fetch();
    expect(response.ok()).toBeTruthy();
    await route.abort();
  }, { times: 1 });
  await modal.getByRole('button', { name: 'Bestätigen' }).click();
  await expect(modal.getByRole('alert')).toBeVisible();
  await page.reload();
  await expect(row('Präparat D')).toHaveCount(0);
  await nachschub.getByRole('button', { name: 'Packungsbuchung erneut versuchen' }).click();
  await modal.getByRole('button', { name: 'Erneut versuchen' }).click();
  await expect(modal).toBeHidden();
  await expect(nachschub.getByRole('status')).toContainText('Packung wurde hinzugefügt.');
  await expect(row('Präparat D')).toHaveCount(0);
  await page.goto(detail);
  await expect(page.getByText('Aktueller Bestand:').locator('..')).toContainText('60');
  await expect(page.getByText('Packung hinzugefügt', { exact: true })).toBeVisible();
});

test('ein ausgeblendeter Vorschlag erscheint bei erneut verschlechtertem Warnstatus', async ({ request, page }, testInfo) => {
  const email = `vorschlag-${testInfo.project.name}-${Date.now()}@example.test`;
  const password = 'SicheresPasswort123!';
  expect((await request.post('/api/auth/register', { data: { email, password } })).ok()).toBeTruthy();
  const login = await request.post('/api/auth/login', { data: { email, password } });
  const { token } = await login.json();
  const headers = { Authorization: `Bearer ${token}` };
  const created = await request.post('/api/medications', {
    headers,
    data: { name: 'Präparat C', dosage_morning: 1, tablets_per_package: 30, current_stock: 3 }
  });
  const { medication } = await created.json();
  expect(created.ok()).toBeTruthy();

  await page.goto('/login');
  await page.getByLabel('E-Mail').fill(email);
  await page.getByLabel('Passwort').fill(password);
  await page.getByRole('button', { name: 'Login' }).click();
  await page.getByRole('navigation', { name: 'Hauptnavigation' }).getByRole('link', { name: 'Nachschub' }).click();
  const nachschub = page.getByRole('region', { name: 'Nachschub' });
  const row = nachschub.getByRole('listitem').filter({ hasText: 'Präparat C' });
  await row.getByRole('button', { name: 'Vorschlag ausblenden' }).click();
  await expect(row).toHaveCount(0);

  const setStock = async amount => {
    const response = await request.post(`/api/medications/${medication.id}/stock`, {
      headers, data: { action: 'set_stock', amount }
    });
    expect(response.ok()).toBeTruthy();
  };
  await setStock(10);
  await page.reload();
  await expect(nachschub.getByRole('button', { name: 'Ausgeblendete Vorschläge anzeigen' })).toBeVisible();
  await setStock(3);
  await page.reload();
  await expect(row.getByRole('button', { name: 'Vorschlag ausblenden' })).toBeVisible();

  await row.getByRole('button', { name: 'Vorschlag ausblenden' }).click();
  await expect(row).toHaveCount(0);
  await setStock(30);
  await setStock(3);
  await page.reload();
  await expect(row.getByRole('button', { name: 'Vorschlag ausblenden' })).toBeVisible();
});

test('Nachschubbuchung ist atomar, wiederholbar und benutzergebunden', async ({ request }, testInfo) => {
  const signup = async suffix => {
    const email = `nachschub-api-${suffix}-${testInfo.project.name}-${Date.now()}@example.test`;
    const password = 'SicheresPasswort123!';
    expect((await request.post('/api/auth/register', { data: { email, password } })).ok()).toBeTruthy();
    const login = await request.post('/api/auth/login', { data: { email, password } });
    const { token } = await login.json();
    return { Authorization: `Bearer ${token}` };
  };
  const headers = await signup('owner');
  const foreign = await signup('foreign');
  const created = await request.post('/api/medications', {
    headers,
    data: { name: 'Präparat D', dosage_morning: 1, tablets_per_package: 30, current_stock: 3 }
  });
  const { medication } = await created.json();
  expect(created.ok()).toBeTruthy();

  const receive = { action: 'receive_prescription', medications: [{ id: medication.id, revision: medication.replenishment_revision }] };
  expect((await request.post('/api/medications/replenishment', { headers: foreign, data: receive })).status()).toBe(404);

  const changed = await request.post('/api/medications/replenishment', { headers, data: receive });
  expect(changed.ok()).toBeTruthy();
  const { medications: [received] } = await changed.json();
  const stockUrl = `/api/medications/${medication.id}/stock`;
  const stock = { action: 'add_package', amount: 30, replenishment: { revision: received.replenishment_revision, keepOpen: false } };
  const bookingHeaders = { ...headers, 'Idempotency-Key': 'nachschub-abschluss' };
  const read = async () => (await (await request.get(`/api/medications/${medication.id}`, { headers })).json()).medication;

  const failed = await request.post(stockUrl, { headers: bookingHeaders, data: { ...stock, amount: 10_000 } });
  expect(failed.status()).toBe(400);
  expect(await read()).toMatchObject({ current_stock: 3, replenishment_stage: 'prescription_received' });
  for (let attempt = 0; attempt < 2; attempt++) {
    const booked = await request.post(stockUrl, { headers: bookingHeaders, data: stock });
    expect(booked.ok()).toBeTruthy();
    const result = await booked.json();
    expect(result.medication).toMatchObject({ current_stock: 33, replenishment_stage: null });
  }
  expect((await request.post(stockUrl, { headers: { ...headers, 'Idempotency-Key': 'veraltet' }, data: stock })).status()).toBe(409);
  expect(await read()).toMatchObject({ current_stock: 33, replenishment_stage: null });
  const { history } = await (await request.get(`/api/medications/${medication.id}/history`, { headers })).json();
  expect(history.filter(entry => entry.action === 'add_package')).toHaveLength(1);

  const { replenishment_revision: revision } = await read();
  expect((await request.post('/api/medications/replenishment', {
    headers, data: { action: 'plan', medications: [{ id: medication.id, revision }] }
  })).ok()).toBeTruthy();
  const { data } = await (await request.get('/api/data/export', { headers })).json();
  expect(data.medications[0].replenishment_stage).toBe('planned');
  expect((await request.post('/api/data/import', { headers, data: { data } })).ok()).toBeTruthy();
  const list = async () => (await (await request.get('/api/medications', { headers })).json()).medications;
  expect((await list())[0].replenishment_stage).toBe('planned');

  delete data.medications[0].replenishment_stage;
  delete data.medications[0].replenishment_dismissed_at_status;
  expect((await request.post('/api/data/import', { headers, data: { data } })).ok()).toBeTruthy();
  expect((await list())[0].replenishment_stage).toBeNull();
});
