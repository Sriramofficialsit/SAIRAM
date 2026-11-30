// Anonymous Visitor: files.test runs FTP with anonymous login on. Log in as
// anonymous, find the flag file under /pub and download it with get.
// Randomized per learner: user, the server's IP, the flag file's name and folder.

const { NAMES } = require("../../../terminal/data");

const FILES = ["access-code.txt", "backup-notes.txt", "secret.txt", "staff-only.txt"];
const FOLDERS = ["backup", "internal", "old", "archive"];

module.exports = {
    build: ({ flag, rand }) => {
        const user = rand.pick("user", NAMES);
        const ip = `192.0.2.${rand.int("ip", 10, 250)}`;
        const name = rand.pick("file", FILES);
        const folder = rand.pick("folder", FOLDERS);
        const decoyFolders = FOLDERS.filter((f) => f !== folder);
        const remote = `/pub/${folder}/${name}`;
        const files = {
            "/welcome.msg": "Welcome to the files.test archive. Staff only!\n",
            "/pub/README.txt": "Public files. Please don't upload anything.\n",
            "/pub/catalogue-2025.txt": "Spring catalogue\n- notebooks\n- pens\n- staplers\n",
            [`/pub/${decoyFolders[0]}/prices-2019.csv`]: "item,price\nnotebook,2.50\npen,0.80\n",
            [`/pub/${decoyFolders[1]}/todo.txt`]: "- turn off anonymous FTP (!!)\n",
            [remote]: `If you can read this, the server lets anyone in.\n\n${flag}\n`
        };
        return {
            hostname: `lab-${rand.int("host", 10, 99)}`,
            user,
            users: { [user]: { password: rand.hex("password", 20) } },
            network: {
                hosts: [{
                    ip,
                    names: ["files.test"],
                    ports: {
                        21: { service: "ftp", version: "vsftpd 3.0.5", ftp: { anonymous: true, users: { ftpadmin: rand.hex("ftpadmin", 16) }, files, dirs: ["/incoming"] } },
                        22: { service: "ssh", version: "OpenSSH 8.9p1", banner: "SSH-2.0-OpenSSH_8.9p1" },
                        80: { service: "http", version: "Apache httpd 2.4.58", http: { "/": { body: "<html><body><h1>files.test</h1><p>Our files are shared over FTP.</p></body></html>\n" } } }
                    }
                }]
            },
            files: {
                [`/home/${user}/note.txt`]: "Target: files.test\nIT says only staff can get files from it.\n"
            },
            facts: { ip, folder, name, remote }
        };
    },

    objectives: {
        "login-anonymous": (event, machine) => event.type === "ftp-login" && event.host === machine.facts.ip && event.anonymous,
        "download-flag": (event, machine) => event.type === "download" && event.remote === machine.facts.remote
    },

    solve: (machine) => [
        "nmap files.test",
        "ftp files.test",
        "anonymous",
        "guest@example.test",
        "ls",
        "cd pub",
        "ls",
        `cd ${machine.facts.folder}`,
        `get ${machine.facts.name}`,
        "bye",
        `cat ${machine.facts.name}`
    ]
};
