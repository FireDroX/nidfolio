export const URL_LENGTH = 500;
export const WEB_ADDRESS = String.raw`^https://[^\s\p{Cc}\\]+$`;
const WEB_ADDRESS_PATTERN = new RegExp(WEB_ADDRESS, 'u');

export function isWebAddress(text: string): boolean {
  if ([...text].length > URL_LENGTH || !WEB_ADDRESS_PATTERN.test(text)) {
    return false;
  }
  const url = URL.parse(text);
  return url?.protocol === 'https:' && !url.username && !url.password;
}
