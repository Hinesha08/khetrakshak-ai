import React from "react";
import { IconBook, IconHome, IconSprout } from "../components/Icons";

export default function Learn({ onBackHome, t }) {
  const upcomingTopics = [
    t.learn_preview_one,
    t.learn_preview_two,
    t.learn_preview_three,
  ];

  return (
    <div className="page page-learn">
      <div className="page-head-row">
        <IconBook size={24} />
        <h1 className="page-title">{t.learn_title}</h1>
      </div>

      <section className="glass-panel">
        <div className="learn-badge">
          <IconSprout size={26} />
        </div>
        <h2 className="panel-title">{t.learn_coming_title}</h2>
        <p className="panel-body">{t.learn_coming_body}</p>

        <ul className="learn-list">
          {upcomingTopics.map((topic, idx) => (
            <li key={idx} className="learn-list__item">
              <span className="learn-list__num">{idx + 1}</span>
              <span>{topic}</span>
            </li>
          ))}
        </ul>
      </section>

      <button
        type="button"
        className="btn btn--glass btn--full"
        onClick={onBackHome}
      >
        <IconHome size={18} />
        <span>{t.back_home}</span>
      </button>
    </div>
  );
}
