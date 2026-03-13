import { normalizeDatasets, DataValidationError } from "./schema.js";

async function fetchText(url) {
  const response = await fetch(url);
  if (!response.ok) {
    throw new Error(`Failed to load ${url}: ${response.status} ${response.statusText}`);
  }
  return response.text();
}

async function fetchJson(url) {
  const response = await fetch(url);
  if (!response.ok) {
    throw new Error(`Failed to load ${url}: ${response.status} ${response.statusText}`);
  }
  const parsed = await response.json();
  if (typeof parsed === "string") {
    try {
      return JSON.parse(parsed);
    } catch {
      return parsed;
    }
  }
  return parsed;
}

export function parseCsv(text) {
  const rows = [];
  let current = "";
  let row = [];
  let inQuotes = false;

  for (let index = 0; index < text.length; index += 1) {
    const character = text[index];
    const next = text[index + 1];

    if (character === '"') {
      if (inQuotes && next === '"') {
        current += '"';
        index += 1;
      } else {
        inQuotes = !inQuotes;
      }
      continue;
    }

    if (character === "," && !inQuotes) {
      row.push(current);
      current = "";
      continue;
    }

    if ((character === "\n" || character === "\r") && !inQuotes) {
      if (character === "\r" && next === "\n") {
        index += 1;
      }
      row.push(current);
      if (row.some((value) => value !== "")) {
        rows.push(row);
      }
      current = "";
      row = [];
      continue;
    }

    current += character;
  }

  if (current !== "" || row.length) {
    row.push(current);
    rows.push(row);
  }

  const [headers, ...body] = rows;
  return body.map((values) => Object.fromEntries(headers.map((header, index) => [header, values[index] ?? ""])));
}

export async function loadAllData() {
  const [programmesCsv, institutionsCsv, citiesCsv, careersJson] = await Promise.all([
    fetchText("./data/programmes.csv"),
    fetchText("./data/institutions.csv"),
    fetchText("./data/cities.csv"),
    fetchText("./data/careers.json"),
  ]);

  const rawDatasets = {
    programmesRows: parseCsv(programmesCsv),
    institutionsRows: parseCsv(institutionsCsv),
    citiesRows: parseCsv(citiesCsv),
    careersRows: careersJson,
  };

  return normalizeDatasets(rawDatasets);
}

export { DataValidationError };
