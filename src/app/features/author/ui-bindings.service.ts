import { Injectable, computed, inject, linkedSignal } from '@angular/core';
import { LeanScopeConnectionService } from '../../leanscope/leanscope-connection.service';

/**
 * The UI elements a choreo can be bound to, with a label for the author: what opens a whole
 * area of the app (a tab, the player), not a single slot. A slot is bound to a facet key.
 */
export const BINDABLE_ELEMENTS = {
  'study.tab': 'Studie (Einlese-Choreo für die Unterlagen)',
  'discussion.tab': 'Diskussion (Choreo, die die Diskussion vorbereitet)',
  'analysis.tab': 'Analyse (Analyse-Choreo)',
  'player.play': 'Abspielen (Player-Choreo)',
} as const;

export type BindableId = keyof typeof BINDABLE_ELEMENTS;

/** Element id → choreo `_guid`. */
export type UiBindings = Partial<Record<BindableId, string>>;

/** Slot (a place in the app, e.g. a drop zone) → the facet key whose question it answers. */
export type SlotKeyBindings = Partial<Record<string, string>>;

const CHOREO_KEY = 'leanscope-ui-bindings';
const SLOT_KEY = 'leanscope-slot-keys';

/** Ids bound before the bindings moved from the slots to the tabs. */
const RENAMED: Record<string, BindableId> = { 'ingest.drop': 'study.tab', 'analysis.ask': 'analysis.tab' };

/**
 * What an author bound in Author mode, kept in this browser per repository (another repository
 * has other choreos and facets):
 *
 *   - which choreo a UI element opens (the "Studie" tab → the ingest choreo, …): `choreo(id)`
 *   - which facet key a slot answers (the drop zone "Leitfaden" → `document`, …): `slotKey(place)`
 */
@Injectable({ providedIn: 'root' })
export class UiBindingsService {
  private readonly connection = inject(LeanScopeConnectionService);
  private readonly repositoryId = computed(() => this.connection.repositoryId());
  /** Read again whenever the repository changes: another repository, its own bindings. */
  private readonly _bindings = linkedSignal<UiBindings>(() => readChoreos(this.repositoryId()));
  private readonly _slotKeys = linkedSignal<SlotKeyBindings>(() => readSlotKeys(this.repositoryId()));

  readonly bindings = this._bindings.asReadonly();
  readonly slotKeys = this._slotKeys.asReadonly();

  /** The choreo bound to `id`, or ''. */
  choreo(id: BindableId): string {
    return this._bindings()[id]?.trim() ?? '';
  }

  /** Binds `id` to a choreo; '' unbinds it. */
  bind(id: BindableId, choreoGuid: string): void {
    const { [id]: _old, ...rest } = this._bindings();
    const next: UiBindings = choreoGuid.trim() ? { ...rest, [id]: choreoGuid.trim() } : rest;
    this._bindings.set(next);
    write(CHOREO_KEY, this.repositoryId(), next);
  }

  /** The facet key an author bound to the slot `place`, or '' (the app's default applies). */
  slotKey(place: string): string {
    return this._slotKeys()[place]?.trim() ?? '';
  }

  /** Binds the slot `place` to a facet key; '' goes back to the app's default. */
  bindSlot(place: string, key: string): void {
    const { [place]: _old, ...rest } = this._slotKeys();
    const next: SlotKeyBindings = key.trim() ? { ...rest, [place]: key.trim() } : rest;
    this._slotKeys.set(next);
    write(SLOT_KEY, this.repositoryId(), next);
  }
}

function write(prefix: string, repositoryId: string, value: object): void {
  if (!repositoryId) return;
  try {
    localStorage.setItem(`${prefix}:${repositoryId}`, JSON.stringify(value));
  } catch {
    // Storage blocked: the binding lasts for this page only.
  }
}

function read(prefix: string, repositoryId: string): Record<string, unknown> {
  if (!repositoryId) return {};
  try {
    const value = JSON.parse(localStorage.getItem(`${prefix}:${repositoryId}`) ?? '{}') as unknown;
    return value && typeof value === 'object' ? (value as Record<string, unknown>) : {};
  } catch {
    return {};
  }
}

function readChoreos(repositoryId: string): UiBindings {
  const bindings: UiBindings = {};
  for (const [stored, guid] of Object.entries(read(CHOREO_KEY, repositoryId))) {
    const id = (RENAMED[stored] ?? stored) as BindableId;
    if (id in BINDABLE_ELEMENTS && typeof guid === 'string' && guid.trim()) bindings[id] ??= guid.trim();
  }
  return bindings;
}

function readSlotKeys(repositoryId: string): SlotKeyBindings {
  return Object.fromEntries(
    Object.entries(read(SLOT_KEY, repositoryId)).filter(
      ([, key]) => typeof key === 'string' && key.trim(),
    ),
  ) as SlotKeyBindings;
}
