import type { Theme } from "vitepress";
// The default theme without its Inter font files: the site serves its own typefaces below.
import DefaultTheme from "vitepress/theme-without-fonts";
// Funnel Display, Funnel Sans and DM Mono, served from this site.
import "@fontsource-variable/funnel-display/wght.css";
import "@fontsource-variable/funnel-sans/wght.css";
import "@fontsource/dm-mono/latin-400.css";
import "@fontsource/dm-mono/latin-500.css";
import "./custom.css";
import "./full-load";
import Layout from "./Layout.vue";
import DemoVideo from "./DemoVideo.vue";

export default {
  extends: DefaultTheme,
  Layout,
  enhanceApp({ app }) {
    app.component("DemoVideo", DemoVideo);
  },
} satisfies Theme;
