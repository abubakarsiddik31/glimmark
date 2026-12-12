<script setup lang="ts">
// One line set for the drawn app and the page's own controls: a 24 box, one stroke, round caps.
const icons = {
  back: "M15 18l-6-6 6-6",
  panel: "M4.5 7.5a3 3 0 0 1 3-3h9a3 3 0 0 1 3 3v9a3 3 0 0 1-3 3h-9a3 3 0 0 1-3-3zM9.5 4.5v15",
  minus: "M6 12h12",
  plus: "M12 6v12M6 12h12",
  chevron: "M7 10l5 5 5-5",
  rotate: "M19.5 12a7.5 7.5 0 1 1-2.4-5.5M19.5 4.5v5h-5M19.5 12a7.5 7.5 0 0 1-2.4 5.5",
  pages: "M4.5 5.5h6v13h-6zM13.5 5.5h6v13h-6z",
  search: "M10.5 4a6.5 6.5 0 1 0 0 13a6.5 6.5 0 1 0 0-13zM15.3 15.3 20 20",
  highlight: "M14.5 4.5l5 5L11 18H6.5v-4.5zM12.5 6.5l5 5M3.5 21h9",
  pen: "M4 20l4.3-1.1L20 7.2a2.3 2.3 0 0 0-3.2-3.2L5.1 15.7zM13.8 6.2l4 4",
  text: "M5 7V4.5h14V7M12 4.5V19.5M9.5 19.5h5",
  eraser:
    "M8.5 20.5l-5.3-5.3a1.6 1.6 0 0 1 0-2.3l9.7-9.7a1.6 1.6 0 0 1 2.3 0l5.3 5.3a1.6 1.6 0 0 1 0 2.3l-7.4 7.4a3.3 3.3 0 0 1-2.3.7zM7 10.5l6.5 6.5M21 20.5H8.5",
  save: "M12 4v11M7.5 11 12 15.5 16.5 11M4.5 19.5h15",
  print:
    "M7 8V4.5h10V8M7 17H5a2 2 0 0 1-2-2v-4a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2v4a2 2 0 0 1-2 2h-2M7 14.5h10V20H7z",
  marks: "M4.5 6.5h15M4.5 11.5h15M4.5 16.5h8",
  volume: "M4 9.5v5h3.5L12 18.5v-13L7.5 9.5zM15.5 9a4.3 4.3 0 0 1 0 6M18.2 6.3a8 8 0 0 1 0 11.4",
  close: "M6.5 6.5l11 11M17.5 6.5l-11 11",
  trash: "M4.5 7h15M9.5 7V4.5h5V7M6.5 7l1 13h9l1-13M10 11v5M14 11v5",
  check: "M5 12.5l4.5 4.5L19 7.5",
  underline: "M6.5 4.5v6a5.5 5.5 0 0 0 11 0v-6M5 20.5h14",
  strike:
    "M4.5 12h15M16 6.5c-.8-1.2-2.2-2-4-2-2.2 0-4 1.3-4 3.2 0 4.3 8 2.3 8 6.6 0 1.9-1.8 3.2-4 3.2-1.8 0-3.2-.8-4-2",
  note: "M6.5 4.5h11a2 2 0 0 1 2 2v11a2 2 0 0 1-2 2h-11a2 2 0 0 1-2-2v-11a2 2 0 0 1 2-2zM8.5 9.5h7M8.5 14.5h4",
  sync: "M4.5 12a7.5 7.5 0 0 1 12.9-5.2L19.5 9M19.5 4.5V9H15M19.5 12a7.5 7.5 0 0 1-12.9 5.2L4.5 15M4.5 19.5V15H9",
  file: "M6.5 3.5h7l5 5v12h-12zM13.5 3.5v5h5",
  folder:
    "M20 20a2 2 0 0 0 2-2V8a2 2 0 0 0-2-2h-7.9a2 2 0 0 1-1.69-.9L9.6 3.9A2 2 0 0 0 7.93 3H4a2 2 0 0 0-2 2v13a2 2 0 0 0 2 2Z",
  "folder-sync":
    "M20 20a2 2 0 0 0 2-2V8a2 2 0 0 0-2-2h-7.9a2 2 0 0 1-1.69-.9L9.6 3.9A2 2 0 0 0 7.93 3H4a2 2 0 0 0-2 2v13a2 2 0 0 0 2 2ZM9 20H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h3.9a2 2 0 0 1 1.69.9l.81 1.2a2 2 0 0 0 1.67.9H20a2 2 0 0 1 2 2v.5M12 10v4h4M22 22v-4h-4",
  phone: "M7 2.5h10a2 2 0 0 1 2 2v15a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2v-15a2 2 0 0 1 2-2zM10.5 18.5h3",
  laptop: "M6 5.5h12a1 1 0 0 1 1 1v9H5v-9a1 1 0 0 1 1-1zM3.5 18.5h17M3.5 15.5v3M20.5 15.5v3",
  sun: "M12 8.5a3.5 3.5 0 1 0 0 7a3.5 3.5 0 1 0 0-7zM12 3v2M12 19v2M3 12h2M19 12h2M5.6 5.6 7 7M17 17l1.4 1.4M5.6 18.4 7 17M17 7l1.4-1.4",
  moon: "M20.5 14.2A8.5 8.5 0 0 1 9.8 3.5a8.5 8.5 0 1 0 10.7 10.7z",
} as const;

defineProps<{ name: keyof typeof icons }>();
</script>

<template>
  <svg
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    stroke-width="1.75"
    stroke-linecap="round"
    stroke-linejoin="round"
    aria-hidden="true"
    focusable="false"
  >
    <path :d="icons[name]" />
  </svg>
</template>
