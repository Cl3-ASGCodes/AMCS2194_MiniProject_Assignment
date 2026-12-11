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
// upgrade-insecure-requests must stay off: deployments may be served over
// plain HTTP (local Tailscale/LAN demo, EC2 :80) and the directive makes
// browsers rewrite http:// upload/media fetches to https://, which those
// hosts cannot serve (requests then die with status 0 before reaching us).
app.use(helmet({
  contentSecurityPolicy: { directives: { upgradeInsecureRequests: null } },
  hsts: env.NODE_ENV === 'production' ? undefined : false,
}));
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
