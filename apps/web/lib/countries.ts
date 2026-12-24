import { COUNTRY_CODES } from '@nexusfera/core/countries';
export { COUNTRY_CODES };

/** Localised country name for an ISO-3166 alpha-2 code, e.g. countryName('SV','es') -> 'El Salvador'. */
export const countryName = (code: string | null | undefined, locale: string) => {
  if (!code) return '';
  try { return new Intl.DisplayNames([locale], { type: 'region' }).of(code) ?? code; } catch { return code; }
};

/** Codes paired with their localised names, sorted for a <select>. */
export const countryOptions = (locale: string): [string, string][] =>
  COUNTRY_CODES.map((c) => [c, countryName(c, locale)] as [string, string]).sort((a, b) => a[1].localeCompare(b[1], locale));
