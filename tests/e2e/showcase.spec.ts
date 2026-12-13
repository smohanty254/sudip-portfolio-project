import { expect, test } from '@playwright/test'

test('federated form supports validation, preview and navigation', async ({ page }) => {
  await page.goto('/forms')
  await expect(page.getByRole('heading', { name: 'Design your form' })).toBeVisible()
  await page.getByLabel('Field label').fill(' ')
  await page.getByRole('button', { name: /Add field/ }).click()
  await expect(page.getByRole('alert')).toHaveText('Enter at least two characters.')
  await page.getByLabel('Field label').fill('Department')
  await page.getByRole('button', { name: /Add field/ }).click()
  await page.getByRole('textbox', { name: 'Full name *' }).fill('Alex')
  await page.getByRole('textbox', { name: 'Work email *' }).fill('alex@example.com')
  await page.getByRole('textbox', { name: 'Department', exact: true }).fill('Engineering')
  await page.getByRole('button', { name: /Submit preview/ }).click()
  await expect(page.getByRole('status')).toContainText('Engineering')
  await page.getByRole('button', { name: 'Remove Department' }).click()
  await expect(page.getByRole('textbox', { name: 'Department', exact: true })).toHaveCount(0)
  await page.getByRole('link', { name: 'Architecture', exact: true }).click()
  await expect(page.getByRole('heading', { name: 'One product. Many boundaries.' })).toBeVisible()
  await page.getByRole('link', { name: 'Form designer', exact: true }).click()
  await expect(page.getByRole('heading', { name: 'Design your form' })).toBeVisible()
})

test('shows an explicit message if the remote is unavailable', async ({ page }) => {
  await page.route('http://127.0.0.1:14174/**', (route) => route.abort())
  await page.goto('/forms')
  await expect(page.getByRole('alert')).toContainText('form designer could not be loaded')
})

test('renders inventory rows returned by the API', async ({ page }) => {
  await page.route('**/api/inventory', (route) => route.fulfill({
    json: [{ id: 1, name: 'Keyboard', category: 'Devices', stock: 3, status: 'Low stock' }],
  }))
  await page.goto('/inventory')
  await expect(page.getByRole('gridcell', { name: 'Keyboard' })).toBeVisible()
  await expect(page.getByRole('gridcell', { name: 'Low stock' })).toBeVisible()
})
