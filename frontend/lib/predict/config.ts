// The predict page's fixed settings (010). One place for each value the spec says is configuration.

/** FR-008: finds under this score are "unsure", hidden until the visitor asks for them. Inclusive: 0.5 is sure. */
export const UNSURE_THRESHOLD = 0.5;

/** FR-004, C-Art. VIII.1: the upload limit, 10 MB as 10 × 1024 × 1024 bytes (the same number the API checks). */
export const MAX_UPLOAD_BYTES = 10 * 1024 * 1024;

/** FR-004: a photo must have one of these extensions and one of these types. */
export const ACCEPTED_EXTENSIONS = [".jpg", ".jpeg", ".png"] as const;
export const ACCEPTED_TYPES = ["image/jpeg", "image/png"] as const;
/** The file input's `accept` attribute. */
export const ACCEPT_ATTRIBUTE = [...ACCEPTED_EXTENSIONS, ...ACCEPTED_TYPES].join(",");

/** FR-014, DS 4: past this the run status adds the elapsed time and the API's estimate. */
export const SLOW_RUN_MS = 10_000;

/** DS 8: how many sure finds are labelled on the photo while nothing is active. Every one (Rolf, 2026-11-29). */
export const LABEL_LIMIT = Number.POSITIVE_INFINITY;

/** The model's input frame (contract v2). Every coordinate in a result is in it. */
export const FRAME = { width: 640, height: 480 } as const;
