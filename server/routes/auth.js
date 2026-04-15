const express = require('express');
const axios = require('axios');
const router = express.Router();

const URLS = {
  staging: {
    login: 'https://staging.elsanow.co/user/api/v1/account/login',
    scoring: 'https://silencer-stag.elsanow.co/api/v1/score_audio_plus_elsa',
  },
  prod: {
    login: 'https://pool.elsanow.io/user/api/v1/account/login',
    scoring: 'https://pool.elsanow.io/api/v1/score_audio_plus_elsa',
  },
};

// POST /api/auth/login
router.post('/login', async (req, res) => {
  const { email, password, environment } = req.body;
  if (!email || !password || !environment) {
    return res.status(400).json({ error: 'email, password, and environment are required' });
  }
  if (!URLS[environment]) {
    return res.status(400).json({ error: 'environment must be "staging" or "prod"' });
  }

  try {
    const response = await axios.post(
      URLS[environment].login,
      { email, password },
      { headers: { 'Content-Type': 'application/json', accept: 'application/json' } }
    );

    const session = response.data?.session;
    if (!session) {
      return res.status(401).json({ error: 'Login failed: no session token returned' });
    }

    return res.json({
      session,
      sessionToken: `ELSA ${session}`,
      environment,
      scoringUrl: URLS[environment].scoring,
    });
  } catch (err) {
    const status = err.response?.status || 500;
    const message = err.response?.data?.message || err.message || 'Login failed';
    return res.status(status).json({ error: message });
  }
});

module.exports = router;
