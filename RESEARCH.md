# Design research for Yearlight 2.0

Notes from December 2026, one part for each of eight designers. Each looked in a different world for principles, never for a layout, artwork or code to copy.
"Opened" means the page was read through a reader that summarises it. "Seen" or "result only" means only its title showed up in a search.
The names in the notes ("Pleat", "Open Day") are the designers' own names for their directions.

## Light and buildings
"Opened" = page fetched and summarised by the fetch tool. "Result only" = title seen in search results, not read.

- Opened: https://origamiheaven.com/historyofpleatedpaperpictures.htm : Pleated pictures show two or three images depending on viewing angle; slatted forerunner described 1636, paper version 1661. Principle: two pictures share one surface, and the viewer chooses.
- Opened: https://en.wikipedia.org/wiki/Saw-tooth_roof : Steep faces are glazed and turned away from the equator, for even light deep inside a building. Principle: repeat one bay and give each face its own job.
- Opened: https://jimclifford.ca/philosophical-transactions-ocr-1665-1869/articles/jstor-106893/ : Thompson (Count Rumford) saw a yellow and a blue shadow when daylight and candlelight met. Principle: a warm/cool pair reads as light and shade. (The 1794 date and Rumford name are from my own knowledge, not the fetched summary.)
- Opened: https://www.thecreativecurator.com/what-are-notches-in-sewing/ : A single notch usually marks a front piece, a double notch a back piece. Principle: small edge marks carry information without labels. Using them to count sets is my adaptation.
- Opened, little use: https://en.wikipedia.org/wiki/Theory_of_Colours : Goethe's yellow/blue polarity; the page did not describe yellow light with blue shadows.
- Opened: https://unpkg.com/@fontsource-variable/anybody@5.3.0/README.md : Anybody is OFL 1.1 with width and weight axes.
- Opened: https://github.com/marcologous/hanken-grotesk : Hanken Grotesk is OFL 1.1, weight 300 to 900, with tabular figures.
- Result only: https://en.wikipedia.org/wiki/Tabula_scalata : the general name for these pictures.
- Result only: https://www.archpaper.com/2015/04/alpine-factory-by-barkow-leibinger/ : appeared for sawtooth roofs; a modern example to look at.

Checked: main text pairs in the palette by contrast calculation, all 4.5:1 or better. Yellow on the light wall is only 1.29:1, so it always needs its dark edge. Light "before" bars are 3.69:1 on the wall: graphics only, never text.
Not checked: font file size after subsetting (120 KB is an estimate), and how the full-year sheet looks on screen.

## Instruments and maps

"Opened" means the page was fetched and read through a summarising reader, not line by line. "Seen" means only its title appeared in search results.

### Used
- **Opened.** Digitised Campbell-Stokes cards, AMT 2013: https://amt.copernicus.org/articles/6/1371/2013/amt-6-1371-2013.pdf
  Blue-green cards with pale hour marks; stronger sun burns wider, and can burn right through. Principle: position is the hour, width is the strength. Also the root of the palette and the dark version.
- **Opened.** Campbell-Stokes recorder: https://en.wikipedia.org/wiki/Campbell%E2%80%93Stokes_recorder
  One card per day, in three seasonal sets. Weakness: broken sun can look like continuous sun. Principle: one day, one card; print exact figures too, since a trace alone can mislead.
- **Opened.** Hong Kong Observatory on sunshine duration: https://www.hko.gov.hk/en/education/weather/sunshine-and-uv/00118-how-to-measure-sunshine-duration.html
  The length of the burn is the measurement, and the card is changed by hand. Principle: the record needs no second step; changing the card suggested finishing a day.
- **Opened.** Actogram: https://en.wikipedia.org/wiki/Actogram
  Days stacked on a shared clock, with a light bar, make drift and routine visible. Principle: never change the hour scale between days.
- **Opened.** Tally stick: https://en.wikipedia.org/wiki/Tally_stick
  Exchequer cuts ran from palm width (£1,000) down to a plain cut (a penny). Principle: the size of a mark carries the amount. Used for sets.
- **Opened.** Sewing pattern markings, Tilly and the Buttons: https://tillyandthebuttons.com/blogs/sewing/understanding-sewing-pattern-markings
  Several sizes are nested on one piece, each with its own line. Principle: show targets as nested outlines. Used for the muscle map.
- **Opened.** USGS report on map revision: https://pubs.usgs.gov/of/2000/of00-325/moore.html
  Photorevised features were printed in purple over the original map. Principle: keep the base and overprint only what changed. Used for comparing years. (USGS purple signalled features not checked in the field; only the overprint idea is borrowed.)
- **Opened.** Archivo on Fontsource: https://fontsource.org/fonts/archivo/about
  OFL 1.1; width axis 62 to 125, weight 100 to 900. Principle: type narrows with its column.

### Seen only, nothing taken from them
- Science Museum tally and foil, 1822: https://collection.sciencemuseumgroup.org.uk/objects/co59715/exchequer-tally-and-foil-english-1822-tally-stick
- Met Office, how we measure sunshine: https://weather.metoffice.gov.uk/guides/observations/how-we-measure-sunshine
- Actogram introduction, University of Groningen: https://opentextbooks.rug.nl/circadianbiology/?p=219

### Rejected ideas
1. A curved sunshine card as a picture on Today, with a burn line: pretty, but it repeats the block list and does no job.
2. The year as a contour map with peaks for good days: the expected "data as landscape" picture, close to the banned mountains, and hard to read by date.

### Checked and not checked
- Text contrast calculated: every text colour is at least 5.2:1 on its card and open-day colours, and text on done areas is at least 10.7:1.
- Not checked: packed size of Archivo with both axes, and whether tabular figures survive packing.
- Builder must confirm that the app stores times for blocks, focus and workouts. Items without a time cannot mark the sheet.

## Textiles and pattern
"Opened" = page fetched and read through a summarising tool. "Seen in results" = title and link only; nothing is claimed from its text.

### Opened
- https://en.wikipedia.org/wiki/Tabula_scalata : two pictures cut in strips on the sides of a ridged carrier, each seen from one angle (Zimmern example c. 1535; Kircher's term 1646). **Principle: one surface holds two states, and turning it chooses.**
- https://fashionunited.com/news/fashion/haute-couture-and-know-how-ii-the-pleats-of-atelier-lognon/2018011219141 : cloth is ironed flat, rolled in a card mould, baked 1 to 1.5 hours, cooled for a day; about 3,000 moulds. **Principle: flat before, folded after; the finished day is pressed and kept.**
- https://origamiheaven.com/historyofusingfoldedpapermouldstopleatfabric.htm : cloth is held inside a mould or between two; the page says the early history is uncertain. **Principle: plan and result take their shape from the same creases.**
- https://en.wikipedia.org/wiki/Shot_silk : warp and weft in different colours give a shifting two-tone look (e.g. turquoise shot with rose-pink). **Principle: two fixed colours make a third impression by proportion, with no gradient.**
- https://uark.pressbooks.pub/introapparelproductionworkbook/chapter/c-pattern-symbols/ : single and double notches help match pieces. **Principle: a tiny edge mark says where two things should meet.**
- https://courses.isds.tugraz.at/ivis/surveys/ss2025/ivis-ss2025-g3-survey-string-charts.pdf : string (Marey) charts plot trains over time along a route; some tools show delays. It does not explain slope or planned against actual. **Principle: time as position. The sloped "late" edge is my own extension.**
- https://lowimpact.org/madder-woad-weld-traditional-dye-plants-europe : weld gives bright yellow, madder brick red, woad (an indigo dye) blue. **Principle: a small, related dye set. The hex values are my own.**
- https://fontsource.org/fonts/anybody/about : OFL-1.1, width 50 to 150, weight 100 to 900. **Principle: type can narrow with its face instead of being cut off.**
- https://pimpmytype.com/font/atkinson-hyperlegible-next/ : free and open source, variable weight, made for low-vision reading; does not mention tabular figures. **Principle: clear letterforms for small text.**
- https://wiki.mobiusconsortium.org/wiki/Special:Version/License/The_Atkinson_Hyperlegible_Next_Font : SIL OFL 1.1, with "ATKINSON" and "HYPERLEGIBLE" as reserved names. **Use: licence confirmed; a cut-down copy may count as a modified version, so give the embedded family another name.**

### Seen in results only
- https://www.homofaber.com/en/artisans/atelier_lognon-textile_pleating-paris : Atelier Lognon profile. **Use: more on pleat types.**
- https://tillyandthebuttons.com/blogs/sewing/understanding-sewing-pattern-markings : pattern markings guide. **Use: more on notches.**

### Checked and still open
- Contrast calculated: ink on page 12.0 light, 13.9 dark; ink on rose 6.7 / 5.8; dark ink on yellow 8.5 / 9.6; quiet text on page 5.8 / 7.5; red on page 6.1 / 7.8. Quiet text and red fail on some faces, so neither goes there.
- In light mode rose and yellow differ by only 1.3:1, so the ink ridge between them is required.
- Not checked: font subset sizes, tabular figures in either font, and drawing speed of 365 pleats.

### Rejected first
A woven row per day and a quilt of day squares: both are ordinary heatmaps in costume.

## Signs and sports graphics

"Opened" = page fetched and read through a page-reading tool. "Seen" = only listed in search results; content not read.

### Opened
- https://en.wikipedia.org/wiki/Photo_finish : The camera watches one line only, so left to right is time, not space. Borrowed: a fixed line, and a picture built slice by slice.
- https://mutcd.fhwa.dot.gov/htm/2009/part3/part3a.htm : US road-marking manual, 2009 edition (the 11th edition is newer; not read). Solid lines discourage or prohibit crossing, broken lines permit it, and width shows emphasis. Borrowed: solid edge = fixed time, broken edge = movable.
- https://en.wikipedia.org/wiki/Actogram : One row per day on a 24-hour axis makes drifting rhythms visible beside a light-dark bar. Borrowed: stacked days on one hour scale with daylight behind. (We turn it: days run across, hours run down.)
- https://www.ltrr.arizona.edu/skeletonplot/plotting.htm : Narrow rings get longer marks; normal rings are left blank. Borrowed: when comparing years, mark only what is unusual.
- https://www.ltrr.arizona.edu/skeletonplot/introcrossdate.htm : Overview page: a sample is matched by pattern against a reference record. Borrowed: put two years on one shared date axis.
- https://ixdf.org/encyclopedia/bifocal_display.html : (first part of a long page) Spence and Apperley's display keeps one region in full detail and squeezes the sides, with continuity across the boundary. Borrowed: wide today, thin past, same vertical scale.
- https://fontsource.org/fonts/national-park/about : National Park is OFL 1.1, one variable file (200 to 800, about 156 KB as TTF), inspired by routed signs at Rocky Mountain National Park; lists equal-width figures. Borrowed: sign lettering that stays warm and clear.

### Seen in search results only
- https://gml.noaa.gov/grad/solcalc/solareqns.PDF : NOAA solar equations, a likely basis for working out sunrise and sunset offline.
- https://faculty.cc.gatech.edu/~stasko/7450/Papers/bederson-tochi04.pdf : DateLens, a fisheye calendar for small screens. This is prior art for squeezed calendars: worth a check so the layout stays our own.
- https://www.iconeye.com/?p=11163 : result for Omega's photo-finish camera; not used for any claim.

### Checked and still to check
- Contrast calculated: every text and category colour reaches at least 4.5:1 on ground, night and daylight, in both themes; so does text on solid blocks and on the yellow tag. Pale block tints are not fixed yet and need checking.
- Not checked: the font file itself (download was blocked here). Confirm the equal-width figures survive subsetting, and the final file size.
- Daylight needs a location. Ask for a city once, or leave the band out; do not guess.

## Print and colour

Opened = page fetched and read (as a summarised page). Seen = search result only.

### Print and colour
- Opened. College for Creative Studies, Registration & Trapping: https://campus.collegeforcreativestudies.edu/imaging-center/2021/06/22/registration-trapping/ : each colour is a separate pass and alignment is often imperfect; make the offset deliberate and always overlap so no gap appears.
- Opened. Otis College, Albers' Interaction of Color sample plates: https://otis.libguides.com/special_collections/interaction_of_color/sample_plates : Plate XI makes opaque colour look transparent through a middle mixture; a flat third colour is enough, no blending needed.
- Seen. MICA, The What and How of Risograph Printing: https://www.mica.edu/campus-life-and-resources/places-and-spaces/maker-spaces-fabrication-studios/printmaking-studio/risograph-file-prep/ : background on layered inks; no claim taken from it.

### Tide measurement
- Opened. VIMS, How to read a Tidewatch Chart: https://www.vims.edu/bayinfo/tidewatch/how_to/index.php : predicted, observed and the difference share one chart; show the gap, not just two numbers.

### Medieval accounting
- Opened. London Museum, Tally stick: https://www.londonmuseum.org.uk/collections/v/object-71971/tally-stick/ : a notched stick was split and the halves fitted together at audit; matching two records is itself the check.
- Seen. Science Museum Group, Medieval Exchequer Tally Sticks: https://collection.sciencemuseumgroup.org.uk/objects/co60506/medieval-exchequer-tally-sticks : object reference only.

### Dressmaking
- Opened. Classic Cool Sewing, Decoding a Vintage Pattern from 1947: https://classiccoolsewing.substack.com/p/decoding-a-vintage-pattern-from-1947 : flat schematic pieces with printed labels and front/back views; a body can be explained as separate named shapes.

### Fonts
- Opened. Anybody: https://fontsource.org/fonts/anybody/about : OFL-1.1, width 50-150, weight 100-900, upright variable TTF 197 KB.
- Opened. Atkinson Hyperlegible Next: https://fontsource.org/fonts/atkinson-hyperlegible-next/about : OFL-1.1, weight 200-800, upright variable TTF 112 KB.

### Own calculation
- Contrast from the hex values. Light text on sheet 13.1, yellow 10.8, pink 7.2, orange 5.5. Dark: white on expected 4.8, on happened 5.4; dark text on both 6.3. Not yet tested in a rendered page.
- Light orange is yellow multiplied by pink; dark coral is the two dark colours screened.

## Games and objects

"Opened" = page fetched and read (as a summary). "Results" = seen only as a search result.

| Source | Status | Principle |
|---|---|---|
| https://si.edu/es/object/termatrex-card-punch:nmah_1214016 | Opened | One card per characteristic, one fixed position per item; stack cards and light shows the items that have them all. The signature. |
| https://patents.google.com/patent/US2795705 (Optical coincidence devices) | Results | Shows the stacking method was a wider family, not one product. |
| https://www.studiomatrx.org/architecture-canon/notre-dame-du-haut-ronchamp | Opened | Openings of many sizes in one thick wall; small outer aperture, coloured glass. Size and colour of the opening do the work, the wall stays plain. |
| https://en.wikipedia.org/wiki/Cribbage | Opened | Holes grouped in fives; the rear peg keeps the previous total. Used for sets, and the "last time" notch. |
| https://en.wikipedia.org/wiki/Cuisenaire_rods | Results | Length stands for number (general knowledge, page not read). Used for block length. |
| https://si.edu/object/cuisenaire-rods%3Anmah_694608 | Results; fetch failed | Same as above. |
| https://www.si.edu/object/punch-marks-railroad-conductors-world:nmah_523985 | Opened | Conductors' punch marks were collected. The page says nothing about shapes, so I dropped the idea of a hole shape per habit; it would also stop holes lining up. |
| https://www.nps.gov/museum/exhibits/stea/community/occupation/conductor/stea-3269-punch.html | Opened | Nothing usable. |
| https://fontsource.org/fonts/anybody/about | Opened | Anybody: OFL 1.1, width axis 50 to 150, weight 100 to 900. |
| https://fontsource.org/fonts/atkinson-hyperlegible-next/about | Results | Atkinson Hyperlegible Next: made for legibility. Confirm the OFL file and the packed size when embedding. |

### Ideas rejected
1. Coloured wooden rods as time blocks: a normal calendar with a toy skin. Only "length is the number" survived.
2. Advent doors, one per day: a surprise once, a chore for years, and it hides information.
3. A round year dial or watch cam with score as radius: familiar radial chart, hard to compare across dates.

### Contrast, calculated
- Text on card: 8.0:1 or better in light, 10.3:1 or better in dark.
- Dark text on lit slots: 10.8:1 or better in light, 7.7:1 or better in dark. Use #1B1E20 (light) and #14160F (dark).
- Lit hole against its card: 5.7:1 or better in light, 4.8:1 or better in dark, for all twelve month colours.
- Dark theme cards sit only about 1.5:1 above the table, so controls need their own visible outline.
- Not calculated: the blue and coral rings in the two-year view. The stripe pattern carries the meaning without colour.

All twelve light colours, January to December:
- Light: #CFE4F2 #D6E7DC #DDEBB8 #EDEF9E #FAEB8C #FFE07A #FFD27A #FFC98A #FFC3A0 #F9C6BC #E6CFDC #D3D8EE
- Dark: #9FBFD3 #A9C4B2 #B4C78A #C8C972 #D8C564 #E2B957 #E3AA58 #E1A067 #DD9A7C #D19C95 #BBA2B4 #A5ADCB

### Build notes
- Overlap is calculated from data: draw the smaller opening, dim the rest. No blend modes, nothing running when idle.
- "The day after" shifts by date, not by grid position, so month ends stay right.
- The sentences describe days that went together. They must not claim one caused the other.

## Seasons and living things

"Opened" = page text fetched through a reader tool and summarised. "Seen in results" = title and link only; the principle is my own general knowledge, not checked on that page.

### Living things
- Opened: https://pmc.ncbi.nlm.nih.gov/articles/PMC2529231 (Begonia heracleifolia, red and green undersides). Borrowed: a leaf's underside can have its own colour. The study found no support for the idea that red undersides bounce red light back in, so the design makes no such claim.
- Seen in results: https://pmc.ncbi.nlm.nih.gov/articles/PMC11171972 (comparing leaf surfaces in Tradescantia). Borrowed: the two faces of one leaf are worth reading as a pair.
- Opened: https://uu.se/en/linnaeus-garden/our-plants-and-attractions/our-plants/linnaeuss-floral-clock (43 plants ordered from about 3 am to 8 pm). Borrowed: the day is one ordered run of things opening, not a grid of equal cells.
- Seen in results: https://www.gardenguides.com/131865-leaf-shape-identification (leaf shape guide). Borrowed: name a shape by its outline and where it is widest.

### Record keeping
- Opened: https://en.wikipedia.org/wiki/Tally_stick (notched stick split into stock and foil). Borrowed: two halves of one record, compared by joining them; a bigger amount gets a wider cut.
- Seen in results: https://collection.sciencemuseumgroup.org.uk/objects/co59715/exchequer-tally-and-foil-english-1822-tally-stick (a surviving pair). Borrowed: the pair is the object, not either half.

### Statistics
- Opened: https://davidrumsey.com/maps1130257-29197.html (Walker, Statistical Atlas, 1874, population by age and sex). The page text does not describe the layout, and I did not view the chart image.
- Seen in results: https://ined.fr/en/glossary/population-pyramid. Borrowed: two groups back to back around one axis, on one scale.

### Vision research
- Opened (first 100,000 of 120,000 characters): https://www.mdpi.com/2073-8994/2/3/1510/xml (review of symmetry detection). Borrowed: near-vertical symmetry stands out most, detection is possible at 100 ms or less, small deviations are easily picked up, and what lies near the axis matters most. This is about simple test patterns, not planners, so the 3-second reading still needs testing.

### Textile
- Opened: https://khinkhwab.com/blogs/news/ajrakh-block-print-natural-dye (a seller's article). Borrowed: cloth printed on both faces in exact register, so alignment itself is the quality.

### Typeface
- Opened: https://fontsource.org/fonts/commissioner/about (OFL-1.1; flare, weight, volume and slant axes; full file 712 KB). It must be subset, with unused axes removed, to fit the limit.
- Opened: https://pimpmytype.com/font/commissioner/ (suited to headings, long text and interfaces). Fixed-width figures are not mentioned, so the design uses fixed slots for numbers.

### Ideas rejected first
- Year as tree rings or a sunflower spiral: expected, and hard to find a date in.
- A plant that grows as tasks are ticked: decoration, and it punishes missed days.
- One pressed leaf per day on a sheet: pretty, but only a heat map with nicer cells.

## Planners, training apps and what people complain about

**[opened]** = read through a page reader that summarises. **[seen]** = appeared in search results only.
"Principle" is my design reading, not a claim made by the page.

### Sources for the visual world
- [opened] Peek-a-boo card patent: https://patents.google.com/patent/US3186111A/en
  One card per feature, one fixed position per item. Stack them and more light means more matches. **Principle:** stacking replaces a search form.
- [seen] Optical coincidence devices: https://patents.google.com/patent/US2795705
  Same family of tools. **Principle:** a position keeps its meaning on every sheet.
- [opened] Organ book music: https://en.wikipedia.org/wiki/Book_music
  Holes in folded thick cardboard choose the notes. **Principle:** one strip can be both plan and record.
- [opened] Barrel organ notes: https://www.oocities.org/buskingmusic/educn.htm
  Slot position sets the start; slot length sets how long a note lasts. **Principle:** draw time blocks as slots by the clock.
- [opened] Dutch street organ: https://hackaday.com/2026/02/18/inside-a-dutch-street-organ-the-art-of-mechanical-music-making
  Each hole triggers one thing. **Principle:** one mark, one action.
- [opened] Jaali, mashrabiya, cobogó: https://www.archdaily.com/1040651/jaali-mashrabiya-cobogo-the-lightest-skins-in-architecture
  The ratio of solid to open is tuned to filter light. **Principle:** the size of the opening is the value.
- [opened] Conductors on ticket punches: https://cs.trains.com/trn/f/111/t/44067.aspx
  Each conductor's punch shape is meant to be unique, so it identifies them. Forum source. **Principle:** shape tells you the kind of mark without colour.
- [opened] Punch marks collection: https://www.si.edu/object/punch-marks-railroad-conductors-world:nmah_523985
  Four cards of conductors' marks collected on travels. **Principle:** a used card becomes a record worth keeping.
- [opened] Instrument Sans: https://github.com/Instrument/instrument-sans
  SIL OFL 1.1, width 75-100, weight 400-700, tabular figures. **Principle:** one family can do every job.

### What people complain about
- **Overdue piles and noise.** A writer avoided TickTick after overdue tasks were bundled into one daily notice, and found the screen cluttered. Todoist's useful settings were buried. Streaks and constant notices bothered them across apps. [opened] https://www.androidauthority.com/productivity-apps-failed-3639859/
  Answer: missed blocks stay plain, and finishing the day asks once.
- **Lost tasks and extra steps.** Sunsama reviewers mention tasks archived after rolling over four times and then forgotten, reopening a task to add subtasks, awkward view switching and price. Some reviews are old. [opened] https://www.capterra.com/p/145616/Sunsama/reviews/
  Answer: nothing disappears without a choice.
- **One miss wipes out weeks.** A developer describes streak counters making them quit, and cites Lally et al. (2010) that one missed day did not matter significantly. They sell an alternative, and I did not open the study. [opened] https://dev.to/22gstudios/streak-apps-taught-me-one-missed-day-undoes-six-weeks-the-science-says-it-doesnt-so-i-rebuilt-my-53ol
  Answer: every open day stays open; no streak counter.
- **Fear of losing data, and confusing marks.** Loop's FAQ covers backups, resets, skip dashes and habits that seem to vanish when ticked. A maintainer's FAQ, not user reviews. [opened] https://github.com/iSoron/uhabits/discussions/689
  Answer: done items stay in place, and the year can be saved as a file.
- **Gym logging.** One comparison praises Strong for loading earlier weights and starting rest automatically, finds Hevy slightly slower because of navigation, and notes Strong's limit of three free routines. It says neither shows weekly sets per muscle; the page contradicts itself elsewhere, so treat that with care. [opened] https://repreturn.com/strong-app-vs-hevy/
  Answer: one tap accepts last time and starts rest; weekly sets are always visible.
- **Bullet Journal upkeep.** People name copying tasks forward, decoration pressure, endless lists and no clear long-range view. [opened] https://www.metafilter.com/191840/Why-didnt-bullet-journalling-work-for-me
  Answer: no copying or decorating, and the year is one page.
- **Hobonichi: empty space.** One owner used less than half of each daily page and missed a weekly layout. [opened] https://productivehappiness.substack.com/p/why-i-regret-buying-the-hobonichi
  Answer: empty hours fold and unlogged days are only a pinprick.
- **Structured: not established.** Reviews appeared in results, but the one I tried redirected and I did not read it. No complaint is claimed. [seen] https://www.saner.ai/blogs/structured-review

### Feature ideas
I did not find these in the pages above. That is not proof that no app has them.
1. **Lay sheets together.** Pick up to three habits, or "days over 70", and see the days they share with one plain sentence. It says "often together", never "because of".
2. **Your real lengths.** Type "deep work 9 to 11" and it says "This usually takes you 35 minutes longer. Leave room?" It uses only your own finished blocks, after at least five.
3. **Fit what is left.** At 4 pm, one button fits the remaining plan into the hours you have, using short versions you wrote yourself ("gym: two lifts"). It shows the change before you accept.
4. **Tape over days.** Mark a trip, illness or rest in one drag. Those days leave the averages, and habits and workout targets adjust for that week.
5. **A year you can keep.** Save the year as one file that opens in any browser and prints as a poster. The same file loads back in as a full backup.
