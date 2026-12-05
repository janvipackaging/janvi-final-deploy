const TIER_1_CITY_SLUGS = [
    'mumbai', 'delhi', 'new-delhi', 'ahmedabad', 'surat', 'pune', 'bengaluru',
    'hyderabad', 'chennai', 'kolkata', 'noida', 'gurugram', 'faridabad', 'thane',
    'navi-mumbai', 'bhiwandi', 'vapi', 'vadodara', 'rajkot', 'ludhiana', 'jaipur',
    'indore', 'coimbatore', 'nagpur', 'nashik', 'aurangabad', 'chandigarh',
    'bhubaneswar', 'raipur', 'kanpur', 'lucknow', 'visakhapatnam', 'kochi',
    'bhopal', 'jamshedpur', 'hosur', 'tiruppur', 'panipat', 'ghaziabad',
    'bharuch', 'gandhidham', 'salem', 'madurai', 'guwahati', 'patna', 'ranchi',
    'dehradun', 'panaji', 'dubai', 'abu-dhabi'
];

const TIER_2_INTL_SLUGS = [
    'sharjah', 'singapore', 'london', 'new-york-city', 'houston', 'los-angeles',
    'chicago', 'toronto', 'nairobi', 'dhaka', 'colombo', 'kathmandu', 'doha',
    'riyadh', 'jeddah', 'muscat', 'bangkok', 'kuala-lumpur', 'jakarta'
];

const TIER_1_RANK = new Map(TIER_1_CITY_SLUGS.map((slug, idx) => [slug, idx]));
const TIER_2_INTL_RANK = new Map(TIER_2_INTL_SLUGS.map((slug, idx) => [slug, idx]));

const WEST_STATES = new Set([
    'maharashtra', 'gujarat', 'goa', 'daman and diu', 'dadra and nagar haveli'
]);
const EAST_NE_STATES = new Set([
    'west bengal', 'odisha', 'bihar', 'jharkhand', 'assam', 'arunachal pradesh',
    'manipur', 'meghalaya', 'mizoram', 'nagaland', 'sikkim', 'tripura',
    'andaman and nicobar islands'
]);

function getSiteUrl() {
    return (process.env.SITE_URL || 'https://cities.janvipackaging.online').replace(/\/+$/, '');
}

function getLocationPriorityScore(location) {
    const slug = (location.slug || '').toLowerCase();
    const country = (location.country || 'India').toLowerCase();

    if (TIER_1_RANK.has(slug)) {
        return TIER_1_RANK.get(slug);
    }
    if (country === 'india') {
        return 1000;
    }
    if (TIER_2_INTL_RANK.has(slug)) {
        return 5000 + TIER_2_INTL_RANK.get(slug);
    }
    return 10000;
}

function sortLocationsByPriority(locations) {
    return [...locations].sort((a, b) => {
        const scoreDiff = getLocationPriorityScore(a) - getLocationPriorityScore(b);
        if (scoreDiff !== 0) return scoreDiff;
        const stateCmp = (a.state || '').localeCompare(b.state || '');
        if (stateCmp !== 0) return stateCmp;
        return (a.city || '').localeCompare(b.city || '');
    });
}

function getActiveLocations(locations, now = new Date()) {
    const sorted = sortLocationsByPriority(locations || []);
    const dripEnabled = String(process.env.DRIP_FEED_ENABLED || 'true').toLowerCase() !== 'false';

    if (!dripEnabled) {
        return {
            activeLocations: sorted,
            sortedLocations: sorted,
            activeCount: sorted.length,
            totalCount: sorted.length,
            daysElapsed: 0,
            dripEnabled: false
        };
    }

    const startRaw = process.env.ROLLOUT_START_DATE || '2026-12-05';
    const startMs = Date.parse(startRaw);
    const validStartMs = Number.isNaN(startMs) ? Date.parse('2026-12-05') : startMs;
    const daysElapsed = Math.max(0, Math.floor((now.getTime() - validStartMs) / 86400000));

    const initialBatch = Math.max(1, Number.parseInt(process.env.INITIAL_CITY_BATCH || '50', 10) || 50);
    const citiesPerDay = Math.max(0, Number.parseInt(process.env.CITIES_PER_DAY || '20', 10) || 20);
    const activeCount = Math.min(sorted.length, initialBatch + daysElapsed * citiesPerDay);

    return {
        activeLocations: sorted.slice(0, activeCount),
        sortedLocations: sorted,
        activeCount,
        totalCount: sorted.length,
        daysElapsed,
        dripEnabled: true
    };
}

function getRelatedCities(activeLocations, currentLocation, limit = 12) {
    if (!Array.isArray(activeLocations) || !currentLocation) return [];
    const currentSlug = currentLocation.slug;
    const currentState = (currentLocation.state || '').toLowerCase();
    const currentCountry = (currentLocation.country || '').toLowerCase();

    const sameState = [];
    const sameCountry = [];
    const others = [];

    for (const loc of activeLocations) {
        if (!loc || loc.slug === currentSlug) continue;
        const locState = (loc.state || '').toLowerCase();
        const locCountry = (loc.country || '').toLowerCase();
        if (currentState && locState === currentState) {
            sameState.push(loc);
        } else if (currentCountry && locCountry === currentCountry) {
            sameCountry.push(loc);
        } else {
            others.push(loc);
        }
    }

    return [...sameState, ...sameCountry, ...others].slice(0, limit);
}

function getProductContext(product) {
    const slug = (product.slug || '').toLowerCase();
    const name = product.name || 'Packaging Material';

    if (slug.includes('lid')) {
        return {
            category: 'lid',
            categoryLabel: 'Food Container Lids',
            pluralLabel: 'Aluminium Container Lids',
            supplyUnit: 'Pieces / Bulk Cartons',
            specPlaceholder: 'e.g., 10,000 Pcs / Monthly Requirement',
            specDetails: 'food-grade sealing, tight rim fit, and bulk carton packing for cloud kitchens, caterers, and food brands',
            industries: ['Cloud Kitchens & Restaurants', 'Food Delivery & Takeaway Brands', 'Catering & Institutional Kitchens', 'FMCG Food Distributors'],
            specsTable: [
                { label: 'Material Grade', value: 'Food-Grade Board / Foil Laminated Lid' },
                { label: 'Container Fit', value: 'Standard 100ml to 1000ml Aluminium Trays' },
                { label: 'Packing Format', value: 'Bulk Master Cartons (Moisture-Protected)' },
                { label: 'Minimum Order', value: 'Wholesale Box / Carton Lots' },
                { label: 'Customization', value: 'Custom Branding & Size Availability' }
            ]
        };
    }

    if (
        slug.includes('paper') ||
        slug.includes('board') ||
        slug.includes('rolls') ||
        slug.includes('fluting') ||
        slug.includes('liner') ||
        slug.includes('cup_stock') ||
        slug.includes('newsprint')
    ) {
        return {
            category: 'paper',
            categoryLabel: 'Packaging Paper & Board',
            pluralLabel: 'Packaging Papers & Boards',
            supplyUnit: 'Kgs / Tons / Reels / Sheets',
            specPlaceholder: 'e.g., 1 Ton / 500 Kgs (GSM & Size)',
            specDetails: 'custom GSM options, reel/sheet sizing, high burst factor, and food-safe grades',
            industries: ['Corrugated Box & Carton Manufacturers', 'Food Wrapping, Bakery & QSR Chains', 'Commercial Offset Printers & Converters', 'Paper Bag & Cup Manufacturers'],
            specsTable: [
                { label: 'Available Forms', value: 'Jumbo Reels & Custom Cut Sheets' },
                { label: 'GSM & Strength', value: 'Multiple GSM Grades with High Burst Factor' },
                { label: 'Surface Finish', value: 'Uncoated / Coated / Greaseproof Options' },
                { label: 'Minimum Order', value: 'Wholesale Reel / Tonnage Orders' },
                { label: 'Quality Standard', value: 'Consistent Moisture & Caliper Control' }
            ]
        };
    }

    return {
        category: 'film',
        categoryLabel: 'Flexible Packaging Films',
        pluralLabel: `${name} & Industrial Packaging Films`,
        supplyUnit: 'Kgs / Rolls / Tons',
        specPlaceholder: 'e.g., 500 Kgs / 1 Ton (Micron & Width)',
        specDetails: 'custom micron thickness, slit roll widths, corona treatment, and consistent seal/barrier performance',
        industries: ['Flexible Packaging Converters & Printers', 'Snacks, Confectionery & Food Brands', 'Adhesive Tape & Label Manufacturers', 'Textile, Garment & Industrial Wrapping'],
        specsTable: [
            { label: 'Thickness Range', value: 'Standard & Custom Micron Options (10–60+ Mic)' },
            { label: 'Roll Width', value: 'Custom Slit Widths as per Machine Line' },
            { label: 'Surface Treatment', value: 'Corona Treated / Heat-Sealable / Barrier Grades' },
            { label: 'Core & Winding', value: '3-Inch / 6-Inch Core with Uniform Tension' },
            { label: 'Minimum Order', value: 'Bulk Wholesale Rolls / Tonnage Dispatch' }
        ]
    };
}

function getLocationContext(location, product) {
    const city = location.city || 'Your City';
    const state = location.state || '';
    const country = location.country || 'India';
    const isIndia = country.toLowerCase() === 'india';
    const stateLower = state.toLowerCase();
    const prodCtx = getProductContext(product);
    const areaLabel = state ? `${city}, ${state}` : city;

    let dispatchWindow = '2–4 working days via express road and rail freight';
    let freightMode = 'Pan-India Road & Rail Logistics from Mumbai Hub';

    if (!isIndia) {
        dispatchWindow = '7–18 days via sea/air export freight (FOB/CIF available)';
        freightMode = `Export Dispatch from Nhava Sheva (JNPT) / Mumbai Air Cargo to ${country}`;
    } else if (WEST_STATES.has(stateLower)) {
        dispatchWindow = '1–2 working days via dedicated West-India road transport';
        freightMode = `Direct Express Road Dispatch from Mumbai Warehouse to ${areaLabel}`;
    } else if (EAST_NE_STATES.has(stateLower)) {
        dispatchWindow = '3–6 working days via pan-India surface and rail cargo';
        freightMode = `Scheduled Road & Rail Freight from Mumbai Hub to ${areaLabel}`;
    }

    const faqs = [
        {
            q: `How fast can Janvi Packaging deliver ${product.name} in ${areaLabel}?`,
            a: `We dispatch regular bulk orders from our Mumbai warehouse with an estimated delivery window of ${dispatchWindow}. Urgent orders can be prioritized based on roll/sheet availability.`
        },
        {
            q: `What is the minimum order quantity (MOQ) for ${product.name} in ${city}?`,
            a: `MOQ depends on custom sizing and grade, typically starting from standard wholesale ${prodCtx.supplyUnit.toLowerCase()} lots. Share your required specs in the quick quote form for exact pricing in ${city}.`
        },
        {
            q: `Do you supply customized sizes and specifications to ${city}, ${country}?`,
            a: `Yes, we supply ${product.name} tailored with ${prodCtx.specDetails}, serving businesses across ${state || city} and nearby industrial hubs.`
        },
        {
            q: `How can I get the latest wholesale rate for ${product.name} in ${city}?`,
            a: `Submit your phone number and estimated quantity in the quote form on this page or message us directly on WhatsApp (+91 9136048055) for same-day GST/export quotation.`
        }
    ];

    return {
        city,
        state,
        country,
        isIndia,
        areaLabel,
        dispatchWindow,
        freightMode,
        prodCtx,
        faqs
    };
}

function groupLocationsByRegion(locations) {
    const groups = new Map();
    for (const loc of locations) {
        const country = loc.country || 'India';
        const state = loc.state || 'Other Regions';
        const key = `${country} — ${state}`;
        if (!groups.has(key)) {
            groups.set(key, { country, state, cities: [] });
        }
        groups.get(key).cities.push(loc);
    }
    return Array.from(groups.values());
}

module.exports = {
    getSiteUrl,
    sortLocationsByPriority,
    getActiveLocations,
    getRelatedCities,
    getProductContext,
    getLocationContext,
    groupLocationsByRegion
};
