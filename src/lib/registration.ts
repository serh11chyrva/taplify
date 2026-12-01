export const maxUsernameLength = 32;
export const maxPublicNameLength = 100;

export const usernameFormatError = `Use 1 to ${maxUsernameLength} Latin letters, digits, or underscores.`;
export const usernameTakenError = "This username is already taken.";
export const publicNameError = `Enter a public name of 1 to ${maxPublicNameLength} characters.`;

export function isValidUsername(value: unknown): value is string {
  return typeof value === "string"
    && value.length > 0
    && value.length <= maxUsernameLength
    && !/[^A-Za-z0-9_]/.test(value);
}

export function isValidPublicName(value: unknown): value is string {
  if (typeof value !== "string") return false;
  const name = value.trim();
  return name.length > 0 && name.length <= maxPublicNameLength;
}
