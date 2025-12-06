const JobOffer = require('../models/JobOffer');

// Fonctions helper
function formatOffer(offer) {
  return {
    id: offer.id,
    title: offer.title,
    company: offer.company || 'Non spécifié',
    location: offer.location || 'Non spécifié',
    secteur: offer.sector || 'Non spécifié',
    contrat: offer.contract_type || 'Non spécifié',
    date: offer.date_posted || 'Récent',
    link: offer.link || '#',
    metier: offer.job_title || (offer.title ? offer.title.split(' ')[0] : 'Non spécifié'),
    ia_risk_score: offer.ia_risk_score || 5.0,
    ia_risk_level: offer.ia_risk_level || 'Moyen',
    description: offer.description || 'Description non disponible',
    suggestions: offer.suggestions ? offer.suggestions.split(', ').filter(s => s) : []
  };
}

function formatJobRiskInfo(job) {
  const riskKey = getRiskKey(job.ia_risk_level);
  const suggestions = job.all_suggestions ? 
    job.all_suggestions.split(',').map(s => s.trim()).filter(s => s).slice(0, 5) : 
    getDefaultSuggestions(job.ia_risk_level);
  
  return {
    job_title: job.job_title,
    risk_level: job.ia_risk_level,
    risk_level_en: riskKey,
    count: job.count,
    avg_risk_score: parseFloat(job.avg_score || 5).toFixed(1),
    min_risk_score: parseFloat(job.min_score || 5).toFixed(1),
    max_risk_score: parseFloat(job.max_score || 5).toFixed(1),
    suggestions
  };
}

function getRiskKey(frenchLevel) {
  const map = { 'Élevé': 'high', 'Moyen': 'medium', 'Faible': 'low' };
  return map[frenchLevel] || 'medium';
}

function getDefaultSuggestions(riskLevel) {
  const suggestions = {
    'Élevé': [
      "Formation en compétences numériques (Excel, outils de gestion)",
      "Reconversion vers la logistique ou la coordination",
      "Développement de compétences en gestion de projet",
      "Apprentissage des outils de relation client (CRM)"
    ],
    'Moyen': [
      "Renforcement des compétences relationnelles",
      "Apprentissage des outils digitaux de votre secteur",
      "Spécialisation dans un créneau à forte valeur ajoutée"
    ],
    'Faible': [
      "Continuer à se former dans votre domaine",
      "Développer une expertise complémentaire",
      "Renforcer vos compétences en leadership"
    ]
  };
  return suggestions[riskLevel] || suggestions['Moyen'];
}

class JobOfferController {
  // Santé de l'API
  async health(req, res) {
    try {
      const count = await JobOffer.countAll();
      res.json({
        status: 'healthy',
        database: 'MySQL connected',
        offers_count: count,
        service: 'Safe AI Job Analyzer API (Express MVC)',
        timestamp: new Date().toISOString()
      });
    } catch (error) {
      res.status(500).json({
        status: 'error',
        message: error.message
      });
    }
  }

  // Toutes les offres
  async getAllOffers(req, res) {
    try {
      const { page = 1, limit = 20, risk, location, sector } = req.query;
      const result = await JobOffer.findAll({ page, limit, risk, location, sector });
      
      res.json({
        page: result.page,
        limit: result.limit,
        total: result.total,
        total_pages: Math.ceil(result.total / result.limit),
        offers: result.offers.map(offer => formatOffer(offer))
      });
    } catch (error) {
      res.status(500).json({ error: error.message });
    }
  }

  // Offres par métier
  async getOffersByJob(req, res) {
    try {
      const { job } = req.params;
      const offers = await JobOffer.findByJob(job);
      
      res.json({
        job,
        count: offers.length,
        offers: offers.map(offer => formatOffer(offer))
      });
    } catch (error) {
      res.status(500).json({ error: error.message });
    }
  }

  // Analyse des risques
  async getRiskAnalysis(req, res) {
    try {
      const analysis = await JobOffer.getRiskAnalysis();
      res.json(analysis);
    } catch (error) {
      res.status(500).json({ error: error.message });
    }
  }

  // Statistiques
  async getStatistics(req, res) {
    try {
      const stats = await JobOffer.getStatistics();
      
      res.json({
        total_offers: stats.total,
        risk_distribution: stats.riskDistribution,
        average_risk_score: stats.averageRiskScore,
        top_sectors: stats.topSectors.map(s => ({ secteur: s.sector, count: s.count })),
        top_locations: stats.topLocations.map(l => ({ location: l.location, count: l.count })),
        top_companies: stats.topCompanies.map(c => ({ company: c.company, count: c.count })),
        timestamp: new Date().toISOString()
      });
    } catch (error) {
      res.status(500).json({ error: error.message });
    }
  }

  // Recherche
  async search(req, res) {
    try {
      const { q = '', min_risk = 0, max_risk = 10, sort = 'date' } = req.query;
      const offers = await JobOffer.search({
        query: q,
        minRisk: min_risk,
        maxRisk: max_risk,
        sort
      });
      
      res.json({
        query: q,
        min_risk: parseFloat(min_risk),
        max_risk: parseFloat(max_risk),
        sort,
        count: offers.length,
        offers: offers.map(offer => formatOffer(offer))
      });
    } catch (error) {
      res.status(500).json({ error: error.message });
    }
  }

  // Recommandations
  async getRecommendations(req, res) {
    try {
      const { job } = req.params;
      const result = await JobOffer.getRecommendations(job);
      res.json(result);
    } catch (error) {
      res.status(500).json({ error: error.message });
    }
  }

  // Métiers par risque
  async getJobsByRisk(req, res) {
    try {
      const { level = 'all' } = req.query;
      const result = await JobOffer.getJobsByRisk(level);
      
      if (level === 'all') {
        const jobsByRisk = { high: [], medium: [], low: [] };
        const stats = { 
          high: { total_jobs: 0, total_offers: 0, avg_risk_score: 0 },
          medium: { total_jobs: 0, total_offers: 0, avg_risk_score: 0 },
          low: { total_jobs: 0, total_offers: 0, avg_risk_score: 0 }
        };
        
        result.jobs.forEach(job => {
          const riskKey = getRiskKey(job.ia_risk_level);
          const jobInfo = formatJobRiskInfo(job);
          jobsByRisk[riskKey].push(jobInfo);
        });
        
        Object.keys(jobsByRisk).forEach(key => {
          const jobs = jobsByRisk[key];
          if (jobs.length > 0) {
            stats[key] = {
              total_jobs: jobs.length,
              total_offers: jobs.reduce((sum, j) => sum + j.count, 0),
              avg_risk_score: (jobs.reduce((sum, j) => sum + j.avg_risk_score, 0) / jobs.length).toFixed(1)
            };
          }
        });
        
        res.json({
          requested_level: level,
          statistics: stats,
          jobs_by_risk: jobsByRisk,
          timestamp: new Date().toISOString()
        });
      } else {
        const processedJobs = result.jobs.map(job => formatJobRiskInfo(job));
        const stats = processedJobs.length > 0 ? {
          total_jobs: processedJobs.length,
          total_offers: processedJobs.reduce((sum, j) => sum + j.count, 0),
          avg_risk_score: (processedJobs.reduce((sum, j) => sum + j.avg_risk_score, 0) / processedJobs.length).toFixed(1)
        } : { total_jobs: 0, total_offers: 0, avg_risk_score: 0 };
        
        res.json({
          requested_level: level,
          statistics: stats,
          jobs: processedJobs,
          timestamp: new Date().toISOString()
        });
      }
    } catch (error) {
      res.status(500).json({ error: error.message });
    }
  }

  // Métiers par risque détaillé
  async getJobsByRiskDetailed(req, res) {
    try {
      const { level = 'all', min_offers = 1, sector = '' } = req.query;
      const result = await JobOffer.getJobsByRiskDetailed({
        level,
        minOffers: parseInt(min_offers),
        sector
      });
      
      const riskCategories = {
        'Élevé': { title: 'Risque Élevé', color: '#ef4444', jobs: [] },
        'Moyen': { title: 'Risque Moyen', color: '#f59e0b', jobs: [] },
        'Faible': { title: 'Risque Faible', color: '#10b981', jobs: [] }
      };
      
      result.jobs.forEach(job => {
        const suggestions = job.all_suggestions
          ? [...new Set(job.all_suggestions.split(',').map(s => s.trim()).filter(s => s))].slice(0, 5)
          : ["Consultez un conseiller en orientation professionnelle", "Explorez les formations disponibles"];
        
        const companies = job.companies
          ? [...new Set(job.companies.split(',').map(c => c.trim()).filter(c => c))].slice(0, 5)
          : [];
        
        const jobInfo = {
          job_title: job.job_title,
          sector: job.sector || 'Non spécifié',
          offer_count: job.offer_count,
          avg_risk_score: parseFloat(job.avg_score || 5).toFixed(1),
          companies,
          suggestions,
          first_seen: job.first_seen ? new Date(job.first_seen).toISOString() : null,
          last_seen: job.last_seen ? new Date(job.last_seen).toISOString() : null,
          time_range_days: job.first_seen && job.last_seen 
            ? Math.floor((new Date(job.last_seen) - new Date(job.first_seen)) / (1000 * 60 * 60 * 24))
            : 0
        };
        
        if (job.ia_risk_level in riskCategories) {
          riskCategories[job.ia_risk_level].jobs.push(jobInfo);
        }
      });
      
      Object.values(riskCategories).forEach(category => {
        category.jobs.sort((a, b) => b.offer_count - a.offer_count);
      });
      
      const totals = {
        total_jobs: Object.values(riskCategories).reduce((sum, cat) => sum + cat.jobs.length, 0),
        total_offers: Object.values(riskCategories).reduce(
          (sum, cat) => sum + cat.jobs.reduce((s, j) => s + j.offer_count, 0), 0
        ),
        by_risk_level: Object.entries(riskCategories).reduce((acc, [level, cat]) => {
          acc[level] = {
            jobs: cat.jobs.length,
            offers: cat.jobs.reduce((sum, j) => sum + j.offer_count, 0)
          };
          return acc;
        }, {})
      };
      
      res.json({
        filters_applied: { risk_level: level, min_offers, sector },
        totals,
        risk_categories: riskCategories,
        timestamp: new Date().toISOString()
      });
    } catch (error) {
      res.status(500).json({ error: error.message });
    }
  }

  // Données démo
  async getDemo(req, res) {
    try {
      const { demoOffer, recommendations } = await JobOffer.getDemoData();
      
      if (!demoOffer) {
        return res.json({
          demo_title: "DÉMO SAFE AI",
          demo_offer: {
            title: "MECANICIEN CONDUCTEUR",
            company: "MGAS",
            sector: "Automobile",
            location: "Antananarivo",
            contrat: "CDD",
            metier: "Mécanicien",
            ia_risk_score: 9.0,
            ia_risk_level: "Élevé",
            description: "Maintenance et conduite de véhicules",
            suggestions: ["Formation numérique", "Reconversion logistique"],
            link: "#",
            date: "2024-12-06"
          },
          recommendations: [{
            job: {
              title: "COORDINATEUR LOGISTIQUE",
              ia_risk_score: 4.0,
              ia_risk_level: "Faible",
              sector: "Logistique",
              company: "Logistics Pro",
              job_title: "Coordinateur"
            },
            reason: "Risque réduit de 5.0 points",
            difference_risk: 5.0
          }],
          message: "Données de démonstration"
        });
      }
      
      const demoStats = await JobOffer.getStatistics();
      
      res.json({
        demo_title: "EXEMPLE PARFAIT POUR LE HACKATHON",
        demo_offer: formatOffer(demoOffer),
        recommendations: recommendations.map(rec => ({
          job: {
            title: rec.title,
            ia_risk_score: rec.ia_risk_score,
            ia_risk_level: rec.ia_risk_level,
            sector: rec.sector,
            company: rec.company,
            job_title: rec.job_title
          },
          reason: `Risque réduit de ${(demoOffer.ia_risk_score - rec.ia_risk_score).toFixed(1)} points`,
          difference_risk: (demoOffer.ia_risk_score - rec.ia_risk_score).toFixed(1)
        })),
        statistics: {
          total_high_risk: demoStats.riskDistribution['Élevé'] || 0,
          total_medium_risk: demoStats.riskDistribution['Moyen'] || 0,
          total_low_risk: demoStats.riskDistribution['Faible'] || 0,
          total_offers: demoStats.total || 0
        },
        message: "Parfait pour la démo : métier à haut risque avec alternatives",
        demo_flow: [
          "1. Montrer le métier à haut risque",
          "2. Expliquer le score IA (1-10)",
          "3. Proposer des alternatives moins risquées",
          "4. Montrer le parcours de transition"
        ],
        hackathon_tips: [
          "Focus sur 'MECANICIEN CONDUCTEUR' (score 9/10)",
          "Montrer la recherche par synonymes : 'chauffeur' → trouve 'conducteur'",
          "Démontrer l'analyse de risque en temps réel",
          "Montrer les suggestions de reconversion personnalisées"
        ]
      });
    } catch (error) {
      res.status(500).json({ error: error.message });
    }
  }

  // Secteurs disponibles
  async getSectors(req, res) {
    try {
      const sectors = await JobOffer.getSectors();
      res.json({ sectors });
    } catch (error) {
      res.status(500).json({ error: error.message });
    }
  }

  // Localisations disponibles
  async getLocations(req, res) {
    try {
      const locations = await JobOffer.getLocations();
      res.json({ locations });
    } catch (error) {
      res.status(500).json({ error: error.message });
    }
  }

  // Offre par ID
  async getOfferById(req, res) {
    try {
      const { offer_id } = req.params;
      const offer = await JobOffer.findById(parseInt(offer_id));
      
      if (!offer) {
        return res.status(404).json({ error: "Offre non trouvée" });
      }
      
      res.json({ offer: formatOffer(offer) });
    } catch (error) {
      res.status(500).json({ error: error.message });
    }
  }

  // Recherche améliorée par métier
  async searchJobEnhanced(req, res) {
    try {
      const { job_name } = req.params;
      const result = await JobOffer.searchJobEnhanced(job_name);
      
      if (result.offers.length > 0) {
        result.offers = result.offers.map(offer => formatOffer(offer));
      }
      
      res.json(result);
    } catch (error) {
      res.status(500).json({ error: error.message });
    }
  }
}

module.exports = new JobOfferController();