<template>
  <div class="change-email-page">
    <BrandLogo class="change-email-logo" />

    <h2 class="change-email-title">{{ t('changeEmail.title') }}</h2>

    <div class="change-email-card">
      <!-- Step 1: Enter new email & send code -->
      <div v-if="!success">
        <div class="current-email-row" v-if="currentEmail">
          <span class="current-email-label">{{ t('changeEmail.currentEmail') }}</span>
          <span class="current-email-value">{{ currentEmail }}</span>
        </div>

        <form class="change-email-form" @submit.prevent="handleChangeEmail">
          <label class="form-label" for="newEmail">{{ t('changeEmail.newEmail') }}</label>
          <input
            id="newEmail"
            v-model="newEmail"
            type="email"
            class="form-input"
            autocomplete="email"
            required
            :disabled="!active || loading"
            :placeholder="t('changeEmail.newEmailPlaceholder')"
            @blur="validateField('email')"
          />
          <div v-if="errors.email" class="input-error" role="alert">{{ errors.email }}</div>

          <button
            class="send-code-btn"
            type="button"
            :disabled="!canSendCode"
            @click="handleSendCode"
          >
            {{ sendCodeLabel }}
          </button>
          <p v-if="codeSent && !errors.code && !rejection" class="sent-notice" role="status">{{ t('changeEmail.codeSent') }}</p>

          <label class="form-label" for="code">{{ t('auth.verificationCode') }}</label>
          <div class="code-row">
            <input
              id="code"
              v-model="code"
              autocomplete="one-time-code"
              inputmode="numeric"
              maxlength="6"
              class="form-input code-input"
              :placeholder="t('auth.codePlaceholder')"
              required
              :disabled="!active || !codeSent || loading"
              @input="onCodeInput"
              @blur="validateField('code')"
            />
            <button class="verify-btn" type="submit" :disabled="!canSubmit">
              {{ loading ? t('changeEmail.saving') : t('changeEmail.confirm') }}
            </button>
          </div>
          <div v-if="errors.code" class="input-error" role="alert">{{ errors.code }}</div>
          <div v-else-if="rejection" class="input-error" role="alert">{{ t(rejection) }}</div>
        </form>
      </div>

      <!-- Step 2: Success -->
      <div v-else class="success-block" role="status">
        <div class="success-icon">&#10003;</div>
        <p class="success-text">{{ t('changeEmail.success') }}</p>
        <p v-if="redirectUri && active" class="success-hint">{{ t('changeEmail.redirecting') }}</p>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, reactive, ref, watch } from 'vue'
import { ElMessage } from 'element-plus'
import { sendEmailCode, changeEmailByCode } from '@/api/auth'
import BrandLogo from '@/components/BrandLogo.vue'
import { useI18n } from '@/i18n'
import { changeEmailCodeError, isEmailAddress, normalizedEmail } from '@/utils/emailAddress'
import { useEmailCooldown } from '@/utils/useEmailCooldown'
import { useAccountSession } from '@/utils/useAccountSession'

const { t } = useI18n()

const { currentEmail, active, token, isCurrent, redirectUri, returnToAccount } = useAccountSession()
const newEmail = ref('')
const code = ref('')
const loading = ref(false)
const codeSent = ref(false)
const { sendCooldown, startCooldown } = useEmailCooldown()
const success = ref(false)

const errors = reactive({ email: '', code: '' })
const rejection = ref<ReturnType<typeof changeEmailCodeError>>()
const address = computed(() => normalizedEmail(newEmail.value))
const isCurrentAddress = computed(() => address.value === normalizedEmail(currentEmail.value))

watch(address, () => {
  // Only a code sent to the new address can confirm the change.
  codeSent.value = false
  code.value = ''
  rejection.value = undefined
  errors.email = ''
  errors.code = ''
})

function validateField(field: 'email' | 'code') {
  if (field === 'email') {
    if (!newEmail.value.trim()) {
      errors.email = t('validation.emailRequired')
      return
    }
    if (!isEmailAddress(address.value)) {
      errors.email = t('validation.emailInvalid')
      return
    }
    if (isCurrentAddress.value) {
      errors.email = t('validation.emailDifferent')
      return
    }
    errors.email = ''
    return
  }

  if (!code.value.trim()) {
    errors.code = t('validation.codeRequired')
    return
  }
  if (!/^\d{6}$/.test(code.value)) {
    errors.code = t('validation.codeInvalid')
    return
  }
  errors.code = ''
}

const canSendCode = computed(() => {
  return active.value && !loading.value && !success.value && sendCooldown.value === 0 &&
    !errors.email && !isCurrentAddress.value && isEmailAddress(address.value)
})

const canSubmit = computed(() => {
  return active.value && codeSent.value && !loading.value && !success.value && !errors.email &&
    !errors.code && !rejection.value && /^\d{6}$/.test(code.value)
})

const sendCodeLabel = computed(() => {
  if (sendCooldown.value > 0) {
    return t('auth.resendCodeSeconds', { seconds: sendCooldown.value })
  }
  return codeSent.value ? t('auth.resendCode') : t('auth.sendCode')
})

function onCodeInput() {
  errors.code = ''
  rejection.value = undefined
  code.value = code.value.replace(/\D/g, '').slice(0, 6)
}

async function handleSendCode() {
  validateField('email')
  if (!isCurrent() || !canSendCode.value) return

  loading.value = true
  try {
    const sentTo = address.value
    const response = await sendEmailCode({ email: newEmail.value.trim() })
    if (!isCurrent() || address.value !== sentTo) return
    if (response.data !== true) return void ElMessage.error(t('error.requestFailed'))
    rejection.value = undefined
    errors.code = ''
    code.value = ''
    codeSent.value = true
    startCooldown()
  } catch {
    // The API client presents request failures.
  } finally {
    loading.value = false
  }
}

async function handleChangeEmail() {
  if (!isCurrent() || !canSubmit.value) return
  validateField('email')
  validateField('code')
  if (errors.email || errors.code) return

  loading.value = true
  try {
    const response = await changeEmailByCode({
      newEmail: newEmail.value.trim(),
      code: code.value.trim()
    }, token)
    if (!isCurrent()) return
    if (response.data !== true) return void ElMessage.error(t('error.requestFailed'))
    success.value = true
    returnToAccount()
  } catch (error: unknown) {
    if (isCurrent()) rejection.value = changeEmailCodeError(error)
  } finally {
    loading.value = false
  }
}
</script>

<style scoped>
.change-email-page {
  min-height: 100%;
  flex: 1 0 auto;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: flex-start;
  padding-top: 40px;
}

.change-email-logo {
  margin-bottom: 18px;
}

.change-email-title {
  font-size: 1.5rem;
  font-weight: bold;
  margin-bottom: 22px;
  text-align: center;
}

.change-email-card {
  box-sizing: border-box;
  width: min(472px, calc(100vw - 32px));
  max-width: 100%;
  background: #fff;
  border: 2px solid #e6e8ea;
  border-radius: 16px;
  padding: 24px;
}

.current-email-row {
  display: flex;
  flex-direction: column;
  gap: 4px;
  padding: 12px 14px;
  background: #f7f8fa;
  border-radius: 10px;
  margin-bottom: 18px;
}

.current-email-label {
  font-size: 0.85rem;
  color: #888;
  font-weight: 600;
}

.current-email-value {
  overflow-wrap: anywhere;
  font-size: 1rem;
  color: #333;
  font-weight: 500;
}

.change-email-form {
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.form-label {
  font-weight: 800;
  margin-bottom: 4px;
  margin-top: 6px;
  text-align: left;
}

.form-input {
  min-width: 0;
  padding: 12px 14px;
  border: 3px solid #d1d3d4;
  border-radius: 10px;
  font-size: 1rem;
  margin-bottom: 2px;
  background: #fff;
  outline: none;
  transition: border 0.2s;
}

.form-input:focus {
  border-color: #7ca89c;
}

.form-input:disabled {
  background: #f5f5f5;
  cursor: not-allowed;
}

.send-code-btn {
  margin-top: 6px;
  width: 100%;
  background: #111;
  color: #fff;
  font-size: 1.05rem;
  font-weight: bold;
  border: none;
  border-radius: 28px;
  padding: 12px 0;
  cursor: pointer;
  transition: background 0.2s;
}

.send-code-btn:hover {
  background: #333;
}

.send-code-btn:disabled {
  background: #999;
  cursor: not-allowed;
}

.sent-notice {
  margin: 0;
  font-size: .9rem;
  color: #126451;
}

.code-row {
  display: flex;
  gap: 10px;
  align-items: center;
}

.code-input {
  flex: 1;
}

@media (max-width: 420px) {
  .change-email-card { padding: 18px; }
  .code-row { flex-direction: column; align-items: stretch; }
  .code-input { flex: 0 0 auto; }
}

.verify-btn {
  min-width: 120px;
  background: #111;
  color: #fff;
  font-size: 1.05rem;
  font-weight: bold;
  border: none;
  border-radius: 28px;
  padding: 12px 14px;
  cursor: pointer;
  transition: background 0.2s;
}

.verify-btn:hover {
  background: #333;
}

.verify-btn:disabled {
  background: #999;
  cursor: not-allowed;
}

.input-error {
  color: #e53935;
  font-size: 0.95rem;
  margin-top: -6px;
}

.success-block {
  display: flex;
  flex-direction: column;
  align-items: center;
  padding: 32px 0;
  gap: 12px;
}

.success-icon {
  width: 56px;
  height: 56px;
  border-radius: 50%;
  background: #7ca89c;
  color: #fff;
  font-size: 2rem;
  display: flex;
  align-items: center;
  justify-content: center;
}

.success-text {
  font-size: 1.2rem;
  font-weight: 700;
  color: #333;
}

.success-hint {
  font-size: 0.95rem;
  color: #888;
}
</style>
