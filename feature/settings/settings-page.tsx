"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import {
  DatabaseIcon,
  FlaskConicalIcon,
  IdCardIcon,
  ImageIcon,
  LogOutIcon,
  PlugZapIcon,
  SlidersHorizontalIcon,
  WebhookIcon,
} from "lucide-react";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Button } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { useFilters, DEFAULT_PROJECT_KEY } from "@/core/filters-context";
import { useWallpaper } from "@/core/appearance/use-wallpaper";
import { useOpSettings } from "@/core/openproject/use-op-settings";
import { useUpdateSettingsMutation } from "@/core/api/api-slice";
import { useMakeSettings } from "@/core/workflow-instructions/use-make-settings";
import { useAppDispatch, useAppSelector } from "@/core/store/hooks";
import { clearUser, fetchCurrentUser } from "@/core/store/userSlice";
import { toast } from "sonner";
import { gsap, MOTION_OK, useGSAP } from "@/core/motion/gsap";
import { cn } from "@/core/utils";
import {
  LabInstrument,
  LabStation,
  LabUplink,
  type LabSignal,
} from "@/feature/settings/components/lab-parts";

/** Accent per sample tube, cycled through the user's projects. */
const SAMPLE_COLORS = [
  "#10b981",
  "#38bdf8",
  "#a855f7",
  "#f59e0b",
  "#ec4899",
  "#6366f1",
  "#14b8a6",
  "#f97316",
];

function toInitials(name: string): string {
  const words = name.trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return "?";
  if (words.length === 1) return words[0].slice(0, 2).toUpperCase();
  return (words[0][0] + words[words.length - 1][0]).toUpperCase();
}

/**
 * Power source as a breaker switch: a knob that slides between Dummy and Live. GSAP throws the
 * knob with a little overshoot when the source changes.
 */
function PowerBreaker({
  live,
  canGoLive,
  onSelect,
}: Readonly<{
  live: boolean;
  canGoLive: boolean;
  onSelect: (useDummyData: boolean) => void;
}>) {
  const scope = useRef<HTMLDivElement>(null);

  useGSAP(
    () => {
      const media = gsap.matchMedia();
      media.add(MOTION_OK, () => {
        gsap.to(".lab-breaker__knob", {
          xPercent: live ? 100 : 0,
          duration: 0.55,
          ease: "back.out(2.2)",
        });
      });
      media.add("(prefers-reduced-motion: reduce)", () => {
        gsap.set(".lab-breaker__knob", { xPercent: live ? 100 : 0 });
      });
      return () => media.revert();
    },
    { scope, dependencies: [live] },
  );

  return (
    <div
      ref={scope}
      role="radiogroup"
      aria-label="Data source"
      className="lab-breaker relative grid w-full max-w-sm grid-cols-2 rounded-xl border bg-zinc-950/90 p-1"
    >
      <span
        aria-hidden
        className={cn(
          "lab-breaker__knob absolute inset-y-1 left-1 w-[calc(50%-0.25rem)] rounded-lg shadow-lg",
          live
            ? "lab-breaker__knob--live bg-emerald-500/90 shadow-emerald-500/30"
            : "lab-breaker__knob--dummy bg-amber-500/90 shadow-amber-500/30",
        )}
      />
      <button
        type="button"
        role="radio"
        aria-checked={!live}
        onClick={() => onSelect(true)}
        className={cn(
          "lab-breaker__option lab-breaker__option--dummy relative z-10 flex flex-col items-center rounded-lg px-3 py-2 text-xs font-semibold transition-colors",
          live ? "text-zinc-400 hover:text-zinc-200" : "lab-breaker__option--active text-zinc-950",
        )}
      >
        <span className="lab-breaker__option-label">Dummy data</span>
        <span className="lab-breaker__option-hint font-mono text-[9px] uppercase tracking-widest opacity-70">
          Simulation
        </span>
      </button>
      <button
        type="button"
        role="radio"
        aria-checked={live}
        disabled={!canGoLive}
        onClick={() => onSelect(false)}
        className={cn(
          "lab-breaker__option lab-breaker__option--live relative z-10 flex flex-col items-center rounded-lg px-3 py-2 text-xs font-semibold transition-colors disabled:cursor-not-allowed disabled:opacity-40",
          live ? "lab-breaker__option--active text-zinc-950" : "text-zinc-400 hover:text-zinc-200",
        )}
      >
        <span className="lab-breaker__option-label">Live OpenProject</span>
        <span className="lab-breaker__option-hint font-mono text-[9px] uppercase tracking-widest opacity-70">
          Mains
        </span>
      </button>
    </div>
  );
}

export default function SettingsPage() {
  const router = useRouter();
  const { projects, refresh } = useFilters();
  const dispatch = useAppDispatch();
  const {
    info: currentUser,
    infoStatus,
    projects: userProjects,
    projectsStatus,
    projectsError,
  } = useAppSelector((state) => state.user);
  const { settings, refresh: refreshSettings } = useOpSettings();
  const wallpaper = useWallpaper();
  const [updateSettings] = useUpdateSettingsMutation();
  const make = useMakeSettings();
  const [instanceUrl, setInstanceUrl] = useState("");
  const [apiToken, setApiToken] = useState("");
  const [defaultProject, setDefaultProject] = useState("all");
  const [saving, setSaving] = useState(false);
  const [webhookUrlInput, setWebhookUrlInput] = useState("");
  const [apiKeyInput, setApiKeyInput] = useState("");
  const [savingMakeSettings, setSavingMakeSettings] = useState(false);
  const [webhookCheck, setWebhookCheck] = useState<
    "idle" | "checking" | "valid" | "invalid"
  >("idle");

  useEffect(() => {
    const stored = window.localStorage.getItem(DEFAULT_PROJECT_KEY);
    // eslint-disable-next-line react-hooks/set-state-in-effect -- reads browser-only storage post-mount
    if (stored) setDefaultProject(stored);
    // Current user + their projects are already loaded app-wide by <UserBootstrap />
    // in the (app) layout.
  }, []);

  useEffect(() => {
    if (defaultProject === "all" || projects.length === 0) return;
    if (
      projects.some(
        (projectOption) => String(projectOption.id) === defaultProject,
      )
    )
      return;

    const legacyProject = projects.find(
      (projectOption) => projectOption.name === defaultProject,
    );
    const migratedProject = legacyProject ? String(legacyProject.id) : "all";
    window.localStorage.setItem(DEFAULT_PROJECT_KEY, migratedProject);
    // eslint-disable-next-line react-hooks/set-state-in-effect -- migrates legacy name-based project values to IDs
    setDefaultProject(migratedProject);
  }, [defaultProject, projects]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- syncs the controlled input once settings arrive
    if (settings) setInstanceUrl(settings.instanceUrl ?? "");
  }, [settings]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- syncs the controlled input once the saved webhook URL loads
    setWebhookUrlInput(make.webhookUrl);
  }, [make.webhookUrl]);

  async function handleSaveToken(e: React.SyntheticEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!instanceUrl || !apiToken) {
      toast.error("Instance URL and API token are required");
      return;
    }
    setSaving(true);
    try {
      const res = await fetch("/api/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ instanceUrl, apiToken }),
      });
      const data = await res.json();
      if (!res.ok) {
        toast.error(data.error ?? "Failed to save token");
        return;
      }
      toast.success("Token saved. Live OpenProject data is now active.");
      setApiToken("");
      await refreshSettings();
      refresh();
      // Reset first so <UserBootstrap /> (mounted app-wide) sees "idle" and refetches
      // both the user and their project memberships for the newly connected account.
      dispatch(clearUser());
      dispatch(fetchCurrentUser());
    } finally {
      setSaving(false);
    }
  }

  async function handleClearToken() {
    await fetch("/api/login", { method: "DELETE" });
    toast.success("Token cleared. Falling back to dummy data.");
    await refreshSettings();
    refresh();
    dispatch(clearUser());
    dispatch(fetchCurrentUser());
  }

  async function handleSaveMakeSettings(
    e: React.SyntheticEvent<HTMLFormElement>,
  ) {
    e.preventDefault();
    if (!webhookUrlInput || !apiKeyInput) {
      toast.error("Webhook URL and API key are required");
      return;
    }
    setSavingMakeSettings(true);
    setWebhookCheck("checking");
    try {
      const res = await fetch("/api/workflow-instructions/verify", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          webhookUrl: webhookUrlInput,
          apiKey: apiKeyInput,
        }),
      });
      const data = await res.json();
      if (res.ok && data.valid) {
        setWebhookCheck("valid");
        make.save(webhookUrlInput, apiKeyInput);
        setApiKeyInput("");
        toast.success("Webhook URL verified. credentials saved");
      } else {
        setWebhookCheck("invalid");
        toast.error(
          "Webhook URL could not be verified — double-check it before generating tasks",
        );
      }
    } finally {
      setSavingMakeSettings(false);
    }
  }

  function handleClearMakeSettings() {
    make.clear();
    setWebhookUrlInput("");
    setApiKeyInput("");
    setWebhookCheck("idle");
    toast.success("Make.com credentials cleared");
  }

  async function handleToggleDummy(useDummyData: boolean) {
    await updateSettings({ useDummyData }).unwrap();
    refresh();
    toast.success(
      useDummyData ? "Using dummy data" : "Using live OpenProject data",
    );
  }

  const MAX_WALLPAPER_BYTES = 3 * 1024 * 1024;

  function handleWallpaperChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    if (!file.type.startsWith("image/")) {
      toast.error("Please choose an image file");
      return;
    }
    if (file.size > MAX_WALLPAPER_BYTES) {
      toast.error("Image is too large — please choose one under 3MB");
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      wallpaper.save(reader.result as string);
      toast.success("Background updated");
    };
    reader.onerror = () => toast.error("Could not read that image");
    reader.readAsDataURL(file);
  }

  function handleClearWallpaper() {
    wallpaper.clear();
    toast.success("Background reset to default");
  }

  function handleDefaultProjectChange(value: string) {
    setDefaultProject(value);
    window.localStorage.setItem(DEFAULT_PROJECT_KEY, value);
    toast.success("Default project saved");
  }

  const openProjectSignal: LabSignal = saving
    ? "busy"
    : settings?.hasCredentials
      ? "ok"
      : "off";
  const dataSignal: LabSignal =
    settings?.useDummyData || !settings?.hasCredentials ? "warn" : "ok";
  const makeSignal: LabSignal =
    webhookCheck === "checking" || savingMakeSettings
      ? "busy"
      : webhookCheck === "invalid"
        ? "error"
        : make.hasCredentials
          ? "ok"
          : "off";
  const usingLive = Boolean(
    settings?.hasCredentials && !settings?.useDummyData,
  );

  return (
    <LabRoom>
      <header className="settings-page__header flex flex-wrap items-end justify-between gap-3">
        <div className="settings-page__heading flex items-center gap-3">
          <span className="settings-page__heading-icon grid size-10 place-items-center rounded-xl border bg-card/80 text-primary">
            <FlaskConicalIcon className="settings-page__heading-glyph size-5" aria-hidden />
          </span>
          <div className="settings-page__heading-text flex flex-col">
            <h1 className="settings-page__title text-lg font-semibold">
              OpenLens Lab
            </h1>
            <p className="settings-page__subtitle text-xs text-muted-foreground">
              Instruments, uplinks and calibration for this workspace.
            </p>
          </div>
        </div>
        <Button
          variant="ghost"
          size="sm"
          className="settings-page__exit"
          onClick={() => router.push("/login")}
        >
          <LogOutIcon aria-hidden />
          Exit to login screen
        </Button>
      </header>

      {/* Instrument rack: the health of every connection at a glance. */}
      <div className="settings-page__rack grid grid-cols-1 gap-3 md:grid-cols-3">
        <LabInstrument
          code="INS-01"
          label="OpenProject uplink"
          icon={<PlugZapIcon className="settings-page__icon size-4" aria-hidden />}
          signal={openProjectSignal}
          reading={settings?.hasCredentials ? "Token saved" : "No token"}
          detail={settings?.instanceUrl || "Connect an instance at STN-05"}
        />
        <LabInstrument
          code="INS-02"
          label="Power source"
          icon={<DatabaseIcon className="settings-page__icon size-4" aria-hidden />}
          signal={dataSignal}
          reading={usingLive ? "Live data" : "Dummy data"}
          detail={
            usingLive
              ? "Reading your OpenProject instance"
              : "Simulated tickets, nothing leaves the lab"
          }
        />
        <LabInstrument
          code="INS-03"
          label="Make.com webhook"
          icon={<WebhookIcon className="settings-page__icon size-4" aria-hidden />}
          signal={makeSignal}
          reading={
            webhookCheck === "checking"
              ? "Verifying…"
              : webhookCheck === "valid"
                ? "Verified"
                : webhookCheck === "invalid"
                  ? "Unreachable"
                  : make.hasCredentials
                    ? "Credentials saved"
                    : "Not configured"
          }
          detail={
            make.hasCredentials
              ? "Ready for meeting task generation"
              : "Needed by Generate tasks from a meeting"
          }
        />
      </div>

      <div className="settings-page__benches grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)] lg:items-start">
        <div className="settings-page__bench flex flex-col gap-4">
          <LabStation
            code="STN-01"
            title="Operator"
            description="Your OpenProject identity and the projects you hold samples in."
            icon={<IdCardIcon className="settings-page__icon size-4" aria-hidden />}
            className="settings-page__account-card"
          >
            {infoStatus === "loading" && (
              <div className="settings-page__loading flex flex-col gap-2">
                <Skeleton className="settings-page__skeleton h-4 w-40" />
                <Skeleton className="settings-page__skeleton h-4 w-56" />
              </div>
            )}
            {infoStatus === "failed" && (
              <p className="settings-page__account-error text-sm text-destructive">
                Could not load account information.
              </p>
            )}
            {currentUser && (
              <div className="settings-page__id-card flex items-center gap-3 rounded-lg border bg-background/60 p-3">
                <span className="settings-page__id-photo grid size-12 shrink-0 place-items-center rounded-lg bg-gradient-to-br from-primary/80 to-primary/40 text-sm font-bold text-primary-foreground">
                  {toInitials(currentUser.name)}
                </span>
                <div className="settings-page__id-text flex min-w-0 flex-1 flex-col">
                  <span className="settings-page__id-name truncate text-sm font-semibold">
                    {currentUser.name}
                  </span>
                  <span className="settings-page__id-email truncate text-xs text-muted-foreground">
                    {currentUser.email ?? currentUser.login}
                  </span>
                </div>
                <span className="settings-page__id-clearance flex flex-col items-end">
                  <span className="settings-page__id-clearance-label font-mono text-[9px] uppercase tracking-widest text-muted-foreground">
                    Clearance
                  </span>
                  <Badge
                    variant={currentUser.admin ? "default" : "secondary"}
                    className="settings-page__id-clearance-badge"
                  >
                    {currentUser.admin ? "Admin" : "Member"}
                  </Badge>
                </span>
              </div>
            )}

            <div className="settings-page__members flex flex-col gap-2">
              <div className="settings-page__members-head flex items-baseline justify-between">
                <span className="settings-page__members-title text-xs font-semibold">
                  Sample rack: projects you belong to
                </span>
                {projectsStatus === "succeeded" && userProjects && (
                  <span className="settings-page__members-count font-mono text-lg font-bold">
                    {userProjects.length}
                  </span>
                )}
              </div>
              {projectsStatus === "loading" && (
                <Skeleton className="settings-page__skeleton h-8 w-full" />
              )}
              {projectsStatus === "failed" && (
                <p className="settings-page__members-error text-sm text-destructive">
                  {projectsError ?? "Could not load projects."}
                </p>
              )}
              {projectsStatus === "succeeded" &&
                userProjects &&
                userProjects.length > 0 && (
                  <ul className="settings-page__member-list grid grid-cols-[repeat(auto-fill,minmax(11rem,1fr))] gap-2">
                    {userProjects.map((p, index) => {
                      const color = SAMPLE_COLORS[index % SAMPLE_COLORS.length];
                      return (
                        <li
                          key={p.id}
                          className="settings-page__sample relative flex items-center gap-2 overflow-hidden rounded-full border bg-background/60 py-1 pl-1 pr-3"
                        >
                          <span
                            aria-hidden
                            className="settings-page__sample-fill absolute inset-0 origin-left"
                            style={{ backgroundColor: `${color}22` }}
                          />
                          <span
                            aria-hidden
                            className="settings-page__sample-cap relative size-4 shrink-0 rounded-full border-2"
                            style={{
                              borderColor: color,
                              backgroundColor: `${color}55`,
                            }}
                          />
                          <span
                            className="settings-page__sample-name relative truncate text-xs font-medium"
                            title={p.name}
                          >
                            {p.name}
                          </span>
                        </li>
                      );
                    })}
                  </ul>
                )}
            </div>
          </LabStation>

          <LabStation
            code="STN-02"
            title="Power source"
            description="Run the lab on simulated tickets, or on live data from your OpenProject instance."
            icon={<DatabaseIcon className="settings-page__icon size-4" aria-hidden />}
            signal={dataSignal}
            className="settings-page__data-source-card"
          >
            <PowerBreaker
              live={usingLive}
              canGoLive={Boolean(settings?.hasCredentials)}
              onSelect={handleToggleDummy}
            />
            {!settings?.hasCredentials && (
              <p className="settings-page__data-source-hint text-xs text-muted-foreground">
                Save an API token at STN-05 to switch to live data.
              </p>
            )}
          </LabStation>

          <div className="settings-page__bench-pair grid grid-cols-1 gap-4 md:grid-cols-2">
            <LabStation
              code="STN-03"
              title="Calibration"
              description="The project pre-selected when the app loads."
              icon={<SlidersHorizontalIcon className="settings-page__icon size-4" aria-hidden />}
              className="settings-page__default-project-card"
            >
              <Select
                value={defaultProject}
                onValueChange={handleDefaultProjectChange}
              >
                <SelectTrigger
                  className="settings-page__default-project-trigger w-full"
                  aria-label="Default project"
                >
                  <SelectValue placeholder="All projects" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All projects</SelectItem>
                  {projects.map((projectOption) => (
                    <SelectItem
                      key={projectOption.id}
                      value={String(projectOption.id)}
                    >
                      {projectOption.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </LabStation>

            <LabStation
              code="STN-04"
              title="Environment"
              description="Wallpaper for the glass theme, kept in this browser only. Under 3MB."
              icon={<ImageIcon className="settings-page__icon size-4" aria-hidden />}
              className="settings-page__background-card"
            >
              <div className="settings-page__viewport relative h-24 overflow-hidden rounded-lg border bg-zinc-950">
                {wallpaper.dataUrl ? (
                  // eslint-disable-next-line @next/next/no-img-element -- user-uploaded data URL, not a static asset
                  <img
                    src={wallpaper.dataUrl}
                    alt="Current background"
                    className="settings-page__viewport-image size-full object-cover"
                  />
                ) : (
                  <span className="settings-page__viewport-empty grid size-full place-items-center font-mono text-[10px] uppercase tracking-widest text-zinc-500">
                    Default environment
                  </span>
                )}
                <span
                  aria-hidden
                  className="settings-page__viewport-scanlines pointer-events-none absolute inset-0"
                />
              </div>
              <div className="settings-page__background-actions flex flex-wrap gap-2">
                <Input
                  type="file"
                  accept="image/*"
                  onChange={handleWallpaperChange}
                  className="settings-page__background-input min-w-0 flex-1"
                />
                {wallpaper.hasCustom && (
                  <Button
                    type="button"
                    variant="outline"
                    className="settings-page__background-reset"
                    onClick={handleClearWallpaper}
                  >
                    Reset
                  </Button>
                )}
              </div>
            </LabStation>
          </div>
        </div>

        <div className="settings-page__uplinks flex flex-col gap-4">
          <LabStation
            code="STN-05"
            title="OpenProject uplink"
            description={
              settings?.hasCredentials ? (
                <span className="settings-page__uplink-target">
                  Connected to {settings.instanceUrl}
                </span>
              ) : (
                "No credentials saved: the lab runs on dummy data."
              )
            }
            icon={<PlugZapIcon className="settings-page__icon size-4" aria-hidden />}
            signal={openProjectSignal}
            className="settings-page__openproject-card"
          >
            <LabUplink service="OpenProject" signal={openProjectSignal} />
            <form
              className="settings-page__connection-form flex flex-col gap-3"
              onSubmit={handleSaveToken}
            >
              <div className="settings-page__field flex flex-col gap-1.5">
                <Label className="settings-page__label" htmlFor="instanceUrl">Instance URL</Label>
                <Input
                  className="settings-page__input"
                  id="instanceUrl"
                  placeholder="https://your-domain.openproject.com"
                  value={instanceUrl}
                  onChange={(e) => setInstanceUrl(e.target.value)}
                />
              </div>
              <div className="settings-page__field flex flex-col gap-1.5">
                <Label className="settings-page__label" htmlFor="apiToken">API token</Label>
                <Input
                  className="settings-page__input"
                  id="apiToken"
                  type="password"
                  placeholder="Enter a new token to replace the saved one"
                  value={apiToken}
                  onChange={(e) => setApiToken(e.target.value)}
                />
              </div>
              <div className="settings-page__form-actions flex gap-2">
                <Button
                  type="submit"
                  disabled={saving}
                  className="settings-page__save-token"
                >
                  {saving ? "Establishing link…" : "Save token"}
                </Button>
                {settings?.hasCredentials && (
                  <Button
                    type="button"
                    variant="outline"
                    className="settings-page__clear-token"
                    onClick={handleClearToken}
                  >
                    Clear token
                  </Button>
                )}
              </div>
            </form>
          </LabStation>

          <LabStation
            code="STN-06"
            title="Make.com uplink"
            description={
              make.hasCredentials
                ? "Webhook configured for generating tasks from meetings."
                : "No credentials saved: needed by Generate tasks from a meeting."
            }
            icon={<WebhookIcon className="settings-page__icon size-4" aria-hidden />}
            signal={makeSignal}
            className="settings-page__make-card"
          >
            <LabUplink service="Make.com" signal={makeSignal} />
            <form
              className="settings-page__connection-form flex flex-col gap-3"
              onSubmit={handleSaveMakeSettings}
            >
              <div className="settings-page__field flex flex-col gap-1.5">
                <Label className="settings-page__label" htmlFor="makeWebhookUrl">Webhook URL</Label>
                <Input
                  className="settings-page__input"
                  id="makeWebhookUrl"
                  placeholder="https://hook.make.com/..."
                  value={webhookUrlInput}
                  onChange={(e) => setWebhookUrlInput(e.target.value)}
                />
              </div>
              <div className="settings-page__field flex flex-col gap-1.5">
                <Label className="settings-page__label" htmlFor="makeApiKey">Make Webhook API key</Label>
                <Input
                  className="settings-page__input"
                  id="makeApiKey"
                  type="password"
                  placeholder="Enter a new key to replace the saved one"
                  value={apiKeyInput}
                  onChange={(e) => setApiKeyInput(e.target.value)}
                />
              </div>
              <div className="settings-page__form-actions flex gap-2">
                <Button
                  type="submit"
                  disabled={savingMakeSettings}
                  className="settings-page__save-make"
                >
                  {savingMakeSettings
                    ? "Saving & verifying…"
                    : "Save credentials"}
                </Button>
                {make.hasCredentials && (
                  <Button
                    type="button"
                    variant="outline"
                    className="settings-page__clear-make"
                    onClick={handleClearMakeSettings}
                  >
                    Clear credentials
                  </Button>
                )}
              </div>
            </form>
          </LabStation>
        </div>
      </div>
    </LabRoom>
  );
}

/** The lab floor: grid-paper backdrop, and the power-on sequence for instruments and stations. */
function LabRoom({ children }: Readonly<{ children: React.ReactNode }>) {
  const scope = useRef<HTMLDivElement>(null);

  useGSAP(
    () => {
      const media = gsap.matchMedia();
      media.add(MOTION_OK, () => {
        const boot = gsap.timeline({ defaults: { ease: "power2.out" } });
        boot
          .from(".settings-page__header", {
            y: -12,
            opacity: 0,
            duration: 0.4,
            clearProps: "transform,opacity",
          })
          .from(
            ".lab-instrument",
            {
              y: 18,
              opacity: 0,
              duration: 0.45,
              stagger: 0.08,
              clearProps: "transform,opacity",
            },
            "-=0.15",
          )
          .from(
            ".lab-station",
            {
              y: 24,
              opacity: 0,
              duration: 0.5,
              stagger: 0.07,
              clearProps: "transform,opacity",
            },
            "-=0.2",
          )
          .from(
            ".lab-station__bracket",
            {
              scale: 0,
              duration: 0.3,
              stagger: 0.01,
              ease: "back.out(3)",
              clearProps: "transform",
            },
            "-=0.4",
          )
          // Sample tubes fill with their colour, one after another.
          .from(
            ".settings-page__sample-fill",
            {
              scaleX: 0,
              duration: 0.6,
              stagger: 0.05,
              ease: "power1.inOut",
              clearProps: "transform",
            },
            "-=0.3",
          );
      });
      return () => media.revert();
    },
    { scope },
  );

  return (
    <div
      ref={scope}
      className="settings-page lab-room relative flex flex-col gap-4"
    >
      <span
        aria-hidden
        className="lab-room__grid pointer-events-none absolute -inset-4 -z-10 rounded-2xl"
      />
      {children}
    </div>
  );
}
