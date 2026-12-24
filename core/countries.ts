// ISO-3166-1 alpha-2 country codes. Stored on profiles.country and, for national news, on news_articles.country.
// Human labels are rendered in the user's language with Intl.DisplayNames, so no name table lives here.
export const COUNTRY_CODES = [
  'AF', 'AX', 'AL', 'DZ', 'AS', 'AD', 'AO', 'AI', 'AG', 'AR', 'AM', 'AW', 'AU', 'AT', 'AZ',
  'BS', 'BH', 'BD', 'BB', 'BY', 'BE', 'BZ', 'BJ', 'BM', 'BT', 'BO', 'BA', 'BW', 'BR', 'BN', 'BG', 'BF', 'BI',
  'KH', 'CM', 'CA', 'CV', 'KY', 'CF', 'TD', 'CL', 'CN', 'CO', 'KM', 'CG', 'CD', 'CR', 'CI', 'HR', 'CU', 'CY', 'CZ',
  'DK', 'DJ', 'DM', 'DO', 'EC', 'EG', 'SV', 'GQ', 'ER', 'EE', 'SZ', 'ET',
  'FJ', 'FI', 'FR', 'GA', 'GM', 'GE', 'DE', 'GH', 'GR', 'GD', 'GP', 'GU', 'GT', 'GN', 'GW', 'GY',
  'HT', 'HN', 'HK', 'HU', 'IS', 'IN', 'ID', 'IR', 'IQ', 'IE', 'IL', 'IT', 'JM', 'JP', 'JO',
  'KZ', 'KE', 'KI', 'KP', 'KR', 'KW', 'KG', 'LA', 'LV', 'LB', 'LS', 'LR', 'LY', 'LI', 'LT', 'LU',
  'MO', 'MG', 'MW', 'MY', 'MV', 'ML', 'MT', 'MH', 'MQ', 'MR', 'MU', 'MX', 'FM', 'MD', 'MC', 'MN', 'ME', 'MA', 'MZ', 'MM',
  'NA', 'NR', 'NP', 'NL', 'NZ', 'NI', 'NE', 'NG', 'MK', 'NO', 'OM',
  'PK', 'PW', 'PS', 'PA', 'PG', 'PY', 'PE', 'PH', 'PL', 'PT', 'PR', 'QA',
  'RE', 'RO', 'RU', 'RW', 'KN', 'LC', 'VC', 'WS', 'SM', 'ST', 'SA', 'SN', 'RS', 'SC', 'SL', 'SG', 'SK', 'SI', 'SB', 'SO', 'ZA', 'SS', 'ES', 'LK', 'SD', 'SR', 'SE', 'CH', 'SY',
  'TW', 'TJ', 'TZ', 'TH', 'TL', 'TG', 'TO', 'TT', 'TN', 'TR', 'TM', 'TV',
  'UG', 'UA', 'AE', 'GB', 'US', 'UY', 'UZ', 'VU', 'VA', 'VE', 'VN', 'YE', 'ZM', 'ZW',
] as const;
export type CountryCode = (typeof COUNTRY_CODES)[number];
export const isCountry = (c: string): c is CountryCode => (COUNTRY_CODES as readonly string[]).includes(c);

// World regions for news. A national article's region is derived from its country; some
// pan-regional sources set it directly. "hispano" = Spanish-speaking Latin America.
export const REGIONS = ['hispano', 'northam', 'europe', 'africa', 'asia', 'oceania'] as const;
export type Region = (typeof REGIONS)[number];
const BY_REGION: Record<Region, string[]> = {
  hispano: ['MX', 'GT', 'HN', 'SV', 'NI', 'CR', 'PA', 'CU', 'DO', 'PR', 'CO', 'VE', 'EC', 'PE', 'BO', 'CL', 'AR', 'PY', 'UY'],
  northam: ['US', 'CA'],
  europe: ['ES', 'FR', 'GB', 'DE', 'IT', 'PT', 'NL', 'IE', 'BE', 'CH', 'AT', 'SE', 'NO', 'DK', 'FI', 'PL', 'GR', 'CZ', 'HU', 'RO', 'UA', 'RU', 'RS', 'HR', 'SK', 'SI', 'BG', 'IS', 'LU', 'EE', 'LV', 'LT'],
  africa: ['NG', 'KE', 'ZA', 'EG', 'GH', 'MA', 'DZ', 'TN', 'ET', 'TZ', 'UG', 'SN', 'CI', 'CM', 'CD', 'AO', 'ZW', 'ZM', 'RW'],
  asia: ['IN', 'JP', 'CN', 'KR', 'KP', 'ID', 'PH', 'TH', 'VN', 'MY', 'SG', 'PK', 'BD', 'LK', 'NP', 'SA', 'AE', 'QA', 'IL', 'TR', 'IR', 'IQ', 'JO', 'LB', 'KZ', 'UZ', 'MM', 'KH', 'TW', 'HK'],
  oceania: ['AU', 'NZ', 'FJ', 'PG', 'WS', 'TO', 'VU', 'SB'],
};
export const REGION_OF: Record<string, Region> = Object.fromEntries(
  (Object.entries(BY_REGION) as [Region, string[]][]).flatMap(([r, cs]) => cs.map((c) => [c, r])),
);
export const isRegion = (r: string): r is Region => (REGIONS as readonly string[]).includes(r);
