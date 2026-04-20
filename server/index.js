const express = require('express');
const cors    = require('cors');
const path    = require('path');

const app  = express();
const PORT = process.env.PORT || 3000;

app.use(cors({ origin: '*' }));
app.use(express.json());

// API routes
app.use('/api/auth',       require('./routes/auth'));
app.use('/api/candidates', require('./routes/candidates').router);
app.use('/api/scoring',    require('./routes/scoring'));
app.use('/api/apply',      require('./routes/apply'));
app.get('/api/health', (req, res) => res.json({ status: 'ok' }));

// Serve built React frontend (production)
const distDir = path.join(__dirname, '../client/dist');
app.use(express.static(distDir));

// SPA fallback — any non-API route returns index.html
app.get('*', (req, res) => {
  res.sendFile(path.join(distDir, 'index.html'));
});

app.listen(PORT, '0.0.0.0', () => {
  console.log(`ELSA Scorer running on port ${PORT}`);
});
