const express = require('express');
const router = express.Router();
const jobOfferController = require('../controllers/jobOfferController');

// Routes principales
router.get('/health', jobOfferController.health);
router.get('/offers', jobOfferController.getAllOffers);
router.get('/offers/:job', jobOfferController.getOffersByJob);
router.get('/offers/id/:offer_id', jobOfferController.getOfferById);
router.get('/risk-analysis', jobOfferController.getRiskAnalysis);
router.get('/statistics', jobOfferController.getStatistics);
router.get('/search', jobOfferController.search);
router.get('/recommendations/:job', jobOfferController.getRecommendations);
router.get('/jobs-by-risk', jobOfferController.getJobsByRisk);
router.get('/jobs-by-risk-detailed', jobOfferController.getJobsByRiskDetailed);
router.get('/demo', jobOfferController.getDemo);
router.get('/sectors', jobOfferController.getSectors);
router.get('/locations', jobOfferController.getLocations);
router.get('/search-job/:job_name', jobOfferController.searchJobEnhanced);

module.exports = router;