# Assignment 4 - Fastnotes ut i verden

Blodroed Consulting skal nå skalere løsningen. For at appen skal overleve i et ekte produksjonsmiljø, er det ikke lenger nok at funksjonaliteten "fungerer", den må være testet, optimalisert og klar for distribusjon.

## Ressurser

**Testing & Kvalitetssikring**

- [Testing Library: React Native](https://callstack.github.io/react-native-testing-library/) - Verktøy for å teste UI-komponenter
- [Jest Docs](https://jestjs.io/docs/getting-started) - Grunnleggende for unit-testing
- [Mocking Supabase with Jest](https://www.google.com/search?q=https://github.com/supabase/supabase-js/issues/192) - Tips til hvordan man simulerer databasekall i tester

**Optimalisering & Ressursstyring**

- [Expo Navigation: isFocused](https://docs.expo.dev/versions/latest/sdk/router-ui/#trigger) - Viktig for å pause eller avmontere kameraet når man navigerer bort
  - [Implementation example](https://github.com/expo/router/discussions/464#discussioncomment-11954584)
- [Supabase Pagination (.range)](https://supabase.com/docs/reference/javascript/range) - Dokumentasjon på hvordan man henter ut et spesifikt antall rader for paginering

**Build & Distribusjon**

- [EAS Build Guide](https://docs.expo.dev/build/introduction/) - Hvordan generere en ferdig app-fil (`.apk` / `.ipa`)
- [EAS Build Local](https://docs.expo.dev/build-reference/local-builds/) - For de som vil bygge lokalt på egen maskin i stedet for på Expos servere

## Oppgavekrav

### 1. The Testing Suite (35%)

*Bruk Jest eller et annet egnet test-bibliotek for å verifisere kjernefunksjonaliteten.*

- **(10%) Unit Test - Opprettelse & Navigasjon:** Lag en test som bekrefter at når et gyldig notat sendes inn, blir det "opprettet" (logikken kjører) og brukeren blir automatisk navigert tilbake til hovedskjermen
  - *RN Tips:* Bruk `fireEvent.press` på lagre-knappen og sjekk om navigasjonsfunksjonen din, for eksempel `navigation.navigate`, blir kalt med riktig skjermnavn
- **(15%) Integration Test - Mocking & Loader:** Lag en test som simulerer henting av et notat fra databasen. Testen skal verifisere at en laste-indikator (spinner/loader) er synlig mens kallet pågår, og at den forsvinner når det enkelte notatet er lastet inn
  - *RN Tips:* Bruk `jest.mock` for å simulere Supabase-kallet og `waitFor` for å se etter at komponenten endrer seg fra laste-modus til data-modus
- **(10%) Auth Guard Test - Tilgangskontroll:** Test at appens beskyttede innhold, for eksempel `Legg til notat`-skjermen eller selve notatlisten, ikke er tilgjengelig eller synlig dersom brukeren ikke er logget inn
  - *RN Tips:* Test at komponenten rendrer en login-skjerm eller feilmelding i stedet for hovedinnholdet når `user`-objektet er `null`

### 2. Production Readiness & Optimization (40%)

*Gjør appen robust og effektiv for sluttbrukeren.*

- **(10%) Log Cleanup:** Det skal være **null** `console.log`-setninger i den endelige innleveringen. Koden skal fremstå profesjonell og ren
- **(10%) Resource Management - Kamera:** Sørg for at kamerakomponenten ikke kjører i bakgrunnen. Den må enten avmonteres helt (`unmount`) eller settes i en pause-tilstand når brukeren navigerer bort fra skjermen
  - *RN Tips:* Bruk `isFocused` fra Expo Navigation
- **Pagination (Skalering):**
  - **(10%)** Endre logikken for henting av notater slik at appen kun henter de **5 første** notatene fra databasen
  - **(10%)** Implementer en `Last mer`-knapp, eller automatisk infinite scroll, som henter de neste 5 notatene
    - *RN Tips:* Bruk `.range(start, end)` i Supabase-spørringen for å kontrollere hvilke rader som hentes

### 3. Build & Dokumentasjon (25%)

*Dokumentasjon av selve leveranseprosessen.*

- **(10%) App Fil:** En kjørbar build-fil, for eksempel en `.apk` for Android, må legges ved. Denne teller alene 10% og må fungere i en emulator eller på en fysisk enhet
- **(15%) Build-dokumentasjon (README):**
  - *Byggeinstruks:* En kort beskrivelse av hvordan man bygger appen fra kildekoden

## Innlevering

Leveres som en `.zip` med følgende innhold:

1. **App-fil:** Selve build-filen
2. **README.md:** Lenke til repo, dokumentasjon av krav og byggeinstruksjoner
3. **Video:** En kort demo (2-4 min) som viser:
   - At testene kjører i terminalen
   - At `Last mer`-funksjonen fungerer i appen

Fil-tre:

```text
zip/
├── .apk/.ipa-file
├── README.md
└── video.mp4
```
