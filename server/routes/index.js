'use strict';

const { Router } = require('express');
const site = require('../services/site.service');
const news = require('../services/news.service');
const home = require('../services/home.service');
const database = require('../services/database');
const programs = require('../services/program.service');
const admission = require('../services/admission.service');
const institution = require('../services/institution.service');
const { ProblemError } = require('../errors');

/**
 * Thin HTTP layer: map a path to one service call. No business logic here.
 * Services throw ProblemError; Express forwards synchronous throws to the error middleware.
 * Read-only except POST /visits, which counts one Landing Page view in persistent storage.
 * Every route below must be documented in openapi.yaml (enforced by tests/contract.test.js).
 */
const router = Router();
const asyncRoute = handler => (req,res,next) => Promise.resolve().then(() => handler(req,res)).catch(next);

router.get('/health', asyncRoute(async (req, res) => {
  try {
    await database.check();
  } catch (error) {
    console.error('Database readiness check failed:', error.code || error.name);
    throw new ProblemError(503, 'The API cannot reach its database.');
  }
  res.json(site.getHealth());
}));
router.get('/site', (req, res) => res.json(site.getSite()));
router.get('/navigation', (req, res) => res.json(site.getNavigation()));

router.get('/hero', asyncRoute(async (req,res) => res.json(news.listHero(await database.readState()))));
router.get('/news', asyncRoute(async (req,res) => res.json(news.listNews(await database.readState()))));
router.get('/news/:id', asyncRoute(async (req,res) => res.json(news.getNews(req.params.id, await database.readState()))));

router.get('/enrollment', asyncRoute(async (req,res) => res.json(home.getEnrollment(await database.readState()))));
router.get('/pulse', asyncRoute(async (req,res) => res.json(home.getPulse(await database.readState()))));
router.get('/statistics', async (req, res, next) => {
  try {
    const statistics = await home.getStatistics();
    res.json(statistics);
  } catch (error) {
    next(error);
  }
});
router.post('/visits', asyncRoute(async (req,res) => res.status(201).json(await database.recordVisit())));

router.get('/programs', (req, res) => res.json(programs.listPrograms(req.query.level)));
router.get('/programs/:id', (req, res) => res.json(programs.getProgram(req.params.id)));

router.get('/admission/requirements', (req, res) => res.json(admission.getRequirements()));
router.get('/admission/process', (req, res) => res.json(admission.getProcess()));
router.get('/admission/tuition', (req, res) => res.json(admission.getTuition()));
router.get('/admission/payment-instructions', (req, res) =>
  res.json(admission.getPaymentInstructions()),
);

router.get('/about', (req, res) => res.json(institution.getAbout()));
router.get('/facilities', (req, res) => res.json(institution.listFacilities()));

module.exports = router;
