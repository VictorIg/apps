import {
  normalizeText,
  parseBooleanish,
  parseNumber,
  parseYesNoMaybe,
  slugify,
} from "./utils.js";

export class DataValidationError extends Error {
  constructor(message, details = []) {
    super(message);
    this.name = "DataValidationError";
    this.details = details;
  }
}

const RAW_COLUMNS = {
  programmes: [
    "country",
    "city",
    "institution_name",
    "programme_name",
    "field_family",
    "degree_level",
    "degree_type",
    "fully_english_boolean",
    "tuition_eu_annual",
    "official_programme_url",
  ],
  institutions: ["institution_name", "country", "city"],
  cities: ["country", "city"],
};

const CAREER_REQUIRED_FIELDS = ["field_family", "description_1_sentence", "typical_tasks"];

function coerceCareerRows(rawValue, depth = 0) {
  if (Array.isArray(rawValue)) {
    return rawValue;
  }

  if (typeof rawValue === "string") {
    if (depth > 2) {
      throw new DataValidationError("careers.json must contain an array of career objects", [
        "careers.json appears to be repeatedly string-encoded",
      ]);
    }
    try {
      const parsed = JSON.parse(rawValue);
      return coerceCareerRows(parsed, depth + 1);
    } catch {
      throw new DataValidationError("careers.json must contain an array of career objects", [
        "careers.json string could not be parsed as JSON",
      ]);
    }
  }

  if (rawValue && typeof rawValue === "object") {
    if (Array.isArray(rawValue.careers)) {
      return rawValue.careers;
    }
    if (Array.isArray(rawValue.data)) {
      return rawValue.data;
    }
    if (Array.isArray(rawValue.items)) {
      return rawValue.items;
    }

    const numericKeys = Object.keys(rawValue).filter((key) => /^\d+$/.test(key));
    if (numericKeys.length) {
      return numericKeys
        .sort((left, right) => Number(left) - Number(right))
        .map((key) => rawValue[key]);
    }
  }

  throw new DataValidationError("careers.json must contain an array of career objects", [
    `careers.json top-level type: ${rawValue === null ? "null" : typeof rawValue}`,
  ]);
}

function requireColumns(datasetName, rows, requiredColumns) {
  if (!rows.length) {
    throw new DataValidationError(`${datasetName} is empty`, [`${datasetName}: no rows found`]);
  }
  const headers = Object.keys(rows[0]);
  const missingColumns = requiredColumns.filter((column) => !headers.includes(column));
  if (missingColumns.length) {
    throw new DataValidationError(`Missing required columns in ${datasetName}`, missingColumns.map((column) => `${datasetName}.${column}`));
  }
}

function requireCareerFields(careersRows) {
  const issues = [];
  careersRows.forEach((row, index) => {
    CAREER_REQUIRED_FIELDS.forEach((field) => {
      const value = row?.[field];
      const isEmptyArray = Array.isArray(value) && !value.length;
      if (value == null || value === "" || isEmptyArray) {
        issues.push(`careers[${index}].${field}`);
      }
    });
  });
  if (issues.length) {
    throw new DataValidationError("Missing required career fields", issues);
  }
}

function buildInstitutionMap(institutions) {
  return new Map(institutions.map((institution) => [institution.institutionName, institution]));
}

function buildCityMap(cities) {
  return new Map(cities.map((city) => [`${city.country}::${city.city}`, city]));
}

function validateProgramme(programme) {
  const issues = [];
  [
    "id",
    "country",
    "city",
    "institutionName",
    "programmeName",
    "fieldFamily",
    "degreeLevel",
    "degreeType",
    "fullyEnglish",
    "tuitionEU",
    "officialProgrammeUrl",
  ].forEach((field) => {
    if (programme[field] == null || programme[field] === "") {
      issues.push(`programme:${programme.programmeName || "unknown"}.${field}`);
    }
  });
  return issues;
}

function validateInstitution(institution) {
  const issues = [];
  ["institutionName", "country", "city"].forEach((field) => {
    if (!institution[field]) {
      issues.push(`institution:${institution.institutionName || "unknown"}.${field}`);
    }
  });
  return issues;
}

function validateCity(city) {
  const issues = [];
  ["country", "city"].forEach((field) => {
    if (!city[field]) {
      issues.push(`city:${city.city || "unknown"}.${field}`);
    }
  });
  return issues;
}

function normalizeInstitutionType(value) {
  const normalized = normalizeText(value).toLowerCase();
  if (!normalized) {
    return null;
  }
  if (normalized.includes("applied")) {
    return "applied sciences";
  }
  if (normalized.includes("research")) {
    return "research university";
  }
  return normalized;
}

export function normalizeRequirement(value) {
  const normalized = normalizeText(value).toLowerCase();
  if (!normalized || normalized === "no") {
    return "none";
  }
  if (
    normalized.includes("no explicit")
    || normalized.includes("no strong")
    || normalized.includes("no university")
    || normalized === "none"
  ) {
    return "none";
  }
  if (normalized.includes("varies")) {
    return "varies by programme";
  }
  if (
    normalized.includes("strong")
    || normalized.includes("required")
    || normalized.includes("advanced")
    || normalized.includes("intermediate")
    || normalized === "yes"
  ) {
    return "required";
  }
  if (
    normalized.includes("recommended")
    || normalized.includes("likely")
    || normalized.includes("helpful")
    || normalized.includes("useful")
    || normalized.includes("readiness")
    || normalized.includes("background")
    || normalized.includes("basic")
  ) {
    return "recommended";
  }
  return normalized;
}

export function normalizeInternshipComponent(value) {
  const normalized = normalizeText(value).toLowerCase();
  if (!normalized) {
    return "unknown";
  }
  if (normalized.includes("unknown") || normalized.includes("not specified")) {
    return "unknown";
  }
  if (normalized.includes("no formal internship") || normalized === "no") {
    return "no";
  }
  if (
    normalized.includes("optional")
    || normalized.includes("varies")
    || normalized.includes("project")
    || normalized.includes("research")
    || normalized.includes("field/")
    || normalized.includes("lab/")
    || normalized.includes("exchange")
    || normalized.includes("embedded")
    || normalized.includes("likely")
  ) {
    return "maybe";
  }
  if (normalized.includes("yes") || normalized.includes("required") || normalized.includes("internship")) {
    return "yes";
  }
  return parseYesNoMaybe(normalized);
}

export function normalizeLanguageRequirement(value) {
  const normalized = normalizeText(value).toLowerCase();
  if (!normalized) {
    return "unknown";
  }
  if (normalized.includes("unknown") || normalized.includes("not specified")) {
    return "unknown";
  }
  if (normalized.includes("possible") || normalized.includes("possibly") || normalized.includes("varies") || normalized.includes("maybe")) {
    return "maybe";
  }
  if (/\bno\b/.test(normalized)) {
    return "no";
  }
  if (normalized.includes("yes") || normalized.includes("required")) {
    return "yes";
  }
  return parseYesNoMaybe(normalized);
}

function normalizeStudyAbroadOption(value) {
  return parseYesNoMaybe(value);
}

function normalizeCareer(career) {
  return {
    fieldFamily: normalizeText(career.field_family),
    description: normalizeText(career.description_1_sentence),
    typicalTasks: career.typical_tasks ?? [],
    whatStudentsMisjudge: normalizeText(career.what_students_misjudge),
    academicProfileFit: normalizeText(career.academic_profile_fit),
    mathIntensity: parseNumber(career.math_intensity_1_to_5),
    writingIntensity: parseNumber(career.writing_intensity_1_to_5),
    peopleIntensity: parseNumber(career.people_intensity_1_to_5),
    ambiguityTolerance: parseNumber(career.ambiguity_tolerance_1_to_5),
    commonEntryRoles: career.common_entry_roles ?? [],
    sampleEmployers: career.sample_employers ?? [],
    interviewQuestions: career.interview_questions_for_insiders ?? [],
    youtubeSuggestions: career.youtube_search_queries ?? career["3_recommended_video_titles_or_channels"] ?? [],
    adjacentFields: career.adjacent_fields_to_compare ?? [],
    redFlags: career.red_flags_for_student ?? [],
  };
}

function normalizeInstitution(row) {
  return {
    institutionName: normalizeText(row.institution_name),
    country: normalizeText(row.country),
    city: normalizeText(row.city),
    institutionType: normalizeInstitutionType(row.institution_type),
    publicPrivate: normalizeText(row.public_private),
    approximateSize: normalizeText(row.approximate_size),
    knownStrengths: normalizeText(row.known_strengths),
    knownWeaknesses: normalizeText(row.known_weaknesses),
    costLevelCity: normalizeText(row.cost_level_city),
    housingPressureScore: parseNumber(row.housing_pressure_score),
    website: normalizeText(row.website),
    officialProgrammePortal: normalizeText(row.official_programme_portal),
    openDayUrl: normalizeText(row.official_open_day_url),
    notes: normalizeText(row.notes),
    sourceDateChecked: normalizeText(row.source_date_checked) || null,
    qsWorldRank: parseNumber(row.qs_world_rank),
    theWorldRank: normalizeText(row.the_world_rank) || null,
    rankingBand: normalizeText(row.ranking_band) || "unranked",
    nationalRankLabel: normalizeText(row.national_rank_label) || null,
    accreditations: normalizeText(row.accreditations) || null,
    studentSatisfactionScore: parseNumber(row.student_satisfaction_score),
    graduateEmploymentRate: parseNumber(row.graduate_employment_rate),
  };
}

function normalizeCity(row) {
  return {
    country: normalizeText(row.country),
    city: normalizeText(row.city),
    rentRoomLow: parseNumber(row.rent_room_low),
    rentRoomHigh: parseNumber(row.rent_room_high),
    monthlyNonRentLow: parseNumber(row.monthly_non_rent_low),
    monthlyNonRentHigh: parseNumber(row.monthly_non_rent_high),
    monthlyTotalLow: parseNumber(row.monthly_total_low),
    monthlyTotalHigh: parseNumber(row.monthly_total_high),
    housingAvailabilityRisk: normalizeText(row.housing_availability_risk),
    transportNotes: normalizeText(row.transport_notes),
    comments: normalizeText(row.comments),
    sourceUrl: normalizeText(row.source_url),
    sourceDateChecked: normalizeText(row.source_date_checked) || null,
  };
}

function normalizeProgramme(row, institutionMap, cityMap) {
  const country = normalizeText(row.country);
  const city = normalizeText(row.city);
  const institutionName = normalizeText(row.institution_name);
  const institution = institutionMap.get(institutionName);
  const cityInfo = cityMap.get(`${country}::${city}`);

  const tuitionEU = parseNumber(row.tuition_eu_annual);
  const livingCostMonthlyLow = parseNumber(row.estimated_living_cost_monthly_low) ?? cityInfo?.monthlyTotalLow ?? null;
  const livingCostMonthlyHigh = parseNumber(row.estimated_living_cost_monthly_high) ?? cityInfo?.monthlyTotalHigh ?? null;
  const rawAnnualCostLow = parseNumber(row.total_estimated_annual_cost_low);
  const rawAnnualCostHigh = parseNumber(row.total_estimated_annual_cost_high);
  const annualCostLow = rawAnnualCostLow ?? (tuitionEU != null && livingCostMonthlyLow != null ? tuitionEU + (livingCostMonthlyLow * 12) : null);
  const annualCostHigh = rawAnnualCostHigh ?? (tuitionEU != null && livingCostMonthlyHigh != null ? tuitionEU + (livingCostMonthlyHigh * 12) : null);

  return {
    id: slugify(`${institutionName}-${row.programme_name}-${country}-${city}`),
    country,
    region: normalizeText(row.region),
    city,
    institutionName,
    programmeName: normalizeText(row.programme_name),
    fieldFamily: normalizeText(row.field_family),
    subfield: normalizeText(row.subfield),
    degreeLevel: normalizeText(row.degree_level),
    degreeType: normalizeText(row.degree_type),
    institutionType: normalizeInstitutionType(row.institution_type) ?? institution?.institutionType ?? null,
    fullyEnglish: parseBooleanish(row.fully_english_boolean) ?? false,
    tuitionEU,
    adminFeesAnnual: parseNumber(row.admin_fees_annual),
    livingCostMonthlyLow,
    livingCostMonthlyHigh,
    annualCostLow,
    annualCostHigh,
    officialProgrammeUrl: normalizeText(row.official_programme_url),
    officialTuitionUrl: normalizeText(row.official_tuition_url),
    officialAdmissionsUrl: normalizeText(row.official_admissions_url),
    durationYears: parseNumber(row.duration_years),
    teachingLanguage: normalizeText(row.teaching_language),
    broadVsSpecialised: parseNumber(row.broad_vs_specialised_score),
    practicalVsTheoretical: parseNumber(row.practical_vs_theoretical_score),
    internshipComponent: normalizeInternshipComponent(row.internship_component),
    localLanguageNeededForInternship: normalizeLanguageRequirement(row.local_language_needed_for_internship),
    mathRequirement: normalizeRequirement(row.math_requirement),
    portfolioRequired: parseBooleanish(row.portfolio_required),
    englishProofRequired: parseBooleanish(row.english_proof_required),
    admissionsNotes: normalizeText(row.admissions_notes),
    applicationDeadline: normalizeText(row.application_deadline_main),
    studyAbroadOption: normalizeStudyAbroadOption(row.study_abroad_option),
    housingPressureScore: parseNumber(row.housing_pressure_score) ?? institution?.housingPressureScore ?? null,
    notes: normalizeText(row.notes),
    sourceDateChecked: normalizeText(row.source_date_checked) || null,
    institution,
    cityInfo,
    dataQuality: {
      hasLivingCostData: livingCostMonthlyLow != null || livingCostMonthlyHigh != null,
      hasAnnualCostData: annualCostLow != null || annualCostHigh != null,
      usesDerivedAnnualCost: rawAnnualCostLow == null || rawAnnualCostHigh == null,
      hasInstitutionContext: Boolean(institution),
      hasCityContext: Boolean(cityInfo),
    },
  };
}

export function normalizeDatasets({ programmesRows, institutionsRows, citiesRows, careersRows }) {
  requireColumns("programmes.csv", programmesRows, RAW_COLUMNS.programmes);
  requireColumns("institutions.csv", institutionsRows, RAW_COLUMNS.institutions);
  requireColumns("cities.csv", citiesRows, RAW_COLUMNS.cities);
  const normalizedCareerRows = coerceCareerRows(careersRows);
  requireCareerFields(normalizedCareerRows);

  const institutions = institutionsRows.map(normalizeInstitution);
  const cities = citiesRows.map(normalizeCity);
  const careers = normalizedCareerRows.map(normalizeCareer);

  const institutionMap = buildInstitutionMap(institutions);
  const cityMap = buildCityMap(cities);
  const programmes = programmesRows.map((row) => normalizeProgramme(row, institutionMap, cityMap));

  const issues = [
    ...institutions.flatMap(validateInstitution),
    ...cities.flatMap(validateCity),
    ...programmes.flatMap(validateProgramme),
  ];

  if (issues.length) {
    console.error("Data validation failed", issues);
    throw new DataValidationError("Dataset validation failed", issues);
  }

  return { programmes, institutions, cities, careers };
}
