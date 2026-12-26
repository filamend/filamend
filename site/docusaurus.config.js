// @ts-check
// The docs site: the Markdown pages in ../docs, generated tables included (src/docs.py), published on GitHub Pages.

const { repoFacts } = require("./scripts/repo-facts.mts");

const repo = "filamend/filamend";

// The Pages workflow builds main for /next/ with SITE_NEXT=true (.github/workflows/pages.yml).
const next = process.env.SITE_NEXT === "true";
// Everybody who chooses a preset or checks a sliced file is under /next/: its menu leads to the docs of the release, which describe
// the presets people can download.
/** @param {string} path */
const released = (path) => (next ? { href: `/filamend${path}`, autoAddBaseUrl: false, target: "_top" } : { to: path });

// An async config creator, so the build can read the repository facts first.
/** @type {() => Promise<import('@docusaurus/types').Config>} */
module.exports = async () => ({
  title: "Filamend",
  tagline: "Bambu Studio presets for the Bambu Lab H3C: third-party filaments and print styles on the stock parents",
  url: "https://filamend.github.io",
  baseUrl: next ? "/filamend/next/" : "/filamend/",
  organizationName: "filamend",
  projectName: "filamend",
  trailingSlash: false,
  // The logo files are served from the repository's brand/ folder, which scripts/logo/generate.py writes.
  staticDirectories: ["../brand", "static"],
  favicon: "favicon.svg",
  // A broken link, anchor or Markdown link inside the site fails the build; external URLs are not checked.
  onBrokenLinks: "throw",
  onBrokenAnchors: "throw",
  markdown: { format: "detect", hooks: { onBrokenMarkdownLinks: "throw" } },
  i18n: { defaultLocale: "en", locales: ["en"] },
  presets: [
    [
      "classic",
      /** @type {import('@docusaurus/preset-classic').Options} */
      ({
        docs: {
          path: "../docs",
          // Keeps docs/agents/ unpublished; a set exclude replaces the defaults (https://docusaurus.io/docs/api/plugins/@docusaurus/plugin-content-docs#exclude), so they are repeated.
          exclude: ["**/_*.{js,jsx,ts,tsx,md,mdx}", "**/_*/**", "**/*.test.{js,jsx,ts,tsx}", "**/__tests__/**", "agents/**"],
          routeBasePath: "docs",
          sidebarPath: false,
          // Docusaurus appends the page path relative to site/ ("../docs/install.md").
          editUrl: "https://github.com/filamend/filamend/edit/main/site/",
        },
        blog: false,
        theme: { customCss: "./src/css/repo-widget.css" },
      }),
    ],
  ],
  themeConfig: {
    navbar: {
      title: "Filamend",
      // empty alt: the title beside it names the site
      logo: { alt: "", src: "mark-light.svg", srcDark: "mark-dark.svg", ...(next && { href: "https://filamend.github.io/filamend/", target: "_top" }) },
      items: [
        // _top loads the page anew: in the release's site /check and /tune lead to the ones of main (.github/workflows/pages.yml)
        { to: "/check", target: "_top", label: "Preset and slice check", position: "left" },
        { to: "/tune", target: "_top", label: "Tune a filament", position: "left" },
        { ...released("/docs/install"), label: "Install", position: "left" },
        { ...released("/docs/profiles"), label: "What the presets do", position: "left" },
        { ...released("/docs/catalog"), label: "Catalog", position: "left" },
        // read once per build, the browser makes no request to GitHub
        { type: "custom-repo", repo, facts: await repoFacts(repo), position: "right" },
      ],
    },
    footer: {
      copyright: "Code and docs AGPL-3.0-or-later, data and presets CC0 1.0",
    },
  },
});
