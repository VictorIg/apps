export function escapeHtml(value) {
  return String(value ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

export function formatCurrency(value) {
  if (value == null || Number.isNaN(Number(value))) {
    return "n/a";
  }
  return new Intl.NumberFormat("en-EU", {
    style: "currency",
    currency: "EUR",
    maximumFractionDigits: 0,
  }).format(Number(value));
}

export function formatRange(low, high, formatter = formatCurrency) {
  if (low == null && high == null) {
    return "n/a";
  }
  if (low != null && high != null) {
    return `${formatter(low)} - ${formatter(high)}`;
  }
  return formatter(low ?? high);
}

export function titleCase(value) {
  return String(value ?? "")
    .replaceAll("_", " ")
    .split(" ")
    .filter(Boolean)
    .map((token) => token.charAt(0).toUpperCase() + token.slice(1))
    .join(" ");
}

export function slugify(value) {
  return String(value ?? "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/(^-|-$)/g, "");
}

export function clamp(value, min, max) {
  return Math.min(max, Math.max(min, value));
}

export function average(values) {
  const valid = values.filter((value) => value != null && !Number.isNaN(value));
  if (!valid.length) {
    return null;
  }
  return valid.reduce((sum, value) => sum + value, 0) / valid.length;
}

export function formatBooleanLabel(value, trueLabel = "Yes", falseLabel = "No", unknownLabel = "Unknown") {
  if (value === true) {
    return trueLabel;
  }
  if (value === false) {
    return falseLabel;
  }
  return unknownLabel;
}

export function formatScoreLabel(score) {
  if (score >= 80) {
    return "Strong";
  }
  if (score >= 65) {
    return "Good";
  }
  if (score >= 50) {
    return "Mixed";
  }
  return "Weak";
}

export function uniqueSorted(values) {
  return [...new Set(values.filter(Boolean))].sort((left, right) => left.localeCompare(right));
}

export function downloadTextFile(filename, content, mimeType = "text/plain;charset=utf-8") {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.append(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}

export function setByPath(target, path, value) {
  const segments = path.split(".");
  let current = target;
  for (let index = 0; index < segments.length - 1; index += 1) {
    const key = segments[index];
    if (!(key in current) || current[key] == null) {
      current[key] = {};
    }
    current = current[key];
  }
  current[segments.at(-1)] = value;
}

export function getByPath(target, path) {
  return path.split(".").reduce((current, key) => current?.[key], target);
}

export function normalizeText(value) {
  return String(value ?? "")
    .replaceAll("â‚¬", "EUR ")
    .replaceAll("€", "EUR ")
    .replaceAll("â€“", "-")
    .replaceAll("–", "-")
    .replace(/\s+/g, " ")
    .trim();
}

export function parseNumber(value) {
  if (value == null || value === "") {
    return null;
  }
  if (typeof value === "number") {
    return Number.isFinite(value) ? value : null;
  }
  const normalized = normalizeText(value).replace(/[^0-9.,-]/g, "");
  if (!normalized) {
    return null;
  }
  const commaCount = (normalized.match(/,/g) || []).length;
  const dotCount = (normalized.match(/\./g) || []).length;
  let cleaned = normalized;
  if (commaCount > 0 && dotCount === 0) {
    cleaned = normalized.replace(",", ".");
  } else {
    cleaned = normalized.replace(/,/g, "");
  }
  const parsed = Number.parseFloat(cleaned);
  return Number.isFinite(parsed) ? parsed : null;
}

export function parseBooleanish(value) {
  const normalized = normalizeText(value).toLowerCase();
  if (!normalized) {
    return null;
  }
  if (["true", "yes", "y", "required"].some((token) => normalized === token || normalized.startsWith(`${token} `))) {
    return true;
  }
  if (["false", "no", "n", "none"].some((token) => normalized === token || normalized.startsWith(`${token} `))) {
    return false;
  }
  if (normalized.includes("unless exempt")) {
    return true;
  }
  return null;
}

export function parseYesNoMaybe(value) {
  const normalized = normalizeText(value).toLowerCase();
  if (!normalized) {
    return "unknown";
  }
  if (
    normalized.includes("unknown")
    || normalized.includes("not specified")
    || normalized.includes("not clear")
    || normalized === "tbd"
    || normalized === "n/a"
  ) {
    return "unknown";
  }
  if (normalized.includes("possible") || normalized.includes("possibly") || normalized.includes("varies") || normalized.includes("optional") || normalized.includes("maybe")) {
    return "maybe";
  }
  if (/\bno\b/.test(normalized)) {
    return "no";
  }
  if (normalized.includes("yes") || normalized.includes("required")) {
    return "yes";
  }
  return "unknown";
}

export function scoreToBand(score, lowLabel, highLabel) {
  if (score == null) {
    return "Unknown";
  }
  if (score <= 2) {
    return lowLabel;
  }
  if (score >= 4) {
    return highLabel;
  }
  return "Balanced";
}

export function toMultilineText(value) {
  return Array.isArray(value) ? value.join("\n") : String(value ?? "");
}

export function computeDegreeCost(programme) {
  const years = programme.durationYears;
  if (!years) return { low: null, high: null };
  const annualLow = programme.annualCostLow;
  const annualHigh = programme.annualCostHigh;
  return {
    low: annualLow != null ? Math.round(annualLow * years) : null,
    high: annualHigh != null ? Math.round(annualHigh * years) : null,
  };
}

export function formatDegreeCost(programme) {
  const { low, high } = computeDegreeCost(programme);
  if (low == null && high == null) return "n/a";
  return formatRange(low, high);
}

export function formatRankBadge(institution) {
  if (!institution) return "";
  const qs = institution.qsWorldRank;
  const band = institution.rankingBand;
  if (qs) return `QS #${qs}`;
  if (band && band !== "unranked") return band;
  return "";
}
