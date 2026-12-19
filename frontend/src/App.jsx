import React, { useCallback, useEffect, useState } from "react";
import { fetchFrostPlan, loadCropsOrFallback } from "./api";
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
  IconUser,
} from "./components/Icons";
import ProfileSheet from "./components/ProfileSheet";
import {
  EMPTY_SELECTION,
  GUEST_PROFILE_ID,
  createProfile,
  deleteAllProfiles,
  deleteProfile,
  getFieldsForProfile,
  listProfiles,
  loadActiveProfileId,
  recordRecentField,
  saveActiveProfileId,
  toggleFavouriteField,
} from "./profileStore";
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
  const cropStages = selectedCrop?.stages || selectedCrop?.parts || [];
  const needsStage = cropStages.length > 0;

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

  if (selection.cropId === "potato" || selection.cropId === "sugarcane") {
    return {
      key: "green",
      result: {
        ...sampleResults.green,
        crop_name: selectedCrop?.name_en || sampleResults.green.crop_name,
        district_name: selection.locationLabel || sampleResults.green.district_name,
      },
    };
  }

  if (selection.cropId === "citrus") {
    return {
      key: "yellow",
      result: {
        ...sampleResults.yellow,
        crop_name: selectedCrop?.name_en || "Citrus",
        stage_name:
          cropStages.find((s) => s.id === selection.stageId)?.label_en ||
          "New leaf flush",
        district_name: selection.locationLabel || sampleResults.yellow.district_name,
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
  const [activeProfileId, setActiveProfileId] = useState(() =>
    loadActiveProfileId()
  );
  const [profiles, setProfiles] = useState(() => listProfiles());
  const [isProfileSheetOpen, setIsProfileSheetOpen] = useState(false);
  const [profileSwitchSeq, setProfileSwitchSeq] = useState(0);
  const [fieldsTick, setFieldsTick] = useState(0);
  const [favLimitBanner, setFavLimitBanner] = useState(false);

  const [language, setLanguage] = useState(() => {
    const activeId = loadActiveProfileId();
    if (activeId !== GUEST_PROFILE_ID) {
      const p = listProfiles().find((item) => item.id === activeId);
      if (p?.language && TRANSLATIONS[p.language]) {
        return p.language;
      }
    }
    return getSavedLanguage() || "en";
  });
  const [page, setPage] = useState("home");
  const [mode, setMode] = useState("live"); // "live" | "demo"

  const [catalog, setCatalog] = useState(thresholdsData);
  const [cropsFallbackNotice, setCropsFallbackNotice] = useState(false);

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
  const [isLoading, setIsLoading] = useState(false);
  const [serverError, setServerError] = useState(null); // null | "timeout" | "http" | "unreachable"
  const [hasAnimatedTemp, setHasAnimatedTemp] = useState(false);
  const [activeLessonId, setActiveLessonId] = useState(null);

  // NOTE: Hindi and Marathi translations must be reviewed by a native speaker before the demo.
  const t = TRANSLATIONS[language] || TRANSLATIONS.en;
  const activeProfileFields = getFieldsForProfile(activeProfileId);
  void fieldsTick;

  const activeProfileIndex = profiles.findIndex((p) => p.id === activeProfileId);
  const activeProfile = activeProfileIndex >= 0 ? profiles[activeProfileIndex] : null;
  const activeProfileLabel = activeProfile
    ? activeProfile.name || `${t.profile_default_name} ${activeProfileIndex + 1}`
    : t.profile_guest_name;

  const clearOnScreenProfileState = useCallback((nextLang) => {
    setSelection({ ...EMPTY_SELECTION });
    setPlanResult(null);
    setServerError(null);
    setIsLoading(false);
    setActiveLessonId(null);
    setFavLimitBanner(false);
    setCropsFallbackNotice(false);
    setProfileSwitchSeq((prev) => prev + 1);
    setPage((prev) => (prev === "plan" ? "setup" : prev));
    if (nextLang && TRANSLATIONS[nextLang]) {
      setLanguage(nextLang);
    }
  }, []);

  const handleSelectProfile = (nextId) => {
    const savedId = saveActiveProfileId(nextId);
    const updatedList = listProfiles();
    setProfiles(updatedList);
    setActiveProfileId(savedId);
    const matched = updatedList.find((p) => p.id === savedId);
    clearOnScreenProfileState(
      savedId === GUEST_PROFILE_ID ? getSavedLanguage() || "en" : matched?.language
    );
  };

  const handleCreateProfile = ({ name, language: prefLang }) => {
    const res = createProfile({ name, language: prefLang });
    if (res.ok && res.profile) {
      saveActiveProfileId(res.profile.id);
      setProfiles(listProfiles());
      setActiveProfileId(res.profile.id);
      clearOnScreenProfileState(res.profile.language);
    }
    return res;
  };

  const handleDeleteProfile = (targetId) => {
    deleteProfile(targetId);
    const nextId = loadActiveProfileId();
    setProfiles(listProfiles());
    setActiveProfileId(nextId);
    clearOnScreenProfileState(getSavedLanguage() || "en");
  };

  const handleDeleteAllProfiles = () => {
    deleteAllProfiles();
    setProfiles([]);
    setActiveProfileId(GUEST_PROFILE_ID);
    clearOnScreenProfileState(getSavedLanguage() || "en");
  };

  const handleToggleFavourite = (targetSelection = selection) => {
    const res = toggleFavouriteField(activeProfileId, targetSelection, catalog);
    setFieldsTick((prev) => prev + 1);
    setProfiles(listProfiles());
    setFavLimitBanner(Boolean(res && !res.ok && res.reason === "limit_reached"));
    return res;
  };

  const loadCrops = useCallback(async () => {
    const { catalog: nextCatalog } = await loadCropsOrFallback(thresholdsData);
    setCatalog(nextCatalog);
  }, []);

  useEffect(() => {
    if (mode === "live") {
      loadCrops();
    } else {
      setCatalog(thresholdsData);
      setCropsFallbackNotice(false);
    }
  }, [mode, loadCrops]);

  const handleSelectLanguage = (code) => {
    setLanguage(code);
    saveLanguage(code);
  };

  const handleSwitchMode = (nextMode) => {
    setMode(nextMode);
    setServerError(null);
    setIsLoading(false);
    if (nextMode === "demo") {
      setPlanResult(sampleResults[demoKey] || sampleResults.red);
    }
  };

  const runLiveRequest = async (currentSelection) => {
    setPage("plan");
    setIsLoading(true);
    setServerError(null);

    try {
      const data = await fetchFrostPlan({
        crop: currentSelection.cropId,
        stage: currentSelection.stageId,
        latitude: currentSelection.latitude,
        longitude: currentSelection.longitude,
        language,
        district: currentSelection.locationLabel,
      });
      setCropsFallbackNotice(false);
      setPlanResult({
        ...data,
        district_name: currentSelection.locationLabel || null,
      });
    } catch (err) {
      setCropsFallbackNotice(true);
      setServerError(err?.code || "unreachable");
    } finally {
      setIsLoading(false);
    }
  };

  const handleSubmitSetup = (currentSelection) => {
    recordRecentField(activeProfileId, currentSelection, catalog);
    setFieldsTick((prev) => prev + 1);
    setProfiles(listProfiles());
    setFavLimitBanner(false);

    if (mode === "demo") {
      const picked = pickSampleForSetup(currentSelection);
      setDemoKey(picked.key);
      setPlanResult(picked.result);
      setServerError(null);
      setPage("plan");
      return;
    }

    runLiveRequest(currentSelection);
  };

  const handlePreviewGrey = () => {
    setMode("demo");
    setServerError(null);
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

      {/* Live / Demo mode bar */}
      <div className="mode-bar">
        <div className="mode-switch" role="group" aria-label="Data mode">
          <button
            type="button"
            className={`mode-btn ${mode === "live" ? "mode-btn--active" : ""}`}
            aria-pressed={mode === "live"}
            onClick={() => handleSwitchMode("live")}
          >
            <span className={`mode-dot ${mode === "live" ? "mode-dot--live" : ""}`} />
            <span>{t.mode_live}</span>
          </button>
          <button
            type="button"
            className={`mode-btn ${mode === "demo" ? "mode-btn--active" : ""}`}
            aria-pressed={mode === "demo"}
            onClick={() => handleSwitchMode("demo")}
          >
            <span>{t.mode_demo}</span>
          </button>
        </div>

        <span className="mode-caption">
          {mode === "live" ? t.mode_live_badge : t.demo_banner}
        </span>

        <button
          type="button"
          className="profile-switch-chip"
          onClick={() => setIsProfileSheetOpen(true)}
        >
          <IconUser size={15} />
          <span>
            {t.profile_switch_btn}: {activeProfileLabel}
          </span>
        </button>
      </div>

      <main className="app-main">
        {page === "home" && (
          <Home
            onCheckCrop={() => setPage("setup")}
            onOpenHelp={() => setPage("about")}
            hasAnimatedTemp={hasAnimatedTemp}
            onFinishTempAnim={() => setHasAnimatedTemp(true)}
            activeProfileId={activeProfileId}
            profiles={profiles}
            onSelectProfile={handleSelectProfile}
            onOpenProfileSheet={() => setIsProfileSheetOpen(true)}
            t={t}
          />
        )}

        {page === "setup" && (
          <CropSetup
            key={`${activeProfileId}-${profileSwitchSeq}`}
            thresholdsData={catalog}
            mode={mode}
            language={language}
            cropsFallbackNotice={cropsFallbackNotice}
            selection={selection}
            onChangeSelection={setSelection}
            onSubmit={handleSubmitSetup}
            onPreviewGrey={handlePreviewGrey}
            recentFields={activeProfileFields.recentFields}
            favouriteFields={activeProfileFields.favouriteFields}
            onToggleFavourite={handleToggleFavourite}
            t={t}
          />
        )}

        {page === "plan" && (
          <FrostPlan
            mode={mode}
            language={language}
            isLoading={isLoading}
            serverError={serverError}
            result={planResult}
            demoKey={demoKey}
            onSelectDemoSample={handleSelectDemoSample}
            onRetryRequest={() => runLiveRequest(selection)}
            onRetrySetup={() => setPage("setup")}
            onSwitchToDemo={() => handleSwitchMode("demo")}
            onOpenLesson={(lessonId) => {
              setActiveLessonId(lessonId);
              setPage("learn");
            }}
            canSaveFavourite={Boolean(selection.cropId && selection.latitude !== null)}
            isFavourite={activeProfileFields.favouriteFields.some(
              (f) =>
                f.cropId === selection.cropId &&
                (f.stageId || "") === (selection.stageId || "") &&
                Math.abs(Number(f.latitude) - Number(selection.latitude)) < 0.001 &&
                Math.abs(Number(f.longitude) - Number(selection.longitude)) < 0.001
            )}
            onToggleFavourite={() => handleToggleFavourite(selection)}
            favouriteLimitReached={favLimitBanner}
            t={t}
          />
        )}

        {page === "learn" && (
          <Learn
            key={`learn-${activeProfileId}-${profileSwitchSeq}`}
            language={language}
            profileId={activeProfileId}
            initialLessonId={activeLessonId}
            onClearInitialLesson={() => setActiveLessonId(null)}
            onBackHome={() => setPage("home")}
            t={t}
          />
        )}

        {page === "about" && (
          <About
            thresholdsData={catalog}
            onBackHome={() => setPage("home")}
            t={t}
          />
        )}
      </main>

      <ProfileSheet
        isOpen={isProfileSheetOpen}
        onClose={() => setIsProfileSheetOpen(false)}
        activeProfileId={activeProfileId}
        profiles={profiles}
        currentLanguage={language}
        onSelectProfile={handleSelectProfile}
        onCreateProfile={handleCreateProfile}
        onDeleteProfile={handleDeleteProfile}
        onDeleteAllProfiles={handleDeleteAllProfiles}
        t={t}
      />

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
