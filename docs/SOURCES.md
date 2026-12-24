# Where the scales and rhythms come from

Noctave has ready-made scales and rhythm cycles from many places. They are starting points, not rules. **Real practice varies**: players move notes by ear, a teacher in one city places a note differently from one in the next, and every gamelan is tuned as its own set. Use `scale mine: ...`, a Scala file, or cents on single notes for a tuning you know better.

No player of these traditions has checked this page.

| Scales | Taken from | Checked |
| --- | --- | --- |
| Western modes, `blues`, `hirajoshi`, `insen` | Common textbook forms in twelve equal steps | Not looked up |
| Arabic maqam: `rast` `bayati` `hijaz` `saba` `sikah` `huzam` `ajam` `nahawand` `kurd` `nikriz` `suznak` `husayni` `jiharkah` `hijazkar` `nawaathar` | The usual written form, rounded to quarter tones | The quarter-tone values of Rast and Suznak against [Ableton's maqam guide](https://tuning.ableton.com/arabic-maqam/maqam-guide), and the first notes of the families against [Wikipedia](https://en.wikipedia.org/wiki/Arabic_maqam). The other note lists are textbook forms I did not find on a page I could read. The same guide measures the third of Rast from 342 to 356 cents, and says that the second of Bayati is lower than the third of Rast. |
| Turkish makam: `turkishrast` `ussak` `huseyni` `turkishhicaz` `kurdi` `buselik` `cargah` `segah` `karcigar` | The Arel-Ezgi-Uzdilek theory: steps of 1, 4, 5, 8, 9 and 12 commas, of which 53 make an octave | The sizes of the steps against [Wikipedia](https://en.wikipedia.org/wiki/Turkish_makam). Which steps follow each other in each makam is from the theory as it is usually taught; I found no page with the lists that I could read. Players are known to leave this theory in several makams, among them Uşşak and Saba, so there is no `saba` in commas here. |
| Persian dastgah: `shur` (also `nava`) `homayun` `mahur` `persiansegah` `chahargah` | Cents in table 1 of a [paper at ISMIR 2011](https://archives.ismir.net/ismir2011/paper/000063.pdf), which names Karimi's radif and Farhat | The numbers are that table's. For Segah and Chahargah it does not start on the note where the melody rests, so they are turned to start there: my reading, with the [notes on Wikipedia](https://en.wikipedia.org/wiki/Dastgah) as a guide. Farhat found neutral steps from 125 to 170 cents, and says that they are not fixed. |
| North Indian: `bilaval` `yaman` (`kalyan`) `khamaj` `bhairav` `kafi` `asavari` `bhairavi` `purvi` `marva` `todi`, and `bhupali` `malkauns` | The notes of the ten thats, with the usual ratio for each swara | Notes against [Wikipedia](https://en.wikipedia.org/wiki/Thaat), ratios against [Swarganga](https://www.swarganga.org/articles/swar). `bhupali` and `malkauns` were not looked up. A raga is more than its notes: ways up and down, resting notes and slides are for you to write. |
| `slendro` | 0, 231, 474, 717, 955 and an octave of 1208 cents: an average of measured gamelans, given by W. Sethares after Surjodiningrat, Sudarjana and Susanto | Against a [quotation of the book](https://yahootuninggroupsultimatebackup.github.io/tuning/topicId_6358.html). [Other measured sets](https://www.microtonaltheory.com/microtonal-ethnography/indonesian-gamelan) have steps from 206 to 269 cents. |
| `pelog` | One gamelan, Kyahi Kanyut Mesem, as in the file `pelog_me1.scl` of the Scala archive | Against a [search result for that archive](https://www.scribd.com/document/53126968/Info). It says that the first note was at 295 hertz: `key 295hz pelog`. |

| Tunings | Taken from |
| --- | --- |
| `pythagorean`, `meantone`, `just` | Worked out: pure fifths; fifths that make four of them a pure third; ratios of 2, 3 and 5 |
| `werckmeister` | The usual cents of Werckmeister's third temperament. Not looked up. |

| Rhythms | Taken from |
| --- | --- |
| `teental` | [Wikipedia](https://en.wikipedia.org/wiki/Tintal) |
| `jhaptal` `rupak` `ektal` `keherwa` `dadra` | The usual thekas, against [several lists](https://ragajunglism.org/ragas/talas). The strokes of `ektal` were not checked one by one. |
| `maqsum` `baladi` | [Maqam World](https://maqamworld.com/en/iqaa/baladi.php) and [Wikipedia](https://en.wikipedia.org/wiki/Maqsoum) |
| `saidi` `malfuf` `ayyub` `samai` | Textbook forms. Not looked up. |
| `sofyan` `duyek` `aksak` | [Usuls of Turkish Music](https://mirasisaz.com/en/araclar/usuller/) |
