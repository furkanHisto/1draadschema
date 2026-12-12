# Draadplan

Tekenprogramma voor Belgische elektriciens: eendraadschema en situatieschema volgens het AREI, met PDF-export.

- **Eendraadschema:** kies links een symbool en klik op het schema; het koppelt zichzelf op de juiste plaats.
- **Situatieschema:** teken muren, deuren en ramen of laad een grondplan als achtergrond, en plaats de elementen uit het eendraadschema.
- **PDF:** beide schema's, legende en kringenlijst, met de gegevens van klant en installateur op elk blad.
- **AREI-controle:** kijkt een aantal veelvoorkomende regels voor huishoudelijke installaties na. Het is een hulpmiddel en vervangt de keuring niet.

## Gebruiken

Het is een gewone webpagina zonder bouwstap: `index.html` met de mappen `css`, `js` en `fonts`. Zet de bestanden op een webserver (bijvoorbeeld GitHub Pages) en open de pagina in Chrome, Edge, Firefox of Safari.

Projecten worden bewaard in de browser van het toestel. Bewaar ze ook als bestand via de knop **Project**.

## Opbouw

| Bestand | Inhoud |
|---|---|
| `js/symbols.js` | de symbolen |
| `js/model.js` | project, automatisch koppelen, nummering, AREI-controle |
| `js/layout.js` | opmaak van het eendraadschema |
| `js/plan.js` | situatieschema |
| `js/pdf.js` | bladen en PDF |
| `js/demo.js` | voorbeeldproject |
| `js/app.js` | bediening en opslag |

De lettertypes in `fonts/` zijn Liberation Sans (SIL Open Font License, zie `fonts/LICENSE-LiberationFonts.txt`).
