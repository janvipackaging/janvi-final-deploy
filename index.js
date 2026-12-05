require('dotenv').config();
const express = require('express');
const mongoose = require('mongoose');
const path = require('path');
const fs = require('fs');
const { SitemapStream, SitemapIndexStream, streamToPromise } = require('sitemap');
const { Product, Location } = require('./models.js');
const {
    getSiteUrl,
    getActiveLocations,
    getRelatedCities,
    getProductContext,
    getLocationContext,
    groupLocationsByRegion
} = require('./lib/seoHelpers.js');

const app = express();
app.set('view engine', 'ejs');
app.set('views', path.join(__dirname, 'views'));

const uri = process.env.MONGO_URI;
if (uri) {
    mongoose.connect(uri)
        .then(() => console.log('Connected to MongoDB.'))
        .catch(err => {
            console.error('DB connection error:', err);
        });
} else {
    console.warn('MONGO_URI is not defined in environment.');
}

function resolveTemplateName(templateName) {
    if (!templateName) return 'product_page';
    const normalized = String(templateName).replace(/\.ejs$/i, '').trim();
    const candidatePath = path.join(__dirname, 'views', `${normalized}.ejs`);
    if (normalized && fs.existsSync(candidatePath)) {
        return normalized;
    }
    return 'product_page';
}

// Explicit robots.txt route for serverless deployments
app.get('/robots.txt', (req, res) => {
    const siteUrl = getSiteUrl();
    res.type('text/plain');
    res.set('Cache-Control', 'public, max-age=3600, s-maxage=3600');
    return res.send(`User-agent: *\nAllow: /\n\nSitemap: ${siteUrl}/sitemap.xml\n`);
});

// Dynamic Sitemap Index (<sitemapindex>) so Search Console reads child sitemaps cleanly
app.get('/sitemap.xml', async (req, res) => {
    try {
        const hostname = getSiteUrl();
        const products = await Product.find({ slug: { $ne: 'products' } }).select('slug').lean();
        const smIndexStream = new SitemapIndexStream();
        smIndexStream.write({ url: `${hostname}/hub-pages-sitemap.xml` });
        products.forEach(product => {
            smIndexStream.write({ url: `${hostname}/sitemaps/${product.slug}.xml` });
        });
        smIndexStream.end();
        const xml = await streamToPromise(smIndexStream);
        res.set('Content-Type', 'application/xml; charset=utf-8');
        res.set('Cache-Control', 'public, max-age=3600, s-maxage=3600');
        return res.send(xml.toString());
    } catch (error) {
        console.error('Dynamic sitemap index error:', error);
        return res.status(500).send('Unable to generate sitemap index');
    }
});

// Dynamic Hub Pages Sitemap
app.get('/hub-pages-sitemap.xml', async (req, res) => {
    try {
        const hostname = getSiteUrl();
        const products = await Product.find({ slug: { $ne: 'products' } }).select('slug').lean();
        const smStream = new SitemapStream({ hostname });
        products.forEach(product => {
            smStream.write({ url: `/products/${product.slug}/all-locations`, changefreq: 'weekly', priority: 0.9 });
        });
        smStream.end();
        const xml = await streamToPromise(smStream);
        res.set('Content-Type', 'application/xml; charset=utf-8');
        res.set('Cache-Control', 'public, max-age=3600, s-maxage=3600');
        return res.send(xml.toString());
    } catch (error) {
        console.error('Hub sitemap error:', error);
        return res.status(500).send('Unable to generate hub sitemap');
    }
});

// Dynamic Product City Sitemap (automatically unlocks new cities daily)
app.get('/sitemaps/:fileName', async (req, res, next) => {
    const { fileName } = req.params;
    if (!fileName.endsWith('.xml')) return next();

    const productSlug = fileName.slice(0, -4);
    try {
        const product = await Product.findOne({ slug: productSlug }).select('slug').lean();
        if (!product) return res.status(404).send('Sitemap not found');

        const hostname = getSiteUrl();
        const allLocations = await Location.find({}).select('city slug state country').lean();
        const { activeLocations } = getActiveLocations(allLocations);

        const smStream = new SitemapStream({ hostname });
        activeLocations.forEach(location => {
            smStream.write({
                url: `/products/${product.slug}/${location.slug}`,
                changefreq: 'weekly',
                priority: 0.8
            });
        });
        smStream.end();
        const xml = await streamToPromise(smStream);
        res.set('Content-Type', 'application/xml; charset=utf-8');
        res.set('Cache-Control', 'public, max-age=3600, s-maxage=3600');
        return res.send(xml.toString());
    } catch (error) {
        console.error('Product sitemap error:', error);
        return res.status(500).send('Unable to generate product sitemap');
    }
});

app.use(express.static(path.join(__dirname, 'public')));

app.get('/', async (req, res) => {
    try {
        const siteUrl = getSiteUrl();
        const products = await Product.find({ slug: { $ne: 'products' } }).lean();
        const allLocations = await Location.find({}).select('city slug state country').lean();
        const rollout = getActiveLocations(allLocations);
        const topCities = rollout.activeLocations.slice(0, 24);
        res.render('index', {
            siteUrl,
            products,
            topCities,
            activeCityCount: rollout.activeCount,
            totalCityCount: rollout.totalCount
        });
    } catch (error) {
        console.error('Home page error:', error);
        res.render('index', {
            siteUrl: getSiteUrl(),
            products: [],
            topCities: [],
            activeCityCount: 0,
            totalCityCount: 0
        });
    }
});

app.get('/products/:productSlug/all-locations', async (req, res) => {
    try {
        const { productSlug } = req.params;
        const product = await Product.findOne({ slug: productSlug }).lean();
        if (!product) {
            return res.status(404).send('Product not found');
        }
        const allLocations = await Location.find({}).select('city slug state country').lean();
        const rollout = getActiveLocations(allLocations);
        const regionGroups = groupLocationsByRegion(rollout.activeLocations);
        const otherProducts = await Product.find({ slug: { $nin: [productSlug, 'products'] } })
            .select('name slug')
            .limit(12)
            .lean();

        res.render('hub_page', {
            siteUrl: getSiteUrl(),
            product,
            locations: rollout.activeLocations,
            regionGroups,
            otherProducts,
            activeCityCount: rollout.activeCount,
            totalCityCount: rollout.totalCount,
            productCtx: getProductContext(product)
        });
    } catch (error) {
        console.error('Hub page error:', error);
        res.status(500).send('An error occurred');
    }
});

app.get('/products/:productSlug/:citySlug', async (req, res) => {
    try {
        const { productSlug, citySlug } = req.params;
        const [product, location, allLocations, otherProducts] = await Promise.all([
            Product.findOne({ slug: productSlug }).lean(),
            Location.findOne({ slug: citySlug }).lean(),
            Location.find({}).select('city slug state country').lean(),
            Product.find({ slug: { $nin: [productSlug, 'products'] } }).select('name slug').limit(8).lean()
        ]);

        if (!product || !location) {
            return res.status(404).send('Page not found');
        }

        const siteUrl = getSiteUrl();
        const canonicalUrl = `${siteUrl}/products/${product.slug}/${location.slug}`;
        const rollout = getActiveLocations(allLocations);
        const relatedCities = getRelatedCities(rollout.activeLocations, location, 12);
        const locationCtx = getLocationContext(location, product);
        const viewToRender = resolveTemplateName(product.templateName);

        res.render(viewToRender, {
            siteUrl,
            canonicalUrl,
            product,
            location,
            relatedCities,
            otherProducts,
            locationCtx,
            productCtx: locationCtx.prodCtx
        });
    } catch (error) {
        console.error('Request error:', error);
        res.status(500).send('An error occurred');
    }
});

if (require.main === module) {
    const port = process.env.PORT || 3000;
    app.listen(port, () => {
        console.log(`Server listening at http://localhost:${port}`);
    });
}

module.exports = app;
