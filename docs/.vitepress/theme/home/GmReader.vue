<script setup lang="ts">
/**
 * The reader, drawn as live HTML in the app's own tokens (home.css, .gm-*): a PDF page with
 * marks and the selection toolbar. With `panel` it also draws the Highlights panel and the
 * status line, as the full app does.
 */
import GmIcon from "./GmIcon.vue";

defineProps<{ panel?: boolean }>();
</script>

<template>
  <div class="gm-app" :class="{ 'gm-app--panel': panel }" aria-hidden="true">
    <div class="gm-bar">
      <span class="gm-ctl"><GmIcon name="back" /></span>
      <span class="gm-bar__title">Notes on close reading.pdf</span>
      <span class="gm-gap"></span>
      <span class="gm-ctl gm-opt"><GmIcon name="search" /></span>
      <span class="gm-ctl gm-ctl--on"><GmIcon name="highlight" /></span>
      <span class="gm-ctl"><GmIcon name="pen" /></span>
      <span class="gm-ctl gm-opt"><GmIcon name="text" /></span>
      <span class="gm-ctl gm-opt"><GmIcon name="save" /></span>
      <span class="gm-ctl" :class="{ 'gm-ctl--on': panel }">
        <GmIcon name="marks" />
        <span class="gm-ctl gm-ctl--count">4</span>
      </span>
    </div>
    <div class="gm-body">
      <div class="gm-pane gm-pane--page gm-view">
        <article class="gm-page">
          <h4 class="gm-page__title">Notes on close reading</h4>
          <p class="gm-page__sub">A short guide for slow readers</p>
          <p>
            Close reading starts with a plain question: what does this
            <mark class="gm-hl gm-hl--yellow">sentence ask the reader to notice</mark>? Read the
            passage twice before you write anything down, once for the argument and once for the way
            it is put together.
          </p>
          <p class="gm-p">
            <mark class="gm-hl gm-hl--green gm-hl--active">Mark the claim, not the example.</mark>
            Examples are easy to find again, while a claim is the part you will want to quote when
            you come back to the page in a month.
            <span class="gm-pop">
              <i style="--c: #fbda83"></i><i style="--c: #b5d99c"></i><i style="--c: #8dbbff"></i>
              <i style="--c: #e4938e"></i>
              <span class="gm-pop__sep"></span>
              <GmIcon name="underline" />
              <GmIcon name="note" />
            </span>
          </p>
          <p>
            Where a writer repeats a word,
            <mark class="gm-hl gm-hl--blue">the repetition is usually the point</mark>. Put a short
            note beside the mark saying why it caught your eye, because the reason fades faster than
            the page does.
          </p>
          <p>
            Finish by reading your marks on their own. If they do not tell the story of the passage,
            the marks were too timid or too many.
          </p>
        </article>
      </div>
      <div v-if="panel" class="gm-pane gm-panel">
        <div class="gm-panel__head">
          Highlights
          <span class="gm-ctl gm-ctl--count">4</span>
          <span class="gm-ctl"><GmIcon name="close" /></span>
        </div>
        <div class="gm-hlcard">
          <span class="gm-hlcard__page">Page 1</span>
          <span class="gm-hlcard__quote">Sentence ask the reader to notice</span>
          <span class="gm-hlcard__note gm-hlcard__note--empty">Add a note</span>
          <span class="gm-hlcard__foot">
            <i class="on" style="--c: #fbda83"></i><i style="--c: #b5d99c"></i
            ><i style="--c: #8dbbff"></i><i style="--c: #e4938e"></i>
            <GmIcon name="trash" />
          </span>
        </div>
        <div class="gm-hlcard gm-hlcard--green">
          <span class="gm-hlcard__page">Page 1</span>
          <span class="gm-hlcard__quote">Mark the claim, not the example.</span>
          <span class="gm-hlcard__note">The claim is what I will want to quote later.</span>
          <span class="gm-hlcard__foot">
            <i style="--c: #fbda83"></i><i class="on" style="--c: #b5d99c"></i
            ><i style="--c: #8dbbff"></i><i style="--c: #e4938e"></i>
            <GmIcon name="trash" />
          </span>
        </div>
        <div class="gm-hlcard gm-hlcard--blue">
          <span class="gm-hlcard__page">Page 1</span>
          <span class="gm-hlcard__quote">The repetition is usually the point</span>
          <span class="gm-hlcard__note">Check the second chapter for the same word.</span>
          <span class="gm-hlcard__foot">
            <i style="--c: #fbda83"></i><i style="--c: #b5d99c"></i
            ><i class="on" style="--c: #8dbbff"></i><i style="--c: #e4938e"></i>
            <GmIcon name="trash" />
          </span>
        </div>
      </div>
    </div>
    <div v-if="panel" class="gm-status">
      <span class="gm-status__num">Page 1 of 12</span>
      <span class="gm-track"><i></i></span>
      <span class="gm-chip"><GmIcon name="sync" />Synced</span>
    </div>
  </div>
</template>
