import zoom_in from './zoom_in.js';
import zoom_out from './zoom_out.js';
import ken_burns from './ken_burns.js';
import punch_zoom from './punch_zoom.js';
import shake from './shake.js';
import flash from './flash.js';
import glitch from './glitch.js';
import blur from './blur.js';
import vignette from './vignette.js';
import grade_warm from './grade_warm.js';
import grade_cool from './grade_cool.js';
import grade_cinematic from './grade_cinematic.js';
import grade_vivid from './grade_vivid.js';
import speed_ramp from './speed_ramp.js';
import freeze_frame from './freeze_frame.js';

// Register new effects here (and add the name to shared/plan.js).
export const effects = Object.fromEntries([zoom_in, zoom_out, ken_burns, punch_zoom, shake, flash, glitch, blur, vignette,
  grade_warm, grade_cool, grade_cinematic, grade_vivid, speed_ramp, freeze_frame].map((e) => [e.id, e]));
