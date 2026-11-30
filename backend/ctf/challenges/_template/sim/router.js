// Only for "type": "simulated". Delete the sim/ folder for a static challenge.
//
// Export a function that receives the challenge and returns an Express
// router. It is mounted at .../challenges/<slug>/sim, both in the Cyber Range
// and inside events, behind protect. Use req.ctf, which always works in the
// right scope (Range or event):
//   req.user                    the signed-in learner
//   req.ctf.flag()              this learner's flag (needs "flag": { "kind": "dynamic" })
//   await req.ctf.getState()    saved state, e.g. { ssh: true }
//   await req.ctf.mergeState({ ssh: true })
// Simulate the target in plain data: never run commands, read real files or
// make network requests from here.

const express = require("express");

module.exports = () => {
    const router = express.Router();

    router.get("/info", (req, res) => {
        res.json({ target: "example.test" });
    });

    // Somewhere the learner reaches only by solving the challenge:
    router.get("/secret", (req, res) => {
        res.json({ flag: req.ctf.flag() });
    });

    return router;
};
