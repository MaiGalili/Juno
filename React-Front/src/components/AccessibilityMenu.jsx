import { useEffect, useRef, useState } from "react";
import ModalFrame from "./ModalFrame";
import "./accessibilityMenu.css";

const storageKey = "juno.accessibility.v1";
const options = [
  ["links", "Underline links"],
  ["focus", "Stronger keyboard focus"],
  ["motion", "Reduce motion"],
];

function readPreferences() {
  try {
    const saved = JSON.parse(localStorage.getItem(storageKey));
    return Object.fromEntries(options.map(([key]) => [key, saved?.[key] === true]));
  } catch {
    return {};
  }
}

export default function AccessibilityMenu() {
  const trigger = useRef(null);
  const [open, setOpen] = useState(false);
  const [preferences, setPreferences] = useState(readPreferences);

  useEffect(() => {
    const classes = document.documentElement.classList;
    options.forEach(([key]) => classes.toggle("juno-a11y-" + key, !!preferences[key]));
    try {
      localStorage.setItem(storageKey, JSON.stringify(preferences));
    } catch {
      // Preferences still apply when browser storage is unavailable.
    }
    return () => options.forEach(([key]) => classes.remove("juno-a11y-" + key));
  }, [preferences]);

  function closeMenu() {
    setOpen(false);
    requestAnimationFrame(() => trigger.current?.focus());
  }

  return (
    <>
      <button ref={trigger} type="button" className="juno-access-trigger" aria-label="Accessibility settings"
        aria-haspopup="dialog" onClick={() => setOpen(true)}>
        <span aria-hidden="true">⚙</span> Accessibility
      </button>
      {open && (
        <ModalFrame label="Accessibility settings" onClose={closeMenu}>
          <section className="juno-access-panel">
            <h2>Accessibility settings</h2>
            {options.map(([key, label]) => (
              <label key={key}>
                <input type="checkbox" checked={!!preferences[key]}
                  onChange={() => setPreferences(current => ({ ...current, [key]: !current[key] }))} />
                {label}
              </label>
            ))}
            <footer>
              <button type="button" onClick={() => setPreferences({})}>Reset preferences</button>
              <button type="button" onClick={closeMenu}>Done</button>
            </footer>
          </section>
        </ModalFrame>
      )}
    </>
  );
}
