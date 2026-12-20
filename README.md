# Screw Labels

Pick a screw, nut or washer and print a label for its box on a Zebra label printer. From the computer, a tablet or a phone.

[Македонски](docs/README.mk.md)

![Labels for screws, nuts, wall plugs and anchors in four languages](docs/images/labels.png)

- **49 types in more than 3500 sizes:** metric, wood and sheet metal screws, carriage bolts, threaded rods, nuts, washers, wall plugs, anchors, circlips, pins, eye bolts and rope clips, with key size, pitch and drill size from the standards.
- **Fast:** type `m8x40 933`, press Enter to choose and Enter to print. The labels you print most are one tap away.
- **Three label sizes:** 50×25, 50×30 and 50×50 mm, at 203 or 300 dpi. The preview is exactly what is printed.
- **Four languages:** English, German, Macedonian and Serbian, for the program and, separately, for the labels.
- **Unknown screw?** Lay it on the screen and compare it at natural size.
- **DXF:** download any part as a drawing with dimensions, for a CAD program.
- **Private:** it runs on your own computer, without an account and without the internet.

![The program on a computer](docs/images/desktop.png)

> [!IMPORTANT]
> This is a beta version. Printing is tested with a simulated printer, and not yet confirmed on a real one. If you try it, please [tell us how it went](https://github.com/Palifra/screw-labels/issues/new?template=printer.yml), also when everything worked.

## Install

The first time, the program asks for the language and then for the printer. Install a new version over the old one; the settings and the history stay.

### Windows 10 and 11

Download and run **[ScrewLabels-Setup.exe](https://github.com/Palifra/screw-labels/releases/latest/download/ScrewLabels-Setup.exe)**. Nothing else is needed.

- Open the program from the Start menu. It starts by itself when you sign in, without a window.
- Windows may warn about an unknown publisher, because the installer is not signed: choose “More info”, then “Run anyway”.
- The option for phones and tablets asks for an administrator, because it opens port 4912 in the firewall. Only for networks marked as private, and only for devices in the same network.
- To remove it: Settings → Apps. The settings and the history stay in `%LOCALAPPDATA%\ScrewLabels`.

### Linux and Raspberry Pi

A 64-bit system with systemd is needed. Run this without `sudo`:

```bash
curl -fsSL https://github.com/Palifra/screw-labels/releases/latest/download/install.sh | bash
```

It installs a service of your user, `screw-labels`. The same command updates it.

- Status: `systemctl --user status screw-labels`
- Settings, history and log: `~/.local/share/screw-labels`
- To remove it, end the same command with `bash -s -- --uninstall`
- If there is a firewall, allow port 4912 from the home network only.

### Docker

On Linux only, because the program must see the home network itself. Download [compose.yaml](compose.yaml) and run in the same folder:

```bash
docker compose up -d
```

### Options

| Variable | Meaning |
| --- | --- |
| `SCREW_LABELS_ALLOW` | Addresses of devices in another network, for example over a VPN, separated by commas |
| `SCREW_LABELS_PORT` | Another port in place of 4912 |
| `SCREW_LABELS_DATA` | Another folder for the settings and the history |

With the Linux service, run `systemctl --user edit screw-labels`, enter this and restart the service:

```ini
[Service]
Environment=SCREW_LABELS_ALLOW=192.168.50.11
```

## Printers

Any Zebra printer that understands ZPL and prints labels 50 mm wide should work. It is made for the ZD420t and the GK420t, with a ribbon.

- **Network printer:** Settings → Add printer → enter its IP address. The resolution is detected.
- **USB printer, on Windows only:** install the Zebra driver first. Then Settings → Add printer → Connection: USB, and choose it from the list.

Choose the roll that is in the printer and print a **test label**. Its frame should be 1 mm from every edge and its ruler 40 mm long. If the frame is off, enter a shift in millimetres: positive is right and down.

Reserve the address of the printer and of the computer in your router, so that they do not change.

## Phone and tablet

<img src="docs/images/phone.png" alt="The program on a phone" width="260" align="right">

Scan the QR code in Settings. If the page does not open, check on the computer that:

- access from phones was chosen during the installation; if not, run the installer again
- the network is marked as private in Windows (Settings → Network)
- the phone is in the same network, and not in a guest network

There is no password: **everyone in your home network can print and change the settings.** Devices outside it are refused, and so are VPN connections, unless you allow them. Do not open the port to the internet.

<br clear="right">

## When something does not work

- Nothing is printed while the computer sleeps or is switched off.
- When the roll runs out in the middle of a series, the rest is cancelled and the message tells how many are left.
- After changing the zoom of the browser, calibrate the screen again before comparing at natural size.
- The reason for an error is in `screw-labels.log`, in the folder with the settings.

## The sizes

Where they come from, and which ones are not confirmed, is in [docs/catalog-sources.md](docs/catalog-sources.md). They are for labelling boxes. Do not use them for calculations, for lifting loads or in place of the standard.

## Contributing

Sizes, types, languages, fixes and reports are all welcome. [CONTRIBUTING.md](CONTRIBUTING.md) explains how to add each of them and how to run the program from the code. The German and Serbian texts still need a check by a native speaker.

## Licence

[MIT](LICENSE). The labels use [Fira Sans](https://github.com/mozilla/Fira) (OFL 1.1) and the QR code is made with [qrcode](https://github.com/soldair/node-qrcode) (MIT).

This project is not connected with Zebra Technologies, fischer, SPAX or any other maker named here. The names belong to their owners.
