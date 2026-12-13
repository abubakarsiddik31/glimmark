import { defineConfig } from "vitepress";

const base = "/glimmark/";
const site = `https://abubakarsiddik31.github.io${base}`;
const repo = "https://github.com/abubakarsiddik31/glimmark";
const shortcuts = "/reference/keyboard-shortcuts";
/** A file in docs/public. VitePress does not add the base path to `head` links. */
const file = (name: string) => `${base}${name}`;

/** The home page's structured data: what Glimmark is, and where it can be downloaded. */
function structuredData() {
  const releases = `${repo}/releases/latest`;
  return {
    "@context": "https://schema.org",
    "@type": "SoftwareApplication",
    name: "Glimmark",
    url: site,
    description:
      "A free, open-source PDF highlighter and reader. Highlights and notes sync through a folder in your own Google Drive.",
    applicationCategory: "ProductivityApplication",
    operatingSystem: "Windows, macOS, Android, Web",
    softwareVersion: "0.1.0",
    license: "https://opensource.org/license/mit",
    isAccessibleForFree: true,
    offers: { "@type": "Offer", price: "0", priceCurrency: "USD" },
    downloadUrl: releases,
    codeRepository: repo,
    author: { "@type": "Person", name: "Abu Bakar Siddik" },
  };
}

export default defineConfig({
  lang: "en-US",
  title: "Glimmark",
  description:
    "Highlight PDFs and add notes on your phone or PC. Free and open source, with sync through your own Google Drive folder. No account needed.",
  // A project page: every URL and asset sits under /glimmark/.
  base,
  cleanUrls: true,

  // The product brief is a working document for maintainers, so it stays on GitHub.
  srcExclude: ["00-product-brief.md"],
  // The numbered file names keep the project docs in order on GitHub; the site drops the numbers.
  rewrites: {
    "01-architecture.md": "architecture.md",
    "02-roadmap.md": "roadmap.md",
    "03-design.md": "design.md",
  },

  head: [
    ["link", { rel: "icon", type: "image/svg+xml", href: file("favicon.svg") }],
    ["link", { rel: "icon", type: "image/x-icon", sizes: "48x48", href: file("favicon.ico") }],
    ["link", { rel: "apple-touch-icon", href: file("apple-touch-icon.png") }],
    ["meta", { property: "og:type", content: "website" }],
    ["meta", { property: "og:site_name", content: "Glimmark" }],
    ["meta", { property: "og:image", content: `${site}og.png` }],
    ["meta", { property: "og:image:width", content: "1280" }],
    ["meta", { property: "og:image:height", content: "640" }],
    [
      "meta",
      {
        property: "og:image:alt",
        content: "The Glimmark logo beside the words: Highlight PDFs on any device.",
      },
    ],
    ["meta", { name: "twitter:card", content: "summary_large_image" }],
    ["meta", { property: "og:locale", content: "en_US" }],
    ["meta", { name: "robots", content: "index, follow, max-image-preview:large" }],
    [
      "meta",
      {
        name: "keywords",
        content:
          "PDF highlighter, highlight PDF, PDF notes, PDF reader, Google Drive sync, open source, Windows, Mac, Android",
      },
    ],
    ["script", { type: "application/ld+json" }, JSON.stringify(structuredData())],
  ],

  themeConfig: {
    logo: { src: "/mark.svg", alt: "" },
    siteTitle: "Glimmark",

    nav: [
      { text: "Guide", link: "/guide/getting-started", activeMatch: "/guide/" },
      { text: "Reference", link: shortcuts, activeMatch: "/reference/" },
      {
        text: "Project",
        items: [
          { text: "Roadmap", link: "/roadmap" },
          { text: "Changelog", link: "/changelog" },
          { text: "Architecture", link: "/architecture" },
          { text: "Design", link: "/design" },
        ],
      },
      { text: "Contribute", link: "/contributing/", activeMatch: "/contributing/" },
    ],

    sidebar: {
      "/guide/": [
        {
          text: "Using Glimmark",
          items: [
            { text: "Getting started", link: "/guide/getting-started" },
            { text: "Walkthrough", link: "/guide/walkthrough" },
            { text: "Library", link: "/guide/library" },
            { text: "Highlighting and notes", link: "/guide/highlighting" },
            { text: "Reading tools", link: "/guide/reading-tools" },
            { text: "Draw and add text", link: "/guide/draw-and-text" },
            { text: "Sync folder", link: "/guide/sync-folder" },
            { text: "Scanned PDFs", link: "/guide/scanned-pdfs" },
            { text: "Save, print and export", link: "/guide/save-print-export" },
            { text: "Keyboard shortcuts", link: shortcuts },
          ],
        },
        {
          text: "Apps",
          items: [
            { text: "Web app", link: "/guide/platforms/web" },
            { text: "Windows app", link: "/guide/platforms/windows" },
            { text: "Mac app", link: "/guide/platforms/macos" },
            { text: "Android app", link: "/guide/platforms/android" },
          ],
        },
        {
          text: "Help",
          items: [
            { text: "Privacy and security", link: "/guide/privacy" },
            { text: "Troubleshooting", link: "/guide/troubleshooting" },
          ],
        },
      ],
      "/reference/": [
        {
          text: "Reference",
          items: [
            { text: "Keyboard shortcuts", link: shortcuts },
            { text: "Platform support", link: "/reference/platform-support" },
            { text: "Sync file format", link: "/reference/sync-file-format" },
          ],
        },
      ],
      "/contributing/": [
        {
          text: "Contributing",
          items: [
            { text: "How to contribute", link: "/contributing/" },
            { text: "Development setup", link: "/contributing/development" },
            { text: "Writing the docs", link: "/contributing/docs" },
          ],
        },
      ],
    },

    search: { provider: "local" },
    socialLinks: [{ icon: "github", link: repo, ariaLabel: "Glimmark on GitHub" }],
    editLink: {
      pattern: `${repo}/edit/main/docs/:path`,
      text: "Edit this page on GitHub",
    },
    footer: {
      message: "Released under the MIT License.",
      copyright: "Copyright © 2026 Abu Bakar Siddik",
    },
    outline: { label: "On this page", level: [2, 3] },
    docFooter: { prev: "Previous page", next: "Next page" },
    darkModeSwitchLabel: "Appearance",
    lightModeSwitchTitle: "Switch to the light theme",
    darkModeSwitchTitle: "Switch to the dark theme",
    sidebarMenuLabel: "Menu",
    returnToTopLabel: "Back to top",
    skipToContentLabel: "Skip to content",
    notFound: {
      title: "Page not found",
      quote: "This link leads to a page that moved or never existed.",
      linkLabel: "Open the guide",
      linkText: "Open the guide",
      code: "404",
    },
  },

  sitemap: { hostname: site },

  async transformHead(ctx) {
    // ctx.title already carries the site suffix. ctx.page is the page's path with its .md (already
    // rewritten), so the canonical drops the extension to match cleanUrls; the home page is the root.
    const { title, description, page } = ctx;
    if (page === "404.md") return [];
    const path = page.replace(/\.md$/, "").replace(/^index$/, "");
    const canonical = new URL(path, site).href;
    return [
      ["meta", { property: "og:title", content: title }],
      ["meta", { property: "og:description", content: description }],
      ["meta", { name: "twitter:title", content: title }],
      ["meta", { name: "twitter:description", content: description }],
      ["link", { rel: "canonical", href: canonical }],
    ];
  },

  transformHtml(code) {
    // VitePress keeps one meta tag per name, so the light theme-color goes in here beside the dark
    // one, and the viewport lets the page use the full screen on a phone with a notch.
    return code
      .replace(
        'content="width=device-width,initial-scale=1"',
        'content="width=device-width,initial-scale=1,viewport-fit=cover"',
      )
      .replace(
        "</head>",
        '<meta name="theme-color" content="#fbf9f4" media="(prefers-color-scheme: light)"></head>',
      )
      .replace(
        "</head>",
        '<meta name="theme-color" content="#171412" media="(prefers-color-scheme: dark)"></head>',
      );
  },
});
