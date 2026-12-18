# Serial Vapist

Every puff is evidence. A free phone app to count your vape puffs and cut down.

**Use it:** https://destroyeraman1.github.io/serial-vapist/
On iPhone, open it in Safari, tap Share, then **Add to Home Screen**.

It:

- asks what you vape (pick it from drawings: type, colour, flavour, strength, size, price),
  or scan a photo of your vape to fill it in
- counts every puff with one tap, and shows nicotine, money and how full your device is
- shows your guess vs your real number
- gives a "lung weather" check, a recovery clock, a symptom check and a breath-hold test
- builds a week-by-week plan to cut down, with a nicotine step-down and steps to follow
- has a Craving SOS breathing screen

Plain HTML, CSS and JavaScript. No packages, no build step. Your puffs, plan and settings
are saved only in the browser on your phone (localStorage). There are no accounts and no server.

Photo scan: the basic scan reads the text on the photo right on your phone (the text reader is
downloaded from jsDelivr the first time). If you add your own free Google Gemini key in Case
file, the photo is sent to Google Gemini to recognise the vape. The key stays on your phone and
is never put in backups.

## Run it

In VS Code press **F5** (pick "Run Serial Vapist"). It opens http://localhost:5080.

Or in a terminal: `node server.js`

To open it on a phone on the same Wi-Fi, pick "Run Serial Vapist (open on phone, same Wi-Fi)"
and open the address it prints on your phone.

Not medical advice: the lung score and nicotine numbers are rough estimates.
