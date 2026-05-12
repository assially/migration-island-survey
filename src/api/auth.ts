import type { AuthUser, OrganizationUnit, UserRole } from '../types/auth'

async function parseJsonError(res: Response): Promise<string> {
  try {
    const j = (await res.json()) as { error?: string }
    if (j?.error) return j.error
  } catch {
    /* ignore */
  }
  return `${res.status} ${res.statusText}`
}

export async function loginApi(body: {
  username: string
  password: string
}): Promise<{ token: string; user: AuthUser }> {
  const res = await fetch('/api/auth/login', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  })
  if (!res.ok) throw new Error(await parseJsonError(res))
  return res.json() as Promise<{ token: string; user: AuthUser }>
}

export async function registerApi(body: {
  username: string
  password: string
  organizationUnit: OrganizationUnit
  phone: string
}): Promise<{ ok: boolean; message?: string }> {
  const res = await fetch('/api/auth/register', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  })
  if (!res.ok) throw new Error(await parseJsonError(res))
  return res.json() as Promise<{ ok: boolean; message?: string }>
}

export async function fetchMe(token: string): Promise<{ user: AuthUser }> {
  const res = await fetch('/api/auth/me', {
    headers: { Authorization: `Bearer ${token}` },
  })
  if (!res.ok) throw new Error(await parseJsonError(res))
  return res.json() as Promise<{ user: AuthUser }>
}

export interface PendingUserRow {
  id: number
  username: string
  role: UserRole
  roleLabel?: string
  organizationUnit: OrganizationUnit
  phone: string
  createdAt: string
}

export async function fetchPendingUsers(
  token: string,
): Promise<{ users: PendingUserRow[] }> {
  const res = await fetch('/api/auth/pending-users', {
    headers: { Authorization: `Bearer ${token}` },
  })
  if (!res.ok) throw new Error(await parseJsonError(res))
  return res.json() as Promise<{ users: PendingUserRow[] }>
}

export async function approveUserApi(
  token: string,
  userId: number,
  approve: boolean,
): Promise<void> {
  const res = await fetch('/api/auth/approve-user', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify({ userId, approve }),
  })
  if (!res.ok) throw new Error(await parseJsonError(res))
}

export async function requestPasswordResetApi(body: {
  username: string
  phone: string
}): Promise<{ ok: boolean; message?: string }> {
  const res = await fetch('/api/auth/request-password-reset', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  })
  if (!res.ok) throw new Error(await parseJsonError(res))
  return res.json() as Promise<{ ok: boolean; message?: string }>
}

export interface PasswordResetRequestRow {
  id: number
  userId: number
  username: string
  role: UserRole
  roleLabel?: string
  organizationUnit: OrganizationUnit
  phone: string
  createdAt: string
}

export async function fetchPasswordResetRequests(
  token: string,
): Promise<{ requests: PasswordResetRequestRow[] }> {
  const res = await fetch('/api/auth/password-reset-requests', {
    headers: { Authorization: `Bearer ${token}` },
  })
  if (!res.ok) throw new Error(await parseJsonError(res))
  return res.json() as Promise<{ requests: PasswordResetRequestRow[] }>
}

export async function resolvePasswordResetRequestApi(
  token: string,
  requestId: number,
  approve: boolean,
  newPassword?: string,
): Promise<void> {
  const res = await fetch('/api/auth/resolve-password-reset-request', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify({ requestId, approve, newPassword }),
  })
  if (!res.ok) throw new Error(await parseJsonError(res))
}

export interface ManagedUserRow {
  id: number
  username: string
  role: UserRole
  roleLabel?: string
  organizationUnit: OrganizationUnit
  phone: string
  approvalStatus: string
  createdAt: string
}

export async function fetchAllUsers(
  token: string,
): Promise<{ users: ManagedUserRow[] }> {
  const res = await fetch('/api/auth/all-users', {
    headers: { Authorization: `Bearer ${token}` },
  })
  if (!res.ok) throw new Error(await parseJsonError(res))
  return res.json() as Promise<{ users: ManagedUserRow[] }>
}

export async function adminResetPasswordApi(
  token: string,
  userId: number,
  newPassword: string,
): Promise<void> {
  const res = await fetch('/api/auth/admin-reset-password', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify({ userId, newPassword }),
  })
  if (!res.ok) throw new Error(await parseJsonError(res))
}
