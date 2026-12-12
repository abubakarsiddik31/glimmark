import { CausalClock } from "@glimmark/core";

/** One clock for every edit made in this window, so edit times stay ordered across devices. */
export const clock = new CausalClock();
