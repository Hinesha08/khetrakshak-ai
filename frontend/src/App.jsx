import React, { useState } from "react";
import { API_URL } from "./config";
import thresholdsData from "./data/crop_thresholds.json";
import sampleResults from "./data/sample_results.json";
import {
  TRANSLATIONS,
  getSavedLanguage,
  saveLanguage,
} from "./i18n";
import {
  IconGlobe,
  IconHelp,
  IconHome,
  IconSprout,
  IconThermometer,
} from "./components/Icons";
import About from "./pages/About";
import CropSetup from "./pages/CropSetup";
import FrostPlan from "./pages/FrostPlan";
import Home from "./pages/Home";
import LanguagePicker from "./pages/LanguagePicker";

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
    return { key: "yellow", result: sampleResults.yellow };
  }

  if (selection.cropId === "potato") {
    return { key: "green", result: sampleResults.green };
  }

  if (selection.districtId === "pune" || selection.districtId === "nagpur") {
    return {
      key: "green",
      result: {
        ...sampleResults.green,
        crop_name: selectedCrop?.name_en || "Wheat",
        stage_name:
          selectedCrop?.stages?.find((s) => s.id === selection.stageId)
            ?.label_en || "Flowering",
      },
    };
  }

  return { key: "red", result: sampleResults.red };
}

export default function App() {
  const savedLang = getSavedLanguage();
  const [language, setLanguage] = useState(savedLang || "en");
  const [page, setPage] = useState(savedLang ? "home" : "language");

  const [selection, setSelection] = useState({
    districtId: "pune",
    latitude: 18.52,
    longitude: 73.86,
    locationLabel: "Pune, Maharashtra",
    cropId: "wheat",
    stageId: "flowering",
  });

  const [demoKey, setDemoKey] = useState("red");
  const [planResult, setPlanResult] = useState(sampleResults.red);

  // NOTE: Hindi and Marathi translations must be reviewed by a native speaker before the demo.
  const t = TRANSLATIONS[language] || TRANSLATIONS.en;

  const handleSelectLanguage = (code) => {
    setLanguage(code);
    saveLanguage(code);
    setPage("home");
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
      <header className="top-bar">
        <button
          type="button"
          className="brand-btn"
          onClick={() => setPage("home")}
        >
          <IconSprout size={22} />
          <span>{t.app_name}</span>
        </button>

        <button
          type="button"
          className="lang-pill"
          onClick={() => setPage("language")}
          aria-label={t.nav_language}
        >
          <IconGlobe size={18} />
          <span>{language.toUpperCase()}</span>
        </button>
      </header>

      <main className="app-main">
        {page === "language" && (
          <LanguagePicker
            currentLang={language}
            onSelectLanguage={handleSelectLanguage}
            t={t}
          />
        )}

        {page === "home" && (
          <Home
            onCheckCrop={() => setPage("setup")}
            onOpenHelp={() => setPage("about")}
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

        {page === "about" && (
          <About
            thresholdsData={thresholdsData}
            onBackHome={() => setPage("home")}
            t={t}
          />
        )}
      </main>

      {page !== "language" && (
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
            className={`nav-item ${page === "setup" ? "nav-item--active" : ""}`}
            onClick={() => setPage("setup")}
          >
            <IconSprout size={20} />
            <span>{t.nav_setup}</span>
          </button>
          <button
            type="button"
            className={`nav-item ${page === "plan" ? "nav-item--active" : ""}`}
            onClick={() => setPage("plan")}
          >
            <IconThermometer size={20} />
            <span>{t.nav_plan}</span>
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
      )}
    </div>
  );
}
