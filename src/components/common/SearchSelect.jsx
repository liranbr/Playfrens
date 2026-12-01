import { useDebouncedCallback } from "@/Utils";
import { useEffect, useRef, useState } from "react";
import * as Popover from "@radix-ui/react-popover";
import { globalSettingsStore } from "@/stores";
import "./SearchSelect.css";

/**
 * @param {{
 *   onQuery: (newQuery: string, setSelected: React.Dispatch<string[]>) => void,
 *   delay: number,
 *   defaultValue: string,
 *   value: string,
 *   onValueChange: (string) => void,
 *   onSelect: (string) => void,
 *   renderOption?: (option) => React.ReactNode,
 * } & React.InputHTMLAttributes} props
 * @returns {JSX.Element}
 */
export function SearchSelect({
    onQuery,
    delay = 0,
    defaultValue = "",
    value,
    onValueChange,
    onSelect,
    renderOption = (option) => option.name,
    ...inputRest
}) {
    const [internalQuery, setInternalQuery] = useState(defaultValue);
    const query = value !== undefined ? value : internalQuery; // prefer external value
    const setQuery = value !== undefined ? onValueChange : setInternalQuery;
    const [showDropdown, setShowDropdown] = useState(false);
    const [highlighted, setHighlighted] = useState(-1);
    const [results, setResults] = useState([]);
    const [initialized, setInitialized] = useState(false);
    const shouldShowDropdown = results.length > 0 && showDropdown;

    const resultsRef = useRef(null);
    const debouncedQuery = useDebouncedCallback(onQuery, delay);
    if (!initialized) {
        debouncedQuery(query, setResults); // activate query on initial render
        setInitialized(true);
    }

    // Keep the highlighted button in view
    useEffect(() => {
        if (highlighted < 0) return;
        const item = resultsRef.current?.children[highlighted];
        if (!item) return;
        const behavior = globalSettingsStore.isMotionReduced() ? "instant" : "smooth";
        // "nearest" for first and last option only partially visible when scrolled away from edge
        if (highlighted === 0) item.scrollIntoView({ behavior, block: "end" });
        else if (highlighted === results.length - 1)
            item.scrollIntoView({ behavior, block: "start" });
        else item.scrollIntoView({ behavior, block: "nearest" });
    }, [highlighted, results.length]);

    const handleInputChange = (e) => {
        const newQuery = e.target.value;
        setShowDropdown(true);
        setQuery(newQuery);
        setHighlighted(-1);
        debouncedQuery(newQuery, setResults);
    };

    const handleKeyDown = (e) => {
        if (results.length === 0 || !showDropdown) {
            inputRest?.onKeyDown?.(e);
            return;
        }
        let skipInputKeyDown = false;
        if (e.key === "ArrowDown") {
            e.preventDefault();
            setHighlighted((h) => Math.min(h + 1, results.length - 1));
        } else if (e.key === "ArrowUp") {
            e.preventDefault();
            setHighlighted((h) => Math.max(h - 1, 0));
        } else if (e.key === "Enter" && highlighted >= 0 && showDropdown) {
            skipInputKeyDown = true;
            handleOptionClick(results[highlighted]);
        }
        if (!skipInputKeyDown) inputRest?.onKeyDown?.(e);
    };

    const handleOptionClick = (option) => {
        setShowDropdown(false);
        setQuery(option.name);
        onSelect(option);
        debouncedQuery(option.name, setResults);
    };

    return (
        <Popover.Root
            open={shouldShowDropdown}
            onOpenChange={(open) => !open && setShowDropdown(false)}
        >
            <Popover.Anchor asChild>
                <input
                    {...inputRest}
                    value={query}
                    onChange={handleInputChange}
                    onKeyDown={handleKeyDown}
                    onMouseDown={() => setShowDropdown(true)}
                    onFocus={(e) => {
                        setShowDropdown(true);
                        inputRest?.onFocus?.(e);
                    }}
                    onBlur={(e) => {
                        setShowDropdown(false);
                        inputRest?.onBlur?.(e);
                    }}
                    style={{ width: "100%", ...inputRest.style }}
                    type="text"
                />
            </Popover.Anchor>
            <Popover.Portal>
                <Popover.Content
                    asChild
                    side="bottom"
                    align="start"
                    sideOffset={0}
                    onOpenAutoFocus={(e) => e.preventDefault()}
                    onCloseAutoFocus={(e) => e.preventDefault()}
                    onPointerDownOutside={(e) => e.preventDefault()}
                    onFocusOutside={(e) => e.preventDefault()}
                >
                    <ul
                        className="rx-select-content"
                        style={{ width: "var(--radix-popover-trigger-width)", maxWidth: "none" }}
                        ref={resultsRef}
                        onMouseDown={(e) => e.preventDefault()}
                    >
                        {results.map((option, idx) => (
                            <li
                                tabIndex={idx}
                                className={
                                    "list-item" + (highlighted === idx ? " highlighted" : "")
                                }
                                key={option.name + "-id-" + option.id}
                                onClick={() => handleOptionClick(option)}
                            >
                                {renderOption(option)}
                            </li>
                        ))}
                    </ul>
                </Popover.Content>
            </Popover.Portal>
        </Popover.Root>
    );
}
