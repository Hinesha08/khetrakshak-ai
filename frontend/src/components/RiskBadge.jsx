import React, { useEffect } from "react";
import { IconAlert, IconCheck, IconHelp } from "./Icons";

export default function RiskBadge({ status, t }) {
  const safeStatus = ["red", "yellow", "green", "grey"].includes(status)
    ? status
    : "grey";

  useEffect(() => {
    if (
      (safeStatus === "red" || safeStatus === "yellow") &&
      typeof navigator !== "undefined" &&
      typeof navigator.vibrate === "function"
    ) {
      try {
        navigator.vibrate(safeStatus === "red" ? [40, 30, 40] : 30);
      } catch {
        // Ignore vibrate errors on restricted browsers.
      }
    }
  }, [safeStatus]);

  const config = {
    red: {
      verdict: t.verdict_red,
      title: t.risk_red_title,
      sub: t.risk_red_sub,
      icon: <IconAlert size={26} />,
    },
    yellow: {
      verdict: t.verdict_yellow,
      title: t.risk_yellow_title,
      sub: t.risk_yellow_sub,
      icon: <IconAlert size={26} />,
    },
    green: {
      verdict: t.verdict_green,
      title: t.risk_green_title,
      sub: t.risk_green_sub,
      icon: <IconCheck size={26} />,
    },
    grey: {
      verdict: t.verdict_grey,
      title: t.risk_grey_title,
      sub: t.risk_grey_sub,
      icon: <IconHelp size={26} />,
    },
  }[safeStatus];

  return (
    <div
      key={safeStatus}
      className={`risk-stamp risk-stamp--${safeStatus}`}
      role="status"
    >
      <div className="risk-stamp__seal">
        <span className="risk-stamp__icon">{config.icon}</span>
        <span className="risk-stamp__verdict">{config.verdict}</span>
      </div>
      <div className="risk-stamp__copy">
        <div className="risk-stamp__title">{config.title}</div>
        <p className="risk-stamp__sub">{config.sub}</p>
      </div>
    </div>
  );
}
