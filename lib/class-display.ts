export function compactClassDisplay(value: string) {
  switch (value.trim().toLowerCase()) {
    case 'toddler':
      return { label: 'T', theme: 'toddler' };
    case 'faith':
      return { label: 'F', theme: 'faith' };
    case 'joy':
      return { label: 'J', theme: 'joy' };
    default:
      return { label: value, theme: 'default' };
  }
}
