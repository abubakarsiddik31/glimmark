<script setup lang="ts">
/**
 * The Glimmark home page, built from the design kit in docs/public/assets (system.css and its
 * siblings, linked by docs/index.md). The kit's scripts are plain files that start once per
 * document, so they load here after the page has mounted.
 */
import { computed, onMounted, ref } from "vue";
import { withBase } from "vitepress";
import GmIcon from "./home/GmIcon.vue";
import GmReader from "./home/GmReader.vue";
import "./home.css";

const repo = "https://github.com/abubakarsiddik31/glimmark";
const to = (path: string) => withBase(path);

/**
 * Downloads. Every release publishes the same file names, so these links always reach the newest
 * version. The page is built once with no operating system (the build cannot know the visitor's);
 * after it mounts, the visitor's system picks the main button.
 */
type Os = "windows" | "macos" | "android" | "ios" | "linux" | "other";
const latest = `${repo}/releases/latest`;
const downloads = [
  {
    os: "windows" as const,
    name: "Windows",
    note: "Windows 10 and 11, 64-bit",
    file: "Glimmark-windows-x64-setup.exe",
    kind: "Installer (.exe)",
    icon: "/assets/icons/ui-laptop.svg",
  },
  {
    os: "macos" as const,
    name: "macOS",
    note: "Apple Silicon, macOS 11 or later",
    file: "Glimmark-macos-arm64.dmg",
    kind: "Disk image (.dmg)",
    icon: "/assets/icons/ui-laptop.svg",
  },
  {
    os: "android" as const,
    name: "Android",
    note: "Open with Glimmark, OCR built in",
    file: "Glimmark-android.apk",
    kind: "APK",
    icon: "/assets/icons/ui-smartphone.svg",
  },
];
const detected = ref<Os | null>(null);
const current = computed(() => downloads.find((d) => d.os === detected.value) ?? null);
const fileUrl = (file: string) => `${latest}/download/${file}`;
const heroLink = computed(() => (current.value ? fileUrl(current.value.file) : "#download"));
const heroLabel = computed(() =>
  current.value ? `Download for ${current.value.name}` : "Download",
);

function detectOs(): Os {
  const nav = navigator as Navigator & { userAgentData?: { platform?: string } };
  const ua = navigator.userAgent;
  const hint = (nav.userAgentData?.platform ?? navigator.platform ?? "").toLowerCase();
  if (/android/i.test(ua)) return "android";
  // iPadOS reports itself as a Mac, but a Mac has no touch screen.
  if (/iphone|ipad|ipod/i.test(ua) || (/mac/.test(hint) && navigator.maxTouchPoints > 1)) {
    return "ios";
  }
  if (/win/.test(hint) || /windows/i.test(ua)) return "windows";
  if (/mac/.test(hint) || /mac os x/i.test(ua)) return "macos";
  if (/linux|cros/.test(hint) || /linux|cros/i.test(ua)) return "linux";
  return "other";
}

function toggleTheme() {
  const dark = document.documentElement.classList.toggle("dark");
  try {
    localStorage.setItem("vitepress-theme-appearance", dark ? "dark" : "light");
  } catch {
    /* private mode: the choice lasts for this visit */
  }
}

onMounted(() => {
  detected.value = detectOs();
  for (const src of ["assets/system.js"]) {
    const script = document.createElement("script");
    script.type = "module";
    script.src = withBase(`/${src}`);
    document.body.append(script);
  }
});
</script>

<template>
  <div class="gm-home">
    <header class="nav">
      <div class="wrap nav__bar">
        <a class="skip-link" href="#top">Skip to content</a>
        <a class="nav__logo" href="#top"
          ><img :src="to('/mark.svg')" alt="" width="28" height="28" />Glimmark</a
        >
        <nav class="nav__links" aria-label="Main">
          <div class="nav__item"><a class="nav__link" href="#features">Features</a></div>
          <div class="nav__item"><a class="nav__link" href="#sync">How sync works</a></div>
          <div class="nav__item"><a class="nav__link" href="#demo">Demo</a></div>
          <div class="nav__item"><a class="nav__link" href="#download">Download</a></div>
          <div class="nav__item"><a class="nav__link" href="#faq">Questions</a></div>
          <div class="nav__item">
            <a class="nav__link" :href="to('/guide/getting-started')">Docs</a>
          </div>
        </nav>
        <div class="nav__actions">
          <button
            class="nav__link gm-theme"
            type="button"
            aria-label="Switch between the light and dark theme"
            @click="toggleTheme"
          >
            <GmIcon class="gm-sun" name="sun" /><GmIcon class="gm-moon" name="moon" />
          </button>
          <a class="nav__link gm-gh" :href="repo"
            ><img :src="to('/assets/icons/github.svg')" alt="" class="ic-ink" />GitHub</a
          >
          <a class="btn btn--primary" :href="to('/app/')" target="_blank" rel="noopener"
            >Open the web app</a
          >
        </div>
        <button class="nav__toggle" type="button" aria-expanded="false" aria-label="Menu">
          <svg width="18" height="18" viewBox="0 0 18 18" aria-hidden="true">
            <path
              d="M2 5h14M2 13h14"
              stroke="currentColor"
              stroke-width="1.6"
              stroke-linecap="round"
            />
          </svg>
        </button>
      </div>
    </header>

    <main id="top">
      <section class="hero hero--collage" aria-labelledby="hero-h">
        <div class="wrap">
          <div class="hero-text grid hero__grid">
            <div class="hero__text span-5">
              <h1 id="hero-h">Highlight a PDF on your phone, pick it up on your PC</h1>
              <p class="hero__lead">
                Glimmark is a free PDF reader and highlighter. Your highlights and notes are saved
                as small files in a folder in your own Google Drive, so your phone and your PC
                always show the same marks. There is nothing to sign up for.
              </p>
              <div class="btn-row">
                <a class="btn btn--primary" :href="heroLink"
                  >{{ heroLabel
                  }}<svg class="m-arrow" viewBox="0 0 12 12" aria-hidden="true">
                    <path class="m-arrow__stem" d="M1 6h8" />
                    <path class="m-arrow__head" d="M4.5 2.5 8 6l-3.5 3.5" /></svg
                ></a>
                <a class="btn btn--secondary" :href="to('/app/')" target="_blank" rel="noopener"
                  >Open the web app</a
                >
                <a class="btn btn--secondary" href="#sync">See how sync works</a>
              </div>
              <p class="hero__proof">
                Free and open source, MIT licensed. Version 0.1.0 for Windows, macOS and Android,
                and a web app that needs no install.
              </p>
            </div>
            <div
              class="hero__art span-6 start-7"
              role="img"
              aria-label="Glimmark open on a PDF with a green highlight and its toolbar, and a card showing the sync folder up to date"
            >
              <div class="ly-piece ly-piece--main gm-piece gm-ui">
                <GmReader />
              </div>
              <div
                class="ly-piece ly-piece--note gm-sync gm-ui"
                aria-hidden="true"
                data-ly-steps="700"
              >
                <div class="gm-sync__head">
                  <b><GmIcon name="folder-sync" />Glimmark folder</b>
                  <span class="gm-chip" data-step data-step-at="3">Synced</span>
                </div>
                <div class="gm-sync__row" data-step>
                  <i><GmIcon name="check" /></i><span>Phone wrote 2 highlights</span>
                </div>
                <div class="gm-sync__row" data-step>
                  <i><GmIcon name="check" /></i><span>Google Drive synced the folder</span>
                </div>
                <div class="gm-sync__row" data-step>
                  <i><GmIcon name="check" /></i><span>PC merged both files</span>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      <section class="section gm-why" id="why" aria-labelledby="why-h">
        <div class="wrap">
          <p class="t-label muted">Why Glimmark</p>
          <div class="grid grid--top">
            <h2 id="why-h" class="span-9">
              Your PDF is never rewritten.
              <span class="muted"
                >Marks live in a folder you choose, one small file per device, so syncing never
                makes a conflicted copy.</span
              >
            </h2>
          </div>
          <div class="ui app gm-ui gm-ui--lg gm-frame fill" aria-hidden="true">
            <GmReader panel />
          </div>
        </div>
      </section>

      <section class="section g2" id="features" aria-labelledby="features-h">
        <div class="wrap">
          <div class="group">
            <div class="section-head">
              <h2 id="features-h">
                A PDF reader with every tool.
                <span class="muted">No account needed.</span>
              </h2>
            </div>
            <div class="grid">
              <article class="card card--row card--open span-6">
                <h3>Mark text in five colors</h3>
                <p>
                  Select a line and pick yellow, green, blue, pink or orange. Underline and
                  strikethrough are one tap away.
                </p>
                <div
                  class="panel gm-ui"
                  role="img"
                  aria-label="A PDF page with a line selected and the color toolbar over it"
                >
                  <div class="stage stage--fade-br">
                    <div class="at-corner">
                      <div class="gm-sheet gm-p">
                        <p>
                          Read the passage twice before you write anything down, once for the
                          argument and once for the way it is put together.
                        </p>
                        <p>
                          <mark class="gm-hl gm-hl--green gm-hl--active"
                            >Mark the claim, not the example.</mark
                          >
                          A claim is the part you will want to quote later.
                        </p>
                        <span class="gm-pop">
                          <i style="--c: #fbda83"></i><i style="--c: #b5d99c"></i
                          ><i style="--c: #8dbbff"></i><i style="--c: #e4938e"></i
                          ><i style="--c: #f2b880"></i>
                          <span class="gm-pop__sep"></span>
                          <GmIcon name="underline" /><GmIcon name="strike" /><GmIcon name="note" />
                        </span>
                      </div>
                    </div>
                  </div>
                </div>
              </article>
              <article class="card card--row card--open span-6">
                <h3>Add a note to any mark</h3>
                <p>
                  The Highlights panel lists every mark with its note and page. Tap one to jump back
                  to it.
                </p>
                <div
                  class="panel gm-ui"
                  role="img"
                  aria-label="Two highlight cards, each with its page, quote and note"
                >
                  <div class="stage stage--fade-b">
                    <div class="at-rise fit" style="--fit-max: 380px">
                      <div class="gm-panel" style="border-radius: 12px; padding-bottom: 14px">
                        <div class="gm-hlcard gm-hlcard--green">
                          <span class="gm-hlcard__page">Page 4</span>
                          <span class="gm-hlcard__quote">Mark the claim, not the example.</span>
                          <span class="gm-hlcard__note"
                            >The claim is what I will want to quote.</span
                          >
                        </div>
                        <div class="gm-hlcard gm-hlcard--blue">
                          <span class="gm-hlcard__page">Page 7</span>
                          <span class="gm-hlcard__quote">The repetition is usually the point</span>
                          <span class="gm-hlcard__note">Same word again in chapter two.</span>
                        </div>
                        <div class="gm-hlcard gm-hlcard--orange">
                          <span class="gm-hlcard__page">Page 9</span>
                          <span class="gm-hlcard__quote">Read your marks on their own.</span>
                          <span class="gm-hlcard__note gm-hlcard__note--empty">Add a note</span>
                        </div>
                        <div class="gm-hlcard">
                          <span class="gm-hlcard__page">Page 12</span>
                          <span class="gm-hlcard__quote">A question closes every paragraph.</span>
                          <span class="gm-hlcard__note">Turn these into review questions.</span>
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              </article>
            </div>
          </div>
          <div class="grid">
            <article class="card card--row card--open span-6">
              <h3>Draw, type and erase</h3>
              <p>
                Sketch in the margin or drop a text box anywhere on the page. Save a copy with the
                marks written in as standard annotations.
              </p>
              <div
                class="panel gm-ui"
                role="img"
                aria-label="A PDF page with a hand-drawn circle and a text box in the margin"
              >
                <div class="stage stage--fade-br">
                  <div class="at-corner">
                    <div class="gm-sheet gm-p">
                      <p>
                        Where a writer repeats a word, the repetition is usually the point. Put a
                        short note beside it.
                      </p>
                      <svg class="gm-ink" viewBox="0 0 560 340" preserveAspectRatio="xMinYMin meet">
                        <path d="M24 30h-12v68h12" />
                        <path d="M12 98c2 44 24 64 62 68M66 156l10 10-12 6" />
                      </svg>
                      <span class="gm-note-box" style="left: 84px; top: 148px">Why this word?</span>
                    </div>
                  </div>
                </div>
              </div>
            </article>
            <article class="card card--row card--open span-6">
              <h3>Search scanned pages</h3>
              <p>
                Text recognition runs on your device, so a scan becomes searchable and
                highlightable. The PDF never leaves it.
              </p>
              <div
                class="panel gm-ui"
                role="img"
                aria-label="A scanned page with recognized words outlined and a progress notice"
              >
                <div class="stage stage--fade-b">
                  <div class="at-rise fit" style="--fit-max: 520px">
                    <div class="gm-scan">
                      <span>Field</span> <span>notes</span> <span>from</span> <span>the</span>
                      <span>second</span> <span>reading,</span> <span>kept</span> <span>in</span>
                      <span>pencil</span> <span>beside</span> <span>the</span> <span>margin</span>
                      <span>of</span> <span>each</span> <span>page.</span> <span>The</span>
                      <span>claim</span> <span>comes</span> <span>first,</span> <span>the</span>
                      <span>example</span> <span>after</span> <span>it,</span> <span>and</span>
                      <span>a</span> <span>question</span> <span>closes</span> <span>every</span>
                      <span>paragraph</span> <span>that</span> <span>still</span> <span>needs</span>
                      <span>an</span> <span>answer.</span>
                      <div class="gm-notice">
                        Recognizing text
                        <span class="gm-notice__track"><i></i></span>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </article>
          </div>
        </div>
      </section>

      <section
        class="section"
        id="sync"
        style="--h: 2"
        data-moment="pinned-chapters"
        aria-labelledby="sync-h"
      >
        <div class="wrap mo-pc__grid">
          <div class="mo-pc__text">
            <h2 id="sync-h">A folder instead of a server</h2>
            <ol class="mo-pc__steps">
              <li class="mo-pc__step">
                <h3>Pick one folder, once per device</h3>
                <p>
                  Choose a folder inside Google Drive for desktop, or any folder a sync service
                  already keeps current. Glimmark needs nothing else from it.
                </p>
                <figure class="mo-pc__visual">
                  <div class="gm-ui gm-stage">
                    <div class="gm-folder">
                      <GmIcon name="folder-sync" />
                      <div>
                        <div class="gm-folder__name">My Drive / Glimmark</div>
                        <div class="gm-folder__state">Folder in use on this device</div>
                      </div>
                      <div class="gm-folder__acts">
                        <span class="gm-btn gm-btn--primary">Change</span>
                      </div>
                    </div>
                    <div class="gm-services">
                      <span
                        ><img :src="to('/assets/icons/google-drive.svg')" alt="" />Google
                        Drive</span
                      >
                      <span><img :src="to('/assets/icons/dropbox.svg')" alt="" />Dropbox</span>
                      <span><img :src="to('/assets/icons/onedrive.svg')" alt="" />OneDrive</span>
                      <span><img :src="to('/assets/icons/syncthing.svg')" alt="" />Syncthing</span>
                    </div>
                  </div>
                </figure>
              </li>
              <li class="mo-pc__step">
                <h3>Each device writes only its own file</h3>
                <p>
                  A PDF is identified by a hash of its content. Every device saves its marks for it
                  in one small file, so no file ever has two writers.
                </p>
                <figure class="mo-pc__visual">
                  <div class="gm-ui gm-stage">
                    <div class="gm-files">
                      <div class="gm-file">
                        <GmIcon name="file" /><span>9f3a1c…b2.phone-7d4e.glimmark.json</span
                        ><em>Phone</em>
                      </div>
                      <div class="gm-file">
                        <GmIcon name="file" /><span>9f3a1c…b2.pc-31a9.glimmark.json</span
                        ><em>PC</em>
                      </div>
                      <div class="gm-file">
                        <GmIcon name="file" /><span>c402de…77.pc-31a9.glimmark.json</span
                        ><em>PC</em>
                      </div>
                    </div>
                  </div>
                </figure>
              </li>
              <li class="mo-pc__step">
                <h3>Opening a PDF merges every device's file</h3>
                <p>
                  The merge gives the same result in any order. Two devices that highlight offline
                  lose nothing, and you are never asked to resolve a conflict.
                </p>
                <figure class="mo-pc__visual">
                  <div class="gm-ui gm-stage">
                    <div
                      class="gm-panel"
                      style="width: min(100%, 420px); border-radius: 14px; padding-bottom: 14px"
                    >
                      <div class="gm-panel__head">
                        Highlights <span class="gm-chip">Synced</span>
                      </div>
                      <div class="gm-hlcard gm-hlcard--green">
                        <span class="gm-hlcard__page">Page 4 · from your phone</span>
                        <span class="gm-hlcard__quote">Mark the claim, not the example.</span>
                      </div>
                      <div class="gm-hlcard gm-hlcard--orange">
                        <span class="gm-hlcard__page">Page 9 · from your PC</span>
                        <span class="gm-hlcard__quote">Read your marks on their own.</span>
                      </div>
                    </div>
                  </div>
                </figure>
              </li>
            </ol>
            <a class="link" :href="to('/guide/sync-folder')">Read the sync guide</a>
          </div>
          <div class="mo-pc__visuals frame"></div>
        </div>
      </section>

      <section class="section" id="faq" aria-labelledby="faq-h">
        <div class="wrap grid grid--top">
          <div class="span-5">
            <div class="section-head">
              <h2 id="faq-h">Questions</h2>
              <p>
                Something missing? Ask on
                <a class="link" :href="`${repo}/issues`">GitHub Issues</a>.
              </p>
            </div>
          </div>
          <div class="faq span-6 start-7">
            <div class="faq__item">
              <h3>Does Glimmark change my PDF?</h3>
              <p>
                No. Your file is never copied into the folder or rewritten unless you choose to save
                a copy with the marks inside.
              </p>
            </div>
            <div class="faq__item">
              <h3>Do I need a Google account?</h3>
              <p>
                Not for Glimmark. Sync works through any folder that a service keeps in step, and
                Google Drive for desktop is the one it is built around.
              </p>
            </div>
            <div class="faq__item">
              <h3>Can two devices edit at the same time?</h3>
              <p>
                Yes. Each device writes its own file, and opening a PDF merges them, so offline
                edits from both are kept.
              </p>
            </div>
            <div class="faq__item">
              <h3>Does it work offline?</h3>
              <p>
                Yes. Everything is stored on the device. Sync catches up when the folder is
                reachable again.
              </p>
            </div>
            <div class="faq__item">
              <h3>What does it cost?</h3>
              <p>
                Nothing, and it never will. Glimmark is open source under the MIT license and has no
                server to pay for.
              </p>
            </div>
            <div class="faq__item">
              <h3>Can I download it today?</h3>
              <p>
                Yes. Version 0.1.0 is out for Windows, macOS and Android, and the web app runs in
                the browser. The downloads are not code-signed, so the first launch needs one extra
                click; the steps are in the download section.
              </p>
            </div>
          </div>
        </div>
      </section>

      <section class="section" id="demo" aria-labelledby="demo-h">
        <div class="wrap grid grid--top">
          <div class="span-5">
            <div class="section-head">
              <h2 id="demo-h">
                See it in a minute.
                <span class="muted">Install, highlight, sync.</span>
              </h2>
            </div>
            <ol class="gm-steps">
              <li><b>Download</b> the app for your device above, or open the web app.</li>
              <li><b>Add a PDF</b>, select some text and pick a color.</li>
              <li>
                <b>Choose a folder</b> in Google Drive. This needs Google Drive for desktop (or the
                Drive app) installed and signed in. Your other devices then show the same marks.
              </li>
            </ol>
            <p class="muted gm-dl-note">
              More detail in the <a :href="to('/guide/walkthrough')">step-by-step walkthrough</a>.
            </p>
          </div>
          <div class="span-6 start-7">
            <video
              class="gm-video"
              controls
              preload="metadata"
              playsinline
              :poster="to('/demo-poster.jpg')"
              :src="to('/glimmark-demo.mp4')"
              aria-label="Glimmark demo: install the app, highlight a PDF and see the same marks on your phone"
            ></video>
          </div>
        </div>
      </section>

      <section class="section" id="download" aria-labelledby="download-h">
        <div class="wrap grid grid--top">
          <div class="span-5">
            <div class="section-head">
              <h2 id="download-h">
                Download Glimmark.
                <span class="muted">Version 0.1.0, free, no account.</span>
              </h2>
            </div>
            <p v-if="detected === 'ios'" class="muted">
              There is no iPhone or iPad app yet. Open the web app in Safari and add it to your Home
              Screen.
            </p>
            <p v-else-if="detected === 'linux' || detected === 'other'" class="muted">
              There is no Linux build yet. Use the web app in Chrome or Edge, or run it from source
              below.
            </p>
            <p v-else-if="current" class="muted">
              Here is the one that fits your device. The others are on the right if you need them.
            </p>
            <div class="btn-row">
              <a v-if="current" class="btn btn--primary" :href="heroLink">{{ heroLabel }}</a>
              <a class="btn btn--secondary" :href="to('/app/')" target="_blank" rel="noopener"
                >Open the web app</a
              >
            </div>
            <p class="muted gm-dl-note">
              These builds are not code-signed. Windows may say "Windows protected your PC": choose
              More info, then Run anyway. On a Mac, Control-click the app, choose Open, and confirm.
              On Android, allow installs from your browser when asked. Checksums are on the
              <a :href="latest">release page</a>.
            </p>
          </div>
          <div class="span-6 start-7">
            <ul class="rows gm-platforms gm-downloads">
              <li v-for="d in downloads" :key="d.os" :class="{ 'is-current': d.os === detected }">
                <span class="rows__name"
                  ><img class="gm-plat" :src="to(d.icon)" alt="" />{{ d.name
                  }}<small>{{ d.note }}</small></span
                >
                <a class="btn btn--secondary btn--sm" :href="fileUrl(d.file)"
                  >{{ d.kind }}<span class="gm-sr"> for {{ d.name }}</span></a
                >
              </li>
              <li>
                <span class="rows__name"
                  ><img class="gm-plat" :src="to('/assets/icons/ui-globe.svg')" alt="" />Web<small
                    >Chrome, Edge, Safari and others</small
                  ></span
                >
                <a
                  class="btn btn--secondary btn--sm"
                  :href="to('/app/')"
                  target="_blank"
                  rel="noopener"
                  >Open</a
                >
              </li>
            </ul>
            <p class="muted gm-dl-note">
              Intel Macs and Linux: use the web app, or <a href="#start">build from source</a>. All
              versions are on the <a :href="latest">releases page</a>.
            </p>
          </div>
        </div>
      </section>

      <section class="section" id="start" aria-labelledby="start-h">
        <div class="wrap grid grid--top">
          <div class="span-6">
            <div class="section-head">
              <h2 id="start-h">
                Run it from source.
                <span class="muted">You need Node.js 24 and pnpm 10.</span>
              </h2>
            </div>
            <div class="gm-term" role="group" aria-label="Commands">
              <code><i>$</i>git clone {{ repo }}.git</code>
              <code><i>$</i>cd glimmark</code>
              <code><i>$</i>pnpm install</code>
              <code><i>$</i>pnpm dev</code>
            </div>
            <p class="muted">
              Open localhost:5173, choose Add PDF and select some text. For sync, pick a folder in
              Google Drive for desktop in Chrome or Edge.
            </p>
          </div>
          <div class="span-5 start-8">
            <div class="section-head"><h2>Where it runs</h2></div>
            <ul class="rows gm-platforms">
              <li>
                <span class="rows__name"
                  ><img class="gm-plat" :src="to('/assets/icons/ui-globe.svg')" alt="" />Web<small
                    >Chrome, Edge and other browsers</small
                  ></span
                >
                <span class="rows__value">Works today</span>
              </li>
              <li>
                <span class="rows__name"
                  ><img
                    class="gm-plat"
                    :src="to('/assets/icons/ui-laptop.svg')"
                    alt=""
                  />Windows<small>Native sync folder, installer</small></span
                >
                <span class="rows__value">0.1.0</span>
              </li>
              <li>
                <span class="rows__name"
                  ><img
                    class="gm-plat"
                    :src="to('/assets/icons/ui-laptop.svg')"
                    alt=""
                  />macOS<small>Apple Silicon, native sync folder</small></span
                >
                <span class="rows__value">0.1.0</span>
              </li>
              <li>
                <span class="rows__name"
                  ><img
                    class="gm-plat"
                    :src="to('/assets/icons/ui-smartphone.svg')"
                    alt=""
                  />Android<small>Open with Glimmark, OCR built in</small></span
                >
                <span class="rows__value">0.1.0</span>
              </li>
            </ul>
          </div>
        </div>
      </section>
    </main>

    <footer class="footer closing" id="contact" aria-labelledby="close-h">
      <div class="wrap">
        <div class="closing__cta close--type">
          <div class="section-head">
            <h2 id="close-h">Ready to try it on your own PDFs?</h2>
            <p class="t-small muted">Free, open source and private. Your files stay yours.</p>
          </div>
          <a class="btn btn--primary btn--xl btn--wide" :href="heroLink"
            >{{ heroLabel
            }}<svg class="m-arrow" viewBox="0 0 12 12" aria-hidden="true">
              <path class="m-arrow__stem" d="M1 6h8" />
              <path class="m-arrow__head" d="M4.5 2.5 8 6l-3.5 3.5" /></svg
          ></a>
        </div>
        <div class="closing__links">
          <div class="grid">
            <div class="span-6 stack-5">
              <a class="nav__logo footer__mark" href="#top"
                ><img :src="to('/mark.svg')" alt="" width="28" height="28" />Glimmark</a
              >
              <p class="footer__lede">Highlights that follow you between devices.</p>
            </div>
            <div class="span-3 start-7 footer__col">
              <h4>Guide</h4>
              <ul>
                <li><a :href="to('/guide/getting-started')">Getting started</a></li>
                <li><a :href="to('/guide/sync-folder')">Sync folder</a></li>
                <li><a :href="to('/reference/keyboard-shortcuts')">Keyboard shortcuts</a></li>
                <li><a :href="to('/guide/privacy')">Privacy</a></li>
              </ul>
            </div>
            <div class="span-3 footer__col">
              <h4>Project</h4>
              <ul>
                <li><a :href="to('/roadmap')">Roadmap</a></li>
                <li><a :href="to('/architecture')">Architecture</a></li>
                <li><a :href="to('/contributing/')">Contribute</a></li>
                <li><a :href="repo">GitHub</a></li>
              </ul>
            </div>
          </div>
          <div class="footer__legal">
            <span>&copy; 2026 Abu Bakar Siddik. MIT License.</span>
          </div>
        </div>
      </div>
    </footer>
  </div>
</template>
