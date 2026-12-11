import { env } from 'cloudflare:workers'
import { SignJWT, jwtVerify } from 'jose'

const encoder = new TextEncoder()

const envVars = env as unknown as { JWT_SECRET?: string }

function getSecret(): Uint8Array {
  const secret = envVars.JWT_SECRET ?? process.env.JWT_SECRET
  if (!secret) {
    throw new Error('JWT_SECRET environment variable is not set')
  }
  return encoder.encode(secret)
}

const PBKDF2_ITERATIONS = 100000

const toBase64 = (bytes: Uint8Array): string => Buffer.from(bytes).toString('base64')

export async function hashPassword(password: string): Promise<string> {
  const salt = crypto.getRandomValues(new Uint8Array(16))
  const keyMaterial = await crypto.subtle.importKey(
    'raw',
    encoder.encode(password),
    'PBKDF2',
    false,
    ['deriveBits'],
  )
  const bits = await crypto.subtle.deriveBits(
    {
      name: 'PBKDF2',
      salt,
      iterations: PBKDF2_ITERATIONS,
      hash: 'SHA-256',
    },
    keyMaterial,
    256,
  )
  const hash = new Uint8Array(bits)
  return `pbkdf2:${PBKDF2_ITERATIONS}:${toBase64(salt)}:${toBase64(hash)}`
}

export async function verifyPassword(password: string, storedHash: string): Promise<boolean> {
  try {
    const parts = storedHash.split(':')
    if (parts.length !== 4 || parts[0] !== 'pbkdf2') return false
    const iterations = parseInt(parts[1], 10)
    const salt = Buffer.from(parts[2], 'base64')
    const expected = Buffer.from(parts[3], 'base64')
    const keyMaterial = await crypto.subtle.importKey(
      'raw',
      encoder.encode(password),
      'PBKDF2',
      false,
      ['deriveBits'],
    )
    const bits = await crypto.subtle.deriveBits(
      {
        name: 'PBKDF2',
        salt,
        iterations,
        hash: 'SHA-256',
      },
      keyMaterial,
      256,
    )
    const actual = Buffer.from(new Uint8Array(bits))
    return actual.length === expected.length && actual.equals(expected)
  } catch {
    return false
  }
}

export interface TokenClaims {
  userId: string
  version: number
}

export async function createToken(userId: string, tokenVersion = 0): Promise<string> {
  return new SignJWT({ sub: userId, ver: tokenVersion, jti: crypto.randomUUID() })
    .setProtectedHeader({ alg: 'HS256' })
    .setIssuedAt()
    .setExpirationTime('7d')
    .sign(getSecret())
}

export async function verifyToken(token: string): Promise<TokenClaims> {
  const { payload } = await jwtVerify(token, getSecret())
  if (!payload.sub) throw new Error('Invalid token subject')
  return { userId: payload.sub, version: Number(payload.ver ?? 0) }
}

export const createCsrfToken = (): string => crypto.randomUUID()

export const tokensMatch = (a: unknown, b: unknown): boolean => {
  if (typeof a !== 'string' || typeof b !== 'string' || a.length !== b.length) return false
  let diff = 0
  for (let i = 0; i < a.length; i += 1) diff |= a.charCodeAt(i) ^ b.charCodeAt(i)
  return diff === 0
}
