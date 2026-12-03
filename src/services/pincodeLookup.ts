import pincodeDistricts from '../data/pincodeDistricts.json';

const DISTRICT_MAP = pincodeDistricts as Record<string, string>;

export function extractPincode(text?: string | null): string | null {
  if (!text) return null;
  const match = text.match(/\b(\d{6})\b/);
  return match ? match[1] : null;
}

export function getDistrictFromPincode(pincodeOrText?: string | null): string | null {
  if (!pincodeOrText) return null;
  const pin = /^\d{6}$/.test(pincodeOrText.trim())
    ? pincodeOrText.trim()
    : extractPincode(pincodeOrText);
  if (!pin) return null;
  return DISTRICT_MAP[pin] || null;
}
