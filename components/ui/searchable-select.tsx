"use client";

/**
 * Dropdowns with a search box, for every option list in the app.
 * - `SearchableSelect`: pick one value (replaces a plain Select).
 * - `SearchableMultiSelect`: tick several values; the list stays open (replaces checkbox menus).
 *
 * Typing filters the options (case and Vietnamese accents ignored, so "du an" finds "Dự Án");
 * ↑/↓ move, Enter picks, Esc closes. Focus stays in the search box while you hover the list.
 * Same look and keyboard as the top bar's ProjectPicker.
 */
import { useEffect, useId, useMemo, useRef, useState, type KeyboardEvent, type ReactNode } from "react";
import { CheckIcon, ChevronDownIcon, SearchIcon, XIcon } from "lucide-react";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { cn } from "@/core/utils";

export interface SearchableOption {
  value: string;
  label: string;
  /** Extra text the search also matches, e.g. a project identifier. */
  keywords?: string;
}

/** Lowercases and strips diacritics, so "du an" matches "Dự Án". */
export function normalizeSearch(value: string): string {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/đ/gi, "d")
    .toLowerCase();
}

interface CommonProps {
  options: SearchableOption[];
  /** Text on the trigger when nothing is chosen. */
  placeholder?: string;
  searchPlaceholder?: string;
  emptyText?: string;
  size?: "sm" | "default";
  /** Classes for the trigger button (width, margins…). */
  className?: string;
  contentClassName?: string;
  disabled?: boolean;
  id?: string;
  "aria-label"?: string;
  /** Shown before the trigger text. */
  icon?: ReactNode;
}

const TRIGGER_CLASS =
  "searchable-select__trigger flex w-fit items-center justify-between gap-1.5 rounded-lg border border-input bg-transparent py-2 pr-2 pl-2.5 text-sm whitespace-nowrap transition-colors outline-none select-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 disabled:cursor-not-allowed disabled:opacity-50 dark:bg-input/30 dark:hover:bg-input/50";

function Trigger({
  size = "default",
  className,
  disabled,
  id,
  ariaLabel,
  icon,
  muted,
  children,
}: Readonly<{ size?: "sm" | "default"; className?: string; disabled?: boolean; id?: string; ariaLabel?: string; icon?: ReactNode; muted?: boolean; children: ReactNode }>) {
  return (
    <PopoverTrigger asChild>
      <button
        type="button"
        id={id}
        disabled={disabled}
        aria-label={ariaLabel}
        className={cn(TRIGGER_CLASS, size === "sm" ? "h-7 rounded-[min(var(--radius-md),10px)]" : "h-8", className)}
      >
        {icon}
        <span className={cn("searchable-select__value min-w-0 flex-1 truncate text-left", muted && "text-muted-foreground")}>{children}</span>
        <ChevronDownIcon className="searchable-select__chevron pointer-events-none size-4 shrink-0 text-muted-foreground" />
      </button>
    </PopoverTrigger>
  );
}

/** Search box + keyboard-driven option list shared by both dropdowns. */
function OptionList({
  options,
  isSelected,
  onPick,
  initialValue,
  searchPlaceholder = "Search…",
  emptyText = "No matches.",
  multiple,
  footer,
}: Readonly<{
  options: SearchableOption[];
  isSelected: (value: string) => boolean;
  onPick: (value: string) => void;
  /** Option highlighted when the list opens. */
  initialValue?: string;
  searchPlaceholder?: string;
  emptyText?: string;
  multiple?: boolean;
  footer?: ReactNode;
}>) {
  const [query, setQuery] = useState("");
  const [activeIndex, setActiveIndex] = useState(() => Math.max(0, options.findIndex((option) => option.value === initialValue)));
  const listRef = useRef<HTMLDivElement>(null);
  const listId = useId();

  const visible = useMemo(() => {
    const needle = normalizeSearch(query.trim());
    if (!needle) return options;
    return options.filter((option) => normalizeSearch(`${option.label} ${option.keywords ?? ""}`).includes(needle));
  }, [options, query]);
  const active = visible[Math.min(activeIndex, visible.length - 1)];

  useEffect(() => {
    if (!active) return;
    listRef.current?.querySelector(`[data-value="${CSS.escape(active.value)}"]`)?.scrollIntoView({ block: "nearest" });
  }, [active]);

  function handleKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    if (event.key === "ArrowDown") {
      event.preventDefault();
      setActiveIndex((index) => Math.min(index + 1, visible.length - 1));
    } else if (event.key === "ArrowUp") {
      event.preventDefault();
      setActiveIndex((index) => Math.max(index - 1, 0));
    } else if (event.key === "Enter") {
      event.preventDefault();
      if (active) onPick(active.value);
    }
  }

  return (
    <>
      <div className="searchable-select__search flex items-center gap-2 border-b px-2 pb-1">
        <SearchIcon className="size-4 shrink-0 text-muted-foreground" aria-hidden />
        <input
          autoFocus
          role="combobox"
          aria-expanded
          aria-controls={listId}
          aria-activedescendant={active ? `${listId}-${active.value}` : undefined}
          aria-label={searchPlaceholder}
          placeholder={searchPlaceholder}
          value={query}
          onChange={(event) => {
            setQuery(event.target.value);
            setActiveIndex(0);
          }}
          onKeyDown={handleKeyDown}
          className="searchable-select__input h-8 w-full min-w-0 bg-transparent text-sm outline-none placeholder:text-muted-foreground"
        />
        {query ? (
          <button
            type="button"
            onMouseDown={(event) => event.preventDefault()}
            onClick={() => {
              setQuery("");
              setActiveIndex(0);
            }}
            className="rounded-sm text-muted-foreground hover:text-foreground"
            aria-label="Clear search"
          >
            <XIcon className="size-3.5" />
          </button>
        ) : null}
      </div>
      <div ref={listRef} id={listId} role="listbox" aria-multiselectable={multiple || undefined} className="searchable-select__list mt-1 max-h-72 overflow-y-auto">
        {visible.length === 0 ? (
          <p className="searchable-select__empty px-2 py-6 text-center text-sm text-muted-foreground">{emptyText}</p>
        ) : (
          visible.map((option, index) => {
            const selected = isSelected(option.value);
            return (
              <div
                key={option.value}
                id={`${listId}-${option.value}`}
                role="option"
                aria-selected={selected}
                data-value={option.value}
                className={cn(
                  "searchable-select__option relative flex w-full cursor-default items-center gap-2 rounded-md py-1 pl-1.5 text-sm select-none",
                  multiple ? "pr-1.5" : "pr-8",
                  option === active && "bg-accent text-accent-foreground",
                )}
                onMouseMove={() => setActiveIndex(index)}
                // Keep focus in the search box so typing keeps working after hovering.
                onMouseDown={(event) => event.preventDefault()}
                onClick={() => onPick(option.value)}
              >
                {multiple ? (
                  <span
                    aria-hidden
                    className={cn(
                      "flex size-4 shrink-0 items-center justify-center rounded-[4px] border",
                      selected ? "border-primary bg-primary text-primary-foreground" : "border-input",
                    )}
                  >
                    {selected ? <CheckIcon className="size-3" /> : null}
                  </span>
                ) : null}
                <span className="truncate">{option.label}</span>
                {!multiple && selected ? <CheckIcon className="pointer-events-none absolute right-2 size-4" aria-hidden /> : null}
              </div>
            );
          })
        )}
      </div>
      {footer}
    </>
  );
}

export function SearchableSelect({
  value,
  onValueChange,
  options,
  placeholder = "Select…",
  searchPlaceholder,
  emptyText,
  size,
  className,
  contentClassName,
  disabled,
  id,
  icon,
  "aria-label": ariaLabel,
}: Readonly<CommonProps & { value: string | null | undefined; onValueChange: (value: string) => void }>) {
  const [open, setOpen] = useState(false);
  const selected = options.find((option) => option.value === value);
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <Trigger size={size} className={className} disabled={disabled} id={id} ariaLabel={ariaLabel} icon={icon} muted={!selected}>
        {selected?.label ?? placeholder}
      </Trigger>
      <PopoverContent align="start" className={cn("searchable-select__content w-(--radix-popover-trigger-width) min-w-56 p-1", contentClassName)}>
        {/* Mounted only while open, so the search starts empty each time. */}
        <OptionList
          options={options}
          isSelected={(candidate) => candidate === value}
          initialValue={value ?? undefined}
          searchPlaceholder={searchPlaceholder}
          emptyText={emptyText}
          onPick={(picked) => {
            onValueChange(picked);
            setOpen(false);
          }}
        />
      </PopoverContent>
    </Popover>
  );
}

export function SearchableMultiSelect({
  values,
  onValuesChange,
  options,
  placeholder = "All",
  label,
  searchPlaceholder,
  emptyText,
  size,
  className,
  contentClassName,
  disabled,
  id,
  icon,
  "aria-label": ariaLabel,
}: Readonly<
  CommonProps & {
    values: string[];
    onValuesChange: (values: string[]) => void;
    /** Trigger text; defaults to the placeholder, the one picked label, or "N selected". */
    label?: ReactNode;
  }
>) {
  const [open, setOpen] = useState(false);
  const selectedSet = new Set(values);
  const triggerText =
    label ?? (values.length === 0 ? placeholder : values.length === 1 ? (options.find((option) => option.value === values[0])?.label ?? values[0]) : `${values.length} selected`);
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <Trigger size={size} className={className} disabled={disabled} id={id} ariaLabel={ariaLabel} icon={icon}>
        {triggerText}
      </Trigger>
      <PopoverContent align="start" className={cn("searchable-select__content w-(--radix-popover-trigger-width) min-w-56 p-1", contentClassName)}>
        <OptionList
          multiple
          options={options}
          isSelected={(candidate) => selectedSet.has(candidate)}
          searchPlaceholder={searchPlaceholder}
          emptyText={emptyText}
          onPick={(picked) => onValuesChange(selectedSet.has(picked) ? values.filter((candidate) => candidate !== picked) : [...values, picked])}
          footer={
            values.length > 0 ? (
              <div className="searchable-select__footer mt-1 flex items-center justify-between border-t px-2 pt-1 text-xs text-muted-foreground">
                <span>{values.length} selected</span>
                <button
                  type="button"
                  onMouseDown={(event) => event.preventDefault()}
                  onClick={() => onValuesChange([])}
                  className="rounded-sm px-1 py-0.5 hover:bg-muted hover:text-foreground"
                >
                  Clear
                </button>
              </div>
            ) : null
          }
        />
      </PopoverContent>
    </Popover>
  );
}
