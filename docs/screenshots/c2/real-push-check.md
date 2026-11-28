# C2 half 1: real push check (27 Nov 2026, local)

The browser pane blocks notifications, so the send path was checked against a local receiver that holds a real P-256 key pair and auth secret and decrypts the body (RFC 8291).

1. Subscription row for Loop Tester (home gym memorial) pointing at the receiver.
2. Cron run 1 (`/cdn-cgi/handler/scheduled`): baseline. 1 item recorded, nothing sent.
3. New set inserted at memorial. Cron run 2 delivered and decrypted:

```
{"path":"/push/loop","ttl":"86400","enc":"aes128gcm","vapid":true,"delimiter":2,"payload":{"title":"VEKT","body":"New set on South Slab","url":"/?gym=memorial","tag":"new_set:memorial"}}
```

4. Cron run 3: nothing new (still 1 delivery).

Test rows removed afterwards. Not verified: a notification shown by a real browser or iPhone, and the tap opening the page.

# C2 half 2: instant nudge check (28 Nov 2026, local)

Same local receiver, against the loop worker on local D1 (migrations 0018 and 0019 applied locally). A test player "Push Victim" (home gym memorial, quiet hours off, already baselined) with one subscription pointing at the receiver. Loop Tester signed in at loop.localhost:5190.

1. A `lost` layer_events row for Push Victim on Right Cave, taken by Loop Tester, then Loop Tester posted a log. The log route's nudge pushed within the request's waitUntil, no cron involved:

```
{"path":"/push/victim","ttl":"86400","enc":"aes128gcm","vapid":true,"delimiter":2,"payload":{"title":"VEKT","body":"Loop Tester took Right Cave","url":"/?gym=memorial&wall=memorial-w9572","tag":"wall_taken"}}
```

2. A second take (West Slabs) a minute later, then another log: nothing sent (the nudge holds wall pushes for 10 minutes after the last one).
3. Cron run (`/cdn-cgi/handler/scheduled`): sent the held take:

```
{"path":"/push/victim","ttl":"86400","enc":"aes128gcm","vapid":true,"delimiter":2,"payload":{"title":"VEKT","body":"Loop Tester took West Slabs","url":"/?gym=memorial&wall=memorial-w9571","tag":"wall_taken"}}
```

4. Cron run again: nothing new (2 deliveries in total). This is the real-D1 proof that `batch()` reports `meta.changes` per statement, which the claim depends on.
5. Opening each push URL in the browser pane at 390 px and desktop opened that wall's sheet, framed the wall above or beside it, and dropped `wall=` from the address (`half2-wall-390.jpg`, `half2-wall-desktop.jpg`).

Test rows removed afterwards, except the two `layer_events` rows (that table is append-only; Push Victim is marked deleted). Not verified: a notification shown by a real browser or iPhone (the browser pane blocks notifications and service workers), and the one-time ask in a live browser (checked in Playwright only: `half2-ask-*.png`).
