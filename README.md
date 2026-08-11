# ii-lock

A LightDM greeter theme for Linux Mint (works on Cinnamon, MATE and Xfce
editions — they all use the same LightDM + web-greeter stack).

Material-style analog/digital clock, avatar + password pill with shape
placeholders, battery indicator, session switcher and power controls.

Built for [Nody Greeter 1.6.2](https://github.com/JezerM/nody-greeter)
(an Electron fork of web-greeter).

## Preview it right now

No install needed — the theme has a built-in demo mode: if it detects no
LightDM bridge it creates a fake one (demo user, password `1234`, simulated
battery). Open `theme/ii-lock/index.html` in any browser and play with it.

## Verify with the test harness

```bash
node sim.js
```

Runs the real `js/main.js` inside a DOM stub (no dependencies, any modern
Node). Covers clock, avatar, battery, session/layout buttons, wrong-password
error handling and the full login flow. Expect `20/20 checks passed`.

## Install

```bash
# 1. Install the greeter engine (grab the .deb from the releases page above)
sudo dpkg -i nody-greeter_1.6.2_ubuntu.deb

# 2. Install the theme
sudo cp -r theme/ii-lock /usr/share/web-greeter/themes/
sudo chown -R root:root /usr/share/web-greeter/themes/ii-lock
sudo chmod -R a+rX /usr/share/web-greeter/themes/ii-lock

# 3. Point the greeter at the theme + enable battery
sudo sed -i 's/    theme: gruvbox/    theme: ii-lock/' /etc/lightdm/web-greeter.yml
sudo sed -i 's/    battery: False/    battery: True/' /etc/lightdm/web-greeter.yml

# 4. Make nody-greeter the active greeter
echo -e '[Seat:*]\ngreeter-session=nody-greeter' | sudo tee /etc/lightdm/lightdm.conf.d/99-nody-greeter.conf
```

Reboot. Type your password, press Enter once, done.

## Revert (if anything breaks)

1. Press `Ctrl+Alt+F3` (or F1-F6) for a text login
2. Log in, then:
   ```bash
   sudo rm /etc/lightdm/lightdm.conf.d/99-nody-greeter.conf
   sudo systemctl restart lightdm
   ```
3. Press `Ctrl+Alt+F7` to return to the GUI — original greeter is back.

## Notes

- The password pill has no visible text or cursor (by design) — shape icons
  appear as you type.
- `lightdm` reads `/etc/lightdm/lightdm.conf.d/` only at startup, so changing
  the drop-in requires a reboot (or `sudo systemctl restart lightdm`, which
  also kills your current session — run it from a TTY).
- If a dialog says "An error ocurred, do you want to change to default
  theme?" — answer No and test again; it means the theme emitted a console
  error (nody-greeter shows this dialog for any level-3 error).
- Battery row is hidden when no battery data exists (level -1).

## Layout

```
theme/ii-lock/     the theme itself (index.html, css/, js/, assets/)
sim.js             node-based verification harness (runs the real main.js)
```
