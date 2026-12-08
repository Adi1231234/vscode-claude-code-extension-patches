/* A run a lost connection cut is tried again by itself: the app's own Try
 * again words at the front of the lane, timed, holding the rest
 * (queue/network-retry.js, decided in queue/run-end.js).
 *
 *     node patches/prompt-queue/tests/network-retry.test.js */
const { queueWith, said, answer, failed, ok, done, TRY_AGAIN } = require('./limit-harness.js');
const SEC = 1000, MIN = 60 * SEC;
const near = (at, ms) => Math.abs(at - (Date.now() + ms)) < 2 * SEC;
const lost = (q, apiError, error) => q.runRows([said('go on'), failed(apiError, error)]);

let q = queueWith(['next', 'after']);
lost(q, 'connection_failed');
let r = q.Q[0];
ok(r && r.resume === 'network' && r.text === TRY_AGAIN, 'the app\'s Try again words go at the front of the queue');
ok(r.mode === 'time' && r.hold && near(r.at, 30 * SEC), 'timed 30 s on, holding the rest');
ok(q.next() === null && !q.paused(), 'nothing is sent before then, and nothing is parked');
ok(q.lane()[0] === r && q.lane().length === 3, 'first in the lane, the person\'s items behind it');
ok(/lost connection \(connection_failed\) - try 1 at/.test(q.logs.join()), 'the log says why and when');

/* Sent, and cut again: the same row comes back, each time later. */
const waits = [MIN, 2 * MIN, 5 * MIN, 5 * MIN];
waits.forEach((ms, i) => {
  q.Q.splice(q.Q.indexOf(q.Q.find((x) => x.resume)), 1);   /* flush sent it */
  lost(q, 'connection_failed');
  ok(q.Q.filter((x) => x.resume).length === 1 && near(q.Q[0].at, ms), 'try ' + (i + 2) + ' waits ' + ms / MIN + ' min');
});

/* The browser says the network is back: go now. */
q.online();
ok(near(q.Q[0].at, SEC), 'an online event brings it forward to now');

/* A run that went through - the app's own Try again pressed meanwhile:
   the row goes, and the next loss starts over at 30 s. */
q.runRows([said(TRY_AGAIN), answer('picking up where I left off')]);
ok(!q.Q.some((x) => x.resume) && /somebody took over/.test(q.logs.join()), 'a run that went through drops it');
lost(q, 'connection_failed');
ok(near(q.Q[0].at, 30 * SEC), 'and the count starts over');

/* Every 5 minutes for 24 hours from the first loss, then wait for Play. */
const realNow = Date.now, HOUR = 60 * MIN;
let clock = realNow();
Date.now = () => clock;
q = queueWith(['next']);
const sent = () => q.Q.splice(q.Q.indexOf(q.Q.find((x) => x.resume)), 1);
const start = clock;
lost(q, 'connection_failed');
for (let i = 0; i < 40; i++) { sent(); clock += 5 * MIN; lost(q, 'connection_failed'); }
ok(q.Q[0].resume === 'network' && q.Q[0].at === clock + 5 * MIN, 'forty tries in, still every 5 minutes by itself');
sent(); clock = start + 23 * HOUR + 59 * MIN; lost(q, 'connection_failed');
ok(q.Q[0].resume === 'network', 'a minute short of 24 hours, still trying');
sent(); clock += 2 * MIN; lost(q, 'connection_failed');
r = q.Q[0];
ok(r.resume === 'netplay' && r.mode === 'queue' && !r.at && q.paused() && r.text === TRY_AGAIN,
  'past 24 hours it parks the queue with Try again first, for Play');
q.runRows([said(TRY_AGAIN), answer('back')]);
q.Q.length = 0; q.pause(false);
lost(q, 'connection_failed');
ok(q.Q[0].resume === 'network' && q.Q[0].at === clock + 30 * SEC, 'once a run goes through, the next outage starts its 24 hours over');
Date.now = realNow;

/* What counts: the app's own test for offering Try again. */
for (const [apiError, error, yes] of [
  ['no_response', 'unknown', true], ['request_timeout', 'unknown', true], ['stream_idle_timeout', 'unknown', true],
  ['computer_slept', 'unknown', true], [undefined, 'server_error', true], [undefined, 'overloaded', true],
  ['prompt_too_long', 'invalid_request', false], [undefined, 'authentication_failed', false]]) {
  q = queueWith(['next']);
  lost(q, apiError, error);
  ok(!!q.Q[0].resume === yes, (apiError || error) + (yes ? ' is tried again' : ' is not'));
}

/* A failure Claude went on past is not how the run ended. */
q = queueWith(['next']);
q.runRows([said('go'), failed('connection_failed'), answer('done after all')]);
ok(!q.Q.some((x) => x.resume), 'a failure followed by an answer is no lost connection');

/* Stopped by the person: theirs, not the network's. */
q = queueWith(['next']);
q.runRows([said('go'), { type: 'user', uuid: 'stop1', content: [{ content: { type: 'text', text: '[Request interrupted by user]' } }] },
  failed('connection_failed')]);
ok(!q.Q.some((x) => x.resume), 'a stopped run is not tried again');

/* Turned off in Settings: the queue only parks, and a waiting row is dropped. */
q = queueWith(['next'], { retryAfterNetwork: false });
lost(q, 'connection_failed');
ok(q.paused() && !q.Q.some((x) => x.resume), 'with the setting off the queue parks and adds nothing');
const settings = { retryAfterNetwork: true };
q = queueWith(['next'], settings);
lost(q, 'connection_failed');
r = q.Q[0];
ok(q.veto(r) === false, 'with it on the row may go');
settings.retryAfterNetwork = false;
ok(q.veto(r) === true && !q.Q.includes(r) && q.paused(), 'turned off while it waits: dropped, and the queue parks');

done();
