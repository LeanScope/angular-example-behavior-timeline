// Types for the parts of the LeanScope Agent Server API this app uses.
//
// Written by hand from the server's OpenAPI spec. The full API, with every route and frame type:
//   https://dev.api.agents.leanscope.ai/api/v1/docs          (readable docs)
//   https://dev.api.agents.leanscope.ai/api/v1/openapi.json  (the spec)

/** Body of `POST /api/v1/sessions`. Only the fields this app sends; the server accepts more. */
export interface SessionRequest {
  choreoScenarioGuid: string;
  /** The choreo's repository. Needed with a login JWT as Bearer, which names no repository. */
  choreoRepositoryId?: string;
  /**
   * The session's own scenario (its recording). Naming one that exists rejoins that session: a
   * running one answers with its token, a stored one is resumed; else a new one starts under it.
   */
  sessionScenarioGuid?: string;
  /** e.g. 'en', 'de', 'de-DE'. */
  locale?: string;
  /** Values the session starts with, keyed like the choreo's inputs. */
  initialInput?: Record<string, unknown>;
  /** Default true. With false, the session waits until `POST …/start`. */
  autoStart?: boolean;
  lmProvider?: string;
  lmModel?: string;
}

/** Response of `POST /api/v1/sessions`. */
export interface SessionResponse {
  sessionId: string;
  sessionScenarioGuid: string;
  /** The only id the browser needs. Every session route is authorized by it alone. */
  sessionToken: string;
  /** `…/api/v1/sessions/<sessionToken>`: base for /events, /history, /submit, … */
  controllerUrl: string;
  /** The server's own UI for this session. Handy for debugging. */
  uiUrl: string;
  markdown: string;
}

/** One step of a running session, as `GET …/history` and the `step` frame carry it. */
export interface Step {
  action: 'CREATE' | 'UPDATE' | 'DELETE' | string;
  guid: string;
  scenarioGuid: string | null;
  listIndex: number | null;
  title: string | null;
  /** The step's content. For a human step: the submitted answer, usually as JSON. */
  line: string;
  /** `'human'` for a step the user answers; anything else is a persona/agent. */
  actorSymbolRef: string | null;
  predecessorRefs: string[] | null;
  /** Serialized form schema, when the step asks for input. Use `GET …/steps/pending` instead. */
  questions: string | null;
  actions: string | null;
  meanTime?: string | null;
  actorGuid?: string | null;
  /** Live `step` frames only: whether this is the step the session is waiting on. */
  pending?: boolean;
}

export interface HistoryResponse {
  steps: Step[];
  degraded?: boolean;
}

/** JSON Schema of an expected answer (a small subset is typed here; the rest passes through). */
export interface AnswerSchema {
  type?: string;
  title?: string;
  description?: string;
  properties?: Record<string, AnswerPropertySchema>;
  required?: string[];
  [key: string]: unknown;
}

export interface AnswerPropertySchema {
  type?: string | string[];
  title?: string;
  description?: string;
  enum?: unknown[];
  oneOf?: { const?: unknown; title?: string; [key: string]: unknown }[];
  anyOf?: { const?: unknown; title?: string; [key: string]: unknown }[];
  format?: string;
  maxLength?: number;
  default?: unknown;
  /** For a file field: the accepted MIME type or glob, e.g. `image/*`. */
  contentMediaType?: string;
  /** For an array field (e.g. several files): the schema of one item. */
  items?: AnswerPropertySchema;
  maxItems?: number;
  [key: string]: unknown;
}

export type EndReason =
  'terminal' | 'infinite-loop' | 'choreo-structure-changed' | 'composed-turn-refused' | string;

/** Response of `GET …/steps/pending`. */
export interface PendingStep {
  status: 'asking' | 'working' | 'ended';
  /** Present exactly when `status` is `asking`. */
  step?: PendingQuestion;
  /** Present exactly when `status` is `ended`. */
  endReason?: EndReason;
}

export interface PendingQuestion {
  /** The step that waits for the answer. */
  guid: string;
  /** What the session said right before asking. */
  question?: string;
  /** Guid of the persona that asked, when known. */
  askedBy?: string;
  /**
   * Guid of the facet (input slot) asked for, when the step asks for one of the choreo's inputs.
   * The server may send it; otherwise the client reads it from the step's `questions` envelope.
   */
  facetGuid?: string;
  /** JSON Schema of the answer. A plain-text prompt is a one-field form: `{ message }`. */
  schema?: AnswerSchema;
  /** The answer's keys, in schema order. */
  fieldKeys: string[];
  required: string[];
  prefill?: Record<string, unknown>;
}

/** `gate` frame: the session's start gate. */
export interface GateFrame {
  state: 'waiting' | 'open' | string;
}

/** `session_ending` frame. */
export interface SessionEndingFrame {
  reason: EndReason;
  /** Why a failed session (`reason: 'error'`) failed, safe to show. */
  error?: { code?: string; message?: string } | null;
}

/** One running choreo of a session's call stack (see `ChoreoFrame`). */
export interface ChoreoStackFrame {
  scenarioGuid: string;
  /** The choreo's entry step. */
  initialStepGuid?: string;
  /** Where the calling choreo continues once this one ends; absent for the root. */
  returnStateId?: string;
  /** The epic (a need this choreo refines) the session continued into this choreo for. */
  epicNeedGuid?: string;
  /** The calling choreo's step the epic arose at. */
  epicStepGuid?: string;
}

/**
 * `choreo` frame: which choreos the session runs, root first, the running one last. A session
 * continues into the choreo that refines a need of its step (an epic) and returns when that one
 * ends, all in the same session. A whole stack each time, also replayed on connect. Agent
 * servers before 0.180.0 do not send it.
 */
export interface ChoreoFrame {
  stack: ChoreoStackFrame[];
}

/** One persona of the repository, as the `actors` frame lists them. */
export interface ActorRef {
  guid: string;
  name: string;
  /** The persona's portrait, when it has one. */
  imageUrl?: string;
}

/** `actors` frame: the repository's persona roster, sent once and again to a late joiner. */
export interface ActorsFrame {
  actors: ActorRef[];
}

/** `tts_audio` frame: one piece of a spoken turn. A turn has several, in order. */
export interface TtsAudioFrame {
  /** The step that is spoken; the same guid as in its `step` frame. */
  stepGuid: string;
  audioBase64: string;
  /** e.g. `audio/mpeg` */
  mimeType: string;
  /** The `speak()` request this piece answers; absent on a choreo turn. */
  requestId?: string;
}

/** `tts_audio_end` frame: the turn's audio is complete. `chunks` is 0 for a turn without a voice. */
export interface TtsAudioEndFrame {
  stepGuid: string;
  chunks: number;
  /** The `speak()` request this ends; absent on a choreo turn. */
  requestId?: string;
  /** A newer `replace` or `cancelSpeech()` ended the request before it was complete. */
  cancelled?: boolean;
  /** `synthesis-failed` when no piece could be synthesized. */
  reason?: string;
}

/**
 * How `speak()` treats what was asked before: `replace` supersedes it, `queue` appends (to
 * prepare the next step while one is heard).
 */
export type SpeakMode = 'replace' | 'queue';

/**
 * The answer to `speak()`. Refused: `status` is the HTTP status, `reason` the server's code
 * (`not-found`, `not-a-recording`, `no-speaker`, `voiceless`, `empty`, `engine-unavailable`,
 * `timeout`); `status` is 0 when the server could not be reached.
 */
export type SpeakResult =
  | { ok: true; requestId: string }
  | { ok: false; status: number; reason?: string };

/** `parked` frame: the session waits for `POST …/continue` before its next automatic step. */
export interface ParkedFrame {
  parked: boolean;
}

/** One parsed frame of `GET …/events`. */
/**
 * One remembered answer of the choreo's 🍱 Inventory, as the `inventory` frame lists it. `values`
 * holds the answer by field key (a list entry as `<key>[<index>]`).
 */
export interface InventoryRow {
  facetGuid: string;
  label: string;
  values: Record<string, unknown>;
  /** The question the answer was given to, when the session saw it asked. */
  question?: string;
  schema?: Record<string, unknown>;
}

/**
 * The `inventory` frame: every remembered answer, in full, sent again on each change and when a
 * client connects. Empty for a choreo without an Inventory.
 */
export interface InventoryFrame {
  rows: InventoryRow[];
}

/** Response of `GET …/config`: which choreo the session runs, and where it records. */
export interface SessionConfig {
  choreoRepositoryId?: string;
  choreoScenarioGuid?: string;
  sessionRepositoryId?: string;
  sessionScenarioGuid?: string;
  autoStart?: boolean;
}

/** The `undo_state` frame: whether the last turn can be taken back, or a taken-back one restored. */
export interface UndoState {
  canUndo: boolean;
  canRedo: boolean;
}

/**
 * The `branch` frame: an undo detached turns from the conversation, or a redo attached them
 * again. `activeChain` is the conversation after it, as step guids in order.
 */
export interface BranchFrame extends UndoState {
  op: 'detach' | 'attach' | 'prune';
  members: string[];
  activeChain: string[];
}

/**
 * What `DELETE …/inventory` did: the keys whose kept answers were forgotten, how many uploaded
 * files went with them, and the step the session went back to (none when no reached step had
 * asked for a cleared key).
 */
export interface InventoryReset {
  cleared: string[];
  deletedFiles?: number | string[];
  rewindsTo?: string;
}

/**
 * How `resetInventory()` went. `status` is the HTTP status (0 when the server was not reached or
 * there is no session); `code` is the server's reason, e.g. `busy` (409, a turn is running) or
 * `no-inventory` (404).
 */
export type InventoryResetOutcome =
  | ({ ok: true } & InventoryReset)
  | { ok: false; status: number; code?: string; message?: string };

export interface SseFrame {
  /** The `event:` name, e.g. `step`, `gate`, `session_ending`. `message` when none was sent. */
  event: string;
  /** The `data:` payload, parsed as JSON. */
  data: unknown;
}
