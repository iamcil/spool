import type { UserRole } from "../lib/auth";
import type {
  BrowseCategory,
  DropdownOption,
  EntryStatus,
  KeybindGroup,
  MediaType,
  SortOrder,
  TypeFilter,
} from "../types/media";

export const BROWSE_CATEGORY_OPTIONS: ReadonlyArray<
  DropdownOption<BrowseCategory>
> = [
  { value: "trending", label: "Trending" },
  { value: "popular", label: "Popular" },
];

export const BROWSE_SORT_OPTIONS: ReadonlyArray<DropdownOption<SortOrder>> = [
  { value: "default", label: "Featured" },
  { value: "newest", label: "Newest First" },
  { value: "oldest", label: "Oldest First" },
  { value: "title", label: "Title (A–Z)" },
];

export const APP_VERSION = "v0.1.0";

export const THEME_STORAGE_KEY = "spool_theme";
export const ZOOM_STORAGE_KEY = "spool_app_zoom";
export const SESSION_TOKEN_STORAGE_KEY = "spool_session_token";
export const LEGACY_AUTH_STORAGE_KEYS = [
  "spool_auth_users",
  "spool_auth_session",
] as const;

export const MIN_ZOOM = 0.7;
export const MAX_ZOOM = 1.8;
export const ZOOM_STEP = 0.1;

export const ENTRY_STATUS_OPTIONS: ReadonlyArray<DropdownOption<EntryStatus>> =
  [
    { value: "Watching", label: "Watching" },
    { value: "Completed", label: "Completed" },
    { value: "Paused", label: "Paused" },
    { value: "Plan to Watch", label: "Plan to Watch" },
    { value: "Dropped", label: "Dropped" },
  ];

export const ALL_GENRES: string[] = [
  "Sci-Fi",
  "Drama",
  "Thriller",
  "Mystery",
  "Comedy",
  "Animation",
  "Crime",
  "Documentary",
];

export const RATING_SCALE = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10] as const;

export const SEGMENT_WIDTH_CLASSES: readonly string[] = [
  "w-0",
  "w-[10%]",
  "w-[20%]",
  "w-[30%]",
  "w-[40%]",
  "w-[50%]",
  "w-[60%]",
  "w-[70%]",
  "w-[80%]",
  "w-[90%]",
  "w-full",
];

export const TYPE_FILTER_OPTIONS: ReadonlyArray<DropdownOption<TypeFilter>> = [
  { value: "all", label: "All Types" },
  { value: "movie", label: "Movies" },
  { value: "tv", label: "TV Shows" },
];

export const MEDIA_TYPE_OPTIONS: ReadonlyArray<DropdownOption<MediaType>> = [
  { value: "movie", label: "Movie" },
  { value: "tv", label: "TV Show" },
];

export const GENRE_FILTER_OPTIONS: ReadonlyArray<DropdownOption<string>> = [
  { value: "all", label: "All Genres" },
  ...ALL_GENRES.map((genre) => ({ value: genre, label: genre })),
];

export function getKeybindGroups(role: UserRole): KeybindGroup[] {
  const isAdmin = role === "admin";
  return [
    {
      title: "Navigation",
      items: isAdmin
        ? [
            { keys: ["1"], description: "Go to Home" },
            { keys: ["2"], description: "Go to Browse" },
            { keys: ["3"], description: "Go to User Management" },
            { keys: ["4"], description: "Go to Entry Management" },
            { keys: ["Alt", "←"], description: "Go back" },
            { keys: ["Alt", "→"], description: "Go forward" },
            { keys: ["?"], description: "Open Keybinds" },
            { keys: [","], description: "Open Settings" },
          ]
        : [
            { keys: ["1"], description: "Go to Home" },
            { keys: ["2"], description: "Go to Browse" },
            { keys: ["3"], description: "Go to Profile" },
            { keys: ["Alt", "←"], description: "Go back" },
            { keys: ["Alt", "→"], description: "Go forward" },
            { keys: ["?"], description: "Open Keybinds" },
            { keys: [","], description: "Open Settings" },
          ],
    },
    {
      title: "Display & Zoom",
      items: [
        { keys: ["Ctrl", "+"], description: "Scale UI up" },
        { keys: ["Ctrl", "="], description: "Scale UI up" },
        { keys: ["Ctrl", "-"], description: "Scale UI down" },
        { keys: ["Ctrl", "0"], description: "Reset UI scale to 100%" },
        { keys: ["D"], description: "Toggle Dark / Light mode" },
      ],
    },
    {
      title: "Search & Views",
      items: [
        { keys: ["/"], description: "Focus search bar" },
        { keys: ["Esc"], description: "Close modal or return from details" },
      ],
    },
  ];
}
