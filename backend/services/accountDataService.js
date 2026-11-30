const learn = require("./learnProgressService");
const certificates = require("./certificateService");
const community = require("./communityService");
const chat = require("./chatService");
const profile = require("./profileService");
const chatModeration = require("./chatModerationService");
const ctfIntegrity = require("./ctfIntegrityService");

// The account type each Postgres account table uses in MongoDB keys
// ("<accountType>:<accountId>", see accountService's format* helpers).
// Admins have no learn, certificate or chat data; their announcements stay.
const ACCOUNT_TYPE_BY_TABLE = {
    users: "learner",
    organisation: "organisation",
    professionals: "professionals"
};

// Deletes an account's MongoDB data: learn progress, community activity,
// chat and achievement unlocks; certificates are revoked and the holder's name removed. Every step
// is safe to run again, so a failed account deletion can simply be retried.
const deleteAccountMongoData = async (table, accountId, { adminId } = {}) => {
    const accountType = ACCOUNT_TYPE_BY_TABLE[table];
    if (!accountType) return;

    const key = `${accountType}:${accountId}`;
    await learn.deleteAccountData(key);
    await certificates.revokeForDeletedAccount(key, adminId);
    await community.deleteAccountData(key);
    await chat.deleteAccountData(key);
    await profile.deleteAccountData(key);
    await chatModeration.deleteAccountData(key);
    await ctfIntegrity.deleteAccountData(key);
};

module.exports = { ACCOUNT_TYPE_BY_TABLE, deleteAccountMongoData };
