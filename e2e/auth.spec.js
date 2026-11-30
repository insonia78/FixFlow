import { expect, test } from '@playwright/test';

test('new account form validates matching passwords before submission', async ({ page }) => {
  await page.route('**/api/auth/session', (route) =>
    route.fulfill({ status: 401, json: { error: 'Authentication required.' } })
  );
  await page.goto('/');
  await expect(page.getByRole('heading', { name: 'Welcome back' })).toBeVisible();

  await page.getByRole('button', { name: 'New to FixFlow? Create an account' }).click();
  await expect(page.getByRole('heading', { name: 'Create your account' })).toBeVisible();

  await page.getByLabel('Email address').fill('member@example.com');
  await page.getByLabel('Password *', { exact: true }).fill('password123');
  await page.getByLabel('Confirm password').fill('different123');
  await page.getByRole('button', { name: 'Create account' }).click();

  await expect(page.getByRole('status')).toHaveText('Passwords do not match.');
});

test('sign-in loads the workspace setup through the API', async ({ page }) => {
  await page.route('**/api/auth/session', (route) =>
    route.fulfill({ status: 401, json: { error: 'Authentication required.' } })
  );
  await page.route('**/api/auth/sign-in', async (route) => {
    expect(route.request().postDataJSON()).toEqual({ email: 'member@example.com', password: 'password123' });
    await route.fulfill({ json: { user: { id: 'user-1', email: 'member@example.com' } } });
  });
  await page.route('**/api/memberships', (route) => route.fulfill({ json: [] }));
  await page.goto('/');
  await page.getByLabel('Email address').fill('member@example.com');
  await page.getByLabel('Password *', { exact: true }).fill('password123');
  await page.getByRole('button', { name: 'Sign in', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Create your workspace' })).toBeVisible();
});

test('rejects oversized attachments before saving equipment', async ({ page }) => {
  await page.addInitScript(() => {
    window.EventSource = class {
      addEventListener() {}
      close() {}
    };
  });
  await page.route('**/api/auth/session', (route) =>
    route.fulfill({ json: { user: { id: 'user-1', email: 'member@example.com' } } })
  );
  await page.route('**/api/memberships', (route) =>
    route.fulfill({ json: [{ workspace_id: 'workspace-1', role: 'Owner', workspaces: { name: 'Test workspace' } }] })
  );
  await page.route('**/api/workspaces/workspace-1/data', (route) =>
    route.fulfill({
      json: {
        equipment: [],
        reports: [],
        work_orders: [],
        parts: [],
        members: [],
        attachments: []
      }
    })
  );
  let saved = false;
  await page.route('**/api/equipment', (route) => {
    saved = true;
    return route.fulfill({ status: 500 });
  });
  await page.goto('/');
  await page.getByRole('button', { name: 'Add equipment' }).click();
  await page.getByLabel('Equipment name').fill('Pump');
  await page.getByLabel('Asset ID').fill('PUMP-1');
  await page.getByLabel('Image or document').setInputFiles({
    name: 'large.bin',
    mimeType: 'application/octet-stream',
    buffer: Buffer.alloc(4 * 1024 * 1024 + 1)
  });
  await page.getByRole('button', { name: 'Save equipment' }).click();
  await expect(page.getByRole('status')).toContainText('Attachments must be 4 MiB or smaller.');
  expect(saved).toBe(false);
});
