import { randomUUID } from 'node:crypto'
import { test as base, expect, request, type Page } from '@playwright/test'

export const apiOrigin = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8000'

type Account = { email: string; password: string; token: string }
export const test = base.extend<object, { account: Account }>({
  account: [async ({}, use) => {
    const url = new URL(apiOrigin)
    if (!['localhost', '127.0.0.1'].includes(url.hostname)) {
      throw new Error('Browser tests require a disposable local API')
    }
    const api = await request.newContext({ baseURL: apiOrigin })
    const email = 'browser-' + randomUUID() + '@example.com'
    const password = 'Release-testing-7!'
    const response = await api.post('/api/v1/auth/register', { data: { email, password, full_name: 'Demo User' } })
    expect(response.status()).toBe(201)
    const { access_token: token } = await response.json()
    await api.dispose()
    await use({ email, password, token })
  }, { scope: 'worker' }],
})

export async function login(page: Page, account: Pick<Account, 'email' | 'password'>) {
  await page.goto('/login')
  await page.getByLabel('Email').fill(account.email)
  await page.getByLabel('Password', { exact: true }).fill(account.password)
  await page.getByRole('button', { name: 'Sign in', exact: true }).click()
  await expect(page).toHaveURL(/\/dashboard$/)
}

export { expect }
