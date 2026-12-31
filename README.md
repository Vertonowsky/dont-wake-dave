# Don't Wake Dave

Kooperacja 3D dla dwóch graczy, na jednym ekranie albo przez internet. Jeden widzi sen Dave'a, drugi rzeczywistość.

**Uruchomienie:** otwórz `index.html` w Chrome lub Edge. Internet jest potrzebny tylko do gry w pokoju.

**Przez internet:** menu „Zagraj przez internet”, jedna osoba tworzy pokój, druga wpisuje 5-cyfrowy numer. Obie muszą mieć tę samą wersję gry. Do spotkania w pokoju służy publiczny serwer PeerJS, a potem komputery łączą się bezpośrednio (gdy sieć na to nie pozwala, przez przekaźnik PeerJS).

| | Ruch | Akcja 1 | Akcja 2 |
|---|---|---|---|
| Gracz 1 (oraz solo i internet) | WASD ruch, mysz kamera | lewy klik lub F | prawy klik lub G |
| Gracz 2 | strzałki (obrót na boki), `,` `.` krok w bok | Enter (weź / daj) | / lub L (użyj, rzuć, śpiewaj) |

Pady: lewa gałka ruch, prawa rozglądanie, A lub RT, X lub LT, Start. Esc = pauza, M = wyciszenie. Przy jednym ekranie mysz ma domyślnie gracz WASD; w menu wyboru nocy można ją oddać graczowi ze strzałkami albo wyłączyć (wtedy A/D obraca).

## Kod
- `js/sim.js` – cała logika, bez grafiki
- `js/dream.js` – wygląd świata snu: tekstury, mury, lawa, niebo; motyw nocy wybiera `dream.theme`
- Miejsca broni losuje `scatter()` w `js/sim.js` co misję (poza samouczkiem), zawsze w zasięgu współlokatora
- `js/nights.js` – mapy, misje i teksty; tu dodaje się nowe noce
- `js/models.js`, `js/view.js` – modele i rysowanie obu światów
- `js/audio.js`, `js/main.js` – dźwięk, sterowanie, HUD, menu, zapis
- `js/net.js` – pokoje i gra przez internet (oba komputery liczą tę samą symulację, wymieniają tylko sterowanie)
- `js/bot.js` – partner solo i tester

`npm test` – boty przechodzą wszystkie noce po kilka razy.

## Steam
1. `npm install`, potem `npm start` (okno desktopowe) lub `npm run build:win` (folder `dist/DontWakeDave-win32-x64` z plikiem .exe).
2. Na Steamie warto zamienić `DWD.openRoom` na lobby Steam; reszta kodu sieciowego zostaje bez zmian.
3. Konto Steamworks i opłata za aplikację, potem wgranie tego folderu przez SteamPipe.
3. W Steamworks zaznacz „Shared/Split Screen Co-op” i „Remote Play Together”: znajomy może wtedy grać przez internet bez kodu sieciowego.

Jeszcze nie ma: osiągnięć i zapisu w chmurze (np. przez `steamworks.js`), wersji angielskiej, własnej ikony .exe.

Licencje: three.js (MIT) i Grandstander (OFL) w folderze `lib/`.
