const express = require('express');
const cors = require('cors');
require('dotenv').config();

const jobOfferRoutes = require('./routes/jobOfferRoutes');
const errorHandler = require('./middleware/errorHandler');
const notFound = require('./middleware/notFound');

const app = express();
const PORT = process.env.PORT || 5000;

// Middleware
app.use(cors({
  origin: ['http://localhost:5173', 'http://127.0.0.1:5173'],
  credentials: true
}));
app.use(express.json());

// Routes
app.use('/api', jobOfferRoutes);

// Route racine
app.get('/', (req, res) => {
  res.json({
    service: 'Safe AI Job Analyzer API',
    version: '1.0.0',
    documentation: '/api/health',
    endpoints: {
      '/api/health': 'Vérifier l\'état du service',
      '/api/offers': 'Toutes les offres d\'emploi',
      '/api/offers/:job': 'Offres par métier',
      '/api/offers/id/:id': 'Offre spécifique par ID',
      '/api/risk-analysis': 'Analyse des risques IA',
      '/api/statistics': 'Statistiques générales',
      '/api/search': 'Recherche d\'offres',
      '/api/recommendations/:job': 'Recommandations de transition',
      '/api/jobs-by-risk': 'Métiers par niveau de risque',
      '/api/jobs-by-risk-detailed': 'Métiers par risque détaillé',
      '/api/demo': 'Exemple de démonstration',
      '/api/sectors': 'Secteurs disponibles',
      '/api/locations': 'Localisations disponibles',
      '/api/search-job/:job': 'Recherche améliorée par métier'
    }
  });
});

// Error handling
app.use(notFound);
app.use(errorHandler);

// Start server
app.listen(PORT, () => {
  console.log('='.repeat(50));
  console.log('🤖 SAFE AI HACKATHON - BACKEND API (Express MVC)');
  console.log('='.repeat(50));
  console.log(`API disponible sur: http://localhost:${PORT}`);
  console.log(`Documentation: http://localhost:${PORT}/`);
  console.log('='.repeat(50));
});