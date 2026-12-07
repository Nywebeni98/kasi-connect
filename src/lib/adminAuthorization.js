export function classifyAdminClaims(claims, expectedUserId) {
  if (!claims || claims.sub !== expectedUserId) return 'invalid-session'
  if (claims.app_metadata?.role !== 'admin') return 'role-required'

  const methods = Array.isArray(claims.amr) ? claims.amr : []
  const usedPassword = methods.some((method) => method?.method === 'password')
  const usedOAuth = methods.some((method) => method?.method === 'oauth')

  return usedPassword && !usedOAuth ? 'authorized' : 'password-required'
}
