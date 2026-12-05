const mongoose = require('mongoose');
const { Product, Location } = require('../models.js');
const fallbackCatalog = require('../data/catalog.json');

let dbConnectPromise = null;

async function ensureDbConnected() {
    const uri = process.env.MONGO_URI;
    if (!uri) return false;
    if (mongoose.connection.readyState === 1) return true;

    if (!dbConnectPromise) {
        dbConnectPromise = mongoose
            .connect(uri, {
                serverSelectionTimeoutMS: 2500,
                connectTimeoutMS: 2500,
                socketTimeoutMS: 5000
            })
            .then(() => true)
            .catch(err => {
                console.warn('MongoDB connection unavailable, using fallback catalog:', err.message);
                dbConnectPromise = null;
                return false;
            });
    }
    return dbConnectPromise;
}

async function getAllProducts() {
    if (await ensureDbConnected()) {
        try {
            const docs = await Product.find({ slug: { $ne: 'products' } }).lean();
            if (docs && docs.length > 0) return docs;
        } catch (err) {
            console.warn('Product.find failed, using fallback catalog:', err.message);
        }
    }
    return fallbackCatalog.products;
}

async function getProductBySlug(slug) {
    if (!slug || slug === 'products') return null;
    if (await ensureDbConnected()) {
        try {
            const doc = await Product.findOne({ slug }).lean();
            if (doc) return doc;
        } catch (err) {
            console.warn('Product.findOne failed, using fallback catalog:', err.message);
        }
    }
    return fallbackCatalog.products.find(p => p.slug === slug) || null;
}

async function getAllLocations() {
    if (await ensureDbConnected()) {
        try {
            const docs = await Location.find({}).select('city slug state country').lean();
            if (docs && docs.length > 0) return docs;
        } catch (err) {
            console.warn('Location.find failed, using fallback catalog:', err.message);
        }
    }
    return fallbackCatalog.locations;
}

async function getLocationBySlug(slug) {
    if (!slug) return null;
    if (await ensureDbConnected()) {
        try {
            const doc = await Location.findOne({ slug }).lean();
            if (doc) return doc;
        } catch (err) {
            console.warn('Location.findOne failed, using fallback catalog:', err.message);
        }
    }
    return fallbackCatalog.locations.find(l => l.slug === slug) || null;
}

module.exports = {
    ensureDbConnected,
    getAllProducts,
    getProductBySlug,
    getAllLocations,
    getLocationBySlug
};
