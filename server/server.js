require('dotenv').config();

const cors = require('cors');
const express = require('express');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const { MongoClient, ObjectId } = require('mongodb');
const seedPgListings = require('./seed-data/pgListings');

const app = express();
const preferredPort = Number(process.env.PORT) || 3000;
const mongoUri = process.env.MONGO_URI || process.env.MONGODB_URI;
const databaseName = process.env.MONGODB_DB || 'pg_finder';
const jwtSecret = process.env.JWT_SECRET || 'change-this-secret';
const corsOrigin = process.env.CORS_ORIGIN || '*';
const reconnectIntervalMs = Number(process.env.MONGO_RECONNECT_INTERVAL_MS || 10000);
const jsonBodyLimit = process.env.JSON_BODY_LIMIT || '20mb';
const maxListingImageCount = Number(process.env.MAX_LISTING_IMAGES || 4);
const maxListingImageBytes = Number(process.env.MAX_LISTING_IMAGE_BYTES || 2 * 1024 * 1024);
const allowedImageMimeTypes = new Set(['image/jpeg', 'image/png', 'image/webp', 'image/gif']);
const mongoEnabled = Boolean(mongoUri);

function parseCorsOrigins(value) {
  const raw = String(value || '').trim();
  if (!raw || raw === '*') {
    return '*';
  }

  const origins = raw
    .split(',')
    .map((item) => item.trim())
    .filter(Boolean);

  return origins.length ? origins : '*';
}

const allowedCorsOrigins = parseCorsOrigins(corsOrigin);

const corsOptions = {
  origin(origin, callback) {
    if (allowedCorsOrigins === '*') {
      return callback(null, true);
    }

    // Allow requests without an Origin header (curl, health checks, server-to-server calls).
    if (!origin) {
      return callback(null, true);
    }

    if (allowedCorsOrigins.includes(origin)) {
      return callback(null, true);
    }

    return callback(new Error('CORS policy blocked this origin.'));
  },
  methods: ['GET', 'POST', 'PATCH', 'DELETE', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'Authorization'],
};

app.use(cors(corsOptions));
app.options('*', cors(corsOptions));

app.use(express.json({ limit: jsonBodyLimit }));
app.use(express.urlencoded({ extended: true }));

const client = mongoEnabled
  ? new MongoClient(mongoUri, {
      connectTimeoutMS: 10000,
      serverSelectionTimeoutMS: 30000,
    })
  : null;
let db;
let dbConnectionPromise = null;
let reconnectTimer = null;

function buildListingResponse(listing) {
  const city = parseListingCity(listing.city) || 'Pune';

  return {
    id: listing._id ? listing._id.toString() : `${normalize(listing.category)}:${normalize(listing.name)}`,
    category: listing.category,
    city,
    name: listing.name,
    owner: listing.owner,
    price: listing.price,
    deposit: listing.deposit,
    rating: listing.rating,
    images: Array.isArray(listing.images) ? listing.images : [],
    location: listing.location,
    contact: listing.contact,
    facilities: Array.isArray(listing.facilities) ? listing.facilities : [],
  };
}

async function connectToDatabase() {
  if (!mongoEnabled) {
    return null;
  }

  if (db) {
    return db;
  }

  if (dbConnectionPromise) {
    return dbConnectionPromise;
  }

  dbConnectionPromise = (async () => {
    await client.connect();
    const database = client.db(databaseName);

    const pgListingsCollection = database.collection('pg_listings');

    // Remove legacy unique index so same listing names can be used.
    try {
      const listingIndexes = await pgListingsCollection.indexes();
      const legacyUniqueNameIndex = listingIndexes.find((index) => index.name === 'category_1_nameLower_1' && index.unique);
      if (legacyUniqueNameIndex) {
        await pgListingsCollection.dropIndex('category_1_nameLower_1');
      }
    } catch (error) {
      console.warn('Unable to inspect/drop legacy listing name index:', error.message);
    }

    await Promise.all([
      database.collection('users').createIndex({ usernameLower: 1 }, { unique: true }),
      database.collection('users').createIndex({ emailLower: 1 }, { unique: true }),
      database.collection('contacts').createIndex({ createdAt: -1 }),
      pgListingsCollection.createIndex({ category: 1, nameLower: 1 }),
      pgListingsCollection.createIndex({ category: 1, price: 1, rating: -1 }),
      pgListingsCollection.createIndex({ category: 1, cityLower: 1, price: 1, rating: -1 }),
      pgListingsCollection.createIndex({ source: 1, category: 1, nameLower: 1 }),
      pgListingsCollection.createIndex({ ownerUserId: 1, createdAt: -1 }),
    ]);

    const now = new Date();
    const listingSyncOps = seedPgListings.map((listing) => {
      const category = normalize(listing.category);
      const nameLower = normalize(listing.name);
      const city = parseListingCity(listing.city) || 'Pune';
      const cityLower = normalize(city);

      return {
        updateOne: {
          filter: {
            category,
            nameLower,
            ownerUserId: { $exists: false },
          },
          update: {
            $set: {
              ...listing,
              source: 'seed',
              category,
              nameLower,
              city,
              cityLower,
              isActive: true,
              updatedAt: now,
            },
            $setOnInsert: {
              createdAt: now,
            },
          },
          upsert: true,
        },
      };
    });

    if (listingSyncOps.length > 0) {
      await pgListingsCollection.bulkWrite(listingSyncOps, { ordered: false });
    }

    db = database;

    if (reconnectTimer) {
      clearTimeout(reconnectTimer);
      reconnectTimer = null;
    }

    console.log('MongoDB connected successfully.');
    return db;
  })();

  try {
    return await dbConnectionPromise;
  } finally {
    dbConnectionPromise = null;
  }
}

function scheduleReconnect() {
  if (db || reconnectTimer) {
    return;
  }

  reconnectTimer = setTimeout(async () => {
    reconnectTimer = null;
    try {
      await connectToDatabase();
    } catch (error) {
      console.error('MongoDB reconnect failed:', error.message);
      scheduleReconnect();
    }
  }, reconnectIntervalMs);
}

async function getDb() {
  if (db) {
    return db;
  }

  if (!mongoEnabled) {
    const error = new Error('Database is not configured. Set MONGO_URI in .env');
    error.code = 'DB_NOT_CONFIGURED';
    throw error;
  }

  try {
    return await connectToDatabase();
  } catch (error) {
    scheduleReconnect();
    throw error;
  }
}

function normalize(value) {
  return String(value || '').trim().toLowerCase();
}

function normalizeCategory(value) {
  const normalized = normalize(value).replace(/[\s_-]+/g, ' ');

  if (!normalized) {
    return '';
  }

  if (normalized === 'boys' || normalized === 'boy' || normalized.includes('boy') || normalized.includes('gents') || normalized.includes('men')) {
    return 'boys';
  }

  if (normalized === 'girls' || normalized === 'girl' || normalized.includes('girl') || normalized.includes('ladies') || normalized.includes('women')) {
    return 'girls';
  }

  return '';
}

function sanitizeUser(user) {
  return {
    id: user._id.toString(),
    username: user.username,
    email: user.email,
    role: user.role,
    createdAt: user.createdAt,
  };
}

function signToken(user) {
  return jwt.sign(
    {
      sub: user._id.toString(),
      username: user.username,
      role: user.role,
    },
    jwtSecret,
    { expiresIn: '7d' }
  );
}

function asyncHandler(handler) {
  return (request, response, next) => {
    Promise.resolve(handler(request, response, next)).catch(next);
  };
}

function getAuthToken(request) {
  const header = request.headers.authorization || '';
  const [, token] = header.split(' ');
  return token || null;
}

async function requireAuth(request, response, next) {
  try {
    const token = getAuthToken(request);

    if (!token) {
      return response.status(401).json({ status: 'error', message: 'Authentication required.' });
    }

    const payload = jwt.verify(token, jwtSecret);
    const database = await getDb();
    const user = await database.collection('users').findOne({ _id: new ObjectId(payload.sub) });

    if (!user) {
      return response.status(401).json({ status: 'error', message: 'Session expired.' });
    }

    request.user = user;
    request.tokenPayload = payload;
    return next();
  } catch (error) {
    return response.status(401).json({ status: 'error', message: 'Invalid or expired token.' });
  }
}

function requireOwner(request, response, next) {
  if (!request.user || request.user.role !== 'owner') {
    return response.status(403).json({ status: 'error', message: 'Owner account required for this action.' });
  }

  return next();
}

function parsePositiveCurrency(value) {
  const amount = Number(value);
  if (!Number.isFinite(amount) || amount < 0) {
    return null;
  }

  return Math.round(amount);
}

function parseListingRating(value) {
  const rating = Number(value);
  if (!Number.isFinite(rating)) {
    return 4;
  }

  if (rating < 1 || rating > 5) {
    return null;
  }

  return Number(rating.toFixed(1));
}

function parseListingCity(value) {
  const city = String(value || '').trim().replace(/\s+/g, ' ');

  if (!city) {
    return '';
  }

  if (city.length < 2 || city.length > 60) {
    return null;
  }

  return city;
}

function normalizeFacilities(value) {
  const facilitiesArray = Array.isArray(value)
    ? value
    : String(value || '')
        .split(',')
        .map((item) => item.trim())
        .filter(Boolean);

  const uniqueFacilities = [...new Set(facilitiesArray.map((item) => String(item).trim()).filter(Boolean))];
  return uniqueFacilities.slice(0, 20);
}

function estimateBase64Size(base64Payload) {
  const withoutPadding = base64Payload.replace(/=+$/, '');
  return Math.floor((withoutPadding.length * 3) / 4);
}

function normalizeListingImages(imagePayload) {
  const images = Array.isArray(imagePayload)
    ? imagePayload
    : imagePayload
      ? [imagePayload]
      : [];

  if (!images.length) {
    return { error: 'Add at least one PG image.' };
  }

  if (images.length > maxListingImageCount) {
    return { error: `You can upload up to ${maxListingImageCount} images.` };
  }

  const normalizedImages = [];

  for (let index = 0; index < images.length; index += 1) {
    const value = String(images[index] || '').trim();
    const match = /^data:(image\/[a-zA-Z0-9.+-]+);base64,([A-Za-z0-9+/=\s]+)$/.exec(value);

    if (!match) {
      return { error: `Image ${index + 1} is invalid. Upload a supported image file.` };
    }

    const mimeType = match[1].toLowerCase();
    if (!allowedImageMimeTypes.has(mimeType)) {
      return { error: `Image ${index + 1} uses an unsupported format.` };
    }

    const base64Payload = match[2].replace(/\s+/g, '');
    const imageBytes = estimateBase64Size(base64Payload);
    if (imageBytes > maxListingImageBytes) {
      return { error: `Image ${index + 1} is too large. Keep each image under ${Math.floor(maxListingImageBytes / (1024 * 1024))}MB.` };
    }

    normalizedImages.push(`data:${mimeType};base64,${base64Payload}`);
  }

  return { images: normalizedImages };
}

app.get('/', (request, response) => {
  response.json({
    status: 'success',
    message: 'PG Finder API is running.',
  });
});

app.get('/api/health', asyncHandler(async (request, response) => {
  response.json({
    status: db ? 'ok' : 'degraded',
    mongoConfigured: mongoEnabled,
    dbConnected: Boolean(db),
    uptimeSeconds: Math.floor(process.uptime()),
  });
}));

app.get('/api/pg-listings', asyncHandler(async (request, response) => {
  const category = normalizeCategory(request.query.category);
  const city = normalize(request.query.city);
  const search = normalize(request.query.search);
  const maxPrice = Number(request.query.maxPrice || 0);
  const minRating = Number(request.query.minRating || 0);

  const query = { isActive: true };
  if (category === 'boys' || category === 'girls') {
    query.category = category;
  }

  if (search) {
    query.nameLower = { $regex: search.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') };
  }

  if (maxPrice > 0) {
    query.price = { ...(query.price || {}), $lte: maxPrice };
  }

  if (minRating > 0) {
    query.rating = { ...(query.rating || {}), $gte: minRating };
  }

  let listings = [];
  if (db) {
    const database = await getDb();
    listings = await database
      .collection('pg_listings')
      .find(query)
      .sort({ rating: -1, price: 1, nameLower: 1 })
      .toArray();

    if (city) {
      listings = listings.filter((listing) => normalize(listing.city || 'Pune') === city);
    }
  } else {
    const fallbackListings = seedPgListings
      .map((listing) => ({
        ...listing,
        category: normalize(listing.category),
        city: parseListingCity(listing.city) || 'Pune',
        cityLower: normalize(parseListingCity(listing.city) || 'Pune'),
        nameLower: normalize(listing.name),
        isActive: true,
      }))
      .filter((listing) => {
        if (category && listing.category !== category) {
          return false;
        }
        if (search && !listing.nameLower.includes(search)) {
          return false;
        }
        if (maxPrice > 0 && Number(listing.price) > maxPrice) {
          return false;
        }
        if (minRating > 0 && Number(listing.rating) < minRating) {
          return false;
        }
        if (city && listing.cityLower !== city) {
          return false;
        }
        return true;
      })
      .sort((a, b) => {
        if (Number(b.rating) !== Number(a.rating)) {
          return Number(b.rating) - Number(a.rating);
        }
        if (Number(a.price) !== Number(b.price)) {
          return Number(a.price) - Number(b.price);
        }
        return a.nameLower.localeCompare(b.nameLower);
      });

    listings = fallbackListings;
  }

  response.json({
    status: 'success',
    listings: listings.map(buildListingResponse),
  });
}));

app.post('/api/register', asyncHandler(async (request, response) => {
  const username = String(request.body.username || '').trim();
  const email = String(request.body.email || '').trim();
  const password = String(request.body.password || '');
  const confirmPassword = String(request.body.confirmPassword || request.body['confirm-password'] || '');
  const role = String(request.body.role || 'student').trim().toLowerCase();

  if (!username || !email || !password || !confirmPassword) {
    return response.status(400).json({ status: 'error', message: 'Please fill in every field.' });
  }

  if (!['owner', 'student'].includes(role)) {
    return response.status(400).json({ status: 'error', message: 'Select a valid account type.' });
  }

  if (password !== confirmPassword) {
    return response.status(400).json({ status: 'error', message: 'Passwords do not match.' });
  }

  if (password.length < 6) {
    return response.status(400).json({ status: 'error', message: 'Password must be at least 6 characters long.' });
  }

  const database = await getDb();
  const users = database.collection('users');
  const usernameLower = normalize(username);
  const emailLower = normalize(email);
  const existingUser = await users.findOne({
    $or: [{ usernameLower }, { emailLower }],
  });

  if (existingUser) {
    return response.status(409).json({ status: 'error', message: 'Username or email already exists.' });
  }

  const passwordHash = await bcrypt.hash(password, 12);
  const now = new Date();

  const insertResult = await users.insertOne({
    username,
    usernameLower,
    email,
    emailLower,
    passwordHash,
    role,
    createdAt: now,
    updatedAt: now,
  });

  const createdUser = await users.findOne({ _id: insertResult.insertedId });
  const token = signToken(createdUser);
  const redirectTo = role === 'owner' ? '/owner-dashboard.html' : '/student-dashboard.html';

  response.status(201).json({
    status: 'success',
    message: 'Registration successful.',
    token,
    redirectTo,
    user: sanitizeUser(createdUser),
  });
}));

app.post('/api/login', asyncHandler(async (request, response) => {
  const identifier = normalize(request.body.identifier || request.body.username);
  const password = String(request.body.password || '');

  if (!identifier || !password) {
    return response.status(400).json({ status: 'error', message: 'Enter your username/email and password.' });
  }

  const database = await getDb();
  const user = await database.collection('users').findOne({
    $or: [{ usernameLower: identifier }, { emailLower: identifier }],
  });

  if (!user) {
    return response.status(404).json({ status: 'error', message: 'User not found.' });
  }

  const passwordMatches = await bcrypt.compare(password, user.passwordHash);
  if (!passwordMatches) {
    return response.status(401).json({ status: 'error', message: 'Invalid password.' });
  }

  const token = signToken(user);
  const redirectTo = user.role === 'owner' ? '/owner-dashboard.html' : '/student-dashboard.html';

  response.json({
    status: 'success',
    message: 'Login successful.',
    token,
    redirectTo,
    user: sanitizeUser(user),
  });
}));

app.get('/api/me', requireAuth, asyncHandler(async (request, response) => {
  response.json({
    status: 'success',
    user: sanitizeUser(request.user),
  });
}));

app.patch('/api/owner/profile', requireAuth, requireOwner, asyncHandler(async (request, response) => {
  const username = String(request.body.username || '').trim();
  const email = String(request.body.email || '').trim();
  const newPassword = String(request.body.newPassword || '');
  const confirmPassword = String(request.body.confirmPassword || '');

  if (!username || !email) {
    return response.status(400).json({ status: 'error', message: 'Username and email are required.' });
  }

  if (!/^\S+@\S+\.\S+$/.test(email)) {
    return response.status(400).json({ status: 'error', message: 'Enter a valid email address.' });
  }

  if ((newPassword || confirmPassword) && newPassword !== confirmPassword) {
    return response.status(400).json({ status: 'error', message: 'Passwords do not match.' });
  }

  if (newPassword && newPassword.length < 6) {
    return response.status(400).json({ status: 'error', message: 'Password must be at least 6 characters long.' });
  }

  const database = await getDb();
  const users = database.collection('users');
  const usernameLower = normalize(username);
  const emailLower = normalize(email);

  const conflict = await users.findOne({
    _id: { $ne: request.user._id },
    $or: [{ usernameLower }, { emailLower }],
  });

  if (conflict) {
    return response.status(409).json({ status: 'error', message: 'Username or email is already in use.' });
  }

  const updatePayload = {
    username,
    usernameLower,
    email,
    emailLower,
    updatedAt: new Date(),
  };

  if (newPassword) {
    updatePayload.passwordHash = await bcrypt.hash(newPassword, 12);
  }

  await users.updateOne(
    { _id: request.user._id },
    { $set: updatePayload }
  );

  if (username !== request.user.username) {
    await database.collection('pg_listings').updateMany(
      { ownerUserId: request.user._id },
      { $set: { owner: username, updatedAt: new Date() } }
    );
  }

  const updatedUser = await users.findOne({ _id: request.user._id });
  response.json({
    status: 'success',
    message: 'Profile updated successfully.',
    user: sanitizeUser(updatedUser),
  });
}));

app.get('/api/dashboard/overview', requireAuth, asyncHandler(async (request, response) => {
  const database = await getDb();
  const [ownerCount, studentCount, contactCount, totalListingCount, myListingCount, latestContacts] = await Promise.all([
    database.collection('users').countDocuments({ role: 'owner' }),
    database.collection('users').countDocuments({ role: 'student' }),
    database.collection('contacts').countDocuments(),
    database.collection('pg_listings').countDocuments({ isActive: true }),
    request.user.role === 'owner'
      ? database.collection('pg_listings').countDocuments({ ownerUserId: request.user._id, isActive: true })
      : Promise.resolve(0),
    database.collection('contacts').find({}).sort({ createdAt: -1 }).limit(3).toArray(),
  ]);

  response.json({
    status: 'success',
    overview: {
      ownerCount,
      studentCount,
      contactCount,
      totalListingCount,
      myListingCount,
      latestContacts: latestContacts.map((contact) => ({
        id: contact._id.toString(),
        name: contact.name,
        email: contact.email,
        phone: contact.phone,
        message: contact.message,
        createdAt: contact.createdAt,
      })),
    },
  });
}));

app.get('/api/owner/listings', requireAuth, requireOwner, asyncHandler(async (request, response) => {
  const database = await getDb();
  const listings = await database
    .collection('pg_listings')
    .find({ ownerUserId: request.user._id, isActive: true })
    .sort({ createdAt: -1 })
    .toArray();

  response.json({
    status: 'success',
    listings: listings.map(buildListingResponse),
  });
}));

app.post('/api/owner/listings', requireAuth, requireOwner, asyncHandler(async (request, response) => {
  const rawCategory = request.body.category || request.body.categoryLabel;
  const category = normalizeCategory(rawCategory) || 'boys';
  const city = parseListingCity(request.body.city);
  const name = String(request.body.name || request.body.pgName || request.body.listingName || '').trim();
  const price = parsePositiveCurrency(request.body.price);
  const deposit = parsePositiveCurrency(request.body.deposit);
  const rating = parseListingRating(request.body.rating);
  const location = String(request.body.location || '').trim();
  const contact = String(request.body.contact || '').trim();
  const facilities = normalizeFacilities(request.body.facilities);
  const imageResult = normalizeListingImages(request.body.images);

  if (!name || name.length > 120) {
    return response.status(400).json({ status: 'error', message: 'PG name is required and must be under 120 characters.' });
  }

  if (price === null) {
    return response.status(400).json({ status: 'error', message: 'Enter a valid monthly rent amount.' });
  }

  if (city === null || !city) {
    return response.status(400).json({ status: 'error', message: 'Please enter a valid city name (2 to 60 characters).' });
  }

  if (deposit === null) {
    return response.status(400).json({ status: 'error', message: 'Enter a valid deposit amount.' });
  }

  if (rating === null) {
    return response.status(400).json({ status: 'error', message: 'Rating must be between 1 and 5.' });
  }

  if (!/^https?:\/\//i.test(location)) {
    return response.status(400).json({ status: 'error', message: 'Provide a valid Google Maps or location URL.' });
  }

  if (!/^[0-9]{10}$/.test(contact)) {
    return response.status(400).json({ status: 'error', message: 'Contact number must be a 10-digit phone number.' });
  }

  if (!facilities.length) {
    return response.status(400).json({ status: 'error', message: 'Add at least one facility.' });
  }

  if (imageResult.error) {
    return response.status(400).json({ status: 'error', message: imageResult.error });
  }

  const now = new Date();
  const listingDocument = {
    category,
    city,
    cityLower: normalize(city),
    name,
    nameLower: normalize(name),
    owner: request.user.username,
    ownerUserId: request.user._id,
    price,
    deposit,
    rating,
    images: imageResult.images,
    location,
    contact,
    facilities,
    isActive: true,
    source: 'owner-dashboard',
    createdAt: now,
    updatedAt: now,
  };

  const database = await getDb();

  try {
    const insertResult = await database.collection('pg_listings').insertOne(listingDocument);
    const createdListing = await database.collection('pg_listings').findOne({ _id: insertResult.insertedId });

    response.status(201).json({
      status: 'success',
      message: 'PG listing added successfully.',
      listing: buildListingResponse(createdListing),
    });
  } catch (error) {
    if (error && error.code === 11000) {
      return response.status(409).json({
        status: 'error',
        message: 'A database constraint blocked this listing. Please try again.',
      });
    }

    throw error;
  }
}));

app.delete('/api/owner/listings/:id', requireAuth, requireOwner, asyncHandler(async (request, response) => {
  const listingId = String(request.params.id || '').trim();
  if (!ObjectId.isValid(listingId)) {
    return response.status(400).json({ status: 'error', message: 'Invalid listing id.' });
  }

  const database = await getDb();
  const result = await database.collection('pg_listings').deleteOne({
    _id: new ObjectId(listingId),
    ownerUserId: request.user._id,
    isActive: true,
  });

  if (!result.deletedCount) {
    return response.status(404).json({ status: 'error', message: 'Listing not found.' });
  }

  response.json({
    status: 'success',
    message: 'Listing deleted from database successfully.',
  });
}));

app.post('/api/contact', asyncHandler(async (request, response) => {
  const name = String(request.body.name || '').trim();
  const email = String(request.body.email || '').trim();
  const phone = String(request.body.phone || '').trim();
  const message = String(request.body.message || '').trim();

  if (!name || !email || !phone || !message) {
    return response.status(400).json({ status: 'error', message: 'Please fill in all required fields.' });
  }

  if (!/^\S+@\S+\.\S+$/.test(email)) {
    return response.status(400).json({ status: 'error', message: 'Enter a valid email address.' });
  }

  if (!/^[0-9]{10}$/.test(phone)) {
    return response.status(400).json({ status: 'error', message: 'Enter a valid 10-digit phone number.' });
  }

  const database = await getDb();
  await database.collection('contacts').insertOne({
    name,
    email,
    phone,
    message,
    createdAt: new Date(),
  });

  response.status(201).json({
    status: 'success',
    message: 'Your message has been sent successfully.',
  });
}));

app.use((request, response, next) => {
  if (request.path.startsWith('/api/')) {
    return response.status(404).json({ status: 'error', message: 'API route not found.' });
  }

  return next();
});

app.use((error, request, response, next) => {
  console.error(error);

  if (request.path.startsWith('/api/')) {
    if (error && error.code === 'DB_NOT_CONFIGURED') {
      return response.status(503).json({
        status: 'error',
        message: 'Database not configured. Set MONGO_URI in .env and restart the server.',
      });
    }

    if (error && (error.name === 'MongoServerSelectionError' || error.name === 'MongoNetworkError')) {
      return response.status(503).json({
        status: 'error',
        message: 'Database temporarily unavailable. Server is running and retrying connection.',
      });
    }

    return response.status(500).json({ status: 'error', message: 'Internal server error.' });
  }

  return response.status(500).send('Internal server error.');
});

function listenWithRetry(portCandidate, attempts = 5) {
  return new Promise((resolve, reject) => {
    const server = app.listen(portCandidate, () => {
      console.log(`PG Finder server running on http://localhost:${portCandidate}`);
      resolve(server);
    });

    server.on('error', (error) => {
      if (error.code === 'EADDRINUSE' && attempts > 0) {
        const nextPort = portCandidate + 1;
        console.warn(`Port ${portCandidate} is in use, trying ${nextPort}...`);
        resolve(listenWithRetry(nextPort, attempts - 1));
        return;
      }

      reject(error);
    });
  });
}

async function start() {
  await listenWithRetry(preferredPort);

  if (!mongoEnabled) {
    console.warn('MONGO_URI is not set. Running in limited mode with seeded PG listings only.');
    return;
  }

  try {
    await connectToDatabase();
  } catch (error) {
    console.error('Initial MongoDB connection failed:', error.message);
    scheduleReconnect();
  }
}

start().catch((error) => {
  console.error('Failed to start server:', error);
  process.exit(1);
});