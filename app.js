"use strict";

const { countries, metrics } = window.KVADRANTY_DATA;
const byId = (id) => document.getElementById(id);
const xSelect = byId("metric-x");
const ySelect = byId("metric-y");
const countrySelect = byId("country");
const plot = byId("plot");
const dots = byId("dots");
const tooltip = byId("tooltip");
const countryCodes = Object.keys(countries).sort((a, b) => countries[a].localeCompare(countries[b], "cs"));
const examples = [
  ["graduates", "life-sat"],
  ["ai", "climate-action"],
  ["cars", "renewables"],
  ["leaving-home", "restaurants"],
  ["tourism", "culture-matters"]
].filter((pair) => pair.every((id) => metrics.some((metric) => metric.id === id)));

const numeral = new Intl.NumberFormat("cs", { maximumFractionDigits: 3 });
const metricById = (id) => metrics.find((metric) => metric.id === id);
const differenceUnit = (metric) => metric.unit === "%" ? "p. b." : metric.unit;
const compactNumeral = new Intl.NumberFormat("cs", { notation: "compact", maximumFractionDigits: 2 });
// Graf, detail i žebříčky zaokrouhlují stejně. Nezaokrouhlené hodnoty zůstávají v tabulce a v CSV.
const decimalsFor = (metric, value) => Math.abs(value) < 1 ? Math.max(metric.digits, 2) : metric.digits;
const roundedLabel = (metric, value) => value.toLocaleString("cs", {
  minimumFractionDigits: metric.digits,
  maximumFractionDigits: decimalsFor(metric, value)
});
const valueLabel = (metric, value) => `${roundedLabel(metric, value)} ${metric.unit}`;
const differenceLabel = (metric, value) => {
  const delta = Number((value - metric.reference).toFixed(decimalsFor(metric, value)));
  const sign = delta === 0 ? "" : delta > 0 ? "+" : "−";
  return `${sign}${numeral.format(Math.abs(delta))} ${differenceUnit(metric)}`;
};
const storageKey = "kvadranty.imports.v1";

let selectedCountry = "CZ";
let points = [];
let urlUpdate;

function element(tag, className, label) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (label !== undefined) node.textContent = label;
  return node;
}

function populateSelects() {
  const groups = new Map();
  for (const metric of metrics) {
    if (!groups.has(metric.group)) groups.set(metric.group, []);
    groups.get(metric.group).push(metric);
  }

  for (const select of [xSelect, ySelect]) {
    const current = select.value;
    select.replaceChildren();
    for (const [label, members] of groups) {
      const group = element("optgroup");
      group.label = label;
      for (const metric of members) group.append(new Option(`${metric.title} · ${metric.year}`, metric.id));
      select.append(group);
    }
    if (metricById(current)) select.value = current;
  }
}

function choosePair(x, y) {
  if (!metricById(x) || !metricById(y) || x === y) return;
  xSelect.value = x;
  ySelect.value = y;
  render();
}

function chartScale(metric) {
  const values = [...Object.values(metric.values), metric.reference];
  const lowest = Math.min(...values);
  const highest = Math.max(...values);
  const distance = Math.max(metric.reference - lowest, highest - metric.reference);
  const padding = distance > 0
    ? Math.max(distance * 1.08, 1e-8, Math.abs(metric.reference) * Number.EPSILON * 16)
    : Math.max(Math.abs(metric.reference) * 0.03, 0.05);
  const ceiling = metric.unit === "%" && highest <= 100 && lowest >= 0 ? 100 : Infinity;
  const min = Math.max(lowest >= 0 ? 0 : -Infinity, metric.reference - padding);
  const max = Math.min(ceiling, metric.reference + padding);
  const target = (max - min) / 8;
  const power = 10 ** Math.floor(Math.log10(target));
  const step = [1, 2, 2.5, 5, 10].find((candidate) => candidate * power >= target * 0.75) * power;
  const start = Math.ceil(min / step);
  const end = Math.floor(max / step);
  const position = (value) => (value - min) / (max - min);
  const ticks = Array.from({ length: end - start + 1 }, (_, index) => (start + index) * step);
  const format = new Intl.NumberFormat("cs", { maximumFractionDigits: Math.max(3, -Math.floor(Math.log10(step)) + 1) });
  return { position, ticks, step, format, reference: metric.reference, referenceLabel: roundedLabel(metric, metric.reference), unit: metric.unit };
}

function drawGrid(xScale, yScale) {
  const grid = byId("grid");
  grid.replaceChildren();
  plot.style.setProperty("--reference-x", `${100 * xScale.position(xScale.reference)}%`);
  plot.style.setProperty("--reference-y", `${100 * (1 - yScale.position(yScale.reference))}%`);
  for (const [className, axis, scale] of [["v", "x", xScale], ["h", "y", yScale]]) {
    const horizontal = axis === "x";
    const addLine = (value, isReference = false, showLabel = true) => {
      const ratio = scale.position(value);
      const line = element("div", `grid-line ${className} axis-tone-${axis}${isReference ? " reference-line" : ""}`);
      line.style[horizontal ? "left" : "top"] = `${100 * (horizontal ? ratio : 1 - ratio)}%`;
      if (showLabel) {
        const formatter = Math.abs(value) >= 10000 && scale.step >= 100 ? compactNumeral : scale.format;
        const unit = scale.unit === "%" ? " %" : "";
        const text = isReference && formatter === scale.format ? scale.referenceLabel : formatter.format(value);
        line.append(element("span", "tick", `${text}${unit}`));
      }
      grid.append(line);
    };

    // Popisek reference může nahradit blízkou značku, jinak zůstane číselná stupnice pravidelná.
    const nearest = scale.ticks.find((tick) => Math.abs(tick - scale.reference) <= scale.step * 0.3);
    for (const tick of scale.ticks) {
      if (tick !== nearest) addLine(tick);
    }
    addLine(scale.reference, true, nearest !== undefined);
  }
  grid.append(element("span", "origin"));
  hideCollidingTicks();
}

// Na úzkém displeji se popisky vodorovné osy nevejdou vedle sebe. Přednost má hodnota EU‑27.
function hideCollidingTicks() {
  const labels = [...byId("grid").querySelectorAll(".v .tick")];
  const isReference = (label) => label.parentElement.classList.contains("reference-line");
  labels.sort((a, b) => Number(isReference(b)) - Number(isReference(a)));
  const kept = [];
  for (const label of labels) {
    const { left, right } = label.getBoundingClientRect();
    const collides = kept.some((other) => left < other.right + 5 && right > other.left - 5);
    label.style.visibility = collides ? "hidden" : "";
    if (!collides) kept.push({ left, right });
  }
}

// Popisek zkusíme umístit do volného místa poblíž jeho bodu.
function placeLabels() {
  const { clientWidth: width, clientHeight: height } = plot;
  if (!width || !height) return;
  const positions = points.map((point) => ({ ...point, x: point.x * width, y: point.y * height }));
  const occupied = positions.map(({ x, y }) => [x - 6, y - 6, x + 6, y + 6]);
  positions.sort((a, b) => Number(b.code === selectedCountry) - Number(a.code === selectedCountry));
  const offsets = [[7,-14], [7,3], [-24,-14], [-24,3], [8,-6], [-25,-6], [-8,-21], [-8,9]];
  for (const { x, y, label } of positions) {
    label.hidden = true;
    for (const [dx, dy] of offsets) {
      const left = x + dx;
      const top = y + dy;
      const right = left + 17;
      const bottom = top + 12;
      if (left < 0 || top < 0 || right > width || bottom > height) continue;
      if (occupied.some(([l, t, r, b]) => left < r && right > l && top < b && bottom > t)) continue;
      occupied.push([left, top, right, bottom]);
      label.style.left = `${left}px`;
      label.style.top = `${top}px`;
      label.hidden = false;
      break;
    }
  }
}

function showTooltip(point, xMetric, yMetric) {
  tooltip.replaceChildren(
    element("strong", null, countries[point.code]),
    element("span", null, `X · ${valueLabel(xMetric, xMetric.values[point.code])}`),
    element("span", null, `Y · ${valueLabel(yMetric, yMetric.values[point.code])}`)
  );
  tooltip.hidden = false;
  const left = Math.min(point.x * plot.clientWidth + 12, plot.clientWidth - tooltip.offsetWidth - 3);
  const top = Math.min(Math.max(3, point.y * plot.clientHeight - tooltip.offsetHeight - 8), plot.clientHeight - tooltip.offsetHeight - 3);
  tooltip.style.left = `${Math.max(left, 3)}px`;
  tooltip.style.top = `${top}px`;
}

function drawPoints(xMetric, yMetric, xScale, yScale) {
  dots.replaceChildren();
  tooltip.hidden = true;
  points = countryCodes.map((code) => {
    const x = xScale.position(xMetric.values[code]);
    const y = 1 - yScale.position(yMetric.values[code]);
    const button = element("button", "dot");
    button.type = "button";
    button.style.left = `${x * 100}%`;
    button.style.top = `${y * 100}%`;
    button.setAttribute("aria-label", `${countries[code]}, X ${valueLabel(xMetric, xMetric.values[code])}, Y ${valueLabel(yMetric, yMetric.values[code])}`);
    const label = element("span", "dot-label", code);
    label.setAttribute("aria-hidden", "true");
    const point = { code, x, y, button, label };
    const open = () => showTooltip(point, xMetric, yMetric);
    const close = () => { tooltip.hidden = true; };
    button.addEventListener("pointerenter", open);
    button.addEventListener("pointerleave", close);
    button.addEventListener("focus", open);
    button.addEventListener("blur", close);
    button.addEventListener("click", () => selectCountry(code));
    dots.append(button, label);
    return point;
  });
  selectCountry(selectedCountry);
}

function selectCountry(code) {
  selectedCountry = code;
  const x = metricById(xSelect.value);
  const y = metricById(ySelect.value);
  countrySelect.value = code;
  byId("country-name").textContent = countries[code];
  byId("country-code").textContent = code;
  for (const point of points) {
    const selected = point.code === code;
    point.button.setAttribute("aria-pressed", String(selected));
    point.label.classList.toggle("selected", selected);
  }
  byId("country-values").replaceChildren(...[x, y].map((metric) => {
    const row = element("div", "country-metric");
    const value = metric.values[code];
    const referenceName = metric.referenceKind === "official" ? "EU‑27" : "průměru 27 zemí";
    row.append(
      element("span", null, metric.title),
      element("strong", null, valueLabel(metric, value)),
      element("small", null, `${differenceLabel(metric, value)} oproti ${referenceName}`)
    );
    return row;
  }));
  updateRankingHighlight(code);
  placeLabels();
}

function correlation(x, y) {
  const average = (values) => values.reduce((total, value) => total + value, 0) / values.length;
  const xs = countryCodes.map((code) => x.values[code]);
  const ys = countryCodes.map((code) => y.values[code]);
  const avgX = average(xs);
  const avgY = average(ys);
  let cross = 0;
  let squareX = 0;
  let squareY = 0;
  for (let i = 0; i < xs.length; i++) {
    const dx = xs[i] - avgX;
    const dy = ys[i] - avgY;
    cross += dx * dy;
    squareX += dx ** 2;
    squareY += dy ** 2;
  }
  const denominator = Math.sqrt(squareX * squareY);
  if (denominator === 0) return "Pearsonovo r = —";
  const coefficient = Number((cross / denominator).toFixed(2));
  return `Pearsonovo r = ${coefficient.toLocaleString("cs", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

function axisBadge(axis) {
  return element("span", `axis-badge badge-${axis}`, axis.toUpperCase());
}

function sourceLink(url, name) {
  const link = element("a", null, name);
  link.href = url;
  link.target = "_blank";
  link.rel = "noopener noreferrer";
  return link;
}

function referenceLabel(metric) {
  return metric.referenceKind === "official" ? "EU‑27" : "Průměr 27 zemí";
}

function surveyDetails(survey) {
  const details = element("details", "question-details");
  details.append(element("summary", null, survey.euShares ? "Možnosti odpovědí a podíly v EU‑27" : "Možnosti odpovědí"));
  const answers = element("ul", "response-options");
  survey.answers.forEach((answer, index) => {
    const used = survey.included?.includes(index);
    const item = element("li", used ? "included" : "");
    const label = element("span", null, answer);
    if (used) {
      label.append(element("span", "sr-only", " (započteno do ukazatele)"));
    }
    item.append(label);
    if (survey.euShares) item.append(element("strong", null, `${survey.euShares[index]} %`));
    answers.append(item);
  });
  details.append(answers);
  if (survey.note) details.append(element("p", null, survey.note));
  if (survey.url) details.append(sourceLink(survey.url, "Znění v dotazníku ↗"));
  return details;
}

function updateSources(x, y) {
  const container = byId("sources");
  const sources = [[x, "x"], [y, "y"]].map(([metric, axis]) => {
    const source = element("article", `source axis-tone-${axis}`);
    const sameMetric = container.querySelector(`.axis-tone-${axis}`)?.dataset.metric === metric.id;
    source.dataset.metric = metric.id;
    const heading = element("h3");
    heading.append(axisBadge(axis), element("span", null, metric.title));
    const reference = `${referenceLabel(metric)} · ${valueLabel(metric, metric.reference)}`;
    const survey = metric.survey;
    source.append(heading);
    if (survey) {
      source.append(
        element("p", "question-label", survey.label || "Otázka Eurobarometru, český překlad"),
        element("blockquote", "question-text", `„${survey.question}“`),
        element("p", "metric-definition", survey.counted)
      );
      const options = surveyDetails(survey);
      options.open = sameMetric && container.querySelector(`.axis-tone-${axis} details`)?.open;
      source.append(options);
    } else {
      source.append(element("p", "metric-definition", metric.description));
    }
    const meta = element("div", "source-meta");
    const linkText = [metric.source.name, metric.source.code].filter(Boolean).join(" · ");
    meta.append(sourceLink(metric.source.url, `${linkText} ↗`), element("span", null, `${metric.year} · ${reference}`));
    source.append(meta);
    if (metric.source.query) {
      const filters = element("details", "source-query");
      filters.append(element("summary", null, "Položka ve zdroji"), element("p", null, metric.source.query));
      source.append(filters);
    }
    return source;
  });
  container.replaceChildren(...sources);
}

function buildRanking(metric, axis) {
  const card = element("article", `ranking axis-tone-${axis}`);
  const heading = element("h3");
  heading.append(axisBadge(axis), element("span", null, metric.title));
  const order = [...countryCodes].sort((a, b) => metric.values[b] - metric.values[a]);
  const low = metric.values[order.at(-1)];
  const high = metric.values[order[0]];
  const start = Math.min(0, low);
  const end = metric.unit === "%" && high <= 100 ? 100 : Math.max(0, high);
  const scale = (value) => end === start ? 0 : (value - start) / (end - start);
  const list = element("ol", "ranking-list");
  list.id = `rank-list-${axis}`;
  let rank = 0;
  let previous;
  for (const [index, code] of order.entries()) {
    const value = metric.values[code];
    const label = valueLabel(metric, value);
    if (value !== previous) rank = index + 1;
    previous = value;

    const row = element("li");
    if (index >= 6) row.hidden = true;
    const button = element("button", "rank-row");
    button.type = "button";
    button.dataset.country = code;
    button.dataset.rank = String(rank);
    button.dataset.value = label;
    button.setAttribute("aria-label", `${rank}. místo, ${countries[code]}, ${label}`);
    button.addEventListener("click", () => selectCountry(code));
    const bar = element("span", "rank-bar");
    bar.setAttribute("aria-hidden", "true");
    bar.style.setProperty("--bar-start", `${Math.min(scale(0), scale(value)) * 100}%`);
    bar.style.setProperty("--bar-width", `${Math.abs(scale(value) - scale(0)) * 100}%`);
    button.append(
      element("span", "rank-number", `${rank}.`),
      element("span", "rank-country", countries[code]),
      bar,
      element("strong", "rank-value", label)
    );
    row.append(button);
    list.append(row);
  }

  const toggle = element("button", "rank-toggle", "Zobrazit všech 27 zemí");
  toggle.type = "button";
  toggle.setAttribute("aria-expanded", "false");
  toggle.setAttribute("aria-controls", list.id);
  toggle.addEventListener("click", () => {
    const expanded = toggle.getAttribute("aria-expanded") === "false";
    [...list.children].slice(6).forEach((row) => { row.hidden = !expanded; });
    toggle.setAttribute("aria-expanded", String(expanded));
    toggle.textContent = expanded ? "Zobrazit prvních šest" : "Zobrazit všech 27 zemí";
  });
  const selected = element("p", "rank-selected");
  card.append(heading, element("p", "rank-reference", `${referenceLabel(metric)} · ${valueLabel(metric, metric.reference)}`), list, selected, toggle);
  return card;
}

function updateRankingHighlight(code) {
  for (const ranking of byId("rankings").children) {
    for (const button of ranking.querySelectorAll(".rank-row")) {
      button.setAttribute("aria-pressed", String(button.dataset.country === code));
    }
    const selected = ranking.querySelector(".rank-row[aria-pressed=true]");
    if (selected) {
      const { rank, value } = selected.dataset;
      ranking.querySelector(".rank-selected").textContent = `${countries[code]} · ${rank}. místo · ${value}`;
    }
  }
}

function updateTable(x, y) {
  const table = byId("value-table");
  const heading = element("thead");
  const headRow = element("tr");
  for (const label of ["Země", `${x.title} (${x.unit})`, `${y.title} (${y.unit})`]) {
    const th = element("th", null, label);
    th.scope = "col";
    headRow.append(th);
  }
  heading.append(headRow);

  const body = element("tbody");
  for (const code of countryCodes) {
    const row = element("tr");
    const cell = element("th", null, countries[code]);
    cell.scope = "row";
    row.append(cell, element("td", null, numeral.format(x.values[code])), element("td", null, numeral.format(y.values[code])));
    body.append(row);
  }
  table.replaceChildren(element("caption", null, "Původní hodnoty ze zdrojů"), heading, body);
}

function updateUrl(x, y) {
  clearTimeout(urlUpdate);
  urlUpdate = setTimeout(() => {
    const params = new URLSearchParams(location.hash.slice(1));
    if (params.get("x") === x.id && params.get("y") === y.id) return;
    try {
      history.replaceState(null, "", `#${new URLSearchParams({ x: x.id, y: y.id })}`);
    } catch {
      // Některé režimy prohlížeče změnu místní adresy omezují.
    }
  }, 100);
}

function render() {
  const x = metricById(xSelect.value);
  const y = metricById(ySelect.value);
  if (!x || !y || x === y) return;
  for (const option of xSelect.options) option.disabled = option.value === y.id;
  for (const option of ySelect.options) option.disabled = option.value === x.id;

  byId("chart-x").textContent = x.chartQuestion || x.title;
  byId("chart-y").textContent = y.chartQuestion || y.title;
  byId("chart-meta").textContent = x.year === y.year ? `Data za rok ${x.year}` : `X · ${x.year} / Y · ${y.year}`;
  byId("country-count").textContent = `${countryCodes.length} zemí EU`;
  byId("data-count").textContent = `${metrics.length} ukazatelů v nabídce`;
  byId("plot-frame").setAttribute("aria-label", `Bodový graf. Vodorovná osa X: ${x.title}, ${x.unit}. Svislá osa Y: ${y.title}, ${y.unit}. Země lze procházet klávesou Tab.`);
  byId("axis-title-x").textContent = `X · ${x.title} (${x.unit})`;
  byId("axis-title-y").textContent = `Y · ${y.title} (${y.unit})`;
  const sameReference = x.referenceKind === y.referenceKind;
  byId("origin-label").textContent = sameReference ? `Průsečík · ${referenceLabel(x)}` : "Průsečík";
  for (const [axis, metric] of [["x", x], ["y", y]]) {
    const value = valueLabel(metric, metric.reference);
    const source = sameReference ? "" : `${referenceLabel(metric)} · `;
    byId(`origin-${axis}`).textContent = `${axis.toUpperCase()} ${source}${value}`;
  }
  byId("correlation").textContent = correlation(x, y);

  const xScale = chartScale(x);
  const yScale = chartScale(y);
  drawGrid(xScale, yScale);
  byId("rankings").replaceChildren(buildRanking(x, "x"), buildRanking(y, "y"));
  drawPoints(x, y, xScale, yScale);
  updateSources(x, y);
  updateTable(x, y);
  updateUrl(x, y);
  for (const button of byId("presets").querySelectorAll("button")) {
    button.setAttribute("aria-pressed", String(button.dataset.x === x.id && button.dataset.y === y.id));
  }
}

function csvCell(value) {
  let text = String(value);
  // Text z importovaného ukazatele má v tabulkovém editoru zůstat textem.
  if (/^[\s]*[=+@-]/.test(text)) text = "'" + text;
  return '"' + text.replaceAll('"', '""') + '"';
}

function downloadCsv() {
  const x = metricById(xSelect.value);
  const y = metricById(ySelect.value);
  const table = [
    ["Kód", "Země", `${x.title} (${x.unit}, ${x.year})`, `${y.title} (${y.unit}, ${y.year})`],
    ...countryCodes.map((code) => [code, countries[code], x.values[code], y.values[code]]),
    ["", x.referenceKind === "official" ? "Hodnota EU-27 (X)" : "Průměr zemí (X)", x.reference, ""],
    ["", y.referenceKind === "official" ? "Hodnota EU-27 (Y)" : "Průměr zemí (Y)", "", y.reference]
  ];
  const csv = table.map((row) => row.map((cell) => {
    if (typeof cell === "number") return String(cell).replace(".", ",");
    return csvCell(cell);
  }).join(";")).join("\r\n");
  saveFile(["\uFEFF", csv], "text/csv;charset=utf-8", `kvadranty-${x.id}-${y.id}.csv`);
}

function saveFile(parts, type, name) {
  const url = URL.createObjectURL(new Blob(parts, { type }));
  const link = element("a");
  link.href = url;
  link.download = name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function verifyImportedSurvey(survey) {
  if (survey === undefined) return undefined;
  const isText = (value) => typeof value === "string" && value.trim().length > 0 && value.length <= 700;
  if (!survey || !isText(survey.question) || !isText(survey.counted) ||
      !Array.isArray(survey.answers) || !survey.answers.length || survey.answers.length > 25 ||
      !survey.answers.every(isText)) {
    throw new Error("U průzkumu doplňte otázku, seznam možností a vysvětlení, které odpovědi se počítají.");
  }
  const { question, counted, answers, included, note } = survey;
  if (included !== undefined && (!Array.isArray(included) ||
      !included.every((index) => Number.isInteger(index) && index >= 0 && index < answers.length))) {
    throw new Error("Započítané odpovědi odkazujte čísly položek od nuly.");
  }
  return { question, counted, answers, included, note: isText(note) ? note : undefined, label: "Otázka z importovaného ukazatele" };
}

function verifyImport(input) {
  if (!input || typeof input !== "object" || Array.isArray(input)) throw new Error("Soubor musí obsahovat jeden ukazatel ve formátu JSON.");
  const { id, title, chartQuestion, description, source, values, year, unit, reference, referenceKind } = input;
  const textOk = (value, max) => typeof value === "string" && value.trim().length > 0 && value.length <= max;
  if (!textOk(id, 55) || !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(id)) throw new Error("ID může obsahovat malá písmena, číslice a pomlčky.");
  if (!textOk(title, 55) || !textOk(unit, 24) || !textOk(description, 700) || !Number.isInteger(year) || year < 1900 || year > 2100) {
    throw new Error("Vyplňte název, jednotku, popis a čtyřmístný rok.");
  }
  if (chartQuestion !== undefined && !textOk(chartQuestion, 150)) {
    throw new Error("Otázka v nadpisu grafu může mít nejvýše 150 znaků.");
  }
  if (!source || !textOk(source.name, 120) || !textOk(source.url, 1000) || !URL.canParse(source.url) || new URL(source.url).protocol !== "https:") {
    throw new Error("Doplňte jméno zdroje a platný odkaz HTTPS.");
  }
  const validNumber = (value) => Number.isFinite(value) && Math.abs(value) <= 1e12;
  if (!values || Object.keys(values).length !== countryCodes.length || countryCodes.some((code) => !validNumber(values[code]))) {
    throw new Error("Soubor musí obsahovat číselnou hodnotu pro každou z 27 zemí. Pro Řecko použijte GR.");
  }
  if (referenceKind === "official" && !validNumber(reference)) {
    throw new Error("Pro oficiální střed EU‑27 doplňte číselnou referenční hodnotu.");
  }
  const isOfficial = referenceKind === "official";
  const calculatedMean = countryCodes.reduce((sum, code) => sum + values[code], 0) / countryCodes.length;
  return {
    id, title, chartQuestion, description, year, unit, values, group: "Vlastní ukazatele",
    digits: Number.isInteger(input.digits) && input.digits >= 0 && input.digits <= 3 ? input.digits : 1,
    source: { name: source.name, url: source.url },
    reference: isOfficial ? reference : calculatedMean,
    referenceKind: isOfficial ? "official" : "mean",
    survey: verifyImportedSurvey(input.survey),
    imported: true
  };
}

function restoreImports() {
  let saved = [];
  try {
    saved = JSON.parse(localStorage.getItem(storageKey) || "[]");
  } catch {
    // Nedostupné nebo poškozené úložiště nemá bránit otevření základních dat.
  }
  if (!Array.isArray(saved)) return;
  for (const entry of saved) {
    try {
      const imported = verifyImport(entry);
      if (!metricById(imported.id)) metrics.push(imported);
    } catch {
      // Jeden vadný ukazatel nesmí zahodit ty ostatní.
    }
  }
}

function saveImports() {
  try {
    localStorage.setItem(storageKey, JSON.stringify(metrics.filter((metric) => metric.imported)));
    return true;
  } catch {
    return false;
  }
}

function listImports() {
  byId("import-list").replaceChildren(...metrics.filter((metric) => metric.imported).map((metric) => {
    const item = element("li", null, metric.title);
    const remove = element("button", "button button-secondary", "Odebrat");
    remove.type = "button";
    remove.setAttribute("aria-label", `Odebrat ukazatel ${metric.title}`);
    remove.addEventListener("click", () => {
      metrics.splice(metrics.indexOf(metric), 1);
      const wasShown = [xSelect.value, ySelect.value].includes(metric.id);
      populateSelects();
      if (wasShown) choosePair(...defaultPair);
      else render();
      saveImports();
      listImports();
      byId("import-status").textContent = `„${metric.title}“ je odebraný.`;
    });
    item.append(remove);
    return item;
  }));
}

// Vzor je skutečný ukazatel ve formátu, který import přijímá.
function downloadSample() {
  const { title, chartQuestion, description, year, unit, digits, source, referenceKind, reference, values } = metricById("making-art");
  const sample = {
    id: "muj-ukazatel", title, chartQuestion, description, year, unit, digits,
    source: { name: `${source.name} ${source.code}`, url: source.url },
    referenceKind, reference, values
  };
  saveFile([JSON.stringify(sample, null, 2)], "application/json", "kvadranty-vzor.json");
}

async function importFile(event) {
  const file = event.target.files[0];
  const status = byId("import-status");
  if (!file) return;
  try {
    if (file.size > 20000) throw new Error("Velikost souboru může být nejvýše 20 kB.");
    let input;
    try {
      input = JSON.parse(await file.text());
    } catch {
      throw new Error("Soubor neobsahuje platný JSON.");
    }
    const imported = verifyImport(input);
    if (metricById(imported.id)) throw new Error(`Ukazatel s ID „${imported.id}“ už je v nabídce.`);
    const y = ySelect.value;
    metrics.push(imported);
    populateSelects();
    choosePair(imported.id, y);
    const note = saveImports() ? "" : " V tomto prohlížeči zůstane do zavření stránky.";
    listImports();
    status.textContent = `„${imported.title}“ je na ose X.${note}`;
  } catch (error) {
    status.textContent = error.message;
  } finally {
    event.target.value = "";
  }
}

restoreImports();
populateSelects();
listImports();
for (const code of countryCodes) countrySelect.append(new Option(countries[code], code));
for (const [x, y] of examples) {
  const button = element("button");
  button.type = "button";
  button.dataset.x = x;
  button.dataset.y = y;
  button.append(metricById(x).title, element("b", null, "×"), metricById(y).title);
  button.addEventListener("click", () => choosePair(x, y));
  byId("presets").append(button);
}

const defaultPair = ["graduates", metricById("culture-matters") ? "culture-matters" : "life-sat"];
function applyUrlPair() {
  const params = new URLSearchParams(location.hash.slice(1));
  const x = params.get("x");
  const y = params.get("y");
  if (x !== y && metricById(x) && metricById(y)) choosePair(x, y);
  else if (!xSelect.value || xSelect.value === ySelect.value) choosePair(...defaultPair);
}
applyUrlPair();
window.addEventListener("hashchange", () => {
  clearTimeout(urlUpdate);
  applyUrlPair();
});
xSelect.addEventListener("change", render);
ySelect.addEventListener("change", render);
countrySelect.addEventListener("change", () => selectCountry(countrySelect.value));
byId("swap").addEventListener("click", () => choosePair(ySelect.value, xSelect.value));
byId("random").addEventListener("click", () => {
  const alternatives = metrics.filter((metric) => metric.id !== xSelect.value || metrics.length === 2);
  const x = alternatives[Math.floor(Math.random() * alternatives.length)].id;
  const second = metrics.filter((metric) => metric.id !== x && (x !== ySelect.value || metric.id !== xSelect.value || metrics.length === 2));
  const y = second[Math.floor(Math.random() * second.length)].id;
  choosePair(x, y);
});
byId("csv").addEventListener("click", downloadCsv);
byId("sample").addEventListener("click", downloadSample);
// Dvojice je uložená za křížkem v adrese, proto odkazy uvnitř stránky adresu nemění.
document.addEventListener("click", (event) => {
  const link = event.target.closest('a[href^="#"]');
  const target = link && byId(link.hash.slice(1));
  if (!target) return;
  event.preventDefault();
  target.scrollIntoView();
  target.focus({ preventScroll: true });
});
byId("import-file").addEventListener("change", importFile);
new ResizeObserver(() => {
  tooltip.hidden = true;
  hideCollidingTicks();
  placeLabels();
}).observe(plot);
