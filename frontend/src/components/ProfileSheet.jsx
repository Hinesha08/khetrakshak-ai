import React, { useState } from "react";
import { LANGUAGES } from "../i18n";
import { GUEST_PROFILE_ID, MAX_PROFILES } from "../profileStore";
import { IconCheck, IconPlus } from "./Icons";

export default function ProfileSheet({
  isOpen,
  onClose,
  activeProfileId,
  profiles = [],
  currentLanguage = "en",
  onSelectProfile,
  onCreateProfile,
  onDeleteProfile,
  onDeleteAllProfiles,
  t,
}) {
  const [showCreateForm, setShowCreateForm] = useState(false);
  const [nameInput, setNameInput] = useState("");
  const [prefLang, setPrefLang] = useState(currentLanguage);
  const [confirmAction, setConfirmAction] = useState(null); // null | "one" | "all"

  if (!isOpen) return null;

  const canCreate = profiles.length < MAX_PROFILES;

  const handleClose = () => {
    setShowCreateForm(false);
    setConfirmAction(null);
    setNameInput("");
    onClose();
  };

  const handleCreateSubmit = (e) => {
    e.preventDefault();
    const res = onCreateProfile({
      name: nameInput,
      language: prefLang,
    });
    if (res?.ok) {
      setShowCreateForm(false);
      setNameInput("");
      handleClose();
    }
  };

  const displayProfileName = (p, idx) =>
    p.name ? p.name : `${t.profile_default_name} ${idx + 1}`;

  return (
    <div
      className="sheet-backdrop"
      role="presentation"
      onClick={handleClose}
    >
      <div
        className="bottom-sheet"
        role="dialog"
        aria-modal="true"
        aria-label={t.profile_bar_label}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="bottom-sheet__handle" />
        <div className="bottom-sheet__head">
          <div>
            <h3 className="panel-title">{t.profile_bar_label}</h3>
            <p className="profile-device-note">{t.profile_device_warning}</p>
          </div>
          <button type="button" className="btn-inline" onClick={handleClose}>
            {t.demo_close}
          </button>
        </div>

        <div className="profile-list" role="list">
          <button
            type="button"
            role="listitem"
            className={`profile-choice ${
              activeProfileId === GUEST_PROFILE_ID ? "profile-choice--active" : ""
            }`}
            onClick={() => {
              onSelectProfile(GUEST_PROFILE_ID);
              handleClose();
            }}
          >
            <span>{t.profile_continue_guest}</span>
            {activeProfileId === GUEST_PROFILE_ID && <IconCheck size={18} />}
          </button>

          {profiles.map((p, idx) => {
            const isActive = activeProfileId === p.id;
            const langLabel =
              LANGUAGES.find((l) => l.code === p.language)?.label || p.language;
            return (
              <button
                key={p.id}
                type="button"
                role="listitem"
                className={`profile-choice ${
                  isActive ? "profile-choice--active" : ""
                }`}
                onClick={() => {
                  onSelectProfile(p.id);
                  handleClose();
                }}
              >
                <span className="profile-choice__name">
                  {displayProfileName(p, idx)}
                </span>
                <span className="profile-choice__lang">{langLabel}</span>
                {isActive && <IconCheck size={18} />}
              </button>
            );
          })}
        </div>

        {!showCreateForm ? (
          <div className="profile-actions">
            {canCreate ? (
              <button
                type="button"
                className="btn btn--cyan btn--full"
                onClick={() => {
                  setPrefLang(currentLanguage);
                  setConfirmAction(null);
                  setShowCreateForm(true);
                }}
              >
                <IconPlus size={18} />
                <span>{t.profile_create_btn}</span>
              </button>
            ) : (
              <p className="panel-sub">{t.profile_limit_note}</p>
            )}
          </div>
        ) : (
          <form className="profile-form" onSubmit={handleCreateSubmit}>
            <label className="field-label" htmlFor="profile-name-input">
              {t.profile_name_label}
            </label>
            <input
              id="profile-name-input"
              type="text"
              maxLength={32}
              className="glossary-search-input"
              placeholder={t.profile_name_placeholder}
              value={nameInput}
              onChange={(e) => setNameInput(e.target.value)}
            />

            <span className="field-label">{t.profile_lang_label}</span>
            <div className="profile-lang-row">
              {LANGUAGES.map((l) => (
                <button
                  key={l.code}
                  type="button"
                  className={`lang-chip ${
                    prefLang === l.code ? "lang-chip--active" : ""
                  }`}
                  onClick={() => setPrefLang(l.code)}
                >
                  {l.label}
                </button>
              ))}
            </div>

            <div className="step-nav--split">
              <button
                type="button"
                className="btn btn--glass"
                onClick={() => setShowCreateForm(false)}
              >
                {t.profile_cancel_btn}
              </button>
              <button type="submit" className="btn btn--cyan">
                {t.profile_save_btn}
              </button>
            </div>
          </form>
        )}

        {(activeProfileId !== GUEST_PROFILE_ID || profiles.length > 0) && (
          <div className="profile-danger-zone">
            {confirmAction === null && (
              <div className="profile-delete-btns">
                {activeProfileId !== GUEST_PROFILE_ID && (
                  <button
                    type="button"
                    className="btn btn--glass profile-delete-btn"
                    onClick={() => setConfirmAction("one")}
                  >
                    {t.profile_delete_one}
                  </button>
                )}
                {profiles.length > 0 && (
                  <button
                    type="button"
                    className="btn btn--glass profile-delete-btn"
                    onClick={() => setConfirmAction("all")}
                  >
                    {t.profile_delete_all}
                  </button>
                )}
              </div>
            )}

            {confirmAction === "one" && (
              <div className="profile-confirm-box" role="alert">
                <p>{t.profile_delete_one_confirm}</p>
                <div className="step-nav--split">
                  <button
                    type="button"
                    className="btn btn--glass"
                    onClick={() => setConfirmAction(null)}
                  >
                    {t.profile_cancel_btn}
                  </button>
                  <button
                    type="button"
                    className="btn btn--danger"
                    onClick={() => {
                      onDeleteProfile(activeProfileId);
                      setConfirmAction(null);
                      handleClose();
                    }}
                  >
                    {t.profile_confirm_delete}
                  </button>
                </div>
              </div>
            )}

            {confirmAction === "all" && (
              <div className="profile-confirm-box" role="alert">
                <p>{t.profile_delete_all_confirm}</p>
                <div className="step-nav--split">
                  <button
                    type="button"
                    className="btn btn--glass"
                    onClick={() => setConfirmAction(null)}
                  >
                    {t.profile_cancel_btn}
                  </button>
                  <button
                    type="button"
                    className="btn btn--danger"
                    onClick={() => {
                      onDeleteAllProfiles();
                      setConfirmAction(null);
                      handleClose();
                    }}
                  >
                    {t.profile_confirm_delete}
                  </button>
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
