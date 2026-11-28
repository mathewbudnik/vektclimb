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
