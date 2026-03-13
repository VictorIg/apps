import { computeProgrammeScore } from "./scoring.js";
import { average, uniqueSorted } from "./utils.js";

export const TUITION_BUCKET_OPTIONS = [
  { value: 2500, label: "Up to EUR 2,500" },
  { value: 3500, label: "Up to EUR 3,500" },
  { value: 5000, label: "Up to EUR 5,000" },
  { value: 7500, label: "Up to EUR 7,500" },
  { value: 10000, label: "Up to EUR 10,000" },
  { value: 15000, label: "Up to EUR 15,000" },
  { value: 20000, label: "Up to EUR 20,000" },
];

export const LIVING_COST_BUCKET_OPTIONS = [
  { value: 900, label: "Up to EUR 900 / month" },
  { value: 1100, label: "Up to EUR 1,100 / month" },
  { value: 1300, label: "Up to EUR 1,300 / month" },
  { value: 1500, label: "Up to EUR 1,500 / month" },
  { value: 1700, label: "Up to EUR 1,700 / month" },
  { value: 2000, label: "Up to EUR 2,000 / month" },
];

export const ANNUAL_COST_BUCKET_OPTIONS = [
  { value: 15000, label: "Up to EUR 15,000 / year" },
  { value: 18000, label: "Up to EUR 18,000 / year" },
  { value: 21000, label: "Up to EUR 21,000 / year" },
  { value: 24000, label: "Up to EUR 24,000 / year" },
  { value: 28000, label: "Up to EUR 28,000 / year" },
  { value: 32000, label: "Up to EUR 32,000 / year" },
  { value: 40000, label: "Up to EUR 40,000 / year" },
];

const DEFAULT_PREFERENCES = {
  preferredCountries: ["Netherlands", "Belgium"],
  maxTuitionPerYear: 5000,
  maxMonthlyLivingCost: 1300,
  maxAnnualCost: 21000,
  englishOnlyRequired: true,
  institutionOrientation: "open",
  studyStylePreference: "open",
  internshipInterest: "medium",
  mathComfort: "medium",
  writingComfort: "medium",
  citySizePreference: "no preference",
  housingRiskTolerance: "medium",
  subjectCertainty: "low",
  careerOptionalityImportance: "high",
};

const DEFAULT_FILTERS = {
  search: "",
  country: "",
  city: "",
  institution: "",
  fieldFamily: "",
  degreeType: "",
  institutionType: "",
  fullyEnglishOnly: false,
  tuitionMax: "",
  livingCostMax: "",
  annualCostMax: "",
  breadthPreference: "any",
  practicalPreference: "any",
  internshipFilter: "any",
  internshipLanguageFilter: "any",
  durationYears: "",
  excludeMathRequirement: false,
  excludePortfolioRequirement: false,
  excludeEnglishProofRequirement: false,
  shortlistOnly: false,
  sortBy: "score-desc",
};

function getBucketValues(options) {
  return options.map((option) => Number(option.value)).filter(Number.isFinite).sort((left, right) => left - right);
}

export function normalizeBudgetBucketValue(value, options, fallback = "") {
  if (value == null || value === "") {
    return fallback;
  }
  const numericValue = Number(value);
  if (!Number.isFinite(numericValue)) {
    return fallback;
  }
  const bucketValues = getBucketValues(options);
  if (!bucketValues.length) {
    return fallback;
  }
  if (bucketValues.includes(numericValue)) {
    return numericValue;
  }
  return bucketValues.find((bucketValue) => numericValue <= bucketValue) ?? bucketValues.at(-1) ?? fallback;
}

export function normalizePreferences(preferences = {}) {
  return {
    ...getDefaultPreferences(),
    ...preferences,
    maxTuitionPerYear: normalizeBudgetBucketValue(preferences.maxTuitionPerYear, TUITION_BUCKET_OPTIONS, DEFAULT_PREFERENCES.maxTuitionPerYear),
    maxMonthlyLivingCost: normalizeBudgetBucketValue(preferences.maxMonthlyLivingCost, LIVING_COST_BUCKET_OPTIONS, DEFAULT_PREFERENCES.maxMonthlyLivingCost),
    maxAnnualCost: normalizeBudgetBucketValue(preferences.maxAnnualCost, ANNUAL_COST_BUCKET_OPTIONS, DEFAULT_PREFERENCES.maxAnnualCost),
  };
}

export function normalizeFilters(filters = {}) {
  return {
    ...getDefaultFilters(),
    ...filters,
    tuitionMax: normalizeBudgetBucketValue(filters.tuitionMax, TUITION_BUCKET_OPTIONS, ""),
    livingCostMax: normalizeBudgetBucketValue(filters.livingCostMax, LIVING_COST_BUCKET_OPTIONS, ""),
    annualCostMax: normalizeBudgetBucketValue(filters.annualCostMax, ANNUAL_COST_BUCKET_OPTIONS, ""),
  };
}

export function getDefaultPreferences() {
  return { ...DEFAULT_PREFERENCES };
}

export function getDefaultFilters() {
  return { ...DEFAULT_FILTERS };
}

function matchesSearch(programme, query) {
  if (!query) {
    return true;
  }
  const haystack = [
    programme.programmeName,
    programme.institutionName,
    programme.city,
    programme.country,
    programme.fieldFamily,
    programme.subfield,
  ].join(" ").toLowerCase();
  return haystack.includes(query.toLowerCase());
}

function getEffectiveLimit(preferenceLimit, filterLimit) {
  const numericFilter = filterLimit === "" ? null : Number(filterLimit);
  if (preferenceLimit && numericFilter) {
    return Math.min(preferenceLimit, numericFilter);
  }
  return numericFilter || preferenceLimit || null;
}

export function getEffectiveBudgetCaps(preferences, filters) {
  return {
    effectiveTuitionMax: getEffectiveLimit(preferences.maxTuitionPerYear, filters.tuitionMax),
    effectiveLivingMax: getEffectiveLimit(preferences.maxMonthlyLivingCost, filters.livingCostMax),
    effectiveAnnualMax: getEffectiveLimit(preferences.maxAnnualCost, filters.annualCostMax),
  };
}

function filterByBand(value, preference) {
  if (preference === "any" || value == null) {
    return true;
  }
  if (preference === "broad") {
    return value >= 4;
  }
  if (preference === "specialised") {
    return value <= 2;
  }
  if (preference === "practical") {
    return value >= 4;
  }
  if (preference === "theoretical") {
    return value <= 2;
  }
  return true;
}

function matchesAdmissionsToggle(programme, filters) {
  if (filters.excludeMathRequirement && programme.mathRequirement !== "none") {
    return false;
  }
  if (filters.excludePortfolioRequirement && programme.portfolioRequired) {
    return false;
  }
  if (filters.excludeEnglishProofRequirement && programme.englishProofRequired) {
    return false;
  }
  return true;
}

export function getProgrammeCollections(programmes) {
  return {
    countries: uniqueSorted(programmes.map((programme) => programme.country)),
    cities: uniqueSorted(programmes.map((programme) => programme.city)),
    institutions: uniqueSorted(programmes.map((programme) => programme.institutionName)),
    fieldFamilies: uniqueSorted(programmes.map((programme) => programme.fieldFamily)),
    degreeTypes: uniqueSorted(programmes.map((programme) => programme.degreeType)),
    institutionTypes: uniqueSorted(programmes.map((programme) => programme.institutionType)),
    durations: uniqueSorted(programmes.map((programme) => programme.durationYears).filter(Boolean).map(String)),
  };
}

export function getActiveFilterChips(preferences, filters) {
  const chips = [];
  const { effectiveTuitionMax, effectiveLivingMax, effectiveAnnualMax } = getEffectiveBudgetCaps(preferences, filters);
  const trimmedSearch = String(filters.search ?? "").trim();

  if (trimmedSearch) {
    chips.push(`Search: "${trimmedSearch}"`);
  }
  if (preferences.englishOnlyRequired || filters.fullyEnglishOnly) {
    chips.push("English-only");
  }
  if (preferences.preferredCountries.length) {
    chips.push(`Countries: ${preferences.preferredCountries.join(", ")}`);
  }
  if (filters.country) {
    chips.push(`Country: ${filters.country}`);
  }
  if (filters.city) {
    chips.push(`City: ${filters.city}`);
  }
  if (filters.fieldFamily) {
    chips.push(`Field: ${filters.fieldFamily}`);
  }
  if (filters.degreeType) {
    chips.push(`Degree: ${filters.degreeType}`);
  }
  if (filters.institutionType) {
    chips.push(`Institution type: ${filters.institutionType}`);
  }
  if (filters.institution) {
    chips.push(`Institution: ${filters.institution}`);
  }
  if (filters.durationYears) {
    chips.push(`Duration: ${filters.durationYears} years`);
  }
  if (filters.breadthPreference !== "any") {
    chips.push(`Breadth: ${filters.breadthPreference}`);
  }
  if (filters.practicalPreference !== "any") {
    chips.push(`Style: ${filters.practicalPreference}`);
  }
  if (filters.internshipFilter !== "any") {
    chips.push(`Placement: ${filters.internshipFilter}`);
  }
  if (filters.internshipLanguageFilter !== "any") {
    chips.push(`Placement language: ${filters.internshipLanguageFilter}`);
  }
  if (effectiveTuitionMax != null) {
    chips.push(`Tuition <= EUR ${effectiveTuitionMax.toLocaleString("en-US")}`);
  }
  if (effectiveLivingMax != null) {
    chips.push(`Living <= EUR ${effectiveLivingMax.toLocaleString("en-US")}/mo`);
  }
  if (effectiveAnnualMax != null) {
    chips.push(`Annual <= EUR ${effectiveAnnualMax.toLocaleString("en-US")}/year`);
  }
  if (filters.excludeMathRequirement) {
    chips.push("Exclude maths requirements");
  }
  if (filters.excludePortfolioRequirement) {
    chips.push("Exclude portfolio requirements");
  }
  if (filters.excludeEnglishProofRequirement) {
    chips.push("Exclude English proof");
  }
  if (filters.shortlistOnly) {
    chips.push("Saved only");
  }
  return chips;
}

export function deriveFilteredProgrammes(programmes, preferences, filters, shortlistIds = []) {
  const { effectiveTuitionMax, effectiveLivingMax, effectiveAnnualMax } = getEffectiveBudgetCaps(preferences, filters);

  const filtered = programmes
    .filter((programme) => matchesSearch(programme, filters.search))
    .filter((programme) => !preferences.preferredCountries.length || preferences.preferredCountries.includes(programme.country))
    .filter((programme) => !filters.country || programme.country === filters.country)
    .filter((programme) => !filters.city || programme.city === filters.city)
    .filter((programme) => !filters.institution || programme.institutionName === filters.institution)
    .filter((programme) => !filters.fieldFamily || programme.fieldFamily === filters.fieldFamily)
    .filter((programme) => !filters.degreeType || programme.degreeType === filters.degreeType)
    .filter((programme) => !filters.institutionType || programme.institutionType === filters.institutionType)
    .filter((programme) => !preferences.englishOnlyRequired || programme.fullyEnglish)
    .filter((programme) => !filters.fullyEnglishOnly || programme.fullyEnglish)
    .filter((programme) => effectiveTuitionMax == null || (programme.tuitionEU != null && programme.tuitionEU <= effectiveTuitionMax))
    .filter((programme) => effectiveLivingMax == null || (average([programme.livingCostMonthlyLow, programme.livingCostMonthlyHigh]) != null && average([programme.livingCostMonthlyLow, programme.livingCostMonthlyHigh]) <= effectiveLivingMax))
    .filter((programme) => effectiveAnnualMax == null || (average([programme.annualCostLow, programme.annualCostHigh]) != null && average([programme.annualCostLow, programme.annualCostHigh]) <= effectiveAnnualMax))
    .filter((programme) => filterByBand(programme.broadVsSpecialised, filters.breadthPreference))
    .filter((programme) => filterByBand(programme.practicalVsTheoretical, filters.practicalPreference))
    .filter((programme) => filters.internshipFilter === "any" || programme.internshipComponent === filters.internshipFilter)
    .filter((programme) => filters.internshipLanguageFilter === "any" || programme.localLanguageNeededForInternship === filters.internshipLanguageFilter)
    .filter((programme) => !filters.durationYears || String(programme.durationYears) === filters.durationYears)
    .filter((programme) => matchesAdmissionsToggle(programme, filters))
    .filter((programme) => !filters.shortlistOnly || shortlistIds.includes(programme.id))
    .map((programme) => ({ ...programme, scoring: computeProgrammeScore(programme, preferences) }));

  filtered.sort((left, right) => {
    switch (filters.sortBy) {
      case "annual-cost-asc":
        return (average([left.annualCostLow, left.annualCostHigh]) ?? Number.POSITIVE_INFINITY)
          - (average([right.annualCostLow, right.annualCostHigh]) ?? Number.POSITIVE_INFINITY);
      case "tuition-asc":
        return (left.tuitionEU ?? Number.POSITIVE_INFINITY) - (right.tuitionEU ?? Number.POSITIVE_INFINITY);
      case "city-asc":
        return left.city.localeCompare(right.city);
      case "institution-asc":
        return left.institutionName.localeCompare(right.institutionName);
      case "programme-asc":
        return left.programmeName.localeCompare(right.programmeName);
      case "score-desc":
      default:
        return right.scoring.totalScore - left.scoring.totalScore;
    }
  });

  return filtered;
}
