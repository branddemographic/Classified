import dns from 'node:dns/promises';
import net from 'node:net';
import type Database from 'better-sqlite3';

export class CompaniesHouseConfigError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'CompaniesHouseConfigError';
  }
}

export interface IndustryTaxonomyMatch {
  matchedIndustryLabel: string;
  sicCodes: string[];
  extractedLocation: string | null;
  keywordQuery: string;
}

export interface CompaniesHouseSearchResult {
  companyNumber: string;
  companyName: string;
  companyStatus: string;
  companyType: string;
  dateOfCreation: string | null;
  addressSnippet: string;
  city: string;
  postcode: string;
  sicCodes: string[];
  sicDescriptions: string[];
  inferredDomain: string;
  visibleWebsiteUrl: string | null;
  hasWebsite: boolean;
  websiteCheckReason: string;
}

export interface CompaniesHouseSearchResponse {
  query: string;
  locationFilter: string | null;
  matchedIndustryLabel: string | null;
  matchedSicCodes: string[];
  totalResults: number;
  extractedCount: number;
  returnedCount: number;
  withoutWebsiteCount: number;
  filteredOutWithWebsiteCount: number;
  onlyWithoutWebsite: boolean;
  allCompanies: CompaniesHouseSearchResult[];
  companiesWithoutWebsite: CompaniesHouseSearchResult[];
  items: CompaniesHouseSearchResult[];
}

export const UK_SIC_DESCRIPTIONS: Record<string, string> = {
  '10710': 'Manufacture of bread, fresh pastry goods and cakes',
  '41201': 'Construction of commercial buildings',
  '41202': 'Construction of domestic buildings',
  '43210': 'Electrical installation',
  '43220': 'Plumbing, heat and air-conditioning installation',
  '43290': 'Other construction installation',
  '43320': 'Joinery installation',
  '43341': 'Painting',
  '43910': 'Roofing activities',
  '45200': 'Maintenance and repair of motor vehicles',
  '49410': 'Freight transport by road',
  '56101': 'Licensed restaurants',
  '56102': 'Unlicensed restaurants and cafes',
  '56210': 'Event catering activities',
  '56302': 'Public houses and bars',
  '62012': 'Business and domestic software development',
  '62020': 'Information technology consultancy activities',
  '62090': 'Other information technology service activities',
  '68310': 'Real estate agencies',
  '68320': 'Management of real estate on a fee or contract basis',
  '69102': 'Solicitors',
  '69109': 'Activities of patent and copyright agents; other legal activities',
  '69201': 'Accounting and auditing activities',
  '69202': 'Bookkeeping activities',
  '69203': 'Tax consultancy',
  '71111': 'Architectural activities',
  '71121': 'Engineering design activities for industrial process and production',
  '71122': 'Engineering related scientific and technical consulting',
  '71129': 'Other engineering activities',
  '73110': 'Advertising agencies',
  '75000': 'Veterinary activities',
  '81210': 'General cleaning of buildings',
  '81221': 'Window cleaning services',
  '81229': 'Other building and industrial cleaning activities',
  '81300': 'Landscape service activities',
  '86210': 'General medical practice activities',
  '86220': 'Specialists medical practice activities',
  '86230': 'Dental practice activities',
  '86900': 'Other human health activities',
  '93130': 'Fitness facilities',
  '96020': 'Hairdressing and other beauty treatment',
};

const INDUSTRY_PATTERNS: Array<{
  pattern: RegExp;
  label: string;
  sicCodes: string[];
}> = [
  {
    pattern: /\b(plumb|plumbing|heating|boiler|hvac|air[\s-]?conditioning|gas)\b/i,
    label: 'Plumbing, Heating & HVAC',
    sicCodes: ['43220'],
  },
  {
    pattern: /\b(electric|electrical|electrician|ev[\s-]?charg|solar)\b/i,
    label: 'Electrical & EV Installation',
    sicCodes: ['43210'],
  },
  {
    pattern: /\b(roof|roofing|roofer|cladding)\b/i,
    label: 'Roofing & Exterior Trades',
    sicCodes: ['43910'],
  },
  {
    pattern: /\b(construct|construction|builder|building|contractor|joiner|carpenter|paint|decorator)\b/i,
    label: 'Construction & Building Trades',
    sicCodes: ['41201', '41202', '43320', '43341', '43290'],
  },
  {
    pattern: /\b(dental|dentist|dentistry|orthodont|clinic|medical|physio|healthcare|doctor)\b/i,
    label: 'Dentistry, Medical & Clinics',
    sicCodes: ['86230', '86210', '86220', '86900'],
  },
  {
    pattern: /\b(vet|veterinary|pet care)\b/i,
    label: 'Veterinary Clinics',
    sicCodes: ['75000'],
  },
  {
    pattern: /\b(solicitor|legal|law|lawyer|conveyancing)\b/i,
    label: 'Legal & Solicitors',
    sicCodes: ['69102', '69109'],
  },
  {
    pattern: /\b(accountant|accounting|audit|bookkeep|tax)\b/i,
    label: 'Accounting, Tax & Audit',
    sicCodes: ['69201', '69202', '69203'],
  },
  {
    pattern: /\b(bakery|bakehouse|pastry|bread|patisserie|cafe|restaurant|catering|hospitality|pub|food)\b/i,
    label: 'Bakery, Hospitality & Food',
    sicCodes: ['10710', '56101', '56102', '56210', '56302'],
  },
  {
    pattern: /\b(clean|cleaning|janitor|window clean)\b/i,
    label: 'Commercial & Domestic Cleaning',
    sicCodes: ['81210', '81221', '81229'],
  },
  {
    pattern: /\b(landscap|garden|tree surgeon|grounds)\b/i,
    label: 'Landscaping & Grounds',
    sicCodes: ['81300'],
  },
  {
    pattern: /\b(garage|mechanic|auto|motor|car repair|mot)\b/i,
    label: 'Motor Repair & Garages',
    sicCodes: ['45200'],
  },
  {
    pattern: /\b(hair|barber|salon|beauty|aesthetic|spa)\b/i,
    label: 'Hair, Beauty & Salons',
    sicCodes: ['96020'],
  },
  {
    pattern: /\b(estate|property|letting|real estate)\b/i,
    label: 'Estate & Property Agencies',
    sicCodes: ['68310', '68320'],
  },
  {
    pattern: /\b(haulage|logistics|freight|transport|courier)\b/i,
    label: 'Freight, Haulage & Logistics',
    sicCodes: ['49410'],
  },
  {
    pattern: /\b(engineer|engineering|mechanical|manufacturing|industrial|oem)\b/i,
    label: 'Engineering & Industrial',
    sicCodes: ['71121', '71122', '71129'],
  },
  {
    pattern: /\b(architect|architecture)\b/i,
    label: 'Architecture',
    sicCodes: ['71111'],
  },
  {
    pattern: /\b(software|it|tech|technology|digital|marketing|advertising)\b/i,
    label: 'Software, IT & Marketing',
    sicCodes: ['62012', '62020', '62090', '73110'],
  },
  {
    pattern: /\b(fitness|gym|pilates|personal train)\b/i,
    label: 'Fitness & Gyms',
    sicCodes: ['93130'],
  },
];

const KNOWN_UK_CITIES = [
  'London',
  'Manchester',
  'Birmingham',
  'Leeds',
  'Edinburgh',
  'Glasgow',
  'Bristol',
  'Liverpool',
  'Sheffield',
  'Newcastle',
  'Cardiff',
  'Belfast',
  'Nottingham',
  'Leicester',
  'Coventry',
  'Bradford',
  'Brighton',
  'Southampton',
  'Portsmouth',
  'Reading',
  'York',
  'Oxford',
  'Cambridge',
  'Aberdeen',
  'Dundee',
  'Swansea',
  'Norwich',
  'Exeter',
  'Bath',
  'Milton Keynes',
];

export function resolveIndustryFromQuery(rawQuery: string, explicitLocation?: string): IndustryTaxonomyMatch | null {
  const trimmed = rawQuery.trim();
  if (!trimmed) return null;

  // Detect optional UK city inside query if no explicit location provided
  let extractedLocation: string | null = explicitLocation?.trim() || null;
  let cleanedQuery = trimmed;
  if (!extractedLocation) {
    for (const city of KNOWN_UK_CITIES) {
      const cityRegex = new RegExp(`\\b${city}\\b`, 'i');
      if (cityRegex.test(cleanedQuery)) {
        extractedLocation = city;
        cleanedQuery = cleanedQuery.replace(cityRegex, '').replace(/\s+/g, ' ').trim();
        break;
      }
    }
  }

  // Direct 5-digit UK SIC code input (e.g. "43220" or "43220, 43210")
  const explicitSicMatches = cleanedQuery.match(/\b\d{5}\b/g);
  if (explicitSicMatches && explicitSicMatches.length > 0) {
    const firstDesc = UK_SIC_DESCRIPTIONS[explicitSicMatches[0]];
    return {
      matchedIndustryLabel: firstDesc || `UK SIC ${explicitSicMatches.join(', ')}`,
      sicCodes: Array.from(new Set(explicitSicMatches)),
      extractedLocation,
      keywordQuery: cleanedQuery || trimmed,
    };
  }

  for (const entry of INDUSTRY_PATTERNS) {
    if (entry.pattern.test(cleanedQuery || trimmed)) {
      return {
        matchedIndustryLabel: entry.label,
        sicCodes: entry.sicCodes,
        extractedLocation,
        keywordQuery: cleanedQuery || trimmed,
      };
    }
  }

  return null;
}

function isPrivateOrBlockedIp(ip: string): boolean {
  if (net.isIPv4(ip)) {
    const parts = ip.split('.').map(Number);
    if (parts.length !== 4 || parts.some((n) => Number.isNaN(n))) return true;
    const [a, b] = parts;
    if (a === 0 || a === 10 || a === 127) return true;
    if (a === 169 && b === 254) return true;
    if (a === 172 && b >= 16 && b <= 31) return true;
    if (a === 192 && b === 168) return true;
    if (a >= 224) return true;
    return false;
  }
  if (net.isIPv6(ip)) {
    const lower = ip.toLowerCase();
    return (
      lower === '::1' ||
      lower === '::' ||
      lower.startsWith('fc') ||
      lower.startsWith('fd') ||
      lower.startsWith('fe80')
    );
  }
  return true;
}

export function validateSafeOutboundUrl(rawUrl: string): URL {
  let parsed: URL;
  try {
    parsed = new URL(rawUrl);
  } catch {
    throw new Error('Invalid outbound URL.');
  }

  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    throw new Error('Outbound URL must use http or https protocol.');
  }

  const host = parsed.hostname.toLowerCase().replace(/^\[|\]$/g, '');
  if (
    !host ||
    host === 'localhost' ||
    host.endsWith('.localhost') ||
    host.endsWith('.local') ||
    host === 'metadata.google.internal'
  ) {
    throw new Error('Outbound URL targets a restricted internal host.');
  }

  if (net.isIP(host) && isPrivateOrBlockedIp(host)) {
    throw new Error('Outbound URL targets a blocked private or loopback IP address.');
  }

  return parsed;
}

export function inferDomainSlug(companyName: string): string {
  const cleaned = companyName
    .toLowerCase()
    .replace(/\b(limited|ltd|llp|plc|inc|uk|holdings|group|the)\b/g, ' ')
    .replace(/[^a-z0-9]+/g, '')
    .slice(0, 32);
  return cleaned || 'ukbusiness';
}

export function extractCityAndPostcode(addressSnippet: string): { city: string; postcode: string } {
  const postcodeMatch = addressSnippet.match(/\b([A-Z]{1,2}\d[A-Z\d]?\s*\d[A-Z]{2})\b/i);
  const postcode = postcodeMatch ? postcodeMatch[1].toUpperCase() : 'UK';
  const parts = addressSnippet
    .split(',')
    .map((p) => p.trim())
    .filter(Boolean);
  const city =
    parts.length >= 2
      ? parts[parts.length - 2].replace(/\b([A-Z]{1,2}\d[A-Z\d]?\s*\d[A-Z]{2})\b/i, '').trim() || 'London'
      : 'London';
  return { city, postcode };
}

async function resolveWithTimeout(domain: string, timeoutMs = 350): Promise<boolean> {
  try {
    const result = await Promise.race([
      dns.resolve4(domain).then((addrs) => addrs.length > 0),
      new Promise<boolean>((resolve) => setTimeout(() => resolve(false), timeoutMs)),
    ]);
    return result;
  } catch {
    return false;
  }
}

async function probeVisibleHttp(domain: string, timeoutMs = 650): Promise<boolean> {
  if (!/^[a-z0-9-]+\.(co\.uk|com|uk)$/i.test(domain)) return false;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(`https://${domain}`, {
      method: 'HEAD',
      redirect: 'manual',
      signal: controller.signal,
    });
    return res.status >= 200 && res.status < 500;
  } catch {
    return false;
  } finally {
    clearTimeout(timer);
  }
}

export async function checkCompanyWebsitePresence(
  db: Database.Database,
  companyName: string,
  options?: { skipNetworkProbe?: boolean }
): Promise<{
  hasWebsite: boolean;
  inferredDomain: string;
  visibleWebsiteUrl: string | null;
  reason: string;
}> {
  const slug = inferDomainSlug(companyName);
  const candidates = [`${slug}.co.uk`, `${slug}.com`, `${slug}.uk`];
  const inferredDomain = candidates[0];

  const existing = db
    .prepare('SELECT website_url FROM businesses WHERE LOWER(name) = LOWER(?) LIMIT 1')
    .get(companyName) as { website_url: string | null } | undefined;

  if (existing?.website_url && existing.website_url.trim().length > 0) {
    return {
      hasWebsite: true,
      inferredDomain,
      visibleWebsiteUrl: existing.website_url,
      reason: `Visible website (${existing.website_url})`,
    };
  }

  if (options?.skipNetworkProbe) {
    return {
      hasWebsite: false,
      inferredDomain,
      visibleWebsiteUrl: null,
      reason: 'No visible website recorded',
    };
  }

  for (const domain of candidates) {
    const dnsOk = await resolveWithTimeout(domain);
    if (dnsOk) {
      const httpLive = await probeVisibleHttp(domain);
      if (httpLive) {
        return {
          hasWebsite: true,
          inferredDomain: domain,
          visibleWebsiteUrl: `https://${domain}`,
          reason: `Visible website active at https://${domain}`,
        };
      }
      return {
        hasWebsite: true,
        inferredDomain: domain,
        visibleWebsiteUrl: `https://${domain}`,
        reason: `Active DNS record at ${domain}`,
      };
    }
  }

  return {
    hasWebsite: false,
    inferredDomain,
    visibleWebsiteUrl: null,
    reason: `No visible website (${candidates.slice(0, 2).join(' / ')} unresolved)`,
  };
}

export function getCompaniesHouseApiKey(): string {
  const key = process.env.COMPANIES_HOUSE_API_KEY?.trim();
  if (!key || key === 'MY_COMPANIES_HOUSE_API_KEY') {
    throw new CompaniesHouseConfigError(
      'COMPANIES_HOUSE_API_KEY is not configured. Add your UK Companies House API key in Settings > Secrets to search live UK company records.'
    );
  }
  return key;
}

interface RawChRecord {
  companyNumber: string;
  companyName: string;
  companyStatus: string;
  companyType: string;
  dateOfCreation: string | null;
  addressSnippet: string;
  sicCodes: string[];
}

async function runBatched<T, R>(
  items: T[],
  batchSize: number,
  worker: (item: T) => Promise<R>
): Promise<R[]> {
  const results: R[] = [];
  for (let i = 0; i < items.length; i += batchSize) {
    const chunk = items.slice(i, i + batchSize);
    const chunkOut = await Promise.all(chunk.map(worker));
    results.push(...chunkOut);
  }
  return results;
}

async function fetchAdvancedIndustryCompanies(
  authHeader: string,
  sicCodes: string[],
  location: string | null,
  maxCompanies: number
): Promise<{ totalResults: number; records: RawChRecord[] }> {
  const pageSize = 100;
  const maxPages = Math.min(5, Math.ceil(maxCompanies / pageSize));
  const records: RawChRecord[] = [];
  let totalResults = 0;

  for (let page = 0; page < maxPages; page++) {
    const startIndex = page * pageSize;
    const params = new URLSearchParams({
      company_status: 'active',
      sic_codes: sicCodes.join(','),
      size: String(pageSize),
      start_index: String(startIndex),
    });
    if (location) {
      params.set('location', location);
    }

    const url = `https://api.company-information.service.gov.uk/advanced-search/companies?${params.toString()}`;
    const response = await fetch(url, {
      headers: { Authorization: authHeader, Accept: 'application/json' },
    });

    if (response.status === 401 || response.status === 403) {
      throw new CompaniesHouseConfigError(
        'Companies House API rejected the configured COMPANIES_HOUSE_API_KEY. Verify your Live REST API key (HTTP Basic username).'
      );
    }
    if (response.status === 404) {
      // Companies House returns HTTP 404 when zero companies match the advanced search filter
      break;
    }
    if (!response.ok) {
      if (records.length > 0) break;
      const errText = await response.text().catch(() => '');
      throw new Error(`Companies House Advanced Search returned HTTP ${response.status}: ${errText.slice(0, 180)}`);
    }

    const payload = (await response.json()) as {
      hits?: number;
      items?: Array<{
        company_number?: string;
        company_name?: string;
        company_status?: string;
        company_type?: string;
        date_of_creation?: string;
        sic_codes?: string[];
        registered_office_address?: {
          address_line_1?: string;
          address_line_2?: string;
          locality?: string;
          region?: string;
          postal_code?: string;
        };
      }>;
    };

    if (page === 0) {
      totalResults = payload.hits ?? 0;
    }

    const batch = payload.items ?? [];
    for (const item of batch) {
      if (!item.company_number) continue;
      const roa = item.registered_office_address;
      const addressSnippet =
        [roa?.address_line_1, roa?.address_line_2, roa?.locality, roa?.region, roa?.postal_code]
          .filter(Boolean)
          .join(', ') || 'United Kingdom';

      records.push({
        companyNumber: item.company_number,
        companyName: item.company_name || 'Unnamed UK Company',
        companyStatus: item.company_status || 'active',
        companyType: item.company_type || 'ltd',
        dateOfCreation: item.date_of_creation ?? null,
        addressSnippet,
        sicCodes: item.sic_codes ?? sicCodes,
      });
    }

    if (batch.length < pageSize || records.length >= maxCompanies) {
      break;
    }
  }

  return { totalResults: totalResults || records.length, records: records.slice(0, maxCompanies) };
}

async function fetchStandardSearchCompanies(
  authHeader: string,
  query: string,
  maxCompanies: number
): Promise<{ totalResults: number; records: RawChRecord[] }> {
  const itemsPerPage = Math.min(100, Math.max(25, maxCompanies));
  const maxPages = Math.min(3, Math.ceil(maxCompanies / itemsPerPage));
  const records: RawChRecord[] = [];
  let totalResults = 0;

  for (let page = 0; page < maxPages; page++) {
    const startIndex = page * itemsPerPage;
    const url = `https://api.company-information.service.gov.uk/search/companies?q=${encodeURIComponent(
      query
    )}&items_per_page=${itemsPerPage}&start_index=${startIndex}`;

    const response = await fetch(url, {
      headers: { Authorization: authHeader, Accept: 'application/json' },
    });

    if (response.status === 401 || response.status === 403) {
      throw new CompaniesHouseConfigError(
        'Companies House API rejected the configured COMPANIES_HOUSE_API_KEY. Verify your Live REST API key (HTTP Basic username).'
      );
    }
    if (response.status === 404) {
      break;
    }
    if (!response.ok) {
      if (records.length > 0) break;
      const errText = await response.text().catch(() => '');
      throw new Error(`Companies House API returned HTTP ${response.status}: ${errText.slice(0, 180)}`);
    }

    const payload = (await response.json()) as {
      total_results?: number;
      items?: Array<{
        company_number?: string;
        title?: string;
        company_status?: string;
        company_type?: string;
        date_of_creation?: string;
        address_snippet?: string;
      }>;
    };

    if (page === 0) {
      totalResults = payload.total_results ?? 0;
    }

    const batch = payload.items ?? [];
    for (const item of batch) {
      if (!item.company_number) continue;
      records.push({
        companyNumber: item.company_number,
        companyName: item.title || 'Unnamed UK Company',
        companyStatus: item.company_status || 'unknown',
        companyType: item.company_type || 'ltd',
        dateOfCreation: item.date_of_creation ?? null,
        addressSnippet: item.address_snippet || 'United Kingdom',
        sicCodes: [],
      });
    }

    if (batch.length < itemsPerPage || records.length >= maxCompanies) {
      break;
    }
  }

  return { totalResults: totalResults || records.length, records: records.slice(0, maxCompanies) };
}

export async function searchCompaniesHouse(
  db: Database.Database,
  params: {
    query: string;
    location?: string;
    maxResults?: number;
    itemsPerPage?: number;
    onlyWithoutWebsite?: boolean;
    skipNetworkProbe?: boolean;
  }
): Promise<CompaniesHouseSearchResponse> {
  const apiKey = getCompaniesHouseApiKey();
  const maxResults = Math.min(500, Math.max(20, params.maxResults ?? params.itemsPerPage ?? 150));
  const onlyWithoutWebsite = params.onlyWithoutWebsite ?? false;
  const authHeader = `Basic ${Buffer.from(`${apiKey}:`).toString('base64')}`;

  const industryMatch = resolveIndustryFromQuery(params.query, params.location);
  const locationFilter = industryMatch?.extractedLocation ?? (params.location?.trim() || null);

  let totalResults = 0;
  const mergedMap = new Map<string, RawChRecord>();

  if (industryMatch && industryMatch.sicCodes.length > 0) {
    try {
      const adv = await fetchAdvancedIndustryCompanies(
        authHeader,
        industryMatch.sicCodes,
        locationFilter,
        maxResults
      );
      totalResults = Math.max(totalResults, adv.totalResults);
      for (const rec of adv.records) {
        mergedMap.set(rec.companyNumber, rec);
      }
    } catch (err) {
      if (err instanceof CompaniesHouseConfigError) {
        throw err;
      }
      // Gracefully fall back to standard keyword search if advanced-search is unavailable or rejects filter syntax
    }
  }

  // Supplement with keyword search if fewer results came back or no SIC code mapped
  if (mergedMap.size < Math.min(50, maxResults)) {
    const stdQuery = locationFilter && industryMatch
      ? `${industryMatch.keywordQuery} ${locationFilter}`
      : locationFilter
      ? `${params.query} ${locationFilter}`
      : params.query;
    try {
      const std = await fetchStandardSearchCompanies(authHeader, stdQuery, Math.min(150, maxResults));
      totalResults = Math.max(totalResults, std.totalResults);
      for (const rec of std.records) {
        if (!mergedMap.has(rec.companyNumber)) {
          mergedMap.set(rec.companyNumber, rec);
        }
      }
    } catch (err) {
      if (err instanceof CompaniesHouseConfigError || mergedMap.size === 0) {
        throw err;
      }
    }
  }

  const dedupedRecords = Array.from(mergedMap.values()).slice(0, maxResults);

  const allCompanies: CompaniesHouseSearchResult[] = await runBatched(
    dedupedRecords,
    20,
    async (rec) => {
      const { city, postcode } = extractCityAndPostcode(rec.addressSnippet);
      const presence = await checkCompanyWebsitePresence(db, rec.companyName, {
        skipNetworkProbe: params.skipNetworkProbe,
      });

      const sicCodes =
        rec.sicCodes.length > 0 ? rec.sicCodes : industryMatch?.sicCodes ?? [];
      const sicDescriptions = sicCodes.map(
        (code) => UK_SIC_DESCRIPTIONS[code] || industryMatch?.matchedIndustryLabel || `SIC ${code}`
      );

      return {
        companyNumber: rec.companyNumber,
        companyName: rec.companyName,
        companyStatus: rec.companyStatus,
        companyType: rec.companyType,
        dateOfCreation: rec.dateOfCreation,
        addressSnippet: rec.addressSnippet,
        city,
        postcode,
        sicCodes,
        sicDescriptions,
        inferredDomain: presence.inferredDomain,
        visibleWebsiteUrl: presence.visibleWebsiteUrl,
        hasWebsite: presence.hasWebsite,
        websiteCheckReason: presence.reason,
      };
    }
  );

  const companiesWithoutWebsite = allCompanies.filter((item) => !item.hasWebsite);
  const filteredOutWithWebsiteCount = allCompanies.length - companiesWithoutWebsite.length;
  const items = onlyWithoutWebsite ? companiesWithoutWebsite : allCompanies;

  return {
    query: params.query,
    locationFilter,
    matchedIndustryLabel: industryMatch?.matchedIndustryLabel ?? null,
    matchedSicCodes: industryMatch?.sicCodes ?? [],
    totalResults: totalResults || allCompanies.length,
    extractedCount: allCompanies.length,
    returnedCount: items.length,
    withoutWebsiteCount: companiesWithoutWebsite.length,
    filteredOutWithWebsiteCount,
    onlyWithoutWebsite,
    allCompanies,
    companiesWithoutWebsite,
    items,
  };
}

export async function fetchCompaniesHouseProfile(companyNumber: string): Promise<{
  companyName: string;
  sicCodes: string[];
  addressSnippet: string;
}> {
  const apiKey = getCompaniesHouseApiKey();
  const safeNumber = encodeURIComponent(companyNumber.trim());
  const url = `https://api.company-information.service.gov.uk/company/${safeNumber}`;
  const authHeader = `Basic ${Buffer.from(`${apiKey}:`).toString('base64')}`;

  const response = await fetch(url, {
    headers: { Authorization: authHeader, Accept: 'application/json' },
  });
  if (!response.ok) {
    throw new Error(`Companies House profile lookup failed (HTTP ${response.status}).`);
  }

  const data = (await response.json()) as {
    company_name?: string;
    sic_codes?: string[];
    registered_office_address?: {
      address_line_1?: string;
      locality?: string;
      postal_code?: string;
    };
  };

  const roa = data.registered_office_address;
  const addressSnippet = [roa?.address_line_1, roa?.locality, roa?.postal_code]
    .filter(Boolean)
    .join(', ');

  return {
    companyName: data.company_name || companyNumber,
    sicCodes: data.sic_codes ?? [],
    addressSnippet: addressSnippet || 'United Kingdom',
  };
}
