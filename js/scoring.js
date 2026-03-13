import { clamp } from "./utils.js";

function average(values) {
  const valid = values.filter((value) => value != null && !Number.isNaN(value));
  if (!valid.length) {
    return null;
  }
  return valid.reduce((sum, value) => sum + value, 0) / valid.length;
}

function normalizeBudgetFit(programme, preferences) {
  const annual = average([programme.annualCostLow, programme.annualCostHigh]);
  const maxAnnual = preferences.maxAnnualCost || (preferences.maxTuitionPerYear && preferences.maxMonthlyLivingCost
    ? preferences.maxTuitionPerYear + (preferences.maxMonthlyLivingCost * 12)
    : null);

  if (annual == null && programme.tuitionEU == null) {
    return 45;
  }
  if (!maxAnnual) {
    const tuition = programme.tuitionEU ?? 5000;
    return clamp(100 - ((tuition - 2500) / 120), 35, 95);
  }
  if (annual == null) {
    return 55;
  }
  if (annual <= maxAnnual) {
    return clamp(100 - ((annual / maxAnnual) * 25), 70, 100);
  }
  const overshootRatio = (annual - maxAnnual) / maxAnnual;
  return clamp(70 - (overshootRatio * 180), 0, 69);
}

function normalizeAcademicFit(programme, preferences) {
  let score = 55;
  if (preferences.institutionOrientation !== "open" && programme.institutionType) {
    score += preferences.institutionOrientation === programme.institutionType ? 18 : -10;
  }
  if (preferences.studyStylePreference === "broad" && programme.broadVsSpecialised != null) {
    score += (programme.broadVsSpecialised - 3) * 12;
  }
  if (preferences.studyStylePreference === "specialised" && programme.broadVsSpecialised != null) {
    score += (3 - programme.broadVsSpecialised) * 12;
  }
  if (preferences.internshipInterest === "high" && programme.practicalVsTheoretical != null) {
    score += (programme.practicalVsTheoretical - 3) * 10;
  }
  if (preferences.internshipInterest === "low" && programme.practicalVsTheoretical != null) {
    score += (3 - programme.practicalVsTheoretical) * 8;
  }
  if (preferences.mathComfort === "low" && programme.mathRequirement === "required") {
    score -= 28;
  }
  if (preferences.mathComfort === "high" && programme.mathRequirement === "required") {
    score += 10;
  }
  return clamp(score, 0, 100);
}

function normalizeCareerOptionality(programme, preferences) {
  let score = 52;
  const bias = preferences.careerOptionalityImportance === "high" ? 1.2 : preferences.careerOptionalityImportance === "low" ? 0.8 : 1;
  if (programme.broadVsSpecialised != null) {
    score += (programme.broadVsSpecialised - 3) * 14 * bias;
  }
  if (preferences.subjectCertainty === "low" && programme.broadVsSpecialised != null) {
    score += (programme.broadVsSpecialised - 3) * 8;
  }
  if (programme.internshipComponent === "yes") {
    score += 8;
  }
  return clamp(score, 0, 100);
}

function normalizeLanguageFit(programme, preferences) {
  let score = programme.fullyEnglish ? 85 : 40;
  if (preferences.englishOnlyRequired && !programme.fullyEnglish) {
    return 0;
  }
  if (programme.localLanguageNeededForInternship === "yes") {
    score -= 22;
  }
  if (programme.localLanguageNeededForInternship === "maybe") {
    score -= 10;
  }
  if (preferences.internshipInterest === "high" && programme.internshipComponent === "yes") {
    score += 10;
  }
  return clamp(score, 0, 100);
}

function normalizeLocationFit(programme, preferences) {
  let score = 55;
  if (preferences.preferredCountries.length) {
    score += preferences.preferredCountries.includes(programme.country) ? 18 : -18;
  }
  if (programme.housingPressureScore != null) {
    const tolerance = preferences.housingRiskTolerance === "high" ? 5 : preferences.housingRiskTolerance === "medium" ? 3 : 1;
    score += (tolerance - programme.housingPressureScore) * 8;
  }
  const size = programme.institution?.approximateSize?.toLowerCase() ?? "";
  if (preferences.citySizePreference !== "no preference" && size) {
    if (preferences.citySizePreference === "large" && size.includes("large")) {
      score += 10;
    } else if (preferences.citySizePreference === "small" && size.includes("small")) {
      score += 10;
    } else if (preferences.citySizePreference === "medium" && size.includes("medium")) {
      score += 10;
    }
  }
  return clamp(score, 0, 100);
}

function normalizeAdmissionsFit(programme, preferences) {
  let score = 70;
  if (programme.mathRequirement === "required" && preferences.mathComfort === "low") {
    score -= 35;
  }
  if (programme.mathRequirement === "recommended" && preferences.mathComfort === "low") {
    score -= 18;
  }
  if (programme.portfolioRequired) {
    score -= 18;
  }
  if (programme.englishProofRequired) {
    score -= 8;
  }
  return clamp(score, 0, 100);
}

function normalizeReputationFit(programme) {
  const inst = programme.institution;
  if (!inst) return 45;

  let score;
  const band = inst.rankingBand;
  if (band === "top-100") {
    score = 90;
  } else if (band === "101-250") {
    score = 75;
  } else if (band === "251-500") {
    score = 60;
  } else if (band === "501+") {
    score = 45;
  } else {
    const instType = programme.institutionType;
    score = instType && instType.includes("applied") ? 50 : 45;
  }

  const accreditations = inst.accreditations ?? "";
  const accreditationBonuses = ["AACSB", "EQUIS", "AMBA", "EPAS"];
  let accreditationBonus = 0;
  for (const accreditation of accreditationBonuses) {
    if (accreditations.includes(accreditation)) {
      accreditationBonus += 5;
    }
  }
  score += Math.min(accreditationBonus, 15);

  if (inst.studentSatisfactionScore != null && inst.studentSatisfactionScore > 7.5) {
    score += 8;
  }

  return clamp(score, 0, 100);
}

export function computeProgrammeScore(programme, preferences) {
  const subScores = {
    budgetFit: Math.round(normalizeBudgetFit(programme, preferences)),
    academicStyleFit: Math.round(normalizeAcademicFit(programme, preferences)),
    careerOptionalityFit: Math.round(normalizeCareerOptionality(programme, preferences)),
    languageInternshipFit: Math.round(normalizeLanguageFit(programme, preferences)),
    locationCityFit: Math.round(normalizeLocationFit(programme, preferences)),
    admissionsFeasibility: Math.round(normalizeAdmissionsFit(programme, preferences)),
    institutionReputation: Math.round(normalizeReputationFit(programme)),
  };

  const totalScore = Math.round(
    (subScores.budgetFit * 0.22)
    + (subScores.academicStyleFit * 0.18)
    + (subScores.careerOptionalityFit * 0.18)
    + (subScores.languageInternshipFit * 0.14)
    + (subScores.locationCityFit * 0.08)
    + (subScores.admissionsFeasibility * 0.08)
    + (subScores.institutionReputation * 0.12)
  );

  return { totalScore, subScores };
}

