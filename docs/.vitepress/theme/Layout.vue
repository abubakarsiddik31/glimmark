<script setup lang="ts">
import { useData } from "vitepress";
import DefaultTheme from "vitepress/theme-without-fonts";
import Home from "./Home.vue";

const { frontmatter } = useData();
</script>

<template>
  <Home v-if="frontmatter.layout === 'home'" />
  <DefaultTheme.Layout v-else />
</template>
