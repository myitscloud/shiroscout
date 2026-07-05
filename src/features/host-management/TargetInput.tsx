import { useCallback, useEffect, useRef, useState } from "react";
import { useSs } from "@/features/shell/theme";
import { addHostToHistory, getHostHistory } from "@/lib/tauri-commands";
import { useTarget } from "./TargetContext";

interface TargetInputProps {
  inputVal: string;
  setInputVal: (val: string) => void;
  onDiscover: (host?: string) => void;
}

export function TargetInput({
  inputVal,
  setInputVal,
  onDiscover,
}: TargetInputProps) {
  const ss = useSs();
  const { target } = useTarget();
  const [history, setHistory] = useState<string[]>([]);
  const [showHistory, setShowHistory] = useState(false);
  const [activeIndex, setActiveIndex] = useState<number>(-1);
  const inputRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLDivElement>(null);

  // Load history on mount with LocalStorage persistence
  useEffect(() => {
    try {
      const stored = localStorage.getItem("shiroscout-target-history");
      if (stored) {
        const parsed = JSON.parse(stored);
        if (Array.isArray(parsed) && parsed.length > 0) {
          setHistory(parsed);
          // Sync with backend so backend state has it too
          for (const host of [...parsed].reverse()) {
            addHostToHistory(host).catch(() => {});
          }
          return;
        }
      }
    } catch (e) {
      // ignore
    }

    getHostHistory()
      .then((backendHistory) => {
        setHistory(backendHistory);
        try {
          localStorage.setItem(
            "shiroscout-target-history",
            JSON.stringify(backendHistory)
          );
        } catch {
          /* ignore */
        }
      })
      .catch(() => {});
  }, []);

  // Scroll active autocomplete option into view
  useEffect(() => {
    if (activeIndex >= 0 && listRef.current) {
      const activeEl = listRef.current.children[activeIndex] as HTMLElement;
      if (activeEl) {
        activeEl.scrollIntoView({ block: "nearest" });
      }
    }
  }, [activeIndex]);

  const filteredHistory = inputVal
    ? history.filter((h) => h.toLowerCase().includes(inputVal.toLowerCase()))
    : history;

  const handleDiscoverWrapper = useCallback(() => {
    onDiscover();
    
    // Also save to history
    const host = inputVal.trim();
    if (!host) return;
    
    setHistory((prev) => {
      const next = [
        host,
        ...prev.filter((h) => h.toLowerCase() !== host.toLowerCase()),
      ];
      const trimmed = next.slice(0, 20); // Remember last 10-20 workstations
      try {
        localStorage.setItem(
          "shiroscout-target-history",
          JSON.stringify(trimmed)
        );
      } catch {
        /* ignore */
      }
      return trimmed;
    });
  }, [inputVal, onDiscover]);

  return (
    <>
      <div style={{ position: "relative", flex: "1 1 180px", minWidth: 130 }}>
        <input
          aria-activedescendant={
            activeIndex >= 0
              ? `targetbar-history-option-${activeIndex}`
              : undefined
          }
          aria-autocomplete="list"
          aria-controls="targetbar-history-listbox"
          aria-expanded={showHistory && filteredHistory.length > 0}
          onBlur={() => {
            setTimeout(() => {
              setShowHistory(false);
              setActiveIndex(-1);
            }, 200);
          }}
          onChange={(e) => {
            setInputVal(e.target.value);
            setShowHistory(true);
            setActiveIndex(-1);
          }}
          onFocus={() => {
            setShowHistory(true);
            setActiveIndex(-1);
          }}
          onKeyDown={(e) => {
            if (e.key === "ArrowDown") {
              if (!showHistory) {
                setShowHistory(true);
              } else if (filteredHistory.length > 0) {
                setActiveIndex((prev) => (prev + 1) % filteredHistory.length);
              }
              e.preventDefault();
            } else if (e.key === "ArrowUp") {
              if (showHistory && filteredHistory.length > 0) {
                setActiveIndex((prev) =>
                  prev <= 0 ? filteredHistory.length - 1 : prev - 1
                );
              }
              e.preventDefault();
            } else if (e.key === "Enter") {
              if (
                showHistory &&
                activeIndex >= 0 &&
                activeIndex < filteredHistory.length
              ) {
                const host = filteredHistory[activeIndex];
                setInputVal(host);
                setShowHistory(false);
                setActiveIndex(-1);
                onDiscover(host);
                e.preventDefault();
              } else {
                handleDiscoverWrapper();
              }
            } else if (e.key === "Escape") {
              setShowHistory(false);
              setActiveIndex(-1);
              e.preventDefault();
            }
          }}
          placeholder="Hostname or IP..."
          ref={inputRef}
          role="combobox"
          style={{
            width: "100%",
            boxSizing: "border-box",
            padding: "4px 8px",
            background: ss.bgRaised,
            border: `1px solid ${ss.border}`,
            borderRadius: 4,
            color: ss.textPrimary,
            fontFamily: ss.fontMono,
            fontSize: 12,
            outline: "none",
          }}
          value={inputVal}
        />
        {/* History dropdown */}
        {showHistory && filteredHistory.length > 0 && (
          <div
            id="targetbar-history-listbox"
            onMouseLeave={() => setActiveIndex(-1)}
            ref={listRef}
            role="listbox"
            style={{
              position: "absolute",
              top: "100%",
              left: 0,
              right: 0,
              background: ss.bgSurface,
              border: `1px solid ${ss.border}`,
              borderRadius: 4,
              zIndex: 100,
              padding: 0,
              marginTop: 2,
              maxHeight: 150,
              overflowY: "auto",
            }}
          >
            {filteredHistory.map((h, index) => (
              <div
                aria-selected={index === activeIndex}
                id={`targetbar-history-option-${index}`}
                key={h}
                onMouseDown={(e) => {
                  e.preventDefault();
                  setInputVal(h);
                  setShowHistory(false);
                  setActiveIndex(-1);
                  onDiscover(h);
                }}
                onMouseEnter={() => setActiveIndex(index)}
                role="option"
                style={{
                  padding: "4px 8px",
                  cursor: "pointer",
                  color: ss.textPrimary,
                  fontFamily: ss.fontMono,
                  fontSize: 11,
                  background:
                    index === activeIndex ? ss.bgHover : "transparent",
                }}
                tabIndex={-1}
              >
                {h}
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Discover button */}
      <button
        disabled={target.loading || !inputVal.trim()}
        onClick={handleDiscoverWrapper}
        style={{
          padding: "4px 10px",
          background: ss.accentBlue,
          color: "#fff",
          border: "none",
          borderRadius: 4,
          cursor: "pointer",
          fontSize: 11,
          fontWeight: 600,
          whiteSpace: "nowrap",
        }}
      >
        {target.loading ? "..." : "Discover"}
      </button>
    </>
  );
}
