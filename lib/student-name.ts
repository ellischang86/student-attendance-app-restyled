export function normalizeNickname(value: string): string {
  return value
    .trim()
    .toLocaleUpperCase('id-ID')
    .replace(/(['’])S\b/g, '$1s')
    .replace(/\bBROTHER\b/g, 'Brother')
    .replace(/\bSISTER\b/g, 'Sister');
}

export function normalizeFullName(value: string | null | undefined): string {
  return (value ?? '')
    .trim()
    .toLocaleLowerCase('id-ID')
    .replace(/(^|[^\p{L}\p{N}])(\p{L})/gu, (_, separator: string, letter: string) => (
      `${separator}${letter.toLocaleUpperCase('id-ID')}`
    ))
    .replace(/(['’])S\b/g, '$1s');
}

export function normalizeFullNameOrNickname(
  fullName: string | null | undefined,
  nickname: string | null | undefined
): string | null {
  const value = fullName?.trim() || nickname?.trim();
  return value ? normalizeFullName(value) : null;
}
