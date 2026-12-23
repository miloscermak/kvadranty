# Kvadranty

Kvadranty jsou český web pro porovnání dvou ukazatelů za 27 zemí EU. Spuštění a příklad importu popisuje [README.md](README.md).

## Práce v projektu

- Před úpravami zkontroluj `git status`. Po logickém kroku udělej krátký commit v anglickém imperativu.
- Se zadavatelem komunikuj česky. Komentáře v kódu piš česky a názvy proměnných a funkcí anglicky.
- Web se otevírá přímo přes `index.html`. Udržuj oddělené HTML, CSS a JavaScript a funkčnost offline. Data i písma se načítají ze složky projektu.
- Po změně rozhraní ověř v prohlížeči graf, výběr a prohození os, detail země, žebříčky a tipování kvadrantu. Při tipování nesmí být nikde vidět výsledek, prvky s hodnotami proto mají třídu `spoiler`. Zkontroluj i mobilní šířku.

## Data a graf

- Vestavěné ukazatele jsou v `datasets.js`. Každý potřebuje stabilní ID, referenční rok, jednotku, definici, dohledatelný zdroj a ověřené hodnoty všech 27 států. Pro Řecko používej v projektu kód `GR`.
- Pro nadpis grafu napiš srozumitelnou otázku do `chartQuestion`. Přesné znění dotazníku, odpovědi a způsob výpočtu průzkumového ukazatele uváděj odděleně v `survey`. Překlad označ a připoj odkaz na originál.
- Osy ukazují původní hodnoty. Dělící čáry se protínají v referenčních hodnotách obou os. Použij publikovaný agregát EU‑27, a když chybí, označ prostý průměr zemí. Rozdíl mezi procentními podíly uváděj v procentních bodech. Když se jednotka za číslem skloňuje jinak než u osy, doplň `valueUnit` („body“, ale „7,2 bodu“).
