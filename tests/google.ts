import assert from 'node:assert/strict'
import { generateKeyPair, SignJWT, type JWTPayload } from 'jose'
import { isolated } from './fixture.ts'

const cleanup = await isolated()
try {
  const { googleFan } = await import('../server/google.ts')
  const { db } = await import('../server/db.ts')
  const { privateKey, publicKey } = await generateKeyPair('RS256')
  const claims = {
    sub: 'fan-123',
    email: 'google-fan@example.com',
    email_verified: true,
    name: 'Test fan',
    nonce: 'test-challenge',
  }
  const issue = (overrides: JWTPayload = {}) =>
    new SignJWT({
      ...claims,
      iss: 'https://accounts.google.com',
      aud: 'test-client',
      exp: Math.floor(Date.now() / 1000) + 300,
      ...overrides,
    })
      .setProtectedHeader({ alg: 'RS256' })
      .setIssuedAt()
      .sign(privateKey)
  const accept = (token: string) =>
    googleFan(token, 'test-client', 'test-challenge', async () => publicKey)
  const token = await issue()
  const [first, repeat] = await Promise.all([accept(token), accept(token)])
  assert.equal(first.id, repeat.id)
  assert.equal(first.role, 'fan')
  assert.equal((await accept(await issue({ email: 'new@example.com' }))).id, first.id)
  for (const invalid of [
    { aud: 'another-client' },
    { iss: 'https://example.com' },
    { email_verified: false },
    { nonce: 'expired' },
    { exp: 0 },
  ])
    await assert.rejects(accept(await issue(invalid)), { status: 401 })
  await db.query(
    "INSERT INTO users(email,name,hash,role) VALUES('admin@example.com','Existing','placeholder','admin')",
  )
  await assert.rejects(accept(await issue({ sub: 'other-user', email: 'admin@example.com' })), {
    status: 409,
  })
  console.log(
    'Google identity fixtures passed for concurrent signup, returning fan, changed email, existing admin collision and invalid claims.',
  )
} finally {
  await cleanup()
}
