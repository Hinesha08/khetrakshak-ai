import React from "react";
import { IconAlert, IconCheck, IconHelp } from "./Icons";

export default function RiskBadge({ status, t }) {
  const safeStatus = ["red", "yellow", "green", "grey"].includes(status)
    ? status
    : "grey";

  const config = {
    red: {
      title: t.risk_red_title,
      sub: t.risk_red_sub,
      icon: <IconAlert size={28} />,
    },
    yellow: {
      title: t.risk_yellow_title,
      sub: t.risk_yellow_sub,
      icon: <IconAlert size={28} />,
    },
    green: {
      title: t.risk_green_title,
      sub: t.risk_green_sub,
      icon: <IconCheck size={28} />,
    },
    grey: {
      title: t.risk_grey_title,
      sub: t.risk_grey_sub,
      icon: <IconHelp size={28} />,
    },
  }[safeStatus];

  return (
    <div className={`risk-badge risk-badge--${safeStatus}`} role="status">
      <div className="risk-badge__icon">{config.icon}</div>
      <div>
        <div className="risk-badge__title">{config.title}</div>
        <p className="risk-badge__sub">{config.sub}</p>
      </div>
    </div>
  );
}
