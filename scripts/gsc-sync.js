require('dotenv').config();
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const mongoose = require('mongoose');
const { Product, Location } = require('../models.js');
const { getSiteUrl, getActiveLocations } = require('../lib/seoHelpers.js');

const SITE_URL = getSiteUrl();
const GSC_PROPERTY = process.env.GSC_PROPERTY || `${SITE_URL}/`;
const SITEMAP_URL = `${SITE_URL}/sitemap.xml`;
const STATE_FILE = process.env.GSC_STATE_FILE || path.join(process.cwd(), 'data', 'gsc-state.json');
const MAX_INSPECT_PER_RUN = Math.max(1, Number.parseInt(process.env.MAX_INSPECT_PER_RUN || '5', 10) || 5);
const INDEXNOW_KEY = process.env.INDEXNOW_KEY || 'jp8f4a9c2e1b7d3065a4f8c2e9d1b7a304';

function base64UrlEncode(input) {
    const buf = Buffer.isBuffer(input) ? input : Buffer.from(String(input), 'utf8');
    return buf.toString('base64').replace(/=/g, '').replace(/\+/g, '-').replace(/\//g, '_');
}

function loadServiceAccountCredentials() {
    if (process.env.GSC_SERVICE_ACCOUNT_JSON) {
        return JSON.parse(process.env.GSC_SERVICE_ACCOUNT_JSON);
    }
    const keyFile = process.env.GSC_KEY_FILE || path.join(process.cwd(), 'gsc-service-account.json');
    if (fs.existsSync(keyFile)) {
        return JSON.parse(fs.readFileSync(keyFile, 'utf8'));
    }
    throw new Error(
        'Missing Google Search Console credentials. Set GSC_SERVICE_ACCOUNT_JSON env var or provide gsc-service-account.json.'
    );
}

function loadState() {
    if (!fs.existsSync(STATE_FILE)) {
        return { completed: false, lastRunAt: null, totalTracked: 0, indexedCount: 0, urls: {} };
    }
    return JSON.parse(fs.readFileSync(STATE_FILE, 'utf8'));
}

function saveState(state) {
    fs.mkdirSync(path.dirname(STATE_FILE), { recursive: true });
    fs.writeFileSync(STATE_FILE, JSON.stringify(state, null, 2) + '\n', 'utf8');
}

async function getPriorityTargetUrls() {
    if (process.env.MONGO_URI) {
        await mongoose.connect(process.env.MONGO_URI);
        try {
            const products = await Product.find({ slug: { $ne: 'products' } }).select('slug').lean();
            const allLocations = await Location.find({}).select('city slug state country').lean();
            const { activeLocations } = getActiveLocations(allLocations);

            const urls = [`${SITE_URL}/`];
            products.forEach(p => urls.push(`${SITE_URL}/products/${p.slug}/all-locations`));
            for (const loc of activeLocations) {
                for (const p of products) {
                    urls.push(`${SITE_URL}/products/${p.slug}/${loc.slug}`);
                }
            }
            return {
                urls,
                allCitiesUnlocked: activeLocations.length >= allLocations.length
            };
        } finally {
            await mongoose.disconnect();
        }
    }

    // Fallback: parse live /hub-pages-sitemap.xml and /sitemaps/*.xml when MONGO_URI is not provided
    const urls = [`${SITE_URL}/`];
    const extractLocs = (xml) => Array.from(xml.matchAll(/<loc>([^<]+)<\/loc>/g)).map(m => m[1]);

    try {
        const hubResp = await fetch(`${SITE_URL}/hub-pages-sitemap.xml`);
        if (hubResp.ok) {
            const hubUrls = extractLocs(await hubResp.text());
            urls.push(...hubUrls);
        }
        const indexResp = await fetch(SITEMAP_URL);
        if (indexResp.ok) {
            const childSitemaps = extractLocs(await indexResp.text()).filter(u => !u.endsWith('hub-pages-sitemap.xml'));
            for (const smUrl of childSitemaps.slice(0, 15)) {
                const r = await fetch(smUrl);
                if (r.ok) {
                    urls.push(...extractLocs(await r.text()));
                }
            }
        }
    } catch (err) {
        console.warn('Sitemap fetch fallback warning:', err.message);
    }
    return {
        urls: Array.from(new Set(urls)),
        allCitiesUnlocked: true
    };
}

function selectNextUrlsToInspect(targetUrls, state, limit = MAX_INSPECT_PER_RUN) {
    const uninspected = [];
    const pendingOlder = [];

    for (const url of targetUrls) {
        const entry = state.urls[url];
        if (!entry) {
            uninspected.push(url);
        } else if (entry.status !== 'indexed') {
            pendingOlder.push({ url, lastInspectedAt: entry.lastInspectedAt || '' });
        }
    }

    pendingOlder.sort((a, b) => a.lastInspectedAt.localeCompare(b.lastInspectedAt));
    return [...uninspected, ...pendingOlder.map(x => x.url)].slice(0, limit);
}

async function getAccessToken(creds) {
    const now = Math.floor(Date.now() / 1000);
    const header = base64UrlEncode(JSON.stringify({ alg: 'RS256', typ: 'JWT' }));
    const payload = base64UrlEncode(
        JSON.stringify({
            iss: creds.client_email,
            scope: 'https://www.googleapis.com/auth/webmasters',
            aud: 'https://oauth2.googleapis.com/token',
            iat: now,
            exp: now + 3600
        })
    );

    const signingInput = `${header}.${payload}`;
    const signer = crypto.createSign('RSA-SHA256');
    signer.update(signingInput);
    const signature = base64UrlEncode(signer.sign(creds.private_key));
    const assertion = `${signingInput}.${signature}`;

    const body = new URLSearchParams({
        grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer',
        assertion
    });

    const resp = await fetch('https://oauth2.googleapis.com/token', {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body
    });
    const data = await resp.json();
    if (!resp.ok || !data.access_token) {
        throw new Error(`OAuth token error: ${JSON.stringify(data)}`);
    }
    return data.access_token;
}

async function submitSitemap(accessToken) {
    const siteEncoded = encodeURIComponent(GSC_PROPERTY);
    const sitemapEncoded = encodeURIComponent(SITEMAP_URL);
    const url = `https://www.googleapis.com/webmasters/v3/sites/${siteEncoded}/sitemaps/${sitemapEncoded}`;

    const resp = await fetch(url, {
        method: 'PUT',
        headers: { Authorization: `Bearer ${accessToken}` }
    });
    if (!resp.ok) {
        const text = await resp.text();
        throw new Error(`Sitemap submit failed (${resp.status}): ${text}`);
    }
    console.log(`Submitted sitemap successfully: ${SITEMAP_URL}`);
}

async function inspectUrl(accessToken, inspectionUrl) {
    const resp = await fetch('https://searchconsole.googleapis.com/v1/urlInspection/index:inspect', {
        method: 'POST',
        headers: {
            Authorization: `Bearer ${accessToken}`,
            'Content-Type': 'application/json'
        },
        body: JSON.stringify({
            inspectionUrl,
            siteUrl: GSC_PROPERTY
        })
    });
    const data = await resp.json();
    if (!resp.ok) {
        return { url: inspectionUrl, error: data.error ? data.error.message : resp.statusText };
    }
    const status = data.inspectionResult && data.inspectionResult.indexStatusResult;
    const verdict = status ? status.verdict : 'UNKNOWN';
    const coverageState = status ? status.coverageState : 'UNKNOWN';
    const isIndexed = verdict === 'PASS' || String(coverageState).toLowerCase().includes('submitted and indexed');
    return {
        url: inspectionUrl,
        verdict,
        coverageState,
        isIndexed,
        lastCrawlTime: status ? status.lastCrawlTime : null
    };
}

async function submitIndexNow(urls) {
    if (!urls || urls.length === 0) return;
    const host = new URL(SITE_URL).host;
    const resp = await fetch('https://api.indexnow.org/indexnow', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json; charset=utf-8' },
        body: JSON.stringify({
            host,
            key: INDEXNOW_KEY,
            keyLocation: `${SITE_URL}/${INDEXNOW_KEY}.txt`,
            urlList: urls.slice(0, 50)
        })
    });
    console.log(`IndexNow submit (${urls.slice(0, 50).length} URLs): HTTP ${resp.status}`);
}

async function main() {
    const state = loadState();
    const { urls: targetUrls, allCitiesUnlocked } = await getPriorityTargetUrls();
    const batch = selectNextUrlsToInspect(targetUrls, state, MAX_INSPECT_PER_RUN);

    if (targetUrls.length > 0 && batch.length === 0) {
        state.totalTracked = targetUrls.length;
        state.indexedCount = targetUrls.filter(u => state.urls[u] && state.urls[u].status === 'indexed').length;
        state.completed = allCitiesUnlocked && state.indexedCount >= targetUrls.length;
        state.lastRunAt = new Date().toISOString();
        saveState(state);
        console.log(state.completed ? 'All cities unlocked & indexed. GSC sync auto-closed.' : 'Current active batch indexed; waiting for next daily drip-feed unlock.');
        return;
    }

    state.completed = false;
    const creds = loadServiceAccountCredentials();
    const token = await getAccessToken(creds);
    await submitSitemap(token);

    const pendingForIndexNow = [];
    for (const url of batch) {
        const result = await inspectUrl(token, url);
        if (result.error) {
            console.warn(`Inspect error for ${url}: ${result.error}`);
            state.urls[url] = {
                status: 'pending',
                verdict: 'ERROR',
                coverageState: result.error,
                lastInspectedAt: new Date().toISOString()
            };
            pendingForIndexNow.push(url);
        } else {
            state.urls[url] = {
                status: result.isIndexed ? 'indexed' : 'pending',
                verdict: result.verdict,
                coverageState: result.coverageState,
                lastCrawlTime: result.lastCrawlTime,
                lastInspectedAt: new Date().toISOString()
            };
            if (!result.isIndexed) pendingForIndexNow.push(url);
            console.log(`Inspected: ${url} => ${result.verdict} (${result.coverageState})`);
        }
    }

    if (pendingForIndexNow.length > 0) {
        await submitIndexNow(pendingForIndexNow).catch(err => console.warn('IndexNow warning:', err.message));
    }

    state.totalTracked = targetUrls.length;
    state.indexedCount = targetUrls.filter(u => state.urls[u] && state.urls[u].status === 'indexed').length;
    state.completed = allCitiesUnlocked && targetUrls.length > 0 && state.indexedCount >= targetUrls.length;
    state.lastRunAt = new Date().toISOString();
    saveState(state);

    console.log(`Progress: ${state.indexedCount}/${state.totalTracked} indexed. Completed: ${state.completed}`);
}

if (require.main === module) {
    main().catch(err => {
        console.error('GSC Sync Error:', err.message);
        process.exit(1);
    });
}

module.exports = {
    selectNextUrlsToInspect,
    getAccessToken,
    submitSitemap,
    inspectUrl,
    submitIndexNow
};
