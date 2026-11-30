const express = require("express");

const { protect } = require("../Middleware/authMiddleware");
const learn = require("../services/learnProgressService");
const { getDashboard } = require("../services/dashboardService");
const { syncAchievements } = require("../services/profileService");

// /api/dashboard: the learner dashboard's data for the signed-in account
// (services/dashboardService.js). ?tz=<getTimezoneOffset()> sets the day
// boundaries, like the learn path's streak.

const router = express.Router();

router.get("/", protect, async (req, res) => {
    res.json(await getDashboard(req.user, learn.parseTzOffset(req.query.tz)));

    // After answering: record achievements unlocked since the last visit, so
    // their dates are accurate even if nobody opens the profile for a while
    syncAchievements(req.user).catch((error) => console.error("Achievement sync failed:", error.message));
});

module.exports = router;
