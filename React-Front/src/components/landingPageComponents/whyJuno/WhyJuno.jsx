// WhyJuno.jsx
import React, { useState } from "react";
import WhyJunoBox from "./WhyJunoBox";
import styles from "./whyJuno.module.css";

export default function WhyJuno() {
  const typography = [
    {
      header: "Plan your day",
      subHeader:
        "From Errands to meetings, Juno fits it all together seamlessly.",

    },
    {
      header: "Find time for a task",
      subHeader:
        "Find open slots between existing tasks or keep a task on your waiting list.",

    },
    {
      header: "Know when to leave",
      subHeader:
        "See travel time and your arrival buffer before a scheduled task.",

    },
  ];

  return (
    <div className={styles.whyJunoContainer}>
      {typography.map((item, index) => (
        <WhyJunoBox key={index} item={item} />
      ))}
    </div>
  );
}
