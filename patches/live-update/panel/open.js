<script nonce="${__NONCE__}">/* LIVEUPDATE */(function(){
  /* The panel's half of live-update: a page that is about to be rebuilt keeps
     what was typed in its message box, and the page built after it puts it
     back.

     The host asks (host/views.js, host/restart.js); nothing here runs until it
     does, and a rebuilt page reads its draft once, when its composer is up.

     Sections: open (here), shown, draft, reload. */
