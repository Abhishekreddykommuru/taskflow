// Builds the Express application (no .listen() here, so tests can import it).
const path = require('path');
const express = require('express');
const config = require('./config/env');
const pool = require('./config/db');
const securityHeaders = require('./middleware/security');
const { apiNotFound, errorHandler } = require('./middleware/errormiddleware');
const authRoutes = require('./routes/authroutes');
const taskRoutes = require('./routes/taskroutes');
const dashboardRoutes = require('./routes/dashboardroutes');
const userRoutes = require('./routes/userroutes');

const app = express();

app.disable('x-powered-by');                 // don't advertise "Express"
if (config.isProduction) app.set('trust proxy', 1); // real client IP behind Render/Railway proxy

// 1. Middleware that runs for every request, in order
app.use(securityHeaders);
app.use(express.json({ limit: '10kb' }));    // parse JSON bodies into req.body

// 2. API routes
app.get('/api/health', async (req, res) => {
  await pool.query('SELECT 1');
  res.json({ status: 'ok', database: 'connected', time: new Date().toISOString() });
});
app.use('/api/auth', authRoutes);
app.use('/api/tasks', taskRoutes);
app.use('/api/dashboard', dashboardRoutes);
app.use('/api/users', userRoutes);
app.use('/api', apiNotFound);                // unknown /api/... → JSON 404

// 3. Frontend: serve the static HTML/CSS/JS files.
//    extensions: ['html'] lets /tasks serve tasks.html (clean URLs).
const frontendDir = path.join(__dirname, '..', 'frontend');
app.use(express.static(frontendDir, { extensions: ['html'] }));
app.use((req, res) => res.status(404).sendFile(path.join(frontendDir, '404.html')));

// 4. Error handler – must be registered last
app.use(errorHandler);

module.exports = app;
