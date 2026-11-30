// Robots Know Best: a fake website the arena browser fetches page by page.
// Nothing here is real or reachable from outside; GET /page?path=/x returns
// what the "server" would answer for /x.
//
// Mounted at .../challenges/robots-know-best/sim (Cyber Range or an event),
// behind protect; req.ctf.flag() is this learner's flag in that scope.

const express = require("express");

const HOST = "brightleaf-books.test";

const html = (title, body) =>
    `<!doctype html><html><head><title>${title}</title></head><body>${body}</body></html>`;

module.exports = () => {
    const pages = {
        "/": () => ({
            type: "text/html",
            body: html("Brightleaf Books", `
<h1>Brightleaf Books</h1>
<p>Independent bookshop since 2009. New arrivals every Friday.</p>
<ul>
  <li><a href="/catalogue">Catalogue</a></li>
  <li><a href="/about">About us</a></li>
</ul>`)
        }),
        "/catalogue": () => ({
            type: "text/html",
            body: html("Catalogue", `
<h1>Catalogue</h1>
<ul><li>The Quiet Network: 12.99</li><li>Packets at Dawn: 9.50</li><li>Ports of Call: 14.00</li></ul>
<a href="/">Home</a>`)
        }),
        "/about": () => ({
            type: "text/html",
            body: html("About", `
<h1>About us</h1>
<p>Two booksellers and one very busy part-time developer.</p>
<a href="/">Home</a>`)
        }),
        "/robots.txt": () => ({
            type: "text/plain",
            body: "User-agent: *\nDisallow: /staff-backup/\n"
        }),
        "/staff-backup/": () => ({
            type: "text/html",
            body: html("Index of /staff-backup/", `
<h1>Index of /staff-backup/</h1>
<pre><a href="/staff-backup/notes.txt">notes.txt</a>        2026-10-02 18:41   212</pre>`)
        }),
        "/staff-backup/notes.txt": (req) => ({
            type: "text/plain",
            body:
                "TODO before launch:\n" +
                "- move this folder off the web server\n" +
                "- admin panel password is in the vault, not here!\n" +
                `- verification code for the security audit: ${req.ctf.flag()}\n`
        })
    };

    const router = express.Router();

    router.get("/info", (req, res) => {
        res.json({ host: HOST, start: "/" });
    });

    router.get("/page", async (req, res) => {
        let pagePath = String(req.query.path || "/").trim();
        if (!pagePath.startsWith("/")) pagePath = `/${pagePath}`;
        if (pagePath === "/staff-backup") pagePath = "/staff-backup/";

        const page = pages[pagePath.split("?")[0]];

        if (!page) {
            return res.json({
                url: `http://${HOST}${pagePath}`,
                status: 404,
                type: "text/html",
                body: html("404 Not Found", "<h1>Not Found</h1><p>The requested URL was not found on this server.</p>")
            });
        }

        // Objectives: any page beyond the home page (the browser opens "/" by
        // itself); then the folder robots.txt gives away
        if (pagePath !== "/") {
            await req.ctf.complete("explore");
        }
        if (pagePath.startsWith("/staff-backup/")) {
            await req.ctf.complete("hidden-folder");
        }

        const { type, body } = page(req);
        res.json({ url: `http://${HOST}${pagePath}`, status: 200, type, body });
    });

    return router;
};
