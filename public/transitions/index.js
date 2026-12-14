import fade from './fade.js';
import { dip_black, dip_white } from './dip.js';
import { slide_left, slide_right, slide_up, slide_down } from './slide.js';
import wipe from './wipe.js';
import zoom_through from './zoom_through.js';
import blur_dissolve from './blur_dissolve.js';
import flash_cut from './flash_cut.js';
import glitch_cut from './glitch_cut.js';
import whip_pan from './whip_pan.js';

// Register new transitions here (and add the name to shared/plan.js).
export const transitions = {
  fade, dip_black, dip_white, slide_left, slide_right, slide_up, slide_down,
  wipe, zoom_through, blur_dissolve, flash_cut, glitch_cut, whip_pan,
};
