//TaskCard.jsx
import React from "react";
import styles from "./taskCard.module.css";

export default function TaskCard({
  onClick,
  title,
  time,
  location,
  priority = "normal",
}) {
  return (
    // The card element gets a dynamic class based on upcoming tasks
    <button type="button" onClick={onClick} className={`${styles.card} ${styles[priority]}`}>
      {/* Display the task title */}
      <span className={styles.title}>{title}</span>
      {/* Display time and location, if provided */}
      <span className={styles.details}>
        {time && <span>{time}</span>}
        {location && <span>• {location}</span>}
      </span>
    </button>
  );
}
