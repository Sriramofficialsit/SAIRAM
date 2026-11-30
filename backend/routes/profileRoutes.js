const express = require("express");

const { protect } = require("../Middleware/authMiddleware");
const { profileWriteLimiter, profileLookupLimiter, avatarReadLimiter } = require("../Middleware/rateLimiters");
const profile = require("../services/profileService");

// /api/profile: public profiles (services/profileService.js). Signed-in only.
//
//   GET  /me                          own nickname, certificate name, privacy
//   PUT  /me                          change them (fields left out are kept)
//   GET  /nickname-available?nickname= is this nickname free (and valid)?
//   GET  /u/:nickname                 a member's public profile
//   PUT  /avatar                      { image: data URL } set your picture
//   DELETE /avatar                    remove it
//   GET  /avatar/:accountType/:id     a picture (public: shown next to nicknames)

const router = express.Router();

const handle = (fn) => async (req, res) => {
    try {
        res.json(await fn(req));
    } catch (error) {
        if (error instanceof profile.ProfileError) {
            return res.status(error.status).json({ message: error.message });
        }
        throw error;
    }
};

router.get("/me", protect, handle((req) => profile.getSettings(req.user)));

router.put("/me", protect, profileWriteLimiter, handle((req) => profile.updateSettings(req.user, req.body || {})));

router.get("/nickname-available", protect, profileLookupLimiter,
    handle((req) => profile.checkNickname(req.user, req.query.nickname)));

router.get("/u/:nickname", protect, profileLookupLimiter,
    handle((req) => profile.getPublicProfile(req.user, req.params.nickname)));

router.put("/avatar", protect, profileWriteLimiter, handle((req) => profile.setAvatar(req.user, (req.body || {}).image)));

router.delete("/avatar", protect, profileWriteLimiter, handle((req) => profile.removeAvatar(req.user)));

// Public, so <img> tags work everywhere a nickname is shown. The URL carries
// the picture's version (?v=), so it can be cached for good.
router.get("/avatar/:accountType/:id", avatarReadLimiter, async (req, res) => {
    const avatar = await profile.findAvatar(req.params.accountType, req.params.id);
    if (!avatar) return res.status(404).json({ message: "No picture" });

    res.set({
        "Content-Type": avatar.contentType,
        "Content-Length": String(avatar.data.length),
        "Cache-Control": req.query.v ? "public, max-age=31536000, immutable" : "public, max-age=300",
        "Last-Modified": new Date(avatar.updatedAt).toUTCString(),
        // Only ever an image: no sniffing, no scripts, even if opened directly
        "X-Content-Type-Options": "nosniff",
        "Content-Security-Policy": "default-src 'none'; sandbox",
        // The frontend runs on another origin (helmet's default would block the <img>)
        "Cross-Origin-Resource-Policy": "cross-origin"
    });
    res.end(avatar.data);
});

module.exports = router;
