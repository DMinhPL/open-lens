/** App-mode storage shared by the server layout (reads the cookie) and `ModeProvider` (writes it). */
export type AppMode = "member" | "manager";

export const APP_MODE_COOKIE = "openlens_app_mode";
/** Legacy localStorage key, still written and read once to migrate existing users to the cookie. */
export const APP_MODE_KEY = "openlens_app_mode";

export function parseAppMode(value: string | null | undefined): AppMode | null {
  return value === "member" || value === "manager" ? value : null;
}
