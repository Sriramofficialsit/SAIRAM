// Create an admin account, or reset an existing admin's password.
// Credentials are never hard-coded.
//
// Interactive (asks for anything not set; the password is typed hidden, twice):
//   npm run create-admin
//   npm run admin:password            reset the password of an existing admin
//
// Non-interactive (CI / scripts), same as before:
//   ADMIN_NAME="Jane Doe" ADMIN_EMAIL=jane@yourdomain.com \
//   ADMIN_PASSWORD='a-long-unique-password1' ADMIN_ROLE=superior_admin \
//   npm run create-admin
//   ADMIN_EMAIL=jane@yourdomain.com ADMIN_PASSWORD='new-password2' npm run admin:password
//
// Optional: ADMIN_USERNAME, ADMIN_ROLE (admin | superior_admin, default admin)
//
// Resetting a password also bumps token_version, which signs that admin out
// everywhere.

const readline = require("readline");
const bcrypt = require("bcrypt");
const pool = require("../config/db");
const { validatePassword, validateEmail, normalizeEmail } = require("../utils/validation");

const RESET = process.argv.includes("--reset");
const ROLES = ["admin", "superior_admin"];
const interactive = process.stdin.isTTY;

const ask = (question) =>
    new Promise((resolve) => {
        const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
        rl.question(question, (answer) => {
            rl.close();
            resolve(answer.trim());
        });
    });

// Read a line without echoing it to the terminal
const askHidden = (question) =>
    new Promise((resolve, reject) => {
        const { stdin, stdout } = process;
        stdout.write(question);
        stdin.setRawMode(true);
        stdin.resume();
        stdin.setEncoding("utf8");
        let value = "";
        const onData = (chunk) => {
            for (const ch of chunk) {
                if (ch === "\r" || ch === "\n" || ch === "\u0004") {
                    done();
                    stdout.write("\n");
                    return resolve(value);
                }
                if (ch === "\u0003") {
                    done();
                    stdout.write("\n");
                    return reject(new Error("Cancelled"));
                }
                if (ch === "\u007f" || ch === "\b") value = value.slice(0, -1);
                else value += ch;
            }
        };
        const done = () => {
            stdin.removeListener("data", onData);
            stdin.setRawMode(false);
            stdin.pause();
        };
        stdin.on("data", onData);
    });

// Env var if set, else prompt (if we have a terminal), else ""
const value = async (envName, question, { hidden = false, fallback = "" } = {}) => {
    if (process.env[envName] !== undefined) return process.env[envName];
    if (!interactive) return fallback;
    const answer = hidden ? await askHidden(question) : await ask(question);
    return answer || fallback;
};

const getPassword = async () => {
    if (process.env.ADMIN_PASSWORD !== undefined) {
        const problem = validatePassword(process.env.ADMIN_PASSWORD);
        if (problem) throw new Error(problem);
        return process.env.ADMIN_PASSWORD;
    }
    if (!interactive) throw new Error("Set ADMIN_PASSWORD (no terminal to prompt on)");
    for (;;) {
        const password = await askHidden("Password: ");
        const problem = validatePassword(password);
        if (problem) {
            console.log(`  ${problem}`);
            continue;
        }
        const confirm = await askHidden("Confirm password: ");
        if (confirm !== password) {
            console.log("  Passwords don't match, try again");
            continue;
        }
        return password;
    }
};

const getEmail = async () => {
    const email = normalizeEmail(await value("ADMIN_EMAIL", "Email: "));
    if (!email) throw new Error("Set ADMIN_EMAIL");
    const problem = validateEmail(email);
    if (problem) throw new Error(problem);
    return email;
};

const resetPassword = async () => {
    const email = await getEmail();
    const found = await pool.query("SELECT id, name FROM admins WHERE LOWER(email) = $1", [email]);
    if (found.rows.length === 0) throw new Error(`No admin with email ${email}`);

    const password = await getPassword();
    const passwordHash = await bcrypt.hash(password, 10);
    await pool.query(
        `UPDATE admins
         SET password_hash = $1, token_version = token_version + 1, updated_at = CURRENT_TIMESTAMP
         WHERE id = $2`,
        [passwordHash, found.rows[0].id]
    );
    console.log(`Password updated for ${found.rows[0].name} <${email}> (signed out of all sessions)`);
};

const createAdmin = async () => {
    const name = (await value("ADMIN_NAME", "Name: ")).trim();
    if (!name) throw new Error("Set ADMIN_NAME");
    const email = await getEmail();

    const existing = await pool.query("SELECT id FROM admins WHERE LOWER(email) = $1", [email]);
    if (existing.rows.length > 0) {
        throw new Error(`An admin with ${email} already exists. To change its password run: npm run admin:password`);
    }

    const username = (await value("ADMIN_USERNAME", "Username (optional): ")).trim() || null;
    if (username) {
        const taken = await pool.query("SELECT id FROM admins WHERE LOWER(username) = LOWER($1)", [username]);
        if (taken.rows.length > 0) throw new Error(`Username ${username} is already taken`);
    }

    const role = (await value("ADMIN_ROLE", "Role [admin/superior_admin] (admin): ", { fallback: "admin" })).trim();
    if (!ROLES.includes(role)) throw new Error("ADMIN_ROLE must be admin or superior_admin");

    const password = await getPassword();
    const passwordHash = await bcrypt.hash(password, 10);

    // The operator chose this email, so it is trusted as verified
    await pool.query(
        `INSERT INTO admins
        (name, email, username, password_hash, is_email_verified, admin_role)
        VALUES ($1, $2, $3, $4, TRUE, $5)`,
        [name, email, username, passwordHash, role]
    );

    console.log("Admin created successfully");
    console.log("Email:", email);
    if (username) console.log("Username:", username);
    console.log("Role:", role);
};

(async () => {
    try {
        await (RESET ? resetPassword() : createAdmin());
    } catch (error) {
        console.error("Error:", error.message);
        process.exitCode = 1;
    } finally {
        await pool.end();
    }
})();
