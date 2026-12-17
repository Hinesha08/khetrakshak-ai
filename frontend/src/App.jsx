import React, { useState } from "react";
import { API_URL } from "./config";
import thresholdsData from "./data/crop_thresholds.json";
import sampleResults from "./data/sample_results.json";
import {
  LANGUAGES,
  TRANSLATIONS,
  getSavedLanguage,
  saveLanguage,
} from "./i18n";
import {
  BrandLogo,
  IconBook,
  IconHelp,
  IconHome,
  IconSprout,
} from "./components/Icons";
import About from "./pages/About";
import CropSetup from "./pages/CropSetup";
import FrostPlan from "./pages/FrostPlan";
import Home from "./pages/Home";
import Learn from "./pages/Learn";

function pickSampleForSetup(selection) {
  const hasLocation =
    selection.latitude !== null &&
    selection.latitude !== undefined &&
    selection.longitude !== null &&
    selection.longitude !== undefined;

  const selectedCrop = (thresholdsData.crops || []).find(
    (c) => c.id === selection.cropId
  );
  const needsStage = Boolean(selectedCrop && selectedCrop.stages);

  if (!selection.cropId) {
    return {
      key: "grey",
      result: {
        ...sampleResults.grey,
        crop_name: null,
        stage_name: null,
        missing_data_message: "Crop is missing. Please select a crop.",
      },
    };
  }

  if (needsStage && !selection.stageId) {
    return {
      key: "grey",
      result: {
        ...sampleResults.grey,
        crop_name: selectedCrop.name_en || selectedCrop.name,
        stage_name: null,
        missing_data_message: `Growth stage is missing for ${
          selectedCrop.name_en || selectedCrop.name
        }.`,
      },
    };
  }

  if (!hasLocation) {
    return {
      key: "grey",
      result: {
        ...sampleResults.grey,
        crop_name: selectedCrop?.name_en || sampleResults.grey.crop_name,
        missing_data_message:
          "Location (latitude and longitude) is missing. Choose a district or use GPS.",
      },
    };
  }

  if (selection.cropId === "apple") {
    return {
      key: "yellow",
      result: {
        ...sampleResults.yellow,
        district_name: selection.locationLabel || sampleResults.yellow.district_name,
        stage_name:
          selectedCrop?.stages?.find((s) => s.id === selection.stageId)
            ?.label_en || sampleResults.yellow.stage_name,
      },
    };
  }

  if (selection.cropId === "potato") {
    return {
      key: "green",
      result: {
        ...sampleResults.green,
        district_name: selection.locationLabel || sampleResults.green.district_name,
      },
    };
  }

  if (
    selection.districtId === "pune" ||
    selection.districtId === "nagpur" ||
    (selection.cropId === "wheat" && selection.stageId === "tillering")
  ) {
    return {
      key: "green",
      result: {
        ...sampleResults.green,
        crop_name: selectedCrop?.name_en || "Wheat",
        stage_name:
          selectedCrop?.stages?.find((s) => s.id === selection.stageId)
            ?.label_en || "Flowering",
        district_name: selection.locationLabel || "Pune",
      },
    };
  }

  return {
    key: "red",
    result: {
      ...sampleResults.red,
      crop_name: selectedCrop?.name_en || "Wheat",
      stage_name:
        selectedCrop?.stages?.find((s) => s.id === selection.stageId)
          ?.label_en || "Flowering",
      district_name: selection.locationLabel || sampleResults.red.district_name,
    },
  };
}

export default function App() {
  const [language, setLanguage] = useState(() => getSavedLanguage() || "en");
  const [page, setPage] = useState("home");

  const [selection, setSelection] = useState({
    districtId: "ludhiana",
    latitude: 30.9,
    longitude: 75.86,
    locationLabel: "Ludhiana",
    cropId: "wheat",
    stageId: "flowering",
  });

  const [demoKey, setDemoKey] = useState("red");
  const [planResult, setPlanResult] = useState(sampleResults.red);
  const [hasAnimatedTemp, setHasAnimatedTemp] = useState(false);

  // NOTE: Hindi and Marathi translations must be reviewed by a native speaker before the demo.
  const t = TRANSLATIONS[language] || TRANSLATIONS.en;

  const handleSelectLanguage = (code) => {
    setLanguage(code);
    saveLanguage(code);
  };

  const handleSubmitSetup = (currentSelection) => {
    // Demo mode uses sample_results.json while VITE_API_URL is empty.
    void API_URL;
    const picked = pickSampleForSetup(currentSelection);
    setDemoKey(picked.key);
    setPlanResult(picked.result);
    setPage("plan");
  };

  const handlePreviewGrey = () => {
    setDemoKey("grey");
    setPlanResult(sampleResults.grey);
    setPage("plan");
  };

  const handleSelectDemoSample = (key) => {
    setDemoKey(key);
    setPlanResult(sampleResults[key] || sampleResults.grey);
  };

  return (
    <div className="app-shell">
      {/* Persistent top bar: SVG snowflake+wheat logo + language chips */}
      <header className="top-bar">
        <button
          type="button"
          className="brand-btn"
          onClick={() => setPage("home")}
        >
          <BrandLogo size={28} />
          <span className="brand-btn__name">{t.app_name}</span>
        </button>

        <div className="lang-chips" role="group" aria-label={t.nav_language}>
          {LANGUAGES.map((lang) => {
            const active = lang.code === language;
            return (
              <button
                key={lang.code}
                type="button"
                className={`lang-chip ${active ? "lang-chip--active" : ""}`}
                aria-pressed={active}
                onClick={() => handleSelectLanguage(lang.code)}
              >
                {lang.label}
              </button>
            );
          })}
        </div>
      </header>

      <main className="app-main">
        {page === "home" && (
          <Home
            onCheckCrop={() => setPage("setup")}
            onOpenHelp={() => setPage("about")}
            hasAnimatedTemp={hasAnimatedTemp}
            onFinishTempAnim={() => setHasAnimatedTemp(true)}
            t={t}
          />
        )}

        {page === "setup" && (
          <CropSetup
            thresholdsData={thresholdsData}
            selection={selection}
            onChangeSelection={setSelection}
            onSubmit={handleSubmitSetup}
            onPreviewGrey={handlePreviewGrey}
            t={t}
          />
        )}

        {page === "plan" && (
          <FrostPlan
            result={planResult}
            demoKey={demoKey}
            onSelectDemoSample={handleSelectDemoSample}
            onRetry={() => setPage("setup")}
            t={t}
          />
        )}

        {page === "learn" && (
          <Learn onBackHome={() => setPage("home")} t={t} />
        )}

        {page === "about" && (
          <About
            thresholdsData={thresholdsData}
            onBackHome={() => setPage("home")}
            t={t}
          />
        )}
      </main>

      <nav className="bottom-nav" aria-label="Main navigation">
        <button
          type="button"
          className={`nav-item ${page === "home" ? "nav-item--active" : ""}`}
          onClick={() => setPage("home")}
        >
          <IconHome size={20} />
          <span>{t.nav_home}</span>
        </button>
        <button
          type="button"
          className={`nav-item ${
            page === "setup" || page === "plan" ? "nav-item--active" : ""
          }`}
          onClick={() => setPage("setup")}
        >
          <IconSprout size={20} />
          <span>{t.nav_setup}</span>
        </button>
        <button
          type="button"
          className={`nav-item ${page === "learn" ? "nav-item--active" : ""}`}
          onClick={() => setPage("learn")}
        >
          <IconBook size={20} />
          <span>{t.nav_learn}</span>
        </button>
        <button
          type="button"
          className={`nav-item ${page === "about" ? "nav-item--active" : ""}`}
          onClick={() => setPage("about")}
        >
          <IconHelp size={20} />
          <span>{t.nav_about}</span>
        </button>
      </nav>
    </div>
  );
}
