import { getIronSession, SessionOptions } from 'iron-session'
import { cookies } from 'next/headers'
import bcrypt from 'bcryptjs'
import { settingsDb } from './db'

export interface SessionData {
  isLoggedIn: boolean
}

const sessionOptions: SessionOptions = {
  password: process.env.SESSION_SECRET || 'complex_password_at_least_32_characters_long_for_security',
  cookieName: 'ruggier-family-session',
  cookieOptions: {
    secure: process.env.NODE_ENV === 'production',
    httpOnly: true,
    sameSite: 'lax',
    maxAge: 60 * 60 * 24 * 30, // 30 days
  },
}

export async function getSession() {
  const cookieStore = await cookies()
  return getIronSession<SessionData>(cookieStore, sessionOptions)
}

export async function isAuthenticated(): Promise<boolean> {
  const session = await getSession()
  return session.isLoggedIn === true
}

export async function login(password: string): Promise<boolean> {
  const storedHash = await settingsDb.get('site_password_hash')

  if (!storedHash) {
    // First time setup - no password set yet, accept any password and set it
    const hash = await bcrypt.hash(password, 10)
    await settingsDb.set('site_password_hash', hash)
    const session = await getSession()
    session.isLoggedIn = true
    await session.save()
    return true
  }

  const isValid = await bcrypt.compare(password, storedHash)

  if (isValid) {
    const session = await getSession()
    session.isLoggedIn = true
    await session.save()
    return true
  }

  return false
}

export async function logout() {
  const session = await getSession()
  session.destroy()
}

export async function changePassword(currentPassword: string, newPassword: string): Promise<boolean> {
  const storedHash = await settingsDb.get('site_password_hash')

  if (!storedHash) {
    return false
  }

  const isValid = await bcrypt.compare(currentPassword, storedHash)

  if (!isValid) {
    return false
  }

  const newHash = await bcrypt.hash(newPassword, 10)
  await settingsDb.set('site_password_hash', newHash)
  return true
}
