import React, { useEffect, useId, useRef, useState } from "react";
import { useJsApiLoader } from "@react-google-maps/api";

const libraries = ["places"];
const apiKey = process.env.REACT_APP_GOOGLE_MAPS_API_KEY;

function AddressField({ value, onChange, onSelectCoords, placeholder = "Enter an address", places, loadError, favorites, onFavorite }) {
  const listId = useId();
  const session = useRef(null);
  const revision = useRef(0);
  const [query, setQuery] = useState("");
  const [focused, setFocused] = useState(false);
  const [predictions, setOptions] = useState([]);
  const [active, setActive] = useState(-1);
  const [unavailable, setUnavailable] = useState(false);

  const saved = focused && favorites ? favorites.filter(loc => !query ||
    loc.location_name.toLowerCase().includes(query.toLowerCase())).map(loc => ({
      favorite: loc.location_id, text: loc.location_name, placeId: "favorite-" + loc.location_id
    })) : [];
  const options = [...saved, ...predictions];

  function dismiss() {
    revision.current++;
    setOptions([]);
    setActive(-1);
    setQuery("");
  }

  useEffect(() => () => { revision.current++; }, []);

  useEffect(() => {
    if (!places || unavailable || query !== value || query.trim().length < 3) return;
    let current = true;
    const timer = setTimeout(async () => {
      try {
        session.current ??= new places.AutocompleteSessionToken();
        const { suggestions } = await places.AutocompleteSuggestion.fetchAutocompleteSuggestions({
          input: query.trim(),
          sessionToken: session.current,
        });
        if (current) setOptions(suggestions.map(item => item.placePrediction).filter(Boolean));
      } catch {
        if (current) setUnavailable(true);
      }
    }, 350);
    return () => {
      current = false;
      clearTimeout(timer);
    };
  }, [query, value, places, unavailable]);

  async function select(prediction) {
    dismiss();
    setFocused(false);
    if (prediction.favorite != null) { onFavorite(prediction.favorite); return; }
    const selected = revision.current;
    onChange(prediction.text.toString());
    onSelectCoords?.({ lat: null, lng: null });
    session.current = null;
    try {
      const place = prediction.toPlace();
      await place.fetchFields({ fields: ["formattedAddress", "location"] });
      if (selected !== revision.current) return;
      onChange(place.formattedAddress || prediction.text.toString());
      if (place.location) onSelectCoords?.(place.location.toJSON());
    } catch {
      if (selected === revision.current) setUnavailable(true);
    }
  }

  function handleKey(event) {
    if (!options.length) return;
    switch (event.key) {
      case "ArrowDown":
        setActive((active + 1) % options.length);
        break;
      case "ArrowUp":
        setActive(active <= 0 ? options.length - 1 : active - 1);
        break;
      case "Enter":
        if (active < 0) return;
        select(options[active]);
        break;
      case "Escape":
        setFocused(false);
        event.stopPropagation();
        dismiss();
        break;
      default:
        return;
    }
    event.preventDefault();
  }

  return (
    <div>
      <input
        type="text"
        role="combobox"
        aria-label="Address"
        aria-autocomplete="list"
        aria-expanded={options.length > 0}
        aria-controls={listId}
        aria-activedescendant={active >= 0 ? listId + "-" + active : undefined}
        autoComplete="off"
        dir="auto"
        value={value || ""}
        placeholder={placeholder}
        onChange={event => {
          const text = event.target.value;
          dismiss();
          setQuery(text);
          onChange(text);
          onSelectCoords?.({ lat: null, lng: null });
        }}
        onFocus={() => setFocused(true)}
        onBlur={() => {
          setFocused(false);
          setOptions([]);
          setQuery("");
          setActive(-1);
          session.current = null;
        }}
        onKeyDown={handleKey}
        style={{ width: "100%", padding: "10px", boxSizing: "border-box" }}
      />
      <ul id={listId} role="listbox" aria-label="Address suggestions" hidden={!options.length}
        style={{ listStyle: "none", padding: 0, margin: 0 }}>
        {options.map((prediction, index) => (
          <li key={prediction.placeId} id={listId + "-" + index} role="option"
            aria-selected={index === active} dir="auto"
            style={{ padding: "6px 10px", cursor: "pointer", background: index === active ? "#eee" : "white" }}
            onMouseDown={event => event.preventDefault()}
            onClick={() => select(prediction)}>
            {prediction.text.toString()}
          </li>
        ))}
      </ul>
      {predictions.length > 0 && <small translate="no">Google Maps</small>}
      {(unavailable || loadError) && <small role="status">Suggestions unavailable. You can still enter an address.</small>}
    </div>
  );
}

function ConnectedAddressField(props) {
  const { isLoaded, loadError } = useJsApiLoader({ googleMapsApiKey: apiKey, libraries });
  return <AddressField {...props} places={isLoaded ? window.google?.maps?.places : null} loadError={loadError} />;
}

export default function AddressInput(props) {
  return apiKey ? <ConnectedAddressField {...props} /> : <AddressField {...props} />;
}
