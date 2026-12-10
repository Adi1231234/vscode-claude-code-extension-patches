/* starred-sessions' sites: the session list (its tabs, the sessions it shows,
   its empty text) and a row's hover actions. sites/list.mjs and sites/row.mjs
   say how each is found. */
import { list } from './sites/list.mjs';
import { row } from './sites/row.mjs';

export default {
    web: { list, row },
};
