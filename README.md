# Kvadranty

Web běží na <https://kvadranty.inspiruj.se>. Je to 22. den [AIdventu 2026](https://aidvent.inspiruj.se/). Netlify ho nasazuje sám po každém pushi do větve `main`.

Na počítači stačí otevřít `index.html` v prohlížeči. Graf, data i písma jsou součástí projektu a fungují offline. Stejnou složku lze použít jako statický web.

Vyberte ukazatel pro každou osu nebo nechte dvojici vylosovat. Kliknutím na bod zobrazíte původní hodnoty země a její odchylku od středu. Detail země vypíše i to, kdo s ní sdílí kvadrant. Tlačítko **Kde leží Česko?** vylosuje dvojici, schová body a nechá vás tipnout kvadrant. V detailu země jde místo Česka zvolit jinou. **Sdílet graf** zkopíruje odkaz s dvojicí i zemí. Pod grafem jsou vybrané dvojice, znění otázek a dva žebříčky zemí. Graf, detail i žebříčky zaokrouhlují stejně, nezaokrouhlené hodnoty jsou v tabulce a v CSV. Kliknutí v žebříčku zvýrazní zemi v grafu. Pod žebříčky jsou metodika, tabulka a export CSV.

## Data

V `datasets.js` je 80 ukazatelů za roky 2024–2026, z toho 75 z Eurostatu a 5 z Eurobarometru. Každý obsahuje všech 27 států EU, jednotku, rok, popis a odkaz na zdroj. U Eurostatu jsou uvedené kódy a filtry tabulek. Když ukazatel sčítá dvě položky tabulky, jsou ve filtru spojené znakem plus. U Eurobarometru je uvedená otázka, odkaz na oficiální stránku průzkumu a číslo strany v oficiálním PDF. Snímek byl připraven 23. prosince 2026.

- [Eurostat Data Browser](https://ec.europa.eu/eurostat/databrowser/)
- [Eurobarometr 562 o kultuře](https://europa.eu/eurobarometer/surveys/detail/3364)
- [Eurobarometr 565 o změně klimatu](https://europa.eu/eurobarometer/surveys/detail/3472)
- [Souhrnná hodnota EU‑27 pro plodnost](https://ec.europa.eu/eurostat/en/web/products-eurostat-news/w/ddn-20260306-1)

Souřadnice bodu jsou původní hodnoty země. Referenční hodnoty obou os protínají graf a vymezují čtyři kvadranty. U vestavěných ukazatelů máme oficiální agregát EU‑27. Vlastní ukazatel bez oficiálního agregátu dostane prostý průměr zemí, označený u zdroje. Osy mají vlastní měřítka a jednotky. U procentních podílů vidíte na ose procenta a v detailu země odchylku v procentních bodech. Pearsonovo *r* počítáme z hodnot jednotlivých zemí se stejnou vahou.

## Přidání vlastního ukazatele

V nabídce **Přidat vlastní ukazatel** stáhněte vzor, nebo připravte soubor JSON podle ukázky níže, a vyberte ho tamtéž. Import se objeví na ose X. Prohlížeč jej zkusí uložit pro příští návštěvu, odebrat ho jde ve stejné nabídce. Pro trvalé přidání do výchozí nabídky zapište ukazatel do pole `metrics` v souboru `datasets.js` a vyplňte také tematickou skupinu `group` a referenční hodnotu `reference`.

Příklad vychází z publikovaných údajů o umělecké tvorbě. Vlastnímu ukazateli dejte nové ID, uveďte původ hodnot a použijte kódy zemí jako v ukázce. Zdroj se kontroluje podle formátu odkazu. Při přípravě s AI porovnejte čísla s původní tabulkou.

```json
{
  "id": "ukazka-tvorba",
  "title": "Umělecké činnosti",
  "chartQuestion": "Kolik lidí se v posledním roce věnovalo umění?",
  "description": "Podíl respondentů, kteří se za posledních 12 měsíců věnovali alespoň jedné z dotazovaných uměleckých činností.",
  "year": 2025,
  "unit": "%",
  "digits": 0,
  "source": {
    "name": "Eurobarometr 562, otázka QA3sum, strana 45",
    "url": "https://europa.eu/eurobarometer/surveys/detail/3364"
  },
  "referenceKind": "official",
  "reference": 49,
  "values": {
    "AT": 58, "BE": 63, "BG": 35, "CY": 36, "CZ": 52, "DE": 53, "DK": 66,
    "EE": 66, "ES": 40, "FI": 68, "FR": 55, "GR": 53, "HR": 44, "HU": 37,
    "IE": 46, "IT": 46, "LT": 32, "LU": 67, "LV": 45, "MT": 49, "NL": 76,
    "PL": 32, "PT": 26, "RO": 18, "SE": 68, "SI": 47, "SK": 68
  }
}
```

U ukazatele bez publikované hodnoty EU‑27 vynechte `referenceKind` a `reference`. Prohlížeč spočítá průměr. Když ukazatel není procentní podíl, použijte odpovídající jednotku, třeba `let` nebo `body`.

U vlastního průzkumu můžete přidat objekt `survey` s textem otázky v `question`, seznamem odpovědí v `answers` a popisem započítaných odpovědí v `counted`. Volitelný seznam `included` obsahuje pořadová čísla započítaných odpovědí od nuly.

Písma Instrument Serif a DM Sans jsou přiložená včetně licencí SIL Open Font License.
