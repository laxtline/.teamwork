import { randomUUID } from 'node:crypto'
import { test, expect, login, apiOrigin } from './fixtures'

test('creates a task, moves it from a second session, and generates a fallback summary', async ({ page, browser, request, account }) => {
  const headers = { Authorization: 'Bearer ' + account.token }
  const teamResponse = await request.post(apiOrigin + '/api/v1/teams', {
    headers, data: { name: 'Demo Workspace ' + randomUUID().slice(0, 8) },
  })
  expect(teamResponse.status()).toBe(201)
  const team = await teamResponse.json()
  const projectResponse = await request.post(apiOrigin + '/api/v1/teams/' + team.id + '/projects', {
    headers, data: { name: 'Website release', key_prefix: 'WEB' },
  })
  expect(projectResponse.status()).toBe(201)
  const project = await projectResponse.json()
  const path = '/teams/' + team.id + '/projects/' + project.id

  await login(page, account)
  await page.goto(path)
  await expect(page.getByRole('heading', { name: project.name })).toBeVisible()
  await expect(page.getByTestId('kanban-column')).toHaveCount(5)
  await page.getByRole('button', { name: 'New task' }).click()
  await page.getByRole('dialog').getByLabel('Title').fill('Review release checklist')
  await page.getByRole('dialog').getByRole('button', { name: 'Create Task' }).click()
  const card = page.getByTestId('kanban-card').filter({ hasText: 'Review release checklist' })
  await expect(card).toBeVisible()
  const todo = page.getByRole('region', { name: 'To Do', exact: true })
  await card.dragTo(todo)
  await expect(todo.getByText('Review release checklist')).toBeVisible()

  const second = await browser.newContext({ viewport: { width: 390, height: 844 } })
  try {
    const mobile = await second.newPage()
    await login(mobile, account)
    await mobile.goto(path)
    await mobile.getByLabel('Move Review release checklist').selectOption('review')
    await expect(mobile.getByRole('region', { name: 'Review', exact: true }).getByText('Review release checklist')).toBeVisible()
    await expect(page.getByRole('region', { name: 'Review', exact: true }).getByText('Review release checklist')).toBeVisible()
    await expect(page.getByRole('region', { name: 'Backlog', exact: true }).getByTestId('kanban-card')).toHaveCount(0)
  } finally {
    await second.close()
  }

  if (process.env.TEAMPULSE_CAPTURE_BOARD === '1') {
    const demoTasks = [
      { title: 'Plan launch announcement', status: 'backlog', priority: 'low' },
      { title: 'Verify support links', status: 'todo', priority: 'medium' },
      { title: 'Polish mobile navigation', status: 'in_progress', priority: 'high' },
      { title: 'Publish help articles', status: 'done', priority: 'medium' },
    ]
    for (const task of demoTasks) {
      const created = await request.post(apiOrigin + '/api/v1/projects/' + project.id + '/tasks', { headers, data: task })
      expect(created.status()).toBe(201)
    }
    await page.setViewportSize({ width: 1600, height: 900 })
    await page.reload()
    await expect(page.getByTestId('kanban-card')).toHaveCount(5)
    await page.screenshot({ path: '../Page_Preview/kanban-board-test.png' })
  }

  await page.getByRole('link', { name: 'Review release checklist' }).click()
  await page.getByRole('button', { name: 'Task actions' }).click()
  await page.getByRole('menuitem', { name: 'Edit Task' }).click()
  const edit = page.getByRole('dialog')
  await edit.getByLabel('Assignee').selectOption({ label: 'Demo User' })
  await edit.getByLabel('Due Date').fill('2027-01-15T14:30')
  await edit.getByRole('button', { name: 'Save Changes' }).click()
  await expect(edit).toBeHidden()
  await expect(page.getByText('Demo User', { exact: true }).last()).toBeVisible()
  await page.goto(path)

  await page.getByRole('link', { name: 'Analytics' }).click()
  await expect(page.getByText('Rule-based summary', { exact: true })).toHaveCount(0)
  await page.getByRole('button', { name: 'Generate standup summary' }).click()
  await expect(page.getByText('Rule-based summary', { exact: true })).toBeVisible()
})

test('denies a signed-in user access to a different team board', async ({ page, request, account }) => {
  const headers = { Authorization: 'Bearer ' + account.token }
  const teamResponse = await request.post(apiOrigin + '/api/v1/teams', {
    headers, data: { name: 'Private Workspace ' + randomUUID().slice(0, 8) },
  })
  expect(teamResponse.status()).toBe(201)
  const team = await teamResponse.json()
  const projectResponse = await request.post(apiOrigin + '/api/v1/teams/' + team.id + '/projects', {
    headers, data: { name: 'Private board', key_prefix: 'PRIV' },
  })
  expect(projectResponse.status()).toBe(201)
  const project = await projectResponse.json()

  const email = 'outsider-' + randomUUID() + '@example.com'
  const password = 'Release-testing-7!'
  const outsider = await request.post(apiOrigin + '/api/v1/auth/register', {
    data: { email, password, full_name: 'Outside User' },
  })
  expect(outsider.status()).toBe(201)
  await login(page, { email, password })
  await page.goto('/teams/' + team.id + '/projects/' + project.id)
  await expect(page.getByRole('heading', { name: 'Project not found' })).toBeVisible()
  await expect(page.getByRole('button', { name: 'New task' })).toHaveCount(0)
})
