// The email service trims and lowercases the address before checking the code.
export function normalizedEmail(value: string): string {
  return value.trim().toLowerCase()
}

// Sending a code is a separate button and does not trigger HTML form validation.
export function isEmailAddress(value: string): boolean {
  return /^[^\s@]+@[^\s@.]+(?:\.[^\s@.]+)+$/.test(value.trim())
}

// Changing an email or password returns these two business errors in an HTTP 200
// response. A real HTTP 401 or any other 401 message still expires the session.
export function changeEmailCodeError(result: unknown) {
  if (!result || typeof result !== 'object' || !('code' in result) || result.code !== 401 || !('msg' in result)) return
  if (result.msg === 'Invalid verification code') return 'error.invalidCode'
  if (result.msg === 'Too many invalid verification code attempts, please try again later') return 'error.codeAttemptLimit'
}
