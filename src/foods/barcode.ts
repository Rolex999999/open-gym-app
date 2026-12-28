/** The last digit of a barcode is calculated from the others, which catches misreads. */
function hasCorrectCheckDigit(digits: string): boolean {
  const sum = [...digits]
    .reverse()
    .reduce((total, digit, i) => total + Number(digit) * (i % 2 === 0 ? 1 : 3), 0);
  return sum % 10 === 0;
}

/** UPC-E is a 12 digit code with zeros squeezed out. The sixth digit says where they were. */
function expandUpcE(short: string): string {
  const [system, a, b, c, d, e, last, check] = short;
  const middle =
    last <= '2'
      ? `${a}${b}${last}0000${c}${d}${e}`
      : last === '3'
        ? `${a}${b}${c}00000${d}${e}`
        : last === '4'
          ? `${a}${b}${c}${d}00000${e}`
          : `${a}${b}${c}${d}${e}0000${last}`;
  return `${system}${middle}${check}`;
}

/**
 * Reads a scanned or typed product barcode. Null when it is not one.
 * `type` is what the camera says it is, such as `upc_e`.
 */
export function readBarcode(text: string, type?: string): string | null {
  const digits = text.replace(/\s/g, '');
  if (!/^(\d{8}|\d{12}|\d{13})$/.test(digits)) return null;

  if (digits.length === 8) {
    if (type !== 'upc_e' && hasCorrectCheckDigit(digits)) return digits;
    if (!/^[01]/.test(digits)) return null; // UPC-E always starts with 0 or 1.
    const expanded = expandUpcE(digits);
    return hasCorrectCheckDigit(expanded) ? expanded : null;
  }
  if (!hasCorrectCheckDigit(digits)) return null;
  // Cameras may report a 12 digit code as 13 digits with a zero in front.
  return digits.length === 13 && digits.startsWith('0') ? digits.slice(1) : digits;
}
