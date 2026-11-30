// First Steps: a terminal challenge (ctf/terminal). The machine is described
// in machine.js; the terminal engine serves it at .../sim/terminal.
const { terminalRouter } = require("../../../terminal");

module.exports = (challenge) => terminalRouter(challenge, require("./machine"));
