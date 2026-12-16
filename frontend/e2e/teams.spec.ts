import { randomUUID } from 'node:crypto'
import { test, expect, login, apiOrigin } from './fixtures'

test('creates a team and opens its project list', async ({ page, account }) => {
  const name = 'Release Team ' + randomUUID().slice(0, 8)
  await login(page, account)
  await page.goto('/teams')
  await expect(page.getByRole('heading', { name: 'Teams', exact: true })).toBeVisible()
  await page.getByRole('button', { name: 'Create Team', exact: true }).first().click()
  const dialog = page.getByRole('dialog')
  await dialog.getByLabel('Team Name').fill(name)
  await dialog.getByRole('button', { name: 'Create Team' }).click()
  await page.getByText(name, { exact: true }).click()
  await expect(page).toHaveURL(/\/teams\/[0-9a-f-]+$/)
  await expect(page.getByRole('heading', { name, exact: true })).toBeVisible()
})

test('dashboard shows pending, retry and empty states', async ({ page, account }) => {
  let allowResponse: () => void = () => {}
  const unblock = new Promise<void>((resolve) => { allowResponse = resolve })
  let fail = true
  await page.route(apiOrigin + '/api/v1/tasks/mine', async (route) => {
    await unblock
    await route.fulfill(fail
      ? { status: 503, json: { detail: 'Temporarily unavailable' } }
      : { json: { total: 0, done: 0, in_progress: 0, overdue: 0, due_soon: 0, tasks: [] } })
  })
  await login(page, account)
  await expect(page.getByText('Loading tasks...')).toBeVisible()
  allowResponse()
  await expect(page.getByRole('alert').getByText('Could not load your tasks.')).toBeVisible()
  fail = false
  await page.getByRole('button', { name: 'Retry' }).click()
  await expect(page.getByText('You have no open tasks assigned to you.')).toBeVisible()
})
