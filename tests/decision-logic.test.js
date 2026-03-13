import test from "node:test";
import assert from "node:assert/strict";

import { deriveFilteredProgrammes, getActiveFilterChips, normalizeBudgetBucketValue, TUITION_BUCKET_OPTIONS } from "../js/filters.js";
import {
  normalizeInternshipComponent,
  normalizeLanguageRequirement,
  normalizeRequirement,
} from "../js/schema.js";
import { parseYesNoMaybe } from "../js/utils.js";

const basePreferences = {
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

const baseFilters = {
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

function buildProgramme(overrides = {}) {
  return {
    id: overrides.id ?? "programme",
    country: overrides.country ?? "Netherlands",
    city: overrides.city ?? "Tilburg",
    institutionName: overrides.institutionName ?? "Example University",
    programmeName: overrides.programmeName ?? "Example Programme",
    fieldFamily: overrides.fieldFamily ?? "Business",
    subfield: overrides.subfield ?? "business",
    degreeLevel: overrides.degreeLevel ?? "Bachelor",
    degreeType: overrides.degreeType ?? "BSc",
    institutionType: overrides.institutionType ?? "research university",
    fullyEnglish: overrides.fullyEnglish ?? true,
    tuitionEU: overrides.tuitionEU ?? 2500,
    livingCostMonthlyLow: overrides.livingCostMonthlyLow ?? 900,
    livingCostMonthlyHigh: overrides.livingCostMonthlyHigh ?? 1100,
    annualCostLow: overrides.annualCostLow ?? 14000,
    annualCostHigh: overrides.annualCostHigh ?? 16000,
    broadVsSpecialised: overrides.broadVsSpecialised ?? 3,
    practicalVsTheoretical: overrides.practicalVsTheoretical ?? 3,
    internshipComponent: overrides.internshipComponent ?? "maybe",
    localLanguageNeededForInternship: overrides.localLanguageNeededForInternship ?? "maybe",
    mathRequirement: overrides.mathRequirement ?? "none",
    portfolioRequired: overrides.portfolioRequired ?? false,
    englishProofRequired: overrides.englishProofRequired ?? false,
    durationYears: overrides.durationYears ?? 3,
    institution: overrides.institution ?? { approximateSize: "medium" },
    housingPressureScore: overrides.housingPressureScore ?? 3,
  };
}

test("parseYesNoMaybe keeps unknown and possible values distinct", () => {
  assert.equal(parseYesNoMaybe("unknown"), "unknown");
  assert.equal(parseYesNoMaybe("not specified"), "unknown");
  assert.equal(parseYesNoMaybe("possibly"), "maybe");
  assert.equal(parseYesNoMaybe("no"), "no");
});

test("normalizers collapse free-form dataset values into stable enums", () => {
  assert.equal(normalizeRequirement("no explicit math requirement"), "none");
  assert.equal(normalizeRequirement("basic quantitative readiness helpful"), "recommended");
  assert.equal(normalizeRequirement("strong mathematics required"), "required");
  assert.equal(normalizeInternshipComponent("optional/varies"), "maybe");
  assert.equal(normalizeInternshipComponent("no formal internship core visible"), "no");
  assert.equal(normalizeLanguageRequirement("possibly"), "maybe");
});

test("preferred countries act as an include filter for matching results", () => {
  const programmes = [
    buildProgramme({ id: "nl", country: "Netherlands" }),
    buildProgramme({ id: "de", country: "Germany", institutionName: "Other University", programmeName: "Other Programme" }),
  ];

  const filtered = deriveFilteredProgrammes(programmes, basePreferences, baseFilters, []);

  assert.deepEqual(filtered.map((programme) => programme.id), ["nl"]);
});


test("budget buckets round custom persisted values up to the next sensible option", () => {
  assert.equal(normalizeBudgetBucketValue(4200, TUITION_BUCKET_OPTIONS, ""), 5000);
  assert.equal(normalizeBudgetBucketValue("", TUITION_BUCKET_OPTIONS, ""), "");
});

test("effective budget chips use the stricter cap between profile and programme filters", () => {
  const preferences = { ...basePreferences, maxTuitionPerYear: 5000, maxMonthlyLivingCost: 1300, maxAnnualCost: 21000 };
  const filters = { ...baseFilters, tuitionMax: 10000, livingCostMax: 900, annualCostMax: 18000 };

  const chips = getActiveFilterChips(preferences, filters);

  assert.ok(chips.includes("Tuition <= EUR 5,000"));
  assert.ok(chips.includes("Living <= EUR 900/mo"));
  assert.ok(chips.includes("Annual <= EUR 18,000/year"));
});

test("profile-only plausible count is never lower than fully filtered count", () => {
  const programmes = [
    buildProgramme({ id: "nl-a", country: "Netherlands", fieldFamily: "Business" }),
    buildProgramme({ id: "nl-b", country: "Netherlands", fieldFamily: "Engineering" }),
  ];
  const strictFilters = { ...baseFilters, fieldFamily: "Business" };

  const profileOnly = deriveFilteredProgrammes(programmes, basePreferences, baseFilters, []);
  const fullyFiltered = deriveFilteredProgrammes(programmes, basePreferences, strictFilters, []);

  assert.ok(profileOnly.length >= fullyFiltered.length);
});