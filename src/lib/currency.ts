export function currencyFractionDigits(currency: string) {
  return new Intl.NumberFormat("en", { style: "currency", currency }).resolvedOptions().maximumFractionDigits ?? 2;
}

export function majorToMinor(value: string, currency: string, maximum = 99_999_999) {
  if (!/^\d+(?:\.\d{1,3})?$/.test(value)) throw new Error("Choose a valid amount.");
  let exponent: number;
  try {
    exponent = currencyFractionDigits(currency);
  } catch {
    throw new Error("Unsupported ISO currency.");
  }
  const [whole, fraction = ""] = value.split(".");
  if (fraction.length > exponent) throw new Error("Too many decimal places for this currency.");
  const minor = Number(whole) * 10 ** exponent + Number((fraction + "0".repeat(exponent)).slice(0, exponent) || 0);
  if (!Number.isSafeInteger(minor) || minor < 1 || minor > maximum) throw new Error("Choose an amount within the supported payment range.");
  return minor;
}

export function minorToMajorString(minor: number, currency: string) {
  const exponent = currencyFractionDigits(currency);
  return (minor / 10 ** exponent).toFixed(exponent);
}

export function formatCurrency(minor: number, currency: string) {
  const exponent = currencyFractionDigits(currency);
  return new Intl.NumberFormat("en", {
    style: "currency",
    currency,
    minimumFractionDigits: exponent,
    maximumFractionDigits: exponent,
  }).format(minor / 10 ** exponent);
}