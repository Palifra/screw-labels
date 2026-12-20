# Where the sizes come from

Checked on 19 December 2026. The addresses are in the `sources` field of every type, in `src/core/catalog.ts` and `src/core/catalog-extra.ts`.

| Type | Sizes | Lengths |
|---|---|---|
| DIN 912, 933, 7991 | Böllhoff, confirmed with fasten.it | fasten.it, commercial lengths |
| DIN 931 | Böllhoff, confirmed with fasten.it (20 December 2026) | fasten.it, commercial lengths |
| ISO 7380 | fasten.it (ISO 7380-1) | fasten.it, commercial lengths |
| DIN 603 | Böllhoff (M5–M16), confirmed with fasten.it | fasten.it, commercial lengths |
| DIN 975 | fasten.it (pitch from DIN 976-1) | fasten.it: 1, 2 and 3 m |
| DIN 6921, 7985, 965, 913, 916, 84, 963, 7984, 6912 | fasten.it | fasten.it, commercial lengths |
| DIN 6923, 6334, 127, 6798, 440 | fasten.it | none |
| DIN 1587, 557 | fasten.it, height of the hexagon from FreeCAD Fasteners | none |
| DIN 315 | FreeCAD Fasteners | none |
| DIN 471, 472 | fasten.it | none |
| DIN 94, 7, 1481 | fasten.it | fasten.it, commercial lengths |
| DIN 580, 582 | fasten.it; height of DIN 580 from Elesa | none |
| DIN 444 | fasten.it, confirmed with Böllhoff | fasten.it, commercial lengths |
| DIN 741 | fasten.it | none |
| Wall plug | fischer DuoPower and SX Plus | the same |
| Hammer-in plug, frame plug, cavity anchor | fischer Hammerfix N-S, SXR, HM | the same |
| Wedge anchor, drop-in anchor | fischer FBN II, EA II | the same |
| DIN 571 | Böllhoff, confirmed with fasten.it | Böllhoff, what is on offer |
| Chipboard screw, washer head | SPAX Professional Catalogue 2025 | the same catalogue, up to 200 mm |
| DIN 7981, DIN 7982 | fasten.it | fasten.it, commercial lengths |
| DIN 7504-K | Böllhoff, confirmed with fasten.it | Böllhoff, what is on offer |
| DIN 934 | a copy of the table from DIN 934, and what McMaster offers | none |
| DIN 985, DIN 125, DIN 9021 | fasten.it | none |

Rare sizes in between (7, 14, 18, 22, 28, 75, 170 and 190 mm for metric screws) are left out. Enter them as an own length.

The sizes from M14 to M30 are from the same sources. Those that the tables do not have are left out: DIN 7991 M18 and M22 (no lengths), DIN 9021 M22 and M27, and ISO 7380 above M12.

## Wall plugs and anchors

- Where the sources give different depths for a wall plug (10×50: 60 or 70, 12×60: 70, 80 or 90), the larger one is used.
- “Depth” of a hammer-in plug, a frame plug and a wedge anchor is the depth through the part (h2 at fischer). “Thickness” is the largest one for the standard depth of the anchor.
- HM 4×54 is left out, because fischer gives a hole for it that is shorter than the plug. Not all versions of HM and EA II were read. FBN II 16/200 is longer than 300 mm.
- For the drop-in anchor, the page of fischer gives no depth of the hole.

## Eyes and clips

- No load is printed on the label. It holds only for marked bolts and nuts, and it depends on the angle.
- DIN 741 is withdrawn and is not for lifting loads. EN 13411-5 is.
- The table for DIN 741 at fasten.it gives its sizes by letters that it does not explain. Height, distance and width were read from the drawing, and they serve only the picture.
- DIN 444 has no M27 and M30, because there are two sizes for the eye.

## Not confirmed by a table

- Key size of DIN 1587: from the edition of 2014 (M10: 16, M12: 18, M14: 21). Older ones have 17, 19 and 22.
- Key size of DIN 6921 above M10: from the edition of 1983 (M12: 16). Bolts after EN 1665 have 18.
- The slot width of DIN 84 and DIN 963 is the nominal one (the smallest in the table, less 0.06 mm).
- The partial thread of DIN 7991 is 2d + 6.
- The materials of most types are what shops usually offer. They were checked in the sheets of Böllhoff only for DIN 912, 933, 931, 7991, 571, 934 and partly 985 and 9021. The mark “8.8 black” is also the usual one, not from a sheet.
- The lengths of DIN 912 M18 and M27 are those of the next larger size (M20 and M30).
- The height of DIN 934 nuts above M12 is from Böllhoff. For M16 (14.8) and M18 (15.8), fasten.it gives the heights of ISO 4032.
- A carriage bolt with teeth under its head, with a slot or with a cross is not DIN 603, so its label has no standard. Head and lengths are from DIN 603; the teeth and the slot serve only the drawing.
- The bit for a carriage bolt with a cross is after DIN 7985 and ISO 7045 (fasten.it): PH2 for M5, PH3 for M6, PH4 for M8 and M10. There is no cross above M10.
- The height of the head of chipboard and washer head screws. SPAX does not publish it, so it is calculated or estimated. It affects only the drawing.
- PZ3 for a 6 mm chipboard screw. Other makers usually have it, the SPAX catalogue of 2025 does not.
- TX20 for DIN 7981 of 3.9 mm. It is from the table for DIN 7982, because ISO 14585 has no 3.9 mm.
