const pool = require('../config/database');

class JobOffer {
  // Récupérer toutes les offres avec pagination et filtres
  static async findAll({ page = 1, limit = 20, risk, location, sector } = {}) {
    const offset = (page - 1) * limit;
    let query = 'SELECT * FROM job_offers WHERE is_active = 1';
    const params = [];
    
    if (risk) {
      query += ' AND ia_risk_level = ?';
      params.push(risk);
    }
    if (location) {
      query += ' AND location LIKE ?';
      params.push(`%${location}%`);
    }
    if (sector) {
      query += ' AND sector LIKE ?';
      params.push(`%${sector}%`);
    }
    
    query += ' ORDER BY scraped_at DESC LIMIT ? OFFSET ?';
    params.push(parseInt(limit), offset);
    
    const [offers] = await pool.query(query, params);
    const [countResult] = await pool.query(
      'SELECT COUNT(*) as total FROM job_offers WHERE is_active = 1'
    );
    
    return {
      offers,
      total: countResult[0].total,
      page: parseInt(page),
      limit: parseInt(limit)
    };
  }

  // Rechercher par métier avec synonymes
  static async findByJob(jobName) {
    const jobNameClean = jobName.toLowerCase().trim();
    
    // Dictionnaire de synonymes
    const synonyms = {
      'chauffeur': ['conducteur', 'driver', 'livreur'],
      'mécanicien': ['mechanic', 'garagiste'],
      'caissier': ['cashier', 'encaissement'],
      'secrétaire': ['secretary', 'assistant'],
      'comptable': ['accountant', 'finance'],
      'infirmier': ['nurse', 'infirmière', 'soignant'],
      'enseignant': ['teacher', 'professeur', 'formateur'],
      'développeur': ['developer', 'programmeur', 'informaticien'],
      'manager': ['chef', 'directeur', 'superviseur'],
      'coordinateur': ['coordinator', 'chef de projet', 'gestionnaire']
    };
    
    const searchTerms = [jobNameClean];
    if (jobNameClean in synonyms) {
      searchTerms.push(...synonyms[jobNameClean]);
    }
    
    // Construire la requête avec OR pour tous les termes
    let query = 'SELECT * FROM job_offers WHERE is_active = 1 AND (';
    const params = [];
    
    searchTerms.forEach((term, index) => {
      if (index > 0) query += ' OR ';
      query += '(title LIKE ? OR job_title LIKE ? OR description LIKE ?)';
      params.push(`%${term}%`, `%${term}%`, `%${term}%`);
    });
    
    query += ')';
    
    const [offers] = await pool.query(query, params);
    return offers;
  }

  // Obtenir les statistiques générales
  static async getStatistics() {
    const [totalResult] = await pool.query(
      'SELECT COUNT(*) as total FROM job_offers WHERE is_active = 1'
    );
    
    // Distribution des risques
    const [riskDist] = await pool.query(`
      SELECT ia_risk_level, COUNT(*) as count 
      FROM job_offers 
      WHERE is_active = 1 
      GROUP BY ia_risk_level
    `);
    
    // Score moyen
    const [avgResult] = await pool.query(
      'SELECT AVG(ia_risk_score) as avg FROM job_offers WHERE is_active = 1'
    );
    
    // Top secteurs
    const [topSectors] = await pool.query(`
      SELECT sector, COUNT(*) as count
      FROM job_offers 
      WHERE is_active = 1 AND sector != ''
      GROUP BY sector 
      ORDER BY count DESC 
      LIMIT 5
    `);
    
    // Top localisations
    const [topLocations] = await pool.query(`
      SELECT location, COUNT(*) as count
      FROM job_offers 
      WHERE is_active = 1 AND location != ''
      GROUP BY location 
      ORDER BY count DESC 
      LIMIT 5
    `);
    
    // Top entreprises
    const [topCompanies] = await pool.query(`
      SELECT company, COUNT(*) as count
      FROM job_offers 
      WHERE is_active = 1 AND company != ''
      GROUP BY company 
      ORDER BY count DESC 
      LIMIT 5
    `);
    
    // Top métiers
    const [topJobs] = await pool.query(`
      SELECT job_title, COUNT(*) as count
      FROM job_offers 
      WHERE is_active = 1 AND job_title != ''
      GROUP BY job_title 
      ORDER BY count DESC 
      LIMIT 5
    `);
    
    // Secteurs à haut risque
    const [highRiskSectors] = await pool.query(`
      SELECT sector, COUNT(*) as count
      FROM job_offers 
      WHERE is_active = 1 AND ia_risk_level = 'Élevé' AND sector != ''
      GROUP BY sector 
      ORDER BY count DESC 
      LIMIT 5
    `);
    
    // Formater la distribution des risques
    const riskDistribution = { 'Élevé': 0, 'Moyen': 0, 'Faible': 0 };
    riskDist.forEach(row => {
      if (row.ia_risk_level in riskDistribution) {
        riskDistribution[row.ia_risk_level] = row.count;
      }
    });
    
    // Calculer pourcentage haut risque
    const highRiskCount = riskDistribution['Élevé'] || 0;
    const total = totalResult[0].total || 0;
    const highRiskPercentage = total > 0 ? (highRiskCount / total * 100) : 0;
    
    return {
      total,
      riskDistribution,
      averageRiskScore: parseFloat(avgResult[0].avg || 0).toFixed(2),
      topSectors,
      topLocations,
      topCompanies,
      topJobs,
      highRiskSectors,
      highRiskPercentage: highRiskPercentage.toFixed(1)
    };
  }

  // Recherche avancée
  static async search({ query = '', minRisk = 0, maxRisk = 10, sort = 'date' }) {
    let sql = `
      SELECT * FROM job_offers 
      WHERE is_active = 1 
      AND ia_risk_score BETWEEN ? AND ?
    `;
    const params = [parseFloat(minRisk), parseFloat(maxRisk)];
    
    if (query) {
      sql += ` AND (
        title LIKE ? OR 
        job_title LIKE ? OR 
        sector LIKE ? OR 
        company LIKE ? OR 
        location LIKE ? OR 
        description LIKE ?
      )`;
      const searchTerm = `%${query}%`;
      for (let i = 0; i < 6; i++) params.push(searchTerm);
    }
    
    if (sort === 'risk') {
      sql += ' ORDER BY ia_risk_score DESC';
    } else {
      sql += ' ORDER BY scraped_at DESC';
    }
    
    sql += ' LIMIT 50';
    
    const [offers] = await pool.query(sql, params);
    return offers;
  }

  // Obtenir les recommandations
  static async getRecommendations(currentJob) {
    // Trouver les offres du métier actuel
    const [currentOffers] = await pool.query(
      `SELECT * FROM job_offers 
       WHERE is_active = 1 
       AND (title LIKE ? OR job_title LIKE ?)`,
      [`%${currentJob}%`, `%${currentJob}%`]
    );
    
    if (currentOffers.length === 0) {
      return { currentJob, recommendations: [] };
    }
    
    // Calculer le risque moyen du métier actuel
    const currentScores = currentOffers
      .filter(o => o.ia_risk_score !== null)
      .map(o => o.ia_risk_score);
    
    const currentAvgRisk = currentScores.length > 0 
      ? currentScores.reduce((a, b) => a + b) / currentScores.length 
      : 5.0;
    
    // Trouver des métiers à moindre risque
    const [recommendations] = await pool.query(`
      SELECT 
        job_title,
        sector,
        AVG(ia_risk_score) as avg_score,
        COUNT(*) as offer_count
      FROM job_offers 
      WHERE is_active = 1 
      AND job_title != ''
      AND job_title NOT LIKE ?
      GROUP BY job_title, sector
      HAVING AVG(ia_risk_score) < ?
      ORDER BY avg_score
      LIMIT 10
    `, [`%${currentJob}%`, currentAvgRisk]);
    
    // Formater les recommandations
    const formattedRecs = await Promise.all(recommendations.map(async rec => {
      const [example] = await pool.query(
        'SELECT * FROM job_offers WHERE job_title = ? AND is_active = 1 LIMIT 1',
        [rec.job_title]
      );
      
      const avgScore = parseFloat(rec.avg_score || 5.0);
      
      return {
        metier: rec.job_title,
        avg_risk_score: avgScore.toFixed(1),
        current_job_risk: currentAvgRisk.toFixed(1),
        risk_difference: (currentAvgRisk - avgScore).toFixed(1),
        example_offer: example[0]?.title || '',
        secteur: rec.sector || 'Non spécifié',
        offer_count: rec.offer_count,
        suggestions: example[0]?.suggestions 
          ? example[0].suggestions.split(', ').filter(s => s)
          : []
      };
    }));
    
    // Trier par différence de risque
    formattedRecs.sort((a, b) => b.risk_difference - a.risk_difference);
    
    return {
      current_job: currentJob,
      current_avg_risk: currentAvgRisk.toFixed(1),
      total_current_offers: currentOffers.length,
      recommendations: formattedRecs
    };
  }

  // Métiers par niveau de risque
  static async getJobsByRisk(level = 'all') {
    const levelMap = {
      'high': 'Élevé',
      'medium': 'Moyen', 
      'low': 'Faible'
    };
    
    let query = `
      SELECT 
        job_title,
        ia_risk_level,
        COUNT(*) as count,
        AVG(ia_risk_score) as avg_score,
        MIN(ia_risk_score) as min_score,
        MAX(ia_risk_score) as max_score,
        GROUP_CONCAT(DISTINCT suggestions) as all_suggestions
      FROM job_offers 
      WHERE is_active = 1 
      AND job_title != ''
      AND ia_risk_level != ''
    `;
    
    const params = [];
    if (level !== 'all' && levelMap[level]) {
      query += ' AND ia_risk_level = ?';
      params.push(levelMap[level]);
    }
    
    query += ' GROUP BY job_title, ia_risk_level ORDER BY count DESC';
    
    const [jobs] = await pool.query(query, params);
    return { level, jobs };
  }

  // Métiers par niveau de risque détaillé
  static async getJobsByRiskDetailed({ level = 'all', minOffers = 1, sector = '' } = {}) {
    const levelMap = { 'high': 'Élevé', 'medium': 'Moyen', 'low': 'Faible' };
    
    let query = `
      SELECT 
        job_title,
        ia_risk_level,
        sector,
        COUNT(*) as offer_count,
        AVG(ia_risk_score) as avg_score,
        GROUP_CONCAT(DISTINCT company) as companies,
        GROUP_CONCAT(DISTINCT suggestions) as all_suggestions,
        MIN(scraped_at) as first_seen,
        MAX(scraped_at) as last_seen
      FROM job_offers 
      WHERE is_active = 1 
      AND job_title != ''
      AND ia_risk_level != ''
    `;
    
    const params = [];
    
    if (level !== 'all' && levelMap[level]) {
      query += ' AND ia_risk_level = ?';
      params.push(levelMap[level]);
    }
    
    if (sector) {
      query += ' AND sector LIKE ?';
      params.push(`%${sector}%`);
    }
    
    query += ' GROUP BY job_title, ia_risk_level, sector HAVING COUNT(*) >= ? ORDER BY offer_count DESC';
    params.push(minOffers);
    
    const [jobs] = await pool.query(query, params);
    return { level, jobs };
  }

  // Données de démonstration
  static async getDemoData() {
    // Offre la plus à risque
    const [demoOffer] = await pool.query(`
      SELECT * FROM job_offers 
      WHERE is_active = 1 AND ia_risk_level = 'Élevé'
      ORDER BY ia_risk_score DESC 
      LIMIT 1
    `);
    
    if (!demoOffer[0]) {
      const [fallback] = await pool.query(
        'SELECT * FROM job_offers WHERE is_active = 1 LIMIT 1'
      );
      return { demoOffer: fallback[0] || null, recommendations: [] };
    }
    
    // Recommandations pour cette offre
    const [recommendations] = await pool.query(`
      SELECT * FROM job_offers 
      WHERE is_active = 1 
      AND ia_risk_score < ? 
      AND job_title != ?
      AND job_title != ''
      ORDER BY ia_risk_score 
      LIMIT 3
    `, [demoOffer[0].ia_risk_score, demoOffer[0].job_title]);
    
    return { demoOffer: demoOffer[0], recommendations };
  }

  // Compter toutes les offres
  static async countAll() {
    const [result] = await pool.query(
      'SELECT COUNT(*) as count FROM job_offers WHERE is_active = 1'
    );
    return result[0].count;
  }

  // Récupérer une offre par ID
  static async findById(id) {
    const [offers] = await pool.query(
      'SELECT * FROM job_offers WHERE id = ? AND is_active = 1',
      [id]
    );
    return offers[0] || null;
  }

  // Récupérer tous les secteurs
  static async getSectors() {
    const [sectors] = await pool.query(`
      SELECT DISTINCT sector 
      FROM job_offers 
      WHERE is_active = 1 AND sector != ''
      ORDER BY sector
    `);
    return sectors.map(s => s.sector);
  }

  // Récupérer toutes les localisations
  static async getLocations() {
    const [locations] = await pool.query(`
      SELECT DISTINCT location 
      FROM job_offers 
      WHERE is_active = 1 AND location != ''
      ORDER BY location
    `);
    return locations.map(l => l.location);
  }

  // Analyse des risques
  static async getRiskAnalysis() {
    const stats = await this.getStatistics();
    
    return {
      total_offers: stats.total,
      risk_distribution: stats.riskDistribution,
      average_risk_score: stats.averageRiskScore,
      high_risk_percentage: stats.highRiskPercentage,
      top_sectors: stats.topSectors.map(s => ({ secteur: s.sector, count: s.count })),
      top_metiers: stats.topJobs.map(j => ({ metier: j.job_title, count: j.count })),
      top_high_risk_sectors: stats.highRiskSectors.map(s => ({ secteur: s.sector, count: s.count }))
    };
  }

  // Recherche améliorée par métier
  static async searchJobEnhanced(jobName) {
    const jobLower = jobName.toLowerCase();
    
    const synonymsDict = {
      'chauffeur': ['conducteur', 'driver', 'livreur', 'coursier', 'transporteur'],
      'mécanicien': ['mechanic', 'garagiste', 'réparateur', 'technicien auto'],
      'caissier': ['cashier', 'encaissement', 'hôte de caisse'],
      'secrétaire': ['secretary', 'assistant', 'assistante', 'secrétariat'],
      'comptable': ['accountant', 'finance', 'gestionnaire comptable'],
      'infirmier': ['nurse', 'infirmière', 'soignant', 'paramédical'],
      'enseignant': ['teacher', 'professeur', 'formateur', 'éducateur'],
      'développeur': ['developer', 'programmeur', 'informaticien', 'software'],
      'manager': ['chef', 'directeur', 'superviseur', 'responsable'],
      'coordinateur': ['coordinator', 'chef de projet', 'gestionnaire']
    };
    
    const allSearchTerms = [jobLower];
    if (jobLower in synonymsDict) {
      allSearchTerms.push(...synonymsDict[jobLower]);
    }
    
    // Construire la requête
    let query = 'SELECT * FROM job_offers WHERE is_active = 1 AND (';
    const params = [];
    
    allSearchTerms.forEach((term, index) => {
      if (index > 0) query += ' OR ';
      query += '(title LIKE ? OR job_title LIKE ? OR description LIKE ? OR sector LIKE ?)';
      params.push(`%${term}%`, `%${term}%`, `%${term}%`, `%${term}%`);
    });
    
    query += ')';
    
    const [offers] = await pool.query(query, params);
    
    if (offers.length === 0) {
      return {
        job: jobName,
        search_terms_used: allSearchTerms,
        count: 0,
        message: `Aucune offre trouvée pour '${jobName}'. Essayez avec un synonyme.`,
        suggested_synonyms: synonymsDict[jobLower] || [],
        offers: []
      };
    }
    
    // Analyse des résultats
    const riskStats = { 'Élevé': 0, 'Moyen': 0, 'Faible': 0 };
    offers.forEach(offer => {
      const level = offer.ia_risk_level;
      if (level in riskStats) riskStats[level]++;
    });
    
    const avgRisk = offers.reduce((sum, o) => sum + (o.ia_risk_score || 5), 0) / offers.length;
    const highRiskPercentage = riskStats['Élevé'] / offers.length * 100;
    
    return {
      job: jobName,
      search_terms_used: allSearchTerms,
      count: offers.length,
      average_risk: avgRisk.toFixed(2),
      risk_distribution: riskStats,
      high_risk_percentage: highRiskPercentage.toFixed(1),
      offers
    };
  }
}

module.exports = JobOffer;