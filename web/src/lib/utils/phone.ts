export const PHONE_ERROR = "Enter a valid phone number: 7 to 20 characters, using digits, spaces, +, - and brackets, or leave it empty.";

/** Empty is allowed; otherwise 7-20 characters of digits, spaces, +, - and brackets, with at least one digit. */
export function isValidPhone(value: string): boolean {
  return value === "" || (/^[\d\s+()-]{7,20}$/.test(value) && /\d/.test(value));
}
