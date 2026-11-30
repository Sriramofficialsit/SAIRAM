const express = require("express");

const { protect } = require("../Middleware/authMiddleware");
const { ctfSubmitLimiter, ctfSimLimiter, certificateClaimLimiter } = require("../Middleware/rateLimiters");
const ctf = require("../controllers/ctfController");

// /api/ctf: the Cyber Range (challenge library) and CTF Arena events.
// See backend/ctf/notes.md for the full map.

const router = express.Router();

// Signed-in accounts only; progress is saved per account
router.use(protect);

// One challenge's routes. Mounted twice below: in the Cyber Range and inside
// an event; req.scope (set before it) says which progress they use.
const challenge = express.Router({ mergeParams: true });
challenge.use(ctf.loadChallenge);
challenge.get("/", ctf.getChallenge);
challenge.get("/progress", ctf.getChallengeProgress);
challenge.get("/files/:name", ctf.downloadFile);
challenge.post("/hints/:index", ctf.requireLive, ctf.revealHint);
challenge.post("/submit", ctf.requireLive, ctfSubmitLimiter, ctf.submitFlag);
challenge.post("/reset", ctf.requireLive, ctf.resetChallenge);
// Play a solved challenge again (new machine, new flag, no points); Range only
challenge.post("/replay", ctf.replayChallenge);
// The challenge's own simulated target (ctf/challenges/<slug>/sim/router.js)
challenge.use("/sim", ctf.requireLive, ctfSimLimiter, ctf.simContext, ctf.runSim);

// ---------- Cyber Range ----------
router.get("/challenges", ctf.rangeScope, ctf.listChallenges);
router.get("/scoreboard", ctf.rangeScope, ctf.scoreboard);
router.use("/challenges/:slug", ctf.rangeScope, challenge);

// ---------- CTF Arena events ----------
router.get("/events", ctf.listEvents);
router.get("/events/:eventId", ctf.loadEvent, ctf.getEvent);
router.post("/events/:eventId/register", ctf.loadEvent, ctf.registerEvent);
router.get("/events/:eventId/scoreboard", ctf.loadEvent, ctf.scoreboard);
router.post("/events/:eventId/certificate", ctf.loadEvent, certificateClaimLimiter, ctf.claimEventCertificate);
router.use("/events/:eventId/challenges/:slug", ctf.loadEvent, ctf.requireEventPlayer, challenge);

module.exports = router;
