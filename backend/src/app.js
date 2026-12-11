const express = require('express');
const helmet = require('helmet');
const cors = require('cors');
const cookieParser = require('cookie-parser');
const env = require('./config/env');
const corsOptions = require('./config/cors');
const serverTiming = require('./middleware/serverTiming');
const requestId = require('./middleware/requestId');
const requestLogger = require('./middleware/requestLogger');
const locale = require('./middleware/locale');
const rate = require('./middleware/rateLimit');
const { optionalAuth } = require('./middleware/auth');
const { notFound, errorHandler } = require('./middleware/errorHandler');
const routes = require('./routes');

const app = express();
app.set('trust proxy', 1); // behind Caddy / nginx

app.use(serverTiming);
app.use(requestId);
app.use(requestLogger);
app.use(helmet());
app.use(cors({ origin: corsOptions.origin, credentials: true }));
if (env.NODE_ENV !== 'production') app.use('/dev', require('./modules/devtools/devtools.static')); // tester page

// Raw-body routes MUST be mounted before express.json(): Stripe verifies the signature on the exact bytes.
app.use('/api/v1/payments/webhook', require('./modules/payments/webhook'));

app.use(express.json({ limit: '1mb' }));
app.use(cookieParser());
app.use(locale);
app.use(optionalAuth);

app.get('/health', (req, res) => res.json({ ok: true, uptime: process.uptime() }));
app.use('/api/v1', rate.general, routes);

app.use(notFound);
app.use(errorHandler);

module.exports = app;
