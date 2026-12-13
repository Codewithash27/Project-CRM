export interface UserProfile {
  id: string
  full_name: string
  email: string
  preferred_language: string
  is_active: boolean
  email_verified: boolean
  company_id: string | null
  team_id: string | null
  manager_id: string | null
  mobile: string | null
  roles: string[]
  permissions: string[]
  /** Which records the user sees: whole business, team, or own. */
  data_scope: 'all' | 'team' | 'own'
  /** The CRM seller (Super Admin). Business-only menus are hidden for them. */
  is_platform_admin: boolean
}

export interface PasswordPolicy {
  min_length: number
  require_uppercase: boolean
  require_lowercase: boolean
  require_number: boolean
  require_special: boolean
  special_pattern: string
}

export interface LoginInput {
  email: string
  password: string
  remember_me: boolean
}

export interface RegisterInput {
  full_name: string
  email: string
  password: string
  confirm_password: string
  preferred_language: string
}

export interface AccessUser {
  id: string
  full_name: string
  email: string
  mobile: string | null
  roles: string[]
  is_active: boolean
  company_id: string | null
  company_name: string | null
  team_id: string | null
  manager_id: string | null
}

export interface CompanyOption {
  id: string
  name: string
  status: string
}

export interface UserListData {
  items: AccessUser[]
  total: number
  can_create: boolean
  companies: CompanyOption[]
}

export interface PermissionPublic {
  id: string
  key: string
  description: string
}

export interface RolePublic {
  id: string
  name: string
  description: string
  permissions: PermissionPublic[]
  is_system?: boolean
  /** Empty for built-in roles; set for a custom role of one business. */
  company_id?: string | null
  data_scope?: 'all' | 'team' | 'own'
}
