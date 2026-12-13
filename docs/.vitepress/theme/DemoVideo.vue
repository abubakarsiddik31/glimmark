<script setup lang="ts">
import { withBase } from "vitepress";
</script>

<template>
  <video
    controls
    preload="metadata"
    playsinline
    :poster="withBase('/demo-poster.jpg')"
    :src="withBase('/glimmark-demo.mp4')"
    aria-label="Glimmark demo: install the app, highlight a PDF and see the same marks on your phone"
    style="width: 100%; aspect-ratio: 16 / 9; border-radius: 12px; background: #1c1917"
  ></video>
</template>
