const DATA_URL =
  "https://sdmx.data.unicef.org/ws/public/sdmxapi/rest/data/UNICEF,PT,1.0/all?format=sdmx-json";
const WORLD_MAP_URL =
  "https://raw.githubusercontent.com/nvkelso/natural-earth-vector/master/geojson/ne_110m_admin_0_countries.geojson";

const INDICATORS = {
  femaleChildSexualViolence: "PT_F_18-29_SX-V_AGE-18",
  maleChildSexualViolence: "PT_M_18-29_SX-V_AGE-18",
  childViolentDiscipline: "PT_CHLD_1-14_PS-PSY-V_CGVR",
  adolescentPartnerViolence: "PT_F_PS-SX_V_PTNR_12MNTH",
};

const MAP_INDICATORS = {
  femaleChildSexualViolence: {
    indicator: INDICATORS.femaleChildSexualViolence,
    label: "Kekerasan seksual sebelum usia 18",
    rankingTitle: "Kekerasan seksual sebelum usia 18",
    description:
      "Persentase perempuan usia 18–29 tahun yang melaporkan kekerasan seksual sebelum usia 18.",
  },
  childViolentDiscipline: {
    indicator: INDICATORS.childViolentDiscipline,
    label: "Disiplin keras",
    rankingTitle: "Disiplin keras terhadap anak",
    description:
      "Persentase anak usia 1–14 tahun yang mengalami disiplin keras menurut hasil survei.",
  },
  adolescentPartnerViolence: {
    indicator: INDICATORS.adolescentPartnerViolence,
    label: "Kekerasan oleh pasangan",
    rankingTitle: "Kekerasan oleh pasangan",
    description:
      "Persentase anak perempuan usia 15–19 tahun yang mengalami kekerasan oleh pasangan dalam 12 bulan terakhir.",
  },
};

const INDICATOR_AGES = {
  [INDICATORS.femaleChildSexualViolence]: "Y18T29",
  [INDICATORS.maleChildSexualViolence]: "Y18T29",
  [INDICATORS.childViolentDiscipline]: "Y1T14",
  [INDICATORS.adolescentPartnerViolence]: "Y15T19",
};

const PALETTE = {
  teal: "#688a98",
  tealLight: "rgba(104, 138, 152, 0.16)",
  navy: "#233853",
  orange: "#ed7a2b",
  orangeLight: "rgba(237, 122, 43, 0.15)",
  grid: "#e1e7e9",
  muted: "#718087",
};

const yearFilter = document.querySelector("#year-filter");
const refreshButton = document.querySelector("#refresh-button");
const statusMessage = document.querySelector("#status-message");
const apiConnectionBadge = document.querySelector(".api-chip");
const apiConnectionLabel = document.querySelector("#api-connection-label");
const timelineSlider = document.querySelector("#timeline-slider");
const timelinePlay = document.querySelector("#timeline-play");
const mapStatus = document.querySelector("#map-status");
const mapElement = document.querySelector("#world-map");
const countryPeopleGrid = document.querySelector("#country-people-grid");
const charts = new Map();
let records = [];
let map;
let worldLayer;
let featureLayers = new Map();
let rowsByArea = new Map();
let activeMapIndicator = "femaleChildSexualViolence";
let selectedAreaCode = null;
let hoveredAreaCode = null;
let timelineYears = [];
let playbackTimer = null;

const CHART_CANVAS_IDS = [
  "girls-chart",
  "sex-comparison-chart",
  "discipline-trend-chart",
  "partner-violence-chart",
  "discipline-sex-chart",
];

function readValue(dimension, index) {
  const value = dimension?.values?.[index];
  if (!value) {
    throw new Error(`Respons API tidak memiliki nilai dimensi ${dimension?.id ?? "unknown"}.`);
  }
  return value;
}

function parseObservations(payload) {
  const data = payload?.data;
  const dataset = data?.dataSets?.[0];
  const seriesDimensions = data?.structure?.dimensions?.series;
  const timeDimension = data?.structure?.dimensions?.observation?.find(
    (dimension) => dimension.id === "TIME_PERIOD",
  );

  if (!dataset?.series || !Array.isArray(seriesDimensions) || !timeDimension?.values) {
    throw new Error("Struktur respons UNICEF berubah atau tidak sesuai format SDMX yang diharapkan.");
  }

  const dimensionIndexes = Object.fromEntries(
    seriesDimensions.map((dimension, index) => [dimension.id, index]),
  );
  const requiredDimensions = ["REF_AREA", "INDICATOR", "SEX", "AGE", "EDUCATION_LEVEL", "WEALTH_QUINTILE", "RESIDENCE", "NUMBER_CHLD"];

  for (const dimensionId of requiredDimensions) {
    if (!Number.isInteger(dimensionIndexes[dimensionId])) {
      throw new Error(`Dimensi ${dimensionId} tidak ditemukan pada respons API UNICEF.`);
    }
  }

  const relevantIndicators = new Set(Object.values(INDICATORS));
  const result = [];

  for (const [seriesKey, series] of Object.entries(dataset.series)) {
    const indexes = seriesKey.split(":").map(Number);
    if (indexes.length !== seriesDimensions.length || indexes.some((index) => !Number.isInteger(index))) {
      throw new Error("Respons API berisi kunci seri SDMX yang tidak valid.");
    }

    const getDimensionValue = (id) =>
      readValue(seriesDimensions[dimensionIndexes[id]], indexes[dimensionIndexes[id]]);
    const indicator = getDimensionValue("INDICATOR");
    if (!relevantIndicators.has(indicator.id)) {
      continue;
    }

    const area = getDimensionValue("REF_AREA");
    const dimensionValues = Object.fromEntries(
      requiredDimensions.map((id) => [id, getDimensionValue(id).id]),
    );

    for (const [timeIndex, observation] of Object.entries(series.observations ?? {})) {
      const period = readValue(timeDimension, Number(timeIndex));
      const value = Number(observation?.[0]);
      if (!Number.isFinite(value)) {
        continue;
      }

      result.push({
        areaCode: area.id,
        areaName: area.name || area.id,
        indicator: indicator.id,
        indicatorName: indicator.name || indicator.id,
        ...dimensionValues,
        year: Number(period.id),
        value,
      });
    }
  }

  if (result.length === 0) {
    throw new Error("Tidak ditemukan observasi yang sesuai untuk indikator dashboard.");
  }
  return result;
}

function isCountry(row) {
  return /^[A-Z]{3}$/.test(row.areaCode);
}

function isTotalBreakdown(row) {
  return (
    row.AGE === INDICATOR_AGES[row.indicator] &&
    row.EDUCATION_LEVEL === "_T" &&
    row.WEALTH_QUINTILE === "_T" &&
    row.RESIDENCE === "_T" &&
    row.NUMBER_CHLD === "_T"
  );
}

function getSelectedYear() {
  return yearFilter.value === "latest" ? null : Number(yearFilter.value);
}

function getCountryRows(indicator, selectedYear, sex = "_T") {
  const eligible = records.filter(
    (row) =>
      row.indicator === indicator &&
      row.SEX === sex &&
      isCountry(row) &&
      isTotalBreakdown(row) &&
      (selectedYear === null || row.year === selectedYear),
  );

  if (selectedYear !== null) {
    return eligible;
  }

  const latestByArea = new Map();
  for (const row of eligible) {
    const previous = latestByArea.get(row.areaCode);
    if (!previous || row.year > previous.year) {
      latestByArea.set(row.areaCode, row);
    }
  }
  return [...latestByArea.values()];
}

function groupByAreaAndYear(indicator, selectedYear, sex) {
  const groups = new Map();
  for (const row of records) {
    if (
      row.indicator !== indicator ||
      row.SEX !== sex ||
      !isCountry(row) ||
      !isTotalBreakdown(row) ||
      (selectedYear !== null && row.year !== selectedYear)
    ) {
      continue;
    }
    const byYear = groups.get(row.areaCode) ?? new Map();
    byYear.set(row.year, row);
    groups.set(row.areaCode, byYear);
  }
  return groups;
}

function getPairedRows(firstIndicator, secondIndicator, selectedYear, firstSex = "_T", secondSex = firstSex) {
  const first = groupByAreaAndYear(firstIndicator, selectedYear, firstSex);
  const second = groupByAreaAndYear(secondIndicator, selectedYear, secondSex);
  const pairs = [];

  for (const [areaCode, firstByYear] of first) {
    const secondByYear = second.get(areaCode);
    if (!secondByYear) {
      continue;
    }
    const sharedYears = [...firstByYear.keys()]
      .filter((year) => secondByYear.has(year))
      .sort((a, b) => b - a);
    if (sharedYears.length === 0) {
      continue;
    }

    const year = sharedYears[0];
    pairs.push({
      areaCode,
      areaName: firstByYear.get(year).areaName,
      year,
      first: firstByYear.get(year).value,
      second: secondByYear.get(year).value,
    });
  }
  return pairs;
}

function isEmptyBreakdown(row) {
  return row.SEX === "_T" && isTotalBreakdown(row);
}

function getDisciplineTrend(selectedYear) {
  const byYearAndArea = new Map();
  for (const row of records) {
    if (
      row.indicator !== INDICATORS.childViolentDiscipline ||
      !isCountry(row) ||
      !isEmptyBreakdown(row) ||
      (selectedYear !== null && row.year > selectedYear)
    ) {
      continue;
    }
    const areas = byYearAndArea.get(row.year) ?? new Map();
    areas.set(row.areaCode, row.value);
    byYearAndArea.set(row.year, areas);
  }

  return [...byYearAndArea.entries()]
    .map(([year, areas]) => {
      const values = [...areas.values()];
      return {
        year,
        value: values.reduce((sum, value) => sum + value, 0) / values.length,
        countryCount: values.length,
      };
    })
    .sort((a, b) => a.year - b.year);
}

function formatPercent(value) {
  return `${new Intl.NumberFormat("id-ID", { maximumFractionDigits: 1 }).format(value)}%`;
}

function countryTooltip(context) {
  const row = context.raw;
  return `${row.areaName} (${row.year}): ${formatPercent(row.value)}`;
}

function chartBaseOptions() {
  return {
    responsive: true,
    maintainAspectRatio: false,
    animation: { duration: 650 },
    plugins: {
      legend: {
        labels: {
          color: PALETTE.muted,
          boxWidth: 9,
          boxHeight: 9,
          usePointStyle: true,
          font: { family: "DM Sans", size: 10 },
        },
      },
      tooltip: {
        backgroundColor: "#142238",
        padding: 11,
        titleFont: { family: "DM Sans", size: 11, weight: "600" },
        bodyFont: { family: "DM Sans", size: 10 },
        callbacks: {
          label: (context) =>
            `${context.dataset.label ? `${context.dataset.label}: ` : ""}${formatPercent(context.parsed.y ?? context.parsed.x)}`,
        },
      },
    },
  };
}

function percentAxisOptions(title, max) {
  return {
    beginAtZero: true,
    suggestedMax: max,
    title: {
      display: true,
      text: title,
      color: PALETTE.muted,
      font: { family: "DM Sans", size: 9 },
    },
    grid: { color: PALETTE.grid },
    ticks: {
      color: PALETTE.muted,
      font: { family: "DM Sans", size: 9 },
      callback: (value) => `${value}%`,
    },
  };
}

function clearChart(canvasId, message) {
  charts.get(canvasId)?.destroy();
  charts.delete(canvasId);
  const canvas = document.getElementById(canvasId);
  const empty = canvas.parentElement.querySelector(".chart-empty");
  canvas.hidden = Boolean(message);
  empty.hidden = !message;
  empty.textContent = message ?? "";
}

function drawCountryRanking(canvasId, rows, color, label) {
  const canvas = document.getElementById(canvasId);
  if (rows.length === 0) {
    clearChart(canvasId, "Tidak ada data negara pada tahun ini.");
    return;
  }

  clearChart(canvasId, null);
  const sorted = [...rows].sort((a, b) => b.value - a.value).slice(0, 10).reverse();
  const chart = new Chart(canvas, {
    type: "bar",
    data: {
      labels: sorted.map((row) => row.areaName),
      datasets: [{
        label,
        data: sorted.map((row) => row.value),
        backgroundColor: color,
        borderRadius: 3,
        barThickness: 13,
        categoryPercentage: 0.78,
      }],
    },
    options: {
      ...chartBaseOptions(),
      indexAxis: "y",
      plugins: {
        ...chartBaseOptions().plugins,
        legend: { display: false },
        tooltip: {
          ...chartBaseOptions().plugins.tooltip,
          callbacks: { label: countryTooltip },
        },
      },
      scales: {
        x: percentAxisOptions("Responden (%)"),
        y: {
          grid: { display: false },
          ticks: { color: PALETTE.muted, font: { family: "DM Sans", size: 9 } },
        },
      },
    },
  });
  charts.set(canvasId, chart);
}

function drawSexComparison(pairs) {
  const canvasId = "sex-comparison-chart";
  const canvas = document.getElementById(canvasId);
  if (pairs.length === 0) {
    clearChart(canvasId, "Belum ada negara dengan data kedua indikator pada tahun yang sama.");
    return;
  }

  clearChart(canvasId, null);
  const chart = new Chart(canvas, {
    type: "scatter",
    data: {
      datasets: [{
        label: "Negara",
        data: pairs.map((row) => ({
          x: row.first,
          y: row.second,
          areaName: row.areaName,
          year: row.year,
        })),
        backgroundColor: "rgba(237, 122, 43, 0.78)",
        borderColor: PALETTE.orange,
        pointRadius: 5,
        pointHoverRadius: 7,
      }],
    },
    options: {
      ...chartBaseOptions(),
      plugins: {
        ...chartBaseOptions().plugins,
        legend: { display: false },
        tooltip: {
          ...chartBaseOptions().plugins.tooltip,
          callbacks: {
            label: (context) => {
              const point = context.raw;
              return [
                point.areaName,
                `Perempuan: ${formatPercent(point.x)}`,
                `Laki-laki: ${formatPercent(point.y)}`,
                `Survei: ${point.year}`,
              ];
            },
          },
        },
      },
      scales: {
        x: {
          ...percentAxisOptions("Perempuan (%)"),
          type: "linear",
        },
        y: {
          ...percentAxisOptions("Laki-laki (%)"),
          type: "linear",
        },
      },
    },
  });
  charts.set(canvasId, chart);
}

function drawDisciplineTrend(points) {
  const canvasId = "discipline-trend-chart";
  const canvas = document.getElementById(canvasId);
  if (points.length === 0) {
    clearChart(canvasId, "Data tren tidak tersedia untuk filter ini.");
    return;
  }

  clearChart(canvasId, null);
  const chart = new Chart(canvas, {
    type: "line",
    data: {
      labels: points.map((point) => point.year),
      datasets: [{
        label: "Rata-rata negara pelapor",
        data: points.map((point) => point.value),
        borderColor: PALETTE.teal,
        backgroundColor: PALETTE.orangeLight,
        pointBackgroundColor: PALETTE.orange,
        pointRadius: 3,
        pointHoverRadius: 6,
        borderWidth: 2,
        fill: true,
        tension: 0.28,
      }],
    },
    options: {
      ...chartBaseOptions(),
      plugins: {
        ...chartBaseOptions().plugins,
        tooltip: {
          ...chartBaseOptions().plugins.tooltip,
          callbacks: {
            label: (context) => `Rata-rata: ${formatPercent(context.parsed.y)}`,
            afterLabel: (context) => `${points[context.dataIndex].countryCount} negara pelapor`,
          },
        },
      },
      scales: {
        x: {
          grid: { display: false },
          ticks: { color: PALETTE.muted, font: { family: "DM Sans", size: 9 } },
        },
        y: percentAxisOptions("Rata-rata sederhana (%)"),
      },
    },
  });
  charts.set(canvasId, chart);
}

function drawDisciplineSexComparison(pairs) {
  const canvasId = "discipline-sex-chart";
  const canvas = document.getElementById(canvasId);
  if (pairs.length === 0) {
    clearChart(canvasId, "Belum ada negara dengan data anak perempuan dan laki-laki pada tahun yang sama.");
    return;
  }

  clearChart(canvasId, null);
  const sorted = [...pairs]
    .sort((a, b) => (b.first + b.second) / 2 - (a.first + a.second) / 2)
    .slice(0, 10)
    .reverse();
  const chart = new Chart(canvas, {
    type: "bar",
    data: {
      labels: sorted.map((row) => row.areaName),
      datasets: [
        {
          label: "Anak perempuan",
          data: sorted.map((row) => row.first),
          backgroundColor: PALETTE.orange,
          borderRadius: 2,
          barThickness: 10,
        },
        {
          label: "Anak laki-laki",
          data: sorted.map((row) => row.second),
          backgroundColor: PALETTE.teal,
          borderRadius: 2,
          barThickness: 10,
        },
      ],
    },
    options: {
      ...chartBaseOptions(),
      indexAxis: "y",
      plugins: {
        ...chartBaseOptions().plugins,
        tooltip: {
          ...chartBaseOptions().plugins.tooltip,
          callbacks: {
            label: (context) => `${context.dataset.label}: ${formatPercent(context.parsed.x)}`,
            afterBody: (contexts) => `Survei: ${sorted[contexts[0].dataIndex].year}`,
          },
        },
      },
      scales: {
        x: percentAxisOptions("Responden (%)"),
        y: {
          grid: { display: false },
          ticks: { color: PALETTE.muted, font: { family: "DM Sans", size: 9 } },
        },
      },
    },
  });
  charts.set(canvasId, chart);
}

function formatCount(value) {
  return new Intl.NumberFormat("id-ID").format(value);
}

function getActiveMapMetric() {
  return MAP_INDICATORS[activeMapIndicator];
}

function mapColor(value) {
  if (!Number.isFinite(value)) {
    return "#d9e0e2";
  }
  if (value < 10) {
    return "#ffd2a7";
  }
  if (value < 20) {
    return "#ffb478";
  }
  if (value < 30) {
    return "#f78b48";
  }
  if (value < 40) {
    return "#e96f2c";
  }
  return "#bd4b1f";
}

function getMapAreaCode(feature) {
  const properties = feature.properties ?? {};
  return [properties.ADM0_A3, properties.ISO_A3_EH, properties.ISO_A3].find(
    (code) => /^[A-Z]{3}$/.test(code ?? ""),
  ) ?? null;
}

function getMapAreaName(feature) {
  const properties = feature.properties ?? {};
  return properties.ADMIN || properties.NAME || properties.name || "Wilayah tidak diketahui";
}

function getMapFeatureStyle(feature, selected = false) {
  const row = rowsByArea.get(getMapAreaCode(feature));
  return {
    color: selected ? "#9e4c23" : "#a8b5ba",
    weight: selected ? 1.8 : 0.65,
    opacity: 0.9,
    fillColor: mapColor(row?.value),
    fillOpacity: row ? 0.92 : 0.72,
  };
}

function createMapTooltip(feature, row) {
  const tooltip = document.createElement("div");
  tooltip.className = "map-tooltip";

  const name = document.createElement("strong");
  name.textContent = row?.areaName ?? getMapAreaName(feature);
  tooltip.append(name);

  const value = document.createElement("span");
  value.textContent = row ? formatPercent(row.value) : "Tidak ada data";
  tooltip.append(value);

  const year = document.createElement("small");
  year.textContent = row ? `Survei ${row.year}` : "untuk indikator dan tahun ini";
  tooltip.append(year);
  return tooltip;
}

function initializeCountryPeopleGrid() {
  const svgNamespace = "http://www.w3.org/2000/svg";

  for (let index = 0; index < 100; index += 1) {
    const person = document.createElementNS(svgNamespace, "g");
    person.setAttribute("class", "country-person");
    person.setAttribute(
      "transform",
      `translate(${(index % 10) * 10} ${Math.floor(index / 10) * 11})`,
    );

    const head = document.createElementNS(svgNamespace, "circle");
    head.setAttribute("cx", "5");
    head.setAttribute("cy", "3");
    head.setAttribute("r", "2");
    person.append(head);

    const body = document.createElementNS(svgNamespace, "path");
    body.setAttribute("d", "M2 6 C2 5.1 3.2 4.5 5 4.5 S8 5.1 8 6 L9 10 H1 Z");
    person.append(body);
    countryPeopleGrid.append(person);
  }
}

function updateCountryPeople(row) {
  const percentage = row ? Math.min(100, Math.max(0, Math.round(row.value))) : 0;
  for (const [index, person] of [...countryPeopleGrid.children].entries()) {
    person.classList.toggle("is-counted", index < percentage);
  }
  countryPeopleGrid.setAttribute(
    "aria-label",
    row
      ? `${percentage} dari 100 siluet disorot; nilai survei ${formatPercent(row.value)} untuk ${row.areaName}.`
      : "Ilustrasi 100 siluet; tidak ada observasi untuk negara dan indikator ini.",
  );
}

function resetCountryFocus() {
  document.querySelector("#selected-country-name").textContent =
    "Arahkan kursor atau pilih negara";
  document.querySelector("#selected-country-value").textContent = "—";
  document.querySelector("#selected-country-meta").textContent =
    "Nilai survei akan tampil di sini.";
  document.querySelector("#inspector-country-name").textContent =
    "Pilih negara di peta";
  document.querySelector("#inspector-country-value").textContent = "—";
  document.querySelector("#inspector-country-meta").textContent =
    "Nilai survei akan tampil di sini.";
  updateCountryPeople(null);
}

function showCountryFocus(areaCode, featureName) {
  const row = rowsByArea.get(areaCode);
  const name = row?.areaName ?? featureName ?? "Wilayah tidak diketahui";
  const value = row ? formatPercent(row.value) : "—";
  const meta = row
    ? `Survei ${row.year} · ${getActiveMapMetric().label}`
    : `Tidak ada observasi untuk ${getActiveMapMetric().label} pada pilihan ini.`;

  document.querySelector("#selected-country-name").textContent = name;
  document.querySelector("#selected-country-value").textContent = value;
  document.querySelector("#selected-country-meta").textContent = meta;
  document.querySelector("#inspector-country-name").textContent = name;
  document.querySelector("#inspector-country-value").textContent = value;
  document.querySelector("#inspector-country-meta").textContent = meta;
  updateCountryPeople(row);
}

function addMapFeatureInteractions(feature, layer) {
  const areaCode = getMapAreaCode(feature);
  const featureName = getMapAreaName(feature);
  const row = rowsByArea.get(areaCode);
  layer.bindTooltip(createMapTooltip(feature, row), {
    className: "map-tooltip-container",
    direction: "auto",
    sticky: true,
  });

  if (areaCode) {
    featureLayers.set(areaCode, layer);
  }

  layer.on({
    mouseover: () => {
      hoveredAreaCode = areaCode;
      layer.setStyle({ color: "#80512e", weight: 1.35, fillOpacity: 1 });
      layer.bringToFront();
      showCountryFocus(areaCode, featureName);
    },
    mouseout: () => {
      if (hoveredAreaCode === areaCode) {
        hoveredAreaCode = null;
      }
      layer.setStyle(getMapFeatureStyle(feature, areaCode === selectedAreaCode));
      const focusAreaCode = hoveredAreaCode ?? selectedAreaCode;
      if (focusAreaCode) {
        const selectedLayer = featureLayers.get(focusAreaCode);
        showCountryFocus(
          focusAreaCode,
          selectedLayer ? getMapAreaName(selectedLayer.feature) : undefined,
        );
      } else {
        resetCountryFocus();
      }
    },
    click: () => {
      selectedAreaCode = areaCode;
      showCountryFocus(areaCode, featureName);
      for (const [code, countryLayer] of featureLayers) {
        countryLayer.setStyle(getMapFeatureStyle(countryLayer.feature, code === selectedAreaCode));
      }
    },
  });
}

function updateMapSummary(rows) {
  const countryCount = rows.length;
  const mean = countryCount
    ? rows.reduce((sum, row) => sum + row.value, 0) / countryCount
    : null;
  const top = [...rows].sort((a, b) => b.value - a.value)[0];
  const metric = getActiveMapMetric();

  document.querySelector("#map-country-count").textContent = formatCount(countryCount);
  document.querySelector("#map-country-mean").textContent =
    mean === null ? "—" : formatPercent(mean);
  document.querySelector("#map-top-country").textContent = top?.areaName ?? "Tidak tersedia";
  document.querySelector("#map-top-year").textContent =
    top ? `Survei ${top.year}` : "";
  document.querySelector("#map-top-value").textContent =
    top ? formatPercent(top.value) : "—";
  document.querySelector("#map-data-count").textContent = `${formatCount(countryCount)} NEGARA`;
  document.querySelector("#map-indicator-description").textContent = metric.description;
  document.querySelector("#map-ranking-title").textContent = metric.rankingTitle;

  const selectedYear = getSelectedYear();
  document.querySelector("#map-summary-note").textContent =
    selectedYear === null
      ? "Mode terbaru memakai tahun survei terakhir yang tersedia per negara; rata-rata bukan estimasi prevalensi populasi global."
      : `Rata-rata sederhana negara pelapor dengan survei tahun ${selectedYear}; bukan estimasi prevalensi populasi global.`;
}

function renderMapData() {
  const metric = getActiveMapMetric();
  const rows = getCountryRows(metric.indicator, getSelectedYear());
  rowsByArea = new Map(rows.map((row) => [row.areaCode, row]));
  updateMapSummary(rows);

  if (worldLayer) {
    for (const [areaCode, layer] of featureLayers) {
      const focused = areaCode === selectedAreaCode || areaCode === hoveredAreaCode;
      layer.setStyle(getMapFeatureStyle(layer.feature, focused));
      layer.setTooltipContent(
        createMapTooltip(layer.feature, rowsByArea.get(areaCode)),
      );
    }

    const mappedCount = rows.filter((row) => featureLayers.has(row.areaCode)).length;
    mapStatus.classList.remove("error");
    mapStatus.textContent =
      `${formatCount(mappedCount)} dari ${formatCount(rows.length)} negara pelapor memiliki padanan batas. Area abu-abu tidak memiliki observasi atau tidak tersedia pada skala peta.`;

    const focusAreaCode = hoveredAreaCode ?? selectedAreaCode;
    if (focusAreaCode) {
      const selectedLayer = featureLayers.get(focusAreaCode);
      showCountryFocus(
        focusAreaCode,
        selectedLayer ? getMapAreaName(selectedLayer.feature) : undefined,
      );
    } else {
      resetCountryFocus();
    }
  }
}

async function loadWorldMap() {
  if (map) {
    renderMapData();
    map.invalidateSize();
    return;
  }
  if (typeof L === "undefined") {
    mapStatus.classList.add("error");
    mapStatus.textContent = "Leaflet gagal dimuat; peta tidak dapat ditampilkan.";
    return;
  }

  mapStatus.classList.remove("error");
  mapStatus.textContent = "Memuat batas negara Natural Earth...";
  try {
    const response = await fetch(WORLD_MAP_URL);
    if (!response.ok) {
      throw new Error(`Sumber peta merespons HTTP ${response.status}.`);
    }
    const geoJSON = await response.json();
    if (geoJSON?.type !== "FeatureCollection" || !Array.isArray(geoJSON.features)) {
      throw new Error("Format batas negara tidak sesuai GeoJSON FeatureCollection.");
    }
    featureLayers = new Map();

    map = L.map(mapElement, {
      center: [15, 0],
      zoom: 2,
      minZoom: 0.2,
      maxZoom: 6,
      zoomSnap: 0.1,
      scrollWheelZoom: false,
      worldCopyJump: true,
      zoomControl: true,
      attributionControl: true,
    });
    map.attributionControl.setPrefix("");
    map.setMaxBounds([[-68, -185], [84, 185]]);
    worldLayer = L.geoJSON(geoJSON, {
      style: (feature) => getMapFeatureStyle(feature),
      onEachFeature: addMapFeatureInteractions,
    }).addTo(map);
    const worldBounds = [[-55, -180], [82, 180]];
    map.fitBounds(worldBounds, { padding: [5, 5], animate: false });
    renderMapData();
    window.setTimeout(() => map.invalidateSize(), 0);
    window.addEventListener("resize", () => {
      map.invalidateSize();
      map.fitBounds(worldBounds, { padding: [5, 5], animate: false });
    });
  } catch (error) {
    mapStatus.classList.add("error");
    mapStatus.textContent = `Peta gagal dimuat: ${error.message}`;
  }
}

function syncTimelineControls() {
  if (timelineYears.length === 0) {
    return;
  }
  const selectedYear = getSelectedYear();
  const index =
    selectedYear === null
      ? timelineYears.length - 1
      : Math.max(0, timelineYears.indexOf(selectedYear));
  timelineSlider.value = String(index);
  document.querySelector("#timeline-current-year").textContent =
    selectedYear === null ? `TERBARU · ${timelineYears.at(-1)}` : String(selectedYear);
  document.querySelector("#timeline-hint").textContent =
    selectedYear === null
      ? "Tiap negara memakai tahun survei terakhir yang tersedia."
      : `Menampilkan observasi survei tahun ${selectedYear}.`;
}

function renderDashboard() {
  const selectedYear = getSelectedYear();
  const metric = getActiveMapMetric();

  drawCountryRanking(
    "girls-chart",
    getCountryRows(metric.indicator, selectedYear),
    PALETTE.orange,
    metric.label,
  );
  drawSexComparison(
    getPairedRows(
      INDICATORS.femaleChildSexualViolence,
      INDICATORS.maleChildSexualViolence,
      selectedYear,
    ),
  );
  drawDisciplineTrend(getDisciplineTrend(selectedYear));
  drawCountryRanking(
    "partner-violence-chart",
    getCountryRows(INDICATORS.adolescentPartnerViolence, selectedYear),
    PALETTE.orange,
    "Anak perempuan",
  );
  drawDisciplineSexComparison(
    getPairedRows(
      INDICATORS.childViolentDiscipline,
      INDICATORS.childViolentDiscipline,
      selectedYear,
      "F",
      "M",
    ),
  );
  renderMapData();
  syncTimelineControls();
}

function populateYearFilter() {
  const previousYear = yearFilter.value;
  const descendingYears = [...new Set(records.map((row) => row.year))]
    .filter(Number.isFinite)
    .sort((a, b) => b - a);
  timelineYears = [...descendingYears].reverse();
  yearFilter.replaceChildren(new Option("Terbaru tiap negara", "latest"));
  for (const year of descendingYears) {
    yearFilter.add(new Option(String(year), String(year)));
  }
  yearFilter.value = descendingYears.includes(Number(previousYear))
    ? previousYear
    : "latest";
  yearFilter.disabled = false;

  timelineSlider.min = "0";
  timelineSlider.max = String(Math.max(0, timelineYears.length - 1));
  timelineSlider.disabled = timelineYears.length < 2;
  timelinePlay.disabled = timelineYears.length < 2;
  document.querySelector("#timeline-start-year").textContent = timelineYears[0] ?? "—";
  document.querySelector("#timeline-end-year").textContent =
    timelineYears.at(-1) ?? "—";
}

function stopTimelinePlayback() {
  if (playbackTimer !== null) {
    window.clearInterval(playbackTimer);
    playbackTimer = null;
  }
  timelinePlay.setAttribute("aria-pressed", "false");
  document.querySelector("#timeline-play-icon").textContent = "▶";
  document.querySelector("#timeline-play-label").textContent = "Putar";
}

function advanceTimeline() {
  const currentIndex = Number(timelineSlider.value);
  if (currentIndex >= timelineYears.length - 1) {
    stopTimelinePlayback();
    return;
  }
  timelineSlider.value = String(currentIndex + 1);
  yearFilter.value = String(timelineYears[currentIndex + 1]);
  renderDashboard();
  if (currentIndex + 1 >= timelineYears.length - 1) {
    stopTimelinePlayback();
  }
}

function toggleTimelinePlayback() {
  if (playbackTimer !== null) {
    stopTimelinePlayback();
    return;
  }
  if (timelineYears.length < 2) {
    return;
  }

  if (getSelectedYear() === null || Number(timelineSlider.value) >= timelineYears.length - 1) {
    timelineSlider.value = "0";
    yearFilter.value = String(timelineYears[0]);
    renderDashboard();
  }

  timelinePlay.setAttribute("aria-pressed", "true");
  document.querySelector("#timeline-play-icon").textContent = "Ⅱ";
  document.querySelector("#timeline-play-label").textContent = "Jeda";
  playbackTimer = window.setInterval(advanceTimeline, 1250);
}

async function loadData() {
  refreshButton.disabled = true;
  yearFilter.disabled = true;
  timelineSlider.disabled = true;
  timelinePlay.disabled = true;
  stopTimelinePlayback();
  apiConnectionBadge.classList.remove("is-error");
  apiConnectionLabel.textContent = "SDMX API · CONNECTING";
  statusMessage.classList.remove("error");
  statusMessage.textContent = "Menghubungkan ke API UNICEF...";

  try {
    const response = await fetch(DATA_URL);
    if (!response.ok) {
      throw new Error(`API UNICEF merespons HTTP ${response.status}.`);
    }
    const payload = await response.json();
    records = parseObservations(payload);
    populateYearFilter();
    renderDashboard();
    apiConnectionLabel.textContent = "SDMX API · CONNECTED";
    statusMessage.textContent =
      `${formatCount(records.length)} observasi · pembaruan ${Math.max(...records.map((row) => row.year))}.`;
    await loadWorldMap();
  } catch (error) {
    records = [];
    rowsByArea.clear();
    apiConnectionBadge.classList.add("is-error");
    apiConnectionLabel.textContent = "SDMX API · OFFLINE";
    statusMessage.classList.add("error");
    statusMessage.textContent = `Data gagal dimuat: ${error.message}`;
    renderMapData();
    mapStatus.classList.add("error");
    mapStatus.textContent = "Data peta tidak tersedia karena data UNICEF gagal dimuat.";
    for (const canvasId of CHART_CANVAS_IDS) {
      clearChart(canvasId, "Chart belum dapat ditampilkan karena data gagal dimuat.");
    }
  } finally {
    refreshButton.disabled = false;
    yearFilter.disabled = records.length === 0;
    timelineSlider.disabled = records.length === 0 || timelineYears.length < 2;
    timelinePlay.disabled = records.length === 0 || timelineYears.length < 2;
  }
}

function configureControls() {
  yearFilter.addEventListener("change", () => {
    stopTimelinePlayback();
    renderDashboard();
  });
  timelineSlider.addEventListener("input", () => {
    const year = timelineYears[Number(timelineSlider.value)];
    if (year !== undefined) {
      document.querySelector("#timeline-current-year").textContent = String(year);
    }
  });
  timelineSlider.addEventListener("change", () => {
    const year = timelineYears[Number(timelineSlider.value)];
    if (year !== undefined) {
      stopTimelinePlayback();
      yearFilter.value = String(year);
      renderDashboard();
    }
  });
  timelinePlay.addEventListener("click", toggleTimelinePlayback);
  refreshButton.addEventListener("click", loadData);

  for (const button of document.querySelectorAll("[data-map-indicator]")) {
    button.addEventListener("click", () => {
      activeMapIndicator = button.dataset.mapIndicator;
      for (const filter of document.querySelectorAll("[data-map-indicator]")) {
        filter.classList.toggle("is-active", filter === button);
        filter.setAttribute("aria-pressed", String(filter === button));
      }
      renderDashboard();
    });
    button.setAttribute(
      "aria-pressed",
      String(button.dataset.mapIndicator === activeMapIndicator),
    );
  }
}

if (typeof Chart === "undefined") {
  statusMessage.classList.add("error");
  statusMessage.textContent = "Chart.js gagal dimuat. Periksa koneksi internet lalu muat ulang halaman.";
} else {
  initializeCountryPeopleGrid();
  configureControls();
  loadData();
}
