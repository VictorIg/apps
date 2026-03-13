import { ANNUAL_COST_BUCKET_OPTIONS, deriveFilteredProgrammes, getActiveFilterChips, getDefaultFilters, getProgrammeCollections, LIVING_COST_BUCKET_OPTIONS, TUITION_BUCKET_OPTIONS } from "./filters.js";
import { computeProgrammeScore } from "./scoring.js";
import {
  average,
  computeDegreeCost,
  escapeHtml,
  formatBooleanLabel,
  formatCurrency,
  formatDegreeCost,
  formatRange,
  formatRankBadge,
  formatScoreLabel,
  scoreToBand,
  titleCase,
} from "./utils.js";

const NAV_ITEMS = [
  ["programmes", "Programmes"],
  ["careers", "Careers"],
  ["saved", "Saved"],
  ["cities", "Cities"],
];


function getProgrammeById(state, id) {
  const programme = state.filteredProgrammes.find((item) => item.id === id)
    ?? state.allProgrammes.find((item) => item.id === id)
    ?? null;

  if (!programme) {
    return null;
  }

  return programme.scoring
    ? programme
    : { ...programme, scoring: computeProgrammeScore(programme, state.preferences) };
}

function getSavedCount(state) {
  return new Set([...state.shortlist, ...state.compareList]).size;
}

function truncateText(value, limit = 150) {
  const text = String(value ?? "").trim();
  if (!text) {
    return "No extra notes in dataset yet.";
  }
  if (text.length <= limit) {
    return text;
  }
  return `${text.slice(0, limit).trimEnd()}...`;
}

function getAdmissionsSummary(programme) {
  const blockers = [];
  if (programme.mathRequirement === "required") {
    blockers.push("math required");
  } else if (programme.mathRequirement === "recommended") {
    blockers.push("math recommended");
  } else if (programme.mathRequirement === "varies by programme") {
    blockers.push("math varies");
  }
  if (programme.portfolioRequired) {
    blockers.push("portfolio");
  }
  if (programme.englishProofRequired) {
    blockers.push("English proof");
  }
  return blockers.length ? blockers.join(", ") : "Low friction";
}

function getPlacementNote(programme) {
  const internship = programme.internshipComponent === "unknown" ? "not specified" : programme.internshipComponent;
  const language = programme.localLanguageNeededForInternship === "unknown" ? "not specified" : programme.localLanguageNeededForInternship;
  return `Placement ${internship}; local language ${language}`;
}

function hasAdvancedProgrammeFilters(filters) {
  return Boolean(
    filters.city
    || filters.institution
    || filters.institutionType
    || filters.tuitionMax !== ""
    || filters.livingCostMax !== ""
    || filters.annualCostMax !== ""
    || filters.breadthPreference !== "any"
    || filters.practicalPreference !== "any"
    || filters.internshipFilter !== "any"
    || filters.internshipLanguageFilter !== "any"
    || filters.durationYears
    || filters.excludeMathRequirement
    || filters.excludePortfolioRequirement
    || filters.excludeEnglishProofRequirement
  );
}
function getProgrammeMatchMetrics(state) {
  const profileFitCount = deriveFilteredProgrammes(
    state.allProgrammes,
    state.preferences,
    getDefaultFilters(),
    state.shortlist
  ).length;

  return {
    programmesLive: state.allProgrammes.length,
    profileFitCount,
    matchingNow: state.filteredProgrammes.length,
  };
}

const CHECKLIST_ITEMS = [
  { key: "transcriptReady", label: "Transcript ready" },
  { key: "englishProofSent", label: "English proof sent" },
  { key: "applied", label: "Applied" },
  { key: "offerReceived", label: "Offer received" },
  { key: "accepted", label: "Accepted" },
];

function renderRadarChart(subScores, size = 120) {
  const keys = Object.keys(subScores);
  const count = keys.length;
  const cx = size / 2;
  const cy = size / 2;
  const radius = size / 2 - 12;
  const angleStep = (2 * Math.PI) / count;

  function polarToXY(value, index) {
    const angle = angleStep * index - Math.PI / 2;
    const r = (value / 100) * radius;
    return [cx + r * Math.cos(angle), cy + r * Math.sin(angle)];
  }

  const gridLines = [25, 50, 75, 100].map((level) => {
    const points = keys.map((_, i) => polarToXY(level, i).join(",")).join(" ");
    return `<polygon points="${points}" fill="none" stroke="rgba(255,255,255,0.08)" stroke-width="0.5"/>`;
  }).join("");

  const axisLines = keys.map((_, i) => {
    const [x, y] = polarToXY(100, i);
    return `<line x1="${cx}" y1="${cy}" x2="${x}" y2="${y}" stroke="rgba(255,255,255,0.1)" stroke-width="0.5"/>`;
  }).join("");

  const dataPoints = keys.map((key, i) => polarToXY(subScores[key], i).join(",")).join(" ");

  const labels = keys.map((key, i) => {
    const [x, y] = polarToXY(115, i);
    const shortLabel = key.replace(/([A-Z])/g, " $1").trim().split(" ").map(w => w[0]).join("");
    return `<text x="${x}" y="${y}" fill="rgba(255,255,255,0.5)" font-size="7" text-anchor="middle" dominant-baseline="central">${escapeHtml(shortLabel)}</text>`;
  }).join("");

  return `
    <svg class="radar-chart" viewBox="0 0 ${size} ${size}" width="${size}" height="${size}">
      ${gridLines}
      ${axisLines}
      <polygon points="${dataPoints}" fill="rgba(99,179,237,0.2)" stroke="rgb(99,179,237)" stroke-width="1.5"/>
      ${labels}
    </svg>
  `;
}

function renderRankingBadge(programme) {
  const badge = formatRankBadge(programme.institution);
  if (!badge) return "";
  return `<span class="chip chip-rank">${escapeHtml(badge)}</span>`;
}

function renderChecklist(programmeId, plannerData) {
  const data = plannerData[programmeId] ?? {};
  return `
    <div class="checklist">
      ${CHECKLIST_ITEMS.map((item) => `
        <label class="checklist-item">
          <input type="checkbox" data-collection="plannerData" data-id="${programmeId}" data-field="${item.key}" ${data[item.key] ? "checked" : ""}>
          <span>${escapeHtml(item.label)}</span>
        </label>
      `).join("")}
    </div>
  `;
}

function getRecommendations(programme, allProgrammes, preferences, limit = 4) {
  return allProgrammes
    .filter((p) => p.id !== programme.id && p.fieldFamily === programme.fieldFamily)
    .map((p) => ({ ...p, scoring: computeProgrammeScore(p, preferences) }))
    .sort((a, b) => Math.abs(a.scoring.totalScore - programme.scoring.totalScore) - Math.abs(b.scoring.totalScore - programme.scoring.totalScore))
    .slice(0, limit);
}

function renderLoading() {
  return `
    <div class="loading-screen">
      <p class="eyebrow">Uni</p>
      <h1>Loading decision cockpit...</h1>
      <p>Serving the app over local HTTP is required for CSV and JSON loading.</p>
    </div>
  `;
}

function renderError(state) {
  const details = (state.error?.details ?? []).map((detail) => `<li>${escapeHtml(detail)}</li>`).join("");
  return `
    <section class="error-screen">
      <p class="eyebrow">Data Error</p>
      <h1>${escapeHtml(state.error?.message ?? "Dataset parsing failed")}</h1>
      <p>The app stops on schema problems so you can fix the source files instead of browsing partial data.</p>
      <ul>${details}</ul>
    </section>
  `;
}

function renderNav(state) {
  return `
    <header class="topbar">
      <div>
        <p class="eyebrow">Uni</p>
        <h1>Decision cockpit</h1>
      </div>
      <nav class="topnav">
        ${NAV_ITEMS.map(([route, label]) => `
          <button class="nav-button ${state.route === route ? "is-active" : ""}" data-action="navigate" data-route="${route}">
            ${label}
          </button>
        `).join("")}
      </nav>
      <aside class="sticky-summary">
        <button class="summary-pill" data-action="navigate" data-route="saved">Saved ${getSavedCount(state)}</button>
        <button class="summary-pill" data-action="navigate" data-route="saved">Compare ${state.compareList.length}</button>
      </aside>
    </header>
  `;
}

function renderMetric(label, value, emphasis = "") {
  return `
    <article class="metric-card ${emphasis}">
      <p>${escapeHtml(label)}</p>
      <strong>${escapeHtml(value)}</strong>
    </article>
  `;
}

function renderBucketSelect(path, currentValue, options, emptyLabel) {
  const renderedOptions = emptyLabel == null
    ? [...options]
    : [{ value: "", label: emptyLabel }, ...options];

  if (currentValue !== "" && currentValue != null && !renderedOptions.some((option) => String(option.value) === String(currentValue))) {
    renderedOptions.push({
      value: currentValue,
      label: `Up to EUR ${Number(currentValue).toLocaleString("en-US")}`
    });
  }

  return `
    <select data-path="${path}" data-value-type="number">
      ${renderedOptions.map((option) => `
        <option value="${escapeHtml(option.value)}" ${String(currentValue) === String(option.value) ? "selected" : ""}>
          ${escapeHtml(option.label)}
        </option>
      `).join("")}
    </select>
  `;
}
function getBucketLabel(options, value, emptyLabel) {
  if (value === "" || value == null) {
    return emptyLabel;
  }
  return options.find((option) => Number(option.value) === Number(value))?.label ?? emptyLabel;
}

function getCoreFitSummary(state) {
  return [
    getBucketLabel(TUITION_BUCKET_OPTIONS, state.preferences.maxTuitionPerYear, "No tuition cap"),
    getBucketLabel(LIVING_COST_BUCKET_OPTIONS, state.preferences.maxMonthlyLivingCost, "No living-cost cap"),
    getBucketLabel(ANNUAL_COST_BUCKET_OPTIONS, state.preferences.maxAnnualCost, "No annual-cost cap"),
    `English only: ${state.preferences.englishOnlyRequired ? "Yes" : "No"}`,
    `Institution: ${state.preferences.institutionOrientation === "open" ? "Open" : titleCase(state.preferences.institutionOrientation)}`,
    `Study style: ${titleCase(state.preferences.studyStylePreference)}`,
    `Practical exposure: ${titleCase(state.preferences.internshipInterest)}`,
  ];
}
function getProgrammeDataSignals(programme) {
  const signals = [];
  if (programme.sourceDateChecked) {
    signals.push(`Checked ${programme.sourceDateChecked}`);
  }
  if (programme.dataQuality?.usesDerivedAnnualCost) {
    signals.push("Annual cost partly derived");
  }
  if (!programme.dataQuality?.hasInstitutionContext) {
    signals.push("Institution context missing");
  }
  if (!programme.dataQuality?.hasCityContext) {
    signals.push("City context missing");
  }
  return signals;
}

function renderProgrammeDataSignals(programme) {
  const signals = getProgrammeDataSignals(programme);
  if (!signals.length) {
    return "";
  }
  return `
    <div class="tag-row quality-row">
      ${signals.map((signal) => `<span class="chip chip-subtle">${escapeHtml(signal)}</span>`).join("")}
    </div>
  `;
}

function renderProgrammeCard(programme, state) {
  const isShortlisted = state.shortlist.includes(programme.id);
  const isCompared = state.compareList.includes(programme.id);
  const annualAverage = average([programme.annualCostLow, programme.annualCostHigh]);
  const leadingSignals = Object.entries(programme.scoring.subScores)
    .sort((left, right) => right[1] - left[1])
    .slice(0, 3);

  return `
    <article class="programme-card">
      <div class="card-header">
        <div>
          <p class="card-kicker">${escapeHtml(programme.fieldFamily)} - ${escapeHtml(programme.degreeType)} ${renderRankingBadge(programme)}</p>
          <h3>${escapeHtml(programme.programmeName)}</h3>
          <p class="programme-meta">${escapeHtml(programme.institutionName)} - ${escapeHtml(programme.city)}, ${escapeHtml(programme.country)}</p>
        </div>
        <div class="card-header-right">
          ${renderRadarChart(programme.scoring.subScores, 80)}
          <div class="score-badge score-${formatScoreLabel(programme.scoring.totalScore).toLowerCase()}">
            <span>${programme.scoring.totalScore}</span>
            <small>${formatScoreLabel(programme.scoring.totalScore)}</small>
          </div>
        </div>
      </div>
      <div class="card-grid compact-grid">
        <div>
          <span>Tuition</span>
          <strong>${formatCurrency(programme.tuitionEU)}</strong>
        </div>
        <div>
          <span>Annual total</span>
          <strong>${annualAverage != null ? formatRange(programme.annualCostLow, programme.annualCostHigh) : "Cost data incomplete"}</strong>
        </div>
        <div>
          <span>Degree total</span>
          <strong>${formatDegreeCost(programme)}</strong>
        </div>
        <div>
          <span>Language</span>
          <strong>${escapeHtml(programme.teachingLanguage || (programme.fullyEnglish ? "English" : "Mixed"))}</strong>
        </div>
      </div>
      <div class="tag-row dense-row">
        <span class="chip">${escapeHtml(scoreToBand(programme.broadVsSpecialised, "Specialised", "Broad"))}</span>
        <span class="chip">${escapeHtml(scoreToBand(programme.practicalVsTheoretical, "Theoretical", "Practical"))}</span>
        <span class="chip">${escapeHtml(getAdmissionsSummary(programme))}</span>
      </div>
      <p class="subtle-note">${escapeHtml(getPlacementNote(programme))}</p>
      ${renderProgrammeDataSignals(programme)}
      <p class="muted programme-preview">${escapeHtml(truncateText(programme.admissionsNotes || programme.notes))}</p>
      <div class="score-breakdown compact-breakdown">
        ${leadingSignals.map(([key, value]) => `
          <span><strong>${value}</strong> ${escapeHtml(key.replace(/([A-Z])/g, " $1"))}</span>
        `).join("")}
      </div>
      <div class="card-actions compact-actions">
        <button data-action="open-detail" data-id="${programme.id}">Details</button>
        <button data-action="toggle-shortlist" data-id="${programme.id}" class="${isShortlisted ? "is-active" : ""}">
          ${isShortlisted ? "Saved" : "Save"}
        </button>
        <button data-action="toggle-compare" data-id="${programme.id}" class="${isCompared ? "is-active" : ""}">
          ${isCompared ? "Compared" : "Compare"}
        </button>
      </div>
    </article>
  `;
}

function renderPreferenceCountryChips(state) {
  const options = getProgrammeCollections(state.allProgrammes).countries;
  return options.map((country) => {
    const isSelected = state.preferences.preferredCountries.includes(country);
    return `
    <button
      class="chip country-chip ${isSelected ? "country-chip-selected" : ""}"
      data-action="toggle-country-preference"
      data-value="${escapeHtml(country)}"
      aria-pressed="${isSelected ? "true" : "false"}"
    >
      <span>${escapeHtml(country)}</span>
      <strong class="country-chip-state">${isSelected ? "Selected" : "Add"}</strong>
    </button>
  `;
  }).join("");
}

function renderCoreFitPanel(state) {
  const coreFitSummary = getCoreFitSummary(state);
  return `
    <section class="panel">
      <div class="section-header">
        <div>
          <p class="eyebrow">Student profile</p>
          <h2>Core fit</h2>
        </div>
        <button data-action="reset-preferences">Reset defaults</button>
      </div>
      <div class="form-grid">
        <label class="full-span">
          <span>Preferred countries</span>
          <div class="chip-group country-chip-group">${renderPreferenceCountryChips(state)}</div>
          <p class="field-hint">Selected countries are included in matching results.</p>
        </label>
        <label><span>Max tuition / year</span>${renderBucketSelect("preferences.maxTuitionPerYear", state.preferences.maxTuitionPerYear, TUITION_BUCKET_OPTIONS, "No tuition cap")}</label>
        <label><span>Max living / month</span>${renderBucketSelect("preferences.maxMonthlyLivingCost", state.preferences.maxMonthlyLivingCost, LIVING_COST_BUCKET_OPTIONS, "No living-cost cap")}</label>
        <label><span>Max annual cost</span>${renderBucketSelect("preferences.maxAnnualCost", state.preferences.maxAnnualCost, ANNUAL_COST_BUCKET_OPTIONS, "No annual-cost cap")}</label>
        <label><span>English-only degree required</span><select data-path="preferences.englishOnlyRequired"><option value="true" ${state.preferences.englishOnlyRequired ? "selected" : ""}>Yes</option><option value="false" ${!state.preferences.englishOnlyRequired ? "selected" : ""}>No</option></select></label>
        <label><span>Institution type</span><select data-path="preferences.institutionOrientation"><option value="open" ${state.preferences.institutionOrientation === "open" ? "selected" : ""}>Open</option><option value="research university" ${state.preferences.institutionOrientation === "research university" ? "selected" : ""}>Research university</option><option value="applied sciences" ${state.preferences.institutionOrientation === "applied sciences" ? "selected" : ""}>Applied sciences</option></select></label>
        <label><span>Broad vs specialised</span><select data-path="preferences.studyStylePreference"><option value="open" ${state.preferences.studyStylePreference === "open" ? "selected" : ""}>Open</option><option value="broad" ${state.preferences.studyStylePreference === "broad" ? "selected" : ""}>Broad</option><option value="specialised" ${state.preferences.studyStylePreference === "specialised" ? "selected" : ""}>Specialised</option></select></label>
        <label><span>Practical exposure</span><select data-path="preferences.internshipInterest"><option value="low" ${state.preferences.internshipInterest === "low" ? "selected" : ""}>Low</option><option value="medium" ${state.preferences.internshipInterest === "medium" ? "selected" : ""}>Medium</option><option value="high" ${state.preferences.internshipInterest === "high" ? "selected" : ""}>High</option></select></label>
      </div>
      <div class="chip-group core-fit-summary">${coreFitSummary.map((item) => `<span class="chip chip-selected">${escapeHtml(item)}</span>`).join("")}</div>
      <details class="filter-disclosure profile-disclosure">
        <summary>Profile nuance</summary>
        <div class="form-grid disclosure-grid">
          <label><span>Math comfort</span><select data-path="preferences.mathComfort"><option value="low" ${state.preferences.mathComfort === "low" ? "selected" : ""}>Low</option><option value="medium" ${state.preferences.mathComfort === "medium" ? "selected" : ""}>Medium</option><option value="high" ${state.preferences.mathComfort === "high" ? "selected" : ""}>High</option></select></label>
          <label><span>Writing comfort</span><select data-path="preferences.writingComfort"><option value="low" ${state.preferences.writingComfort === "low" ? "selected" : ""}>Low</option><option value="medium" ${state.preferences.writingComfort === "medium" ? "selected" : ""}>Medium</option><option value="high" ${state.preferences.writingComfort === "high" ? "selected" : ""}>High</option></select></label>
          <label><span>City size</span><select data-path="preferences.citySizePreference"><option value="no preference" ${state.preferences.citySizePreference === "no preference" ? "selected" : ""}>No preference</option><option value="small" ${state.preferences.citySizePreference === "small" ? "selected" : ""}>Small</option><option value="medium" ${state.preferences.citySizePreference === "medium" ? "selected" : ""}>Medium</option><option value="large" ${state.preferences.citySizePreference === "large" ? "selected" : ""}>Large</option></select></label>
          <label><span>Housing risk tolerance</span><select data-path="preferences.housingRiskTolerance"><option value="low" ${state.preferences.housingRiskTolerance === "low" ? "selected" : ""}>Low</option><option value="medium" ${state.preferences.housingRiskTolerance === "medium" ? "selected" : ""}>Medium</option><option value="high" ${state.preferences.housingRiskTolerance === "high" ? "selected" : ""}>High</option></select></label>
          <label><span>Subject certainty</span><select data-path="preferences.subjectCertainty"><option value="low" ${state.preferences.subjectCertainty === "low" ? "selected" : ""}>Low</option><option value="medium" ${state.preferences.subjectCertainty === "medium" ? "selected" : ""}>Medium</option><option value="high" ${state.preferences.subjectCertainty === "high" ? "selected" : ""}>High</option></select></label>
          <label><span>Career optionality</span><select data-path="preferences.careerOptionalityImportance"><option value="low" ${state.preferences.careerOptionalityImportance === "low" ? "selected" : ""}>Low</option><option value="medium" ${state.preferences.careerOptionalityImportance === "medium" ? "selected" : ""}>Medium</option><option value="high" ${state.preferences.careerOptionalityImportance === "high" ? "selected" : ""}>High</option></select></label>
        </div>
      </details>
    </section>
  `;
}

function renderDashboard(state) {
  return renderProgrammes(state);
}

function renderProgrammeFilters(state) {
  const collections = getProgrammeCollections(state.allProgrammes);
  const chips = getActiveFilterChips(state.preferences, state.filters);
  const optionList = (values, current) => values.map((value) => `<option value="${escapeHtml(value)}" ${current === value ? "selected" : ""}>${escapeHtml(value)}</option>`).join("");

  return `
    <section class="panel sticky-panel">
      <div class="section-header">
        <div>
          <p class="eyebrow">Programme explorer</p>
          <h2>Refine results</h2>
        </div>
        <button data-action="clear-programme-filters">Reset filters</button>
      </div>
      <div class="form-grid filters-grid compact-filters">
        <label class="full-span"><span>Search</span><input type="search" data-path="filters.search" value="${escapeHtml(state.filters.search)}" placeholder="programme, institution, city, field"></label>
        <label><span>Field family</span><select data-path="filters.fieldFamily"><option value="">All</option>${optionList(collections.fieldFamilies, state.filters.fieldFamily)}</select></label>
        <label><span>Country</span><select data-path="filters.country"><option value="">All</option>${optionList(collections.countries, state.filters.country)}</select></label>
        <label><span>Degree type</span><select data-path="filters.degreeType"><option value="">All</option>${optionList(collections.degreeTypes, state.filters.degreeType)}</select></label>
        <label><span>Sort</span><select data-path="filters.sortBy"><option value="score-desc" ${state.filters.sortBy === "score-desc" ? "selected" : ""}>Best match</option><option value="annual-cost-asc" ${state.filters.sortBy === "annual-cost-asc" ? "selected" : ""}>Annual cost</option><option value="tuition-asc" ${state.filters.sortBy === "tuition-asc" ? "selected" : ""}>Tuition</option><option value="city-asc" ${state.filters.sortBy === "city-asc" ? "selected" : ""}>City</option><option value="institution-asc" ${state.filters.sortBy === "institution-asc" ? "selected" : ""}>Institution</option><option value="programme-asc" ${state.filters.sortBy === "programme-asc" ? "selected" : ""}>Programme</option></select></label>
      </div>
      <div class="toggle-row">
        <label><input type="checkbox" data-path="filters.fullyEnglishOnly" ${state.filters.fullyEnglishOnly ? "checked" : ""}> English only</label>
        <label><input type="checkbox" data-path="filters.shortlistOnly" ${state.filters.shortlistOnly ? "checked" : ""}> Saved only</label>
      </div>
      <details class="filter-disclosure" ${hasAdvancedProgrammeFilters(state.filters) ? "open" : ""}>
        <summary>Advanced filters</summary>
        <p class="muted">Use these when you need a tighter cut. Placement filters stay here because they are secondary for most browsing.</p>
        <div class="form-grid filters-grid disclosure-grid">
          <label><span>City</span><select data-path="filters.city"><option value="">All</option>${optionList(collections.cities, state.filters.city)}</select></label>
          <label><span>Institution</span><select data-path="filters.institution"><option value="">All</option>${optionList(collections.institutions, state.filters.institution)}</select></label>
          <label><span>Institution type</span><select data-path="filters.institutionType"><option value="">All</option>${optionList(collections.institutionTypes, state.filters.institutionType)}</select></label>
          <label><span>Duration</span><select data-path="filters.durationYears"><option value="">Any</option>${optionList(collections.durations, state.filters.durationYears)}</select></label>
          <label><span>Tuition max</span>${renderBucketSelect("filters.tuitionMax", state.filters.tuitionMax, TUITION_BUCKET_OPTIONS, "Any")}</label>
          <label><span>Living max / month</span>${renderBucketSelect("filters.livingCostMax", state.filters.livingCostMax, LIVING_COST_BUCKET_OPTIONS, "Any")}</label>
          <label><span>Annual total max</span>${renderBucketSelect("filters.annualCostMax", state.filters.annualCostMax, ANNUAL_COST_BUCKET_OPTIONS, "Any")}</label>
          <label><span>Breadth</span><select data-path="filters.breadthPreference"><option value="any" ${state.filters.breadthPreference === "any" ? "selected" : ""}>Any</option><option value="broad" ${state.filters.breadthPreference === "broad" ? "selected" : ""}>Broad</option><option value="specialised" ${state.filters.breadthPreference === "specialised" ? "selected" : ""}>Specialised</option></select></label>
          <label><span>Style</span><select data-path="filters.practicalPreference"><option value="any" ${state.filters.practicalPreference === "any" ? "selected" : ""}>Any</option><option value="practical" ${state.filters.practicalPreference === "practical" ? "selected" : ""}>Practical</option><option value="theoretical" ${state.filters.practicalPreference === "theoretical" ? "selected" : ""}>Theoretical</option></select></label>
          <label><span>Placement component</span><select data-path="filters.internshipFilter"><option value="any" ${state.filters.internshipFilter === "any" ? "selected" : ""}>Any</option><option value="yes" ${state.filters.internshipFilter === "yes" ? "selected" : ""}>Yes</option><option value="maybe" ${state.filters.internshipFilter === "maybe" ? "selected" : ""}>Maybe / varies</option><option value="no" ${state.filters.internshipFilter === "no" ? "selected" : ""}>No</option></select></label>
          <label><span>Local language for placement</span><select data-path="filters.internshipLanguageFilter"><option value="any" ${state.filters.internshipLanguageFilter === "any" ? "selected" : ""}>Any</option><option value="no" ${state.filters.internshipLanguageFilter === "no" ? "selected" : ""}>No</option><option value="maybe" ${state.filters.internshipLanguageFilter === "maybe" ? "selected" : ""}>Maybe</option><option value="yes" ${state.filters.internshipLanguageFilter === "yes" ? "selected" : ""}>Yes</option></select></label>
        </div>
        <div class="toggle-row disclosure-toggles">
          <label><input type="checkbox" data-path="filters.excludeMathRequirement" ${state.filters.excludeMathRequirement ? "checked" : ""}> Exclude maths req.</label>
          <label><input type="checkbox" data-path="filters.excludePortfolioRequirement" ${state.filters.excludePortfolioRequirement ? "checked" : ""}> Exclude portfolio</label>
          <label><input type="checkbox" data-path="filters.excludeEnglishProofRequirement" ${state.filters.excludeEnglishProofRequirement ? "checked" : ""}> Exclude English proof</label>
        </div>
      </details>
      ${chips.length ? `<div class="chip-group active-chip-row">${chips.map((chip) => `<span class="chip chip-selected">${escapeHtml(chip)}</span>`).join("")}</div>` : ""}
    </section>
  `;
}

function renderProgrammes(state) {
  const promisingFields = state.careers.filter((career) => state.careerFlags[career.fieldFamily]?.status === "promising");
  const metrics = getProgrammeMatchMetrics(state);
  return `
    <section class="page-grid explorer-grid unified-explorer-grid">
      <section class="stack explorer-sidebar">
        ${renderCoreFitPanel(state)}
        ${renderProgrammeFilters(state)}
      </section>
      <section class="stack">
        <section class="panel metric-grid">
          ${renderMetric("Programmes live", String(metrics.programmesLive))}
          ${renderMetric("Plausible options", String(metrics.profileFitCount))}
          ${renderMetric("Matching now", String(metrics.matchingNow), "metric-accent")}
          ${renderMetric("Field families flagged", String(promisingFields.length))}
        </section>
        <section class="panel">
          <div class="section-header results-toolbar">
            <div>
              <p class="eyebrow">Unified exploration</p>
              <h2>${metrics.matchingNow} matching now</h2>
              <p class="muted">${metrics.profileFitCount} plausible options from ${metrics.programmesLive} programmes live based on your core-fit profile.</p>
            </div>
            <button data-action="navigate" data-route="saved">Open saved workspace</button>
          </div>
          <div class="programme-results">
            ${state.filteredProgrammes.length ? state.filteredProgrammes.map((programme) => renderProgrammeCard(programme, state)).join("") : `<p class="empty-state">No programmes match the current filters. Relax budget caps, explicit country filters, or admissions blockers.</p>`}
          </div>
        </section>
      </section>
    </section>
  `;
}

function renderComparePanel(state) {
  const compared = state.compareList.map((id) => getProgrammeById(state, id)).filter(Boolean);
  if (compared.length < 2) {
    return `
      <section class="panel">
        <div class="section-header"><div><p class="eyebrow">Compare view</p><h2>Select 2 to 5 programmes</h2></div><button data-action="navigate" data-route="programmes">Browse programmes</button></div>
        <p class="empty-state">Use compare inside the explorer or the saved list. Comparison now lives inside the saved workspace instead of having its own top-level page.</p>
      </section>
    `;
  }
  const breadthTarget = state.preferences.studyStylePreference === "specialised"
    ? 1
    : state.preferences.studyStylePreference === "broad"
      ? 5
      : 3;
  const compareBy = {
    annualBest: [...compared].sort((a, b) => (average([a.annualCostLow, a.annualCostHigh]) ?? 1e9) - (average([b.annualCostLow, b.annualCostHigh]) ?? 1e9))[0]?.id,
    annualWorst: [...compared].sort((a, b) => (average([b.annualCostLow, b.annualCostHigh]) ?? -1) - (average([a.annualCostLow, a.annualCostHigh]) ?? -1))[0]?.id,
    tuitionBest: [...compared].sort((a, b) => (a.tuitionEU ?? 1e9) - (b.tuitionEU ?? 1e9))[0]?.id,
    tuitionWorst: [...compared].sort((a, b) => (b.tuitionEU ?? -1) - (a.tuitionEU ?? -1))[0]?.id,
    livingBest: [...compared].sort((a, b) => (average([a.livingCostMonthlyLow, a.livingCostMonthlyHigh]) ?? 1e9) - (average([b.livingCostMonthlyLow, b.livingCostMonthlyHigh]) ?? 1e9))[0]?.id,
    livingWorst: [...compared].sort((a, b) => (average([b.livingCostMonthlyLow, b.livingCostMonthlyHigh]) ?? -1) - (average([a.livingCostMonthlyLow, a.livingCostMonthlyHigh]) ?? -1))[0]?.id,
    languageBest: [...compared].sort((a, b) => ({ no: 0, maybe: 1, yes: 2 }[a.localLanguageNeededForInternship] ?? 99) - ({ no: 0, maybe: 1, yes: 2 }[b.localLanguageNeededForInternship] ?? 99))[0]?.id,
    languageWorst: [...compared].sort((a, b) => ({ no: 0, maybe: 1, yes: 2 }[b.localLanguageNeededForInternship] ?? -1) - ({ no: 0, maybe: 1, yes: 2 }[a.localLanguageNeededForInternship] ?? -1))[0]?.id,
    breadthBest: [...compared].sort((a, b) => Math.abs((a.broadVsSpecialised ?? 3) - breadthTarget) - Math.abs((b.broadVsSpecialised ?? 3) - breadthTarget))[0]?.id,
    breadthWorst: [...compared].sort((a, b) => Math.abs((b.broadVsSpecialised ?? 3) - breadthTarget) - Math.abs((a.broadVsSpecialised ?? 3) - breadthTarget))[0]?.id,
    admissionsBest: [...compared].sort((a, b) => ((a.mathRequirement !== "none") + Number(Boolean(a.portfolioRequired)) + Number(Boolean(a.englishProofRequired))) - ((b.mathRequirement !== "none") + Number(Boolean(b.portfolioRequired)) + Number(Boolean(b.englishProofRequired))))[0]?.id,
    admissionsWorst: [...compared].sort((a, b) => ((b.mathRequirement !== "none") + Number(Boolean(b.portfolioRequired)) + Number(Boolean(b.englishProofRequired))) - ((a.mathRequirement !== "none") + Number(Boolean(a.portfolioRequired)) + Number(Boolean(a.englishProofRequired))))[0]?.id,
  };
  return `
    <section class="panel">
      <div class="section-header sticky-header">
        <div><p class="eyebrow">Compare view</p><h2>${compared.length} programmes side by side</h2></div>
        <button data-action="clear-compare">Clear compare</button>
      </div>
      <div class="compare-grid">
        ${compared.map((programme) => `
          <article class="compare-column">
            <div class="compare-top">
              <p class="card-kicker">${escapeHtml(programme.fieldFamily)}</p>
              <h3>${escapeHtml(programme.programmeName)}</h3>
              <p>${escapeHtml(programme.institutionName)} - ${escapeHtml(programme.city)}</p>
              <div class="card-actions">
                <button data-action="open-detail" data-id="${programme.id}">Details</button>
                <button data-action="toggle-compare" data-id="${programme.id}">Remove</button>
              </div>
            </div>
            ${renderRadarChart(programme.scoring.subScores, 100)}
            <dl class="compare-list">
              <div><dt>Total score</dt><dd>${programme.scoring.totalScore}</dd></div>
              <div><dt>Ranking</dt><dd>${escapeHtml(formatRankBadge(programme.institution) || "Unranked")}</dd></div>
              <div class="${programme.id === compareBy.annualBest ? "compare-best" : programme.id === compareBy.annualWorst ? "compare-worst" : ""}"><dt>Annual total</dt><dd>${formatRange(programme.annualCostLow, programme.annualCostHigh)}</dd></div>
              <div><dt>Degree total</dt><dd>${formatDegreeCost(programme)}</dd></div>
              <div class="${programme.id === compareBy.tuitionBest ? "compare-best" : programme.id === compareBy.tuitionWorst ? "compare-worst" : ""}"><dt>Tuition</dt><dd>${formatCurrency(programme.tuitionEU)}</dd></div>
              <div class="${programme.id === compareBy.livingBest ? "compare-best" : programme.id === compareBy.livingWorst ? "compare-worst" : ""}"><dt>Living / month</dt><dd>${formatRange(programme.livingCostMonthlyLow, programme.livingCostMonthlyHigh)}</dd></div>
              <div><dt>Degree</dt><dd>${escapeHtml(programme.degreeType)}</dd></div>
              <div class="${programme.id === compareBy.languageBest ? "compare-best" : programme.id === compareBy.languageWorst ? "compare-worst" : ""}"><dt>Language risk</dt><dd>${escapeHtml(programme.localLanguageNeededForInternship)}</dd></div>
              <div class="${programme.id === compareBy.breadthBest ? "compare-best" : programme.id === compareBy.breadthWorst ? "compare-worst" : ""}"><dt>Breadth</dt><dd>${escapeHtml(scoreToBand(programme.broadVsSpecialised, "Specialised", "Broad"))}</dd></div>
              <div class="${programme.id === compareBy.admissionsBest ? "compare-best" : programme.id === compareBy.admissionsWorst ? "compare-worst" : ""}"><dt>Admissions friction</dt><dd>${escapeHtml(getAdmissionsSummary(programme))}</dd></div>
              <div><dt>Placement note</dt><dd>${escapeHtml(getPlacementNote(programme))}</dd></div>
            </dl>
            <div class="score-breakdown compact-breakdown">
              ${Object.entries(programme.scoring.subScores).map(([key, value]) => `<span><strong>${value}</strong> ${escapeHtml(key.replace(/([A-Z])/g, " $1"))}</span>`).join("")}
            </div>
          </article>
        `).join("")}
      </div>
    </section>
  `;
}

function renderCareers(state) {
  return `
    <section class="stack">
      <section class="panel">
        <div class="section-header">
          <div><p class="eyebrow">Career lens</p><h2>Qualitative for now</h2></div>
          <button data-action="navigate" data-route="saved">Open saved workspace</button>
        </div>
        <p class="muted">This section is ready for salary and demand signals later. The structure is already good enough to attach official labour-market sources without redesigning the page again.</p>
      </section>
      ${state.careers.map((career) => {
        const flag = state.careerFlags[career.fieldFamily] ?? {};
        const matchingProgrammes = state.allProgrammes.filter((programme) => programme.fieldFamily === career.fieldFamily).slice(0, 6);
        return `
          <article class="panel">
            <div class="section-header">
              <div><p class="eyebrow">Field family</p><h2>${escapeHtml(career.fieldFamily)}</h2></div>
              <div class="button-row">
                <button data-action="set-career-status" data-field="${escapeHtml(career.fieldFamily)}" data-status="promising" class="${flag.status === "promising" ? "is-active" : ""}">Promising</button>
                <button data-action="set-career-status" data-field="${escapeHtml(career.fieldFamily)}" data-status="uncertain" class="${flag.status === "uncertain" ? "is-active" : ""}">Uncertain</button>
                <button data-action="set-career-status" data-field="${escapeHtml(career.fieldFamily)}" data-status="not for us" class="${flag.status === "not for us" ? "is-active" : ""}">Not for us</button>
                <button data-action="focus-field-programmes" data-field="${escapeHtml(career.fieldFamily)}">Matching programmes</button>
              </div>
            </div>
            <div class="career-grid">
              <div>
                <p>${escapeHtml(career.description)}</p>
                <p class="muted">${escapeHtml(career.whatStudentsMisjudge || career.academicProfileFit || "")}</p>
                <div class="chip-group">
                  <span class="chip">Math ${career.mathIntensity ?? "?"}/5</span>
                  <span class="chip">Writing ${career.writingIntensity ?? "?"}/5</span>
                  <span class="chip">People ${career.peopleIntensity ?? "?"}/5</span>
                  <span class="chip">Ambiguity ${career.ambiguityTolerance ?? "?"}/5</span>
                </div>
              </div>
              <div>
                <h3>Typical tasks</h3>
                <ul>${career.typicalTasks.map((item) => `<li>${escapeHtml(item)}</li>`).join("")}</ul>
                <h3>Common entry roles</h3>
                <ul>${career.commonEntryRoles.map((item) => `<li>${escapeHtml(item)}</li>`).join("")}</ul>
              </div>
              <div>
                <h3>Adjacent fields</h3>
                <ul>${career.adjacentFields.map((item) => `<li>${escapeHtml(item)}</li>`).join("")}</ul>
                <h3>Questions for insiders</h3>
                <ul>${career.interviewQuestions.map((item) => `<li>${escapeHtml(item)}</li>`).join("")}</ul>
              </div>
            </div>
            <label><span>Career notes</span><textarea data-collection="careerFlags" data-id="${escapeHtml(career.fieldFamily)}" data-field="notes">${escapeHtml(flag.notes ?? "")}</textarea></label>
            <div class="related-list">${matchingProgrammes.map((programme) => `<button class="chip" data-action="toggle-shortlist" data-id="${programme.id}">${escapeHtml(programme.programmeName)}</button>`).join("")}</div>
          </article>
        `;
      }).join("")}
    </section>
  `;
}

function renderSaved(state) {
  const shortlisted = state.shortlist.map((id) => getProgrammeById(state, id)).filter(Boolean);
  return `
    <section class="stack">
      <section class="panel">
        <div class="section-header">
          <div><p class="eyebrow">Saved workspace</p><h2>Shortlist, notes, and compare</h2></div>
          <div class="button-row">
            <button data-action="navigate" data-route="programmes">Browse programmes</button>
            <button data-action="export-json">Export JSON</button>
            <button data-action="print-summary">Print summary</button>
            <button data-action="clear-saved-data">Clear saved data</button>
          </div>
        </div>
        <div class="saved-metrics">
          <span class="chip chip-selected">Saved ${getSavedCount(state)}</span>
          <span class="chip chip-selected">Compare ${state.compareList.length}/5</span>
          <span class="chip chip-selected">Shortlist ${state.shortlist.length}</span>
        </div>
        <p class="muted">This workspace already persists locally in the browser via localStorage. Close the tab and reopen it later: preferences, shortlist, notes, and compare state stay available on the same device.</p>
      </section>
      ${renderComparePanel(state)}
      <section class="panel">
        <div class="section-header">
          <div><p class="eyebrow">Shortlist</p><h2>${shortlisted.length} saved programmes</h2></div>
          <button data-action="navigate" data-route="programmes">Add more</button>
        </div>
        ${shortlisted.length ? `<div class="programme-results saved-results">${shortlisted.map((programme) => `
          <article class="panel shortlist-panel">
            <div class="section-header">
              <div><p class="eyebrow">${escapeHtml(programme.fieldFamily)} ${renderRankingBadge(programme)}</p><h2>${escapeHtml(programme.programmeName)}</h2><p>${escapeHtml(programme.institutionName)} - ${escapeHtml(programme.city)}</p></div>
              <div class="button-row">
                <button data-action="open-detail" data-id="${programme.id}">Details</button>
                <button data-action="toggle-compare" data-id="${programme.id}" class="${state.compareList.includes(programme.id) ? "is-active" : ""}">Compare</button>
                <button data-action="toggle-shortlist" data-id="${programme.id}">Remove</button>
              </div>
            </div>
            <div class="card-grid compact-grid">
              <div><span>Tuition</span><strong>${formatCurrency(programme.tuitionEU)}</strong></div>
              <div><span>Degree total</span><strong>${formatDegreeCost(programme)}</strong></div>
              <div><span>Deadline</span><strong>${escapeHtml(programme.applicationDeadline || "Check page")}</strong></div>
              <div><span>Score</span><strong>${programme.scoring.totalScore}</strong></div>
            </div>
            ${renderChecklist(programme.id, state.plannerData)}
            <p class="subtle-note">${escapeHtml(getPlacementNote(programme))}</p>
            <label><span>Programme notes</span><textarea data-collection="programmeNotes" data-id="${programme.id}" data-field="general">${escapeHtml(state.programmeNotes[programme.id]?.general ?? "")}</textarea></label>
          </article>
        `).join("")}</div>` : `<p class="empty-state">No shortlist items yet. Save a few strong candidates from the explorer first.</p>`}
      </section>
      ${renderDeadlineTimeline(shortlisted)}
    </section>
  `;
}

function renderDetailModal(state) {
  if (!state.ui.detailProgrammeId) {
    return "";
  }
  const programme = getProgrammeById(state, state.ui.detailProgrammeId);
  if (!programme) {
    return "";
  }
  const note = state.programmeNotes[programme.id] ?? {};
  const isShortlisted = state.shortlist.includes(programme.id);
  const isCompared = state.compareList.includes(programme.id);
  return `
    <div class="modal-backdrop" data-action="close-detail">
      <aside class="detail-modal" onclick="event.stopPropagation()">
        <div class="section-header">
          <div><p class="eyebrow">${escapeHtml(programme.fieldFamily)}</p><h2>${escapeHtml(programme.programmeName)}</h2><p>${escapeHtml(programme.institutionName)} - ${escapeHtml(programme.city)}, ${escapeHtml(programme.country)}</p></div>
          <button data-action="close-detail">Close</button>
        </div>
        <div class="button-row">
          <button data-action="toggle-shortlist" data-id="${programme.id}" class="${isShortlisted ? "is-active" : ""}">${isShortlisted ? "Saved" : "Save"}</button>
          <button data-action="toggle-compare" data-id="${programme.id}" class="${isCompared ? "is-active" : ""}">${isCompared ? "Compared" : "Compare"}</button>
          <a href="${escapeHtml(programme.officialProgrammeUrl)}" target="_blank" rel="noreferrer">Programme page</a>
          <a href="${escapeHtml(programme.officialTuitionUrl || programme.officialProgrammeUrl)}" target="_blank" rel="noreferrer">Tuition page</a>
          <a href="${escapeHtml(programme.officialAdmissionsUrl || programme.officialProgrammeUrl)}" target="_blank" rel="noreferrer">Admissions page</a>
          ${programme.institution?.openDayUrl ? `<a href="${escapeHtml(programme.institution.openDayUrl)}" target="_blank" rel="noreferrer">Open day</a>` : ""}
          <button data-action="scroll-detail" data-target="detail-institution">Institution</button>
          <button data-action="scroll-detail" data-target="detail-city">City</button>
        </div>
        ${renderProgrammeDataSignals(programme)}
        ${renderRadarChart(programme.scoring.subScores, 140)}
        <div class="card-grid compact-grid">
          <div><span>Tuition</span><strong>${formatCurrency(programme.tuitionEU)}</strong></div>
          <div><span>Living / month</span><strong>${formatRange(programme.livingCostMonthlyLow, programme.livingCostMonthlyHigh)}</strong></div>
          <div><span>Annual total</span><strong>${formatRange(programme.annualCostLow, programme.annualCostHigh)}</strong></div>
          <div><span>Degree total</span><strong>${formatDegreeCost(programme)}</strong></div>
          <div><span>Language</span><strong>${escapeHtml(programme.teachingLanguage || (programme.fullyEnglish ? "English" : "Mixed"))}</strong></div>
          <div><span>Duration</span><strong>${escapeHtml(programme.durationYears ? `${programme.durationYears} years` : "n/a")}</strong></div>
          <div><span>Application deadline</span><strong>${escapeHtml(programme.applicationDeadline || "Check official page")}</strong></div>
        </div>
        <div class="detail-grid">
          <section>
            <h3>Programme overview</h3>
            <p>${escapeHtml(programme.notes || programme.admissionsNotes || "Dataset note unavailable.")}</p>
            <p><strong>Good fit if:</strong> you want ${escapeHtml(scoreToBand(programme.broadVsSpecialised, "focused", "flexible"))} study and can handle ${escapeHtml(scoreToBand(programme.practicalVsTheoretical, "theory-led", "practical"))} learning.</p>
            <p><strong>Placement note:</strong> ${escapeHtml(getPlacementNote(programme))}.</p>
          </section>
          <section id="detail-institution">
            <h3>Institution and city</h3>
            <p>${escapeHtml(programme.institution?.notes || "No institution note.")}</p>
            <div class="chip-group">
              ${renderRankingBadge(programme)}
              <span class="chip">${escapeHtml(programme.institutionType || "Institution type unknown")}</span>
              <span class="chip">Housing pressure ${escapeHtml(programme.housingPressureScore ?? "n/a")}</span>
              ${programme.institution?.accreditations ? `<span class="chip chip-accent">${escapeHtml(programme.institution.accreditations)}</span>` : ""}
              ${programme.institution?.studentSatisfactionScore ? `<span class="chip">Satisfaction ${programme.institution.studentSatisfactionScore}/10</span>` : ""}
              ${programme.institution?.graduateEmploymentRate ? `<span class="chip">Employment ${programme.institution.graduateEmploymentRate}%</span>` : ""}
              <span class="chip chip-subtle">Institution checked ${escapeHtml(programme.institution?.sourceDateChecked || "n/a")}</span>
            </div>
            ${programme.institution?.nationalRankLabel ? `<p class="muted">${escapeHtml(programme.institution.nationalRankLabel)}</p>` : ""}
          </section>
          <section id="detail-city">
            <h3>City info</h3>
            <p>${escapeHtml(programme.cityInfo?.comments || "No city comment.")}</p>
            <p class="muted">${escapeHtml(programme.cityInfo?.transportNotes || "")}</p>
            <p class="muted">City cost source checked ${escapeHtml(programme.cityInfo?.sourceDateChecked || "n/a")}</p>
          </section>
          <section>
            <h3>Admissions and workability</h3>
            <ul>
              <li>Math requirement: ${escapeHtml(programme.mathRequirement)}</li>
              <li>Portfolio required: ${escapeHtml(formatBooleanLabel(programme.portfolioRequired))}</li>
              <li>English proof required: ${escapeHtml(formatBooleanLabel(programme.englishProofRequired))}</li>
              <li>Placement component: ${escapeHtml(programme.internshipComponent)}</li>
              <li>Local language for placement: ${escapeHtml(programme.localLanguageNeededForInternship)}</li>
              <li>Study abroad option: ${escapeHtml(programme.studyAbroadOption)}</li>
            </ul>
            <p class="muted">${escapeHtml(programme.admissionsNotes || "No admissions notes in dataset.")}</p>
          </section>
        </div>
        ${(() => { const recs = getRecommendations(programme, state.allProgrammes, state.preferences); return recs.length ? `
        <section>
          <h3>Similar programmes</h3>
          <div class="chip-group">${recs.map((r) => `<button class="chip" data-action="open-detail" data-id="${r.id}">${escapeHtml(r.programmeName)} (${r.scoring.totalScore})</button>`).join("")}</div>
        </section>` : ""; })()}
        <label><span>Notes</span><textarea data-collection="programmeNotes" data-id="${programme.id}" data-field="general">${escapeHtml(note.general ?? "")}</textarea></label>
      </aside>
    </div>
  `;
}

export function renderPrintSummary(state) {
  const shortlisted = state.shortlist.map((id) => getProgrammeById(state, id)).filter(Boolean);
  return `<!DOCTYPE html><html lang="en"><head><meta charset="UTF-8"><title>Uni Shortlist Summary</title><style>body{font-family:Georgia,serif;padding:32px;color:#111}h1,h2{margin-bottom:8px}section{margin-bottom:28px}.card{border:1px solid #ccc;padding:16px;margin-bottom:16px;border-radius:12px}</style></head><body><h1>Uni shortlist summary</h1><p>Generated from the local decision app.</p><section><h2>Preferences</h2><pre>${escapeHtml(JSON.stringify(state.preferences, null, 2))}</pre></section><section><h2>Shortlist</h2>${shortlisted.map((programme) => `<article class="card"><h3>${escapeHtml(programme.programmeName)}</h3><p>${escapeHtml(programme.institutionName)} - ${escapeHtml(programme.city)}, ${escapeHtml(programme.country)}</p><p>Tuition ${formatCurrency(programme.tuitionEU)} - Annual ${formatRange(programme.annualCostLow, programme.annualCostHigh)} - Score ${programme.scoring.totalScore}</p><p>${escapeHtml(state.programmeNotes[programme.id]?.general ?? "")}</p></article>`).join("")}</section></body></html>`;
}

function renderDeadlineTimeline(shortlisted) {
  const withDeadlines = shortlisted
    .filter((p) => p.applicationDeadline)
    .sort((a, b) => {
      const dateA = new Date(a.applicationDeadline.replace(/^(\d{1,2})\s/, "$1 "));
      const dateB = new Date(b.applicationDeadline.replace(/^(\d{1,2})\s/, "$1 "));
      return (Number.isNaN(dateA.getTime()) ? 1e15 : dateA.getTime()) - (Number.isNaN(dateB.getTime()) ? 1e15 : dateB.getTime());
    });
  if (!withDeadlines.length) return "";
  return `
    <section class="panel">
      <div class="section-header"><div><p class="eyebrow">Timeline</p><h2>Application deadlines</h2></div></div>
      <div class="timeline">
        ${withDeadlines.map((p) => {
          const deadlineDate = new Date(p.applicationDeadline.replace(/^(\d{1,2})\s/, "$1 "));
          const now = new Date();
          const daysLeft = Number.isNaN(deadlineDate.getTime()) ? null : Math.ceil((deadlineDate - now) / (1000 * 60 * 60 * 24));
          const urgency = daysLeft != null && daysLeft < 0 ? "past" : daysLeft != null && daysLeft < 30 ? "urgent" : daysLeft != null && daysLeft < 90 ? "soon" : "normal";
          return `
            <div class="timeline-item timeline-${urgency}">
              <div class="timeline-date"><strong>${escapeHtml(p.applicationDeadline)}</strong>${daysLeft != null ? `<small>${daysLeft < 0 ? `${Math.abs(daysLeft)}d ago` : `${daysLeft}d left`}</small>` : ""}</div>
              <div class="timeline-detail">
                <button data-action="open-detail" data-id="${p.id}">${escapeHtml(p.programmeName)}</button>
                <span class="muted">${escapeHtml(p.institutionName)}</span>
              </div>
            </div>`;
        }).join("")}
      </div>
    </section>
  `;
}

function renderCities(state) {
  const cities = state.cities;
  if (!cities.length) {
    return `<section class="panel"><p class="empty-state">No city data available.</p></section>`;
  }
  return `
    <section class="stack">
      <section class="panel">
        <div class="section-header">
          <div><p class="eyebrow">City comparison</p><h2>${cities.length} cities</h2></div>
        </div>
        <p class="muted">Compare living costs, housing risk, and transport across all cities in the dataset.</p>
      </section>
      <div class="city-grid">
        ${cities.map((city) => {
          const programmeCount = state.allProgrammes.filter((p) => p.country === city.country && p.city === city.city).length;
          return `
            <article class="panel city-card">
              <div class="section-header">
                <div>
                  <p class="eyebrow">${escapeHtml(city.country)}</p>
                  <h3>${escapeHtml(city.city)}</h3>
                </div>
                <span class="chip">${programmeCount} programmes</span>
              </div>
              <div class="card-grid compact-grid">
                <div><span>Room rent</span><strong>${formatRange(city.rentRoomLow, city.rentRoomHigh)}</strong></div>
                <div><span>Non-rent / month</span><strong>${formatRange(city.monthlyNonRentLow, city.monthlyNonRentHigh)}</strong></div>
                <div><span>Total / month</span><strong>${formatRange(city.monthlyTotalLow, city.monthlyTotalHigh)}</strong></div>
                <div><span>Housing risk</span><strong>${escapeHtml(city.housingAvailabilityRisk || "n/a")}</strong></div>
              </div>
              ${city.transportNotes ? `<p class="subtle-note">${escapeHtml(city.transportNotes)}</p>` : ""}
              ${city.comments ? `<p class="muted">${escapeHtml(city.comments)}</p>` : ""}
              ${city.sourceDateChecked ? `<p class="muted">Checked ${escapeHtml(city.sourceDateChecked)}</p>` : ""}
            </article>
          `;
        }).join("")}
      </div>
    </section>
  `;
}

export function renderApp(state) {
  if (state.dataStatus === "loading" || state.dataStatus === "idle") {
    return renderLoading();
  }
  if (state.dataStatus === "error") {
    return renderError(state);
  }
  const body = {
    programmes: renderProgrammes,
    careers: renderCareers,
    saved: renderSaved,
    cities: renderCities,
  }[state.route]?.(state) ?? renderDashboard(state);

  return `
    ${renderNav(state)}
    <main class="main-layout">
      ${body}
    </main>
    ${renderDetailModal(state)}
  `;
}
