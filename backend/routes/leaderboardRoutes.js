const express = require("express");

const { protect } = require("../Middleware/authMiddleware");
const learn = require("../services/learnProgressService");
const { getLeaderboard } = require("../services/leaderboardService");

// /api/leaderboard?board=xp|ctf&scope=global|college|company&tz=<offset>
// The /leaderboard page (services/leaderboardService.js). Signed-in only.

const router = express.Router();

router.get("/", protect, async (req, res) => {
    res.json(await getLeaderboard(req.user, {
        board: String(req.query.board || "xp"),
        scope: String(req.query.scope || "global"),
        tzOffset: learn.parseTzOffset(req.query.tz)
    }));
});

module.exports = router;
