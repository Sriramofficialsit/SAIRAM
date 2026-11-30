// Test accounts for local development, so a local database can be rebuilt
// at any time without losing anything (npm run db:seed, also run by
// db:setup and db:reset on a new database).
//
// Every account is email-verified and uses SEED_PASSWORD from .env. Emails
// are plus-addresses of SEED_EMAIL (default: SMTP_USER), e.g.
// cyberthulirdev+learner@gmail.com, so login codes arrive in the team inbox.
// Safe to run more than once: existing accounts are left as they are.

const bcrypt = require("bcrypt");
const { validatePassword } = require("../utils/validation");

const plusAddress = (base, tag) => {
    const [local, domain] = base.split("@");
    return `${local.split("+")[0]}+${tag}@${domain}`.toLowerCase();
};

const ORGANIZATION = "CyberThulir Test College";

const accountsFor = (emailBase) => [
    { table: "admins", label: "Admin (superior)", username: "devadmin", email: plusAddress(emailBase, "admin"),
      columns: { name: "Dev Admin", admin_role: "superior_admin" } },
    { table: "users", label: "Learner", username: "devlearner", email: plusAddress(emailBase, "learner"),
      columns: { currently_doing: "Student" },
      profile: { accountType: "learner", nickname: "CipherCat", certificateName: "Dev Learner" } },
    { table: "organisation", label: "Student (college)", username: "devstudent", email: plusAddress(emailBase, "student"),
      columns: { user_type: "student", college_name: ORGANIZATION, department: "CSE", year: "3" }, organization: true,
      profile: { accountType: "organisation", nickname: "PacketPilot", certificateName: "Dev Student" } },
    { table: "organisation", label: "Faculty (college)", username: "devfaculty", email: plusAddress(emailBase, "faculty"),
      columns: { user_type: "faculty", college_name: ORGANIZATION, department: "CSE", designation: "Professor" }, organization: true,
      profile: { accountType: "organisation", nickname: "ProfFirewall", certificateName: "Dev Faculty" } },
    { table: "professionals", label: "Professional", username: "devpro", email: plusAddress(emailBase, "pro"),
      columns: { name: "Dev Professional", full_name: "Dev Professional", user_type: "professional", designation: "Technical", company_name: "Test Corp" },
      profile: { accountType: "professionals", nickname: "ShellShock", certificateName: "Dev Professional" } },
    { table: "professionals", label: "Recruiter", username: "devrecruiter", email: plusAddress(emailBase, "recruiter"),
      columns: { name: "Dev Recruiter", full_name: "Dev Recruiter", user_type: "recruiter", designation: "HR", company_name: "Test Corp" },
      profile: { accountType: "professionals", nickname: "TalentScout", certificateName: "Dev Recruiter" } }
];

// db: connected pg Client. Returns [{ label, username, email, created }]
const seed = async (db) => {
    const password = process.env.SEED_PASSWORD || "";
    const emailBase = (process.env.SEED_EMAIL || process.env.SMTP_USER || "").trim();

    const problem = !password
        ? "SEED_PASSWORD is not set in backend/.env"
        : validatePassword(password) || (!emailBase.includes("@") ? "Set SEED_EMAIL (or SMTP_USER) in backend/.env" : null);
    if (problem) throw new Error(`[SEED] ${problem}`);

    const passwordHash = await bcrypt.hash(password, 10);

    await db.query("BEGIN");
    try {
        // The organization the college accounts belong to
        await db.query(
            "INSERT INTO public.organizations (name, type, status) VALUES ($1, 'college', 'active') ON CONFLICT (name) DO NOTHING",
            [ORGANIZATION]
        );
        await db.query(
            "INSERT INTO public.colleges (college_name) VALUES ($1) ON CONFLICT (college_name) DO NOTHING",
            [ORGANIZATION]
        );
        const { rows: [org] } = await db.query("SELECT id FROM public.organizations WHERE name = $1", [ORGANIZATION]);

        const results = [];
        for (const account of accountsFor(emailBase)) {
            const columns = {
                username: account.username,
                email: account.email,
                password_hash: passwordHash,
                is_email_verified: true,
                ...account.columns,
                ...(account.organization ? { organization_id: org.id } : {})
            };
            const names = Object.keys(columns);
            const { rowCount } = await db.query(
                `INSERT INTO public.${account.table} (${names.join(", ")})
                 SELECT ${names.map((_, i) => `$${i + 1}`).join(", ")}
                 WHERE NOT EXISTS (
                     SELECT 1 FROM public.${account.table}
                     WHERE LOWER(email) = $${names.length + 1} OR LOWER(username) = $${names.length + 2}
                 )`,
                [...Object.values(columns), account.email, account.username]
            );
            // Public nickname (differs from the login username on purpose, so
            // it's obvious which one a screen shows) and certificate name.
            // An account that already has a profile keeps it.
            if (account.profile) {
                await db.query(
                    `INSERT INTO public.account_profiles (account_id, account_type, nickname, certificate_name)
                     SELECT id, $1, $2, $3 FROM public.${account.table} WHERE LOWER(username) = $4
                     ON CONFLICT DO NOTHING`,
                    [account.profile.accountType, account.profile.nickname, account.profile.certificateName, account.username]
                );
            }

            results.push({ label: account.label, username: account.username, nickname: account.profile ? account.profile.nickname : null, email: account.email, created: rowCount > 0 });
        }

        await db.query("COMMIT");
        return results;
    } catch (error) {
        await db.query("ROLLBACK").catch(() => {});
        throw error;
    }
};

const printAccounts = (results) => {
    console.log(`Test accounts (password: SEED_PASSWORD in backend/.env):`);
    for (const r of results) {
        console.log(`  ${r.created ? "+" : "="} ${r.label.padEnd(18)} ${r.username.padEnd(13)} ${(r.nickname || "").padEnd(13)} ${r.email}${r.created ? "" : "  (already there)"}`);
    }
};

module.exports = { seed, printAccounts };
