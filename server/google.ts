import { createRemoteJWKSet, jwtVerify, type JWTVerifyGetKey } from 'jose'
import { z } from 'zod'
import { Problem, transaction } from './db.ts'
import type { Fan } from '../shared/cricket.ts'

const keys = createRemoteJWKSet(new URL('https://www.googleapis.com/oauth2/v3/certs'))
export async function googleFan(
  credential: string,
  audience: string,
  nonce: string,
  getKey: JWTVerifyGetKey = keys,
): Promise<Fan> {
  const { payload } = await jwtVerify(credential, getKey, {
    algorithms: ['RS256'],
    issuer: ['accounts.google.com', 'https://accounts.google.com'],
    audience,
    requiredClaims: ['sub', 'exp', 'iat', 'email', 'nonce'],
    maxTokenAge: '10m',
  }).catch(() => {
    throw new Problem(401, 'Google sign-in expired. Reopen the sign-in form and try again.')
  })
  const email = z.email().max(254).safeParse(payload.email)
  if (!email.success || payload.email_verified !== true || !payload.sub || payload.nonce !== nonce)
    throw new Problem(401, 'Google could not verify this sign-in.')
  const name =
    (typeof payload.name === 'string' ? payload.name : '')
      .replace(/[\p{Cc}\p{Cf}]/gu, '')
      .trim()
      .slice(0, 40) || 'Cricket fan'
  return transaction(async (c) => {
    const lookup = () =>
      c.query<Fan>('SELECT id,name,role FROM users WHERE google_sub=$1', [payload.sub])
    const existing = (await lookup()).rows[0]
    if (existing) return existing
    const inserted = await c.query<Fan>(
      'INSERT INTO users(email,name,google_sub) VALUES($1,$2,$3) ON CONFLICT DO NOTHING RETURNING id,name,role',
      [email.data.toLowerCase(), name, payload.sub],
    )
    const fan = inserted.rows[0] ?? (await lookup()).rows[0]
    if (!fan)
      throw new Problem(
        409,
        'This email already has a Krikbuzz account. Sign in with your original method.',
      )
    return fan
  })
}
