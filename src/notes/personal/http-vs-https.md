# HTTP vs HTTPS

HTTPS is HTTP sent through TLS. TLS adds three main security principles:

- **Privacy**: no one except your browser and the server can read the content.
- **Integrity**: no one can change the content without it being noticed.
- **Authentication**: proof that you are talking to the real owner of the domain.

HTTPS is important because, over HTTP, all the content of the page you are trying to access is plainly visible. Anyone who intercepts the traffic can read the same content you see on the page, as well as anything you send, such as passwords, and can even change it.

## Practical example

You fill in a form on a website:

```
Email:    ana@example.com
Password: MyDog2026!
```

Over HTTP, a man in the middle can see:

```
POST /login HTTP/1.1
Host: example.com
Content-Type: application/x-www-form-urlencoded

email=ana%40example.com&password=MyDog2026%21
```

Over HTTPS, they only see the destination and encrypted data:

```
Destination: 203.0.113.10 (example.com), port 443
Data: 17 03 03 00 9a 4f c2 81 e7 5b 0d 93 a8 1e 66 d4 ...
```

## What happens when you connect to a website over HTTPS

1. Your browser connects to the server and the TLS handshake begins.
2. Both sides exchange temporary public keys and compute the same shared secret (usually through the Diffie-Hellman key exchange), which is never sent.
3. The server sends its certificate and proves it holds the matching private key for the website you want to access. The certificate is a document you can view in your browser (the icon to the left of the address), signed by a Certificate Authority, which is basically a trusted organization that checks that whoever requests the certificate controls the domain.
4. Your browser now checks the CA, the domain, the expiry date and that proof.
5. After the whole handshake, both sides use symmetric session keys, derived from the shared secret, to encrypt and authenticate all the data.

## Summing up the keys used

- **Certificate**: links the domain to a public key. Lifetime: from weeks to months.
- **Server's private key**: proves the server's identity. Lifetime: often replaced at renewal.
- **Session keys**: protect the actual data. Lifetime: one connection.

## Reconnections

After the first full handshake, the server gives the browser a session ticket linked to a secret they both share. When the browser reconnects, it uses this ticket instead of checking the certificate again, which makes the handshake shorter. New session keys are still created. If the ticket has expired, a full handshake is done.

## HTTP to HTTPS (HSTS)

If the first visit uses plain HTTP, the server normally redirects the browser to HTTPS. That first request is not encrypted, so an attacker could intercept it and keep the user on HTTP (SSL stripping).

To prevent this, the server sends the HSTS (HTTP Strict Transport Security) header in its HTTPS response. The browser remembers it and, for a set period, uses only HTTPS for that site. The first visit is still exposed unless the site is on the HSTS preload list, which is built into browsers.
