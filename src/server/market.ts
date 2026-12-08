export interface MandiRecord {
  crop: string;
  variety: string;
  market: string;
  district: string;
  state: string;
  minPrice: number;
  maxPrice: number;
  modalPrice: number;
  unit: string;
  arrivalQuantity: string;
  marketDate: string;
  dataSource: string;
  isLive: boolean;
}

// Reference historical snapshot ONLY used when DATA_GOV_API_KEY is not configured,
// and explicitly flagged as historical reference (never presented as live prices).
const HISTORICAL_REFERENCE_MANDI: MandiRecord[] = [
  {
    crop: 'Paddy (Common)',
    variety: 'Common / MTU 1010',
    market: 'Bowenpally',
    district: 'Hyderabad',
    state: 'Telangana',
    minPrice: 2200,
    maxPrice: 2450,
    modalPrice: 2350,
    unit: '₹ / Quintal',
    arrivalQuantity: 'Not live (Historical sample)',
    marketDate: 'Reference Snapshot',
    dataSource: 'Offline Reference Snapshot (Connect DATA_GOV_API_KEY for live Agmarknet)',
    isLive: false,
  },
  {
    crop: 'Paddy (Grade A)',
    variety: 'BPT / Fine',
    market: 'Enumamula',
    district: 'Warangal',
    state: 'Telangana',
    minPrice: 2550,
    maxPrice: 2800,
    modalPrice: 2680,
    unit: '₹ / Quintal',
    arrivalQuantity: 'Not live (Historical sample)',
    marketDate: 'Reference Snapshot',
    dataSource: 'Offline Reference Snapshot (Connect DATA_GOV_API_KEY for live Agmarknet)',
    isLive: false,
  },
  {
    crop: 'Cotton',
    variety: 'Medium Staple',
    market: 'Adilabad',
    district: 'Adilabad',
    state: 'Telangana',
    minPrice: 6900,
    maxPrice: 7450,
    modalPrice: 7250,
    unit: '₹ / Quintal',
    arrivalQuantity: 'Not live (Historical sample)',
    marketDate: 'Reference Snapshot',
    dataSource: 'Offline Reference Snapshot (Connect DATA_GOV_API_KEY for live Agmarknet)',
    isLive: false,
  },
  {
    crop: 'Dry Chilli',
    variety: 'Teja',
    market: 'Khammam',
    district: 'Khammam',
    state: 'Telangana',
    minPrice: 18200,
    maxPrice: 21500,
    modalPrice: 19800,
    unit: '₹ / Quintal',
    arrivalQuantity: 'Not live (Historical sample)',
    marketDate: 'Reference Snapshot',
    dataSource: 'Offline Reference Snapshot (Connect DATA_GOV_API_KEY for live Agmarknet)',
    isLive: false,
  },
  {
    crop: 'Maize',
    variety: 'Yellow Hybrid',
    market: 'Karimnagar',
    district: 'Karimnagar',
    state: 'Telangana',
    minPrice: 1980,
    maxPrice: 2240,
    modalPrice: 2120,
    unit: '₹ / Quintal',
    arrivalQuantity: 'Not live (Historical sample)',
    marketDate: 'Reference Snapshot',
    dataSource: 'Offline Reference Snapshot (Connect DATA_GOV_API_KEY for live Agmarknet)',
    isLive: false,
  },
  {
    crop: 'Red Gram (Arhar / Tur)',
    variety: 'Whole',
    market: 'Tandur',
    district: 'Vikarabad',
    state: 'Telangana',
    minPrice: 9800,
    maxPrice: 10900,
    modalPrice: 10450,
    unit: '₹ / Quintal',
    arrivalQuantity: 'Not live (Historical sample)',
    marketDate: 'Reference Snapshot',
    dataSource: 'Offline Reference Snapshot (Connect DATA_GOV_API_KEY for live Agmarknet)',
    isLive: false,
  },
  {
    crop: 'Turmeric',
    variety: 'Finger',
    market: 'Nizamabad',
    district: 'Nizamabad',
    state: 'Telangana',
    minPrice: 13100,
    maxPrice: 15300,
    modalPrice: 14200,
    unit: '₹ / Quintal',
    arrivalQuantity: 'Not live (Historical sample)',
    marketDate: 'Reference Snapshot',
    dataSource: 'Offline Reference Snapshot (Connect DATA_GOV_API_KEY for live Agmarknet)',
    isLive: false,
  },
  {
    crop: 'Groundnut',
    variety: 'Pods',
    market: 'Wanaparthy',
    district: 'Wanaparthy',
    state: 'Telangana',
    minPrice: 5800,
    maxPrice: 6750,
    modalPrice: 6320,
    unit: '₹ / Quintal',
    arrivalQuantity: 'Not live (Historical sample)',
    marketDate: 'Reference Snapshot',
    dataSource: 'Offline Reference Snapshot (Connect DATA_GOV_API_KEY for live Agmarknet)',
    isLive: false,
  },
];

export interface MarketFilter {
  crop?: string;
  state?: string;
  district?: string;
  market?: string;
  date?: string;
}

function filterRecords(records: MandiRecord[], filter: MarketFilter): MandiRecord[] {
  return records.filter((item) => {
    if (filter.crop && !`${item.crop} ${item.variety}`.toLowerCase().includes(filter.crop.toLowerCase())) {
      return false;
    }
    if (filter.state && filter.state !== 'all' && !item.state.toLowerCase().includes(filter.state.toLowerCase())) {
      return false;
    }
    if (filter.district && filter.district !== 'all' && !item.district.toLowerCase().includes(filter.district.toLowerCase())) {
      return false;
    }
    if (filter.market && filter.market !== 'all' && !item.market.toLowerCase().includes(filter.market.toLowerCase())) {
      return false;
    }
    if (filter.date && item.marketDate && item.marketDate !== 'Reference Snapshot' && !item.marketDate.includes(filter.date)) {
      return false;
    }
    return true;
  });
}

export async function fetchMandiPrices(filter: MarketFilter = {}) {
  const apiKey = process.env.DATA_GOV_API_KEY?.trim();

  if (!apiKey) {
    const filtered = filterRecords(HISTORICAL_REFERENCE_MANDI, filter);
    return {
      isLive: false,
      dataStatus: 'credential_required',
      requiresCredential: 'DATA_GOV_API_KEY',
      statusNotice:
        'Live Agmarknet prices require a free DATA_GOV_API_KEY (Open Government Data Platform India - data.gov.in). Showing clearly labeled historical reference figures below — do not treat these as today’s live mandi quotes.',
      officialLinks: [
        { label: 'Agmarknet Official Portal', url: 'https://agmarknet.gov.in' },
        { label: 'e-NAM Live Trade Data', url: 'https://enam.gov.in/web/dashboard/trade-data' },
        { label: 'Get Free API Key at data.gov.in', url: 'https://data.gov.in' },
      ],
      fetchedAt: new Date().toISOString(),
      records: filtered,
    };
  }

  try {
    const url = new URL('https://api.data.gov.in/resource/9ef84268-d588-465a-a308-a864a43d0070');
    url.searchParams.set('api-key', apiKey);
    url.searchParams.set('format', 'json');
    url.searchParams.set('limit', '50');
    if (filter.state && filter.state !== 'all') {
      url.searchParams.set('filters[state]', filter.state);
    }
    if (filter.district && filter.district !== 'all') {
      url.searchParams.set('filters[district]', filter.district);
    }
    if (filter.market && filter.market !== 'all') {
      url.searchParams.set('filters[market]', filter.market);
    }
    if (filter.crop) {
      url.searchParams.set('filters[commodity]', filter.crop);
    }

    const res = await fetch(url.toString(), { signal: AbortSignal.timeout(9000) });
    if (!res.ok) {
      throw new Error(`data.gov.in returned HTTP ${res.status}`);
    }

    const json = (await res.json()) as {
      records?: Array<{
        state?: string;
        district?: string;
        market?: string;
        commodity?: string;
        variety?: string;
        arrival_date?: string;
        min_price?: string;
        max_price?: string;
        modal_price?: string;
      }>;
    };

    const mapped: MandiRecord[] = (json.records || []).map((r) => ({
      crop: r.commodity || 'Unknown',
      variety: r.variety || 'Standard',
      market: r.market || 'Unknown Market',
      district: r.district || 'Unknown',
      state: r.state || 'India',
      minPrice: Number(r.min_price || 0),
      maxPrice: Number(r.max_price || 0),
      modalPrice: Number(r.modal_price || 0),
      unit: '₹ / Quintal',
      arrivalQuantity: 'Reported on Agmarknet',
      marketDate: r.arrival_date || new Date().toISOString().slice(0, 10),
      dataSource: 'Agmarknet via data.gov.in Official API',
      isLive: true,
    }));

    const filtered = filterRecords(mapped, filter);
    return {
      isLive: true,
      dataStatus: 'live',
      statusNotice: `Connected to official Agmarknet (data.gov.in) mandi feed. Showing ${filtered.length} reported records.`,
      officialLinks: [
        { label: 'Agmarknet Official Portal', url: 'https://agmarknet.gov.in' },
        { label: 'e-NAM Live Trade Data', url: 'https://enam.gov.in/web/dashboard/trade-data' },
      ],
      fetchedAt: new Date().toISOString(),
      records: filtered,
    };
  } catch (err) {
    const filtered = filterRecords(HISTORICAL_REFERENCE_MANDI, filter);
    return {
      isLive: false,
      dataStatus: 'upstream_error',
      statusNotice: `Official Agmarknet API is currently unreachable (${err instanceof Error ? err.message : 'network error'}). Showing clearly labeled cached reference figures — check agmarknet.gov.in for live trades.`,
      officialLinks: [
        { label: 'Agmarknet Official Portal', url: 'https://agmarknet.gov.in' },
        { label: 'e-NAM Live Trade Data', url: 'https://enam.gov.in/web/dashboard/trade-data' },
      ],
      fetchedAt: new Date().toISOString(),
      records: filtered,
    };
  }
}
