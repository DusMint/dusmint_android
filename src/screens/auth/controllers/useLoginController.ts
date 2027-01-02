import { useState, useCallback } from 'react';
import { Keyboard } from 'react-native';
import { dusmintApi } from '@dusmint/api-client';
import { armGoogleSmsConsent } from '../../../utils/GoogleSmsConsent';

const PHONE_REGEX = /^[6-9]\d{9}$/;
const OTP_COOLDOWN_MS = 45_000;
const otpCooldownByPhone = new Map<string, number>();

export const getOtpCooldownRemaining = (fullPhone: string): number => {
  const expiresAt = otpCooldownByPhone.get(fullPhone) ?? 0;
  return Math.max(0, Math.ceil((expiresAt - Date.now()) / 1000));
};

export const recordOtpSent = (fullPhone: string): void => {
  otpCooldownByPhone.set(fullPhone, Date.now() + OTP_COOLDOWN_MS);
};

export const useLoginController = (onSuccessNavigate: (phone: string) => void) => {
  const [phone, setPhone] = useState('');
  const [error, setError] = useState('');
  const [touched, setTouched] = useState(false);
  const [loading, setLoading] = useState(false);

  const isValid = PHONE_REGEX.test(phone.trim());

  const submitWithDigits = useCallback(async (digits: string) => {
    if (loading) return;
    Keyboard.dismiss();
    const cleanPhone = digits.trim();

    if (!PHONE_REGEX.test(cleanPhone)) {
      setError('Please enter a valid 10-digit mobile number');
      return;
    }

    const fullPhone = `+91${cleanPhone}`;

    // If an OTP was already sent to this phone within the last 45s, reuse it instead of spamming SMS
    if (getOtpCooldownRemaining(fullPhone) > 0) {
      setError('');
      onSuccessNavigate(cleanPhone);
      return;
    }

    setError('');
    setLoading(true);

    try {
      armGoogleSmsConsent();
      await dusmintApi.sendPhoneOtp(fullPhone);
      recordOtpSent(fullPhone);

      setLoading(false);
      onSuccessNavigate(cleanPhone);
    } catch (err: any) {
      setLoading(false);
      const serverMessage =
        err?.response?.data?.message ||
        (err?.code === 'ECONNREFUSED' || err?.message?.includes('Network Error') || err?.message?.includes('timeout')
          ? 'Unable to connect to server. Please check your internet connection or try again.'
          : err?.message || 'Could not send OTP. Please try again.');

      setError(serverMessage);
    }
  }, [loading, onSuccessNavigate]);

  const handlePhoneChange = useCallback((text: string) => {
    const clean = text.replace(/[^0-9]/g, '').slice(0, 10);
    setPhone(clean);
    if (error) {
      setError('');
    }
  }, [error]);

  const handleBlur = useCallback(() => {
    setTouched(true);
    if (phone.length > 0 && !PHONE_REGEX.test(phone.trim())) {
      setError('Please enter a valid 10-digit mobile number');
    }
  }, [phone]);

  const handleContinue = useCallback(async () => {
    submitWithDigits(phone);
  }, [phone, submitWithDigits]);

  return {
    phone,
    error,
    loading,
    isValid,
    touched,
    handlePhoneChange,
    handleBlur,
    handleContinue,
  };
};
