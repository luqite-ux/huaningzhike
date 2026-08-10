import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { after, before, test } from 'node:test'

const port = 3111
const origin = `http://127.0.0.1:${port}`
const base = 'https://pub-c7a22068052144a5805830c30d280128.r2.dev/tenants/c0542148-cfbe-4c44-b7f2-7b36465032a2/products/hn-ms-eb-005/customer-update-2026-08-10'
const expectedImages = [1, 2, 3, 4, 5].map((index) => `${base}/0${index}.png`)
let server

async function waitForServer() {
  for (let attempt = 0; attempt < 60; attempt += 1) {
    try {
      const response = await fetch(`${origin}/products`)
      if (response.ok) return
    } catch {}
    await new Promise((resolve) => setTimeout(resolve, 500))
  }
  throw new Error('Next.js test server did not become ready')
}

before(async () => {
  server = spawn(process.execPath, ['node_modules/next/dist/bin/next', 'dev', '--hostname', '127.0.0.1', '--port', String(port)], {
    cwd: process.cwd(),
    env: {
      ...process.env,
      NEXT_PUBLIC_SUPABASE_URL: '',
      NEXT_PUBLIC_SUPABASE_ANON_KEY: '',
      NEXT_PUBLIC_TENANT_ID: '',
    },
    stdio: 'ignore',
  })
  await waitForServer()
})

after(() => {
  server?.kill()
})

test('HN-MS-EB-005 renders the approved main image and five-image gallery', async () => {
  const [listResponse, detailResponse] = await Promise.all([
    fetch(`${origin}/products`),
    fetch(`${origin}/products/hn-ms-eb-005`),
  ])
  assert.equal(listResponse.status, 200)
  assert.equal(detailResponse.status, 200)

  const [listHtml, detailHtml] = await Promise.all([listResponse.text(), detailResponse.text()])
  assert.match(listHtml, new RegExp(expectedImages[0].replaceAll('/', '\\/')))

  let previousIndex = -1
  for (const image of expectedImages) {
    const index = detailHtml.indexOf(image)
    assert.ok(index > previousIndex, `${image} must appear in the approved gallery order`)
    previousIndex = index
  }
})
