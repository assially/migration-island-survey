export type UserRole = 'researcher' | 'data_admin' | 'super_admin'

export type OrganizationUnit = 'institute' | 'data_center' | 'super_center'

export interface AuthUser {
  id: number
  username: string
  role: UserRole
  roleLabel?: string
}
