import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  Directive,
  ElementRef,
  Injectable,
  afterNextRender,
  computed,
  effect,
  inject,
  input,
  signal,
  viewChild,
} from '@angular/core';
import type { Step } from '../../leanscope/agent-server.types';
import { DsButton } from '../../design-system';
import { ChoreoLinksService } from '../choreo-links/choreo-links.service';
import { DEFAULT_SLOT_KEYS, slotKeyOf, type PlaceId } from '../discussion/model/slots';
import { GuideService } from '../guide/guide.service';
import { BINDABLE_ELEMENTS, UiBindingsService, type BindableId } from './ui-bindings.service';

/** The slots an author can bind to a facet key, with a label. */
export const SLOT_LABELS: Partial<Record<PlaceId, string>> = {
  'study-brief': 'Angebot',
  'interview-guide': 'Leitfaden',
  screener: 'Screener',
  stimulus: 'Stimuli',
};

/** What is being bound: an area of the app to a choreo, or a slot to a facet key. */
export type BindingTarget = { kind: 'choreo'; id: BindableId } | { kind: 'slot'; place: PlaceId };

/**
 * Author mode: the UI shows what it is bound to, and a click on a bound element binds it anew
 * instead of doing what it normally does. An area of the app (a tab, the player) opens a choreo;
 * a slot (a drop zone) answers the question for a facet key. Toggled in the account menu.
 */
@Injectable({ providedIn: 'root' })
export class AuthorModeService {
  private readonly _active = signal(false);
  private readonly _picking = signal<BindingTarget | null>(null);

  readonly active = this._active.asReadonly();
  /** What is being bound, or null. */
  readonly picking = this._picking.asReadonly();

  toggle(): void {
    this._active.update((active) => !active);
    if (!this._active()) this._picking.set(null);
  }

  pick(target: BindingTarget | null): void {
    this._picking.set(target);
  }
}

/** In Author mode, the element's own handlers never see a click, drop or drag: it opens the binding. */
function interceptInAuthorMode(open: () => void): void {
  const author = inject(AuthorModeService);
  const element = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  const intercept = (event: Event) => {
    if (!author.active()) return;
    event.preventDefault();
    event.stopImmediatePropagation();
    if (event.type === 'click') open();
  };
  const events = ['click', 'drop', 'dragover'];
  // Capture phase: before any handler of the element or its children.
  for (const type of events) element.addEventListener(type, intercept, true);
  inject(DestroyRef).onDestroy(() => {
    for (const type of events) element.removeEventListener(type, intercept, true);
  });
}

/**
 * An area of the app that opens a choreo (`appBindable="study.tab"`). In Author mode it is
 * outlined with the bound choreo's title, and a click chooses the choreo.
 */
@Directive({
  selector: '[appBindable]',
  host: {
    '[class.author-bindable]': 'author.active()',
    '[class.author-unbound]': 'author.active() && !bound()',
    '[attr.data-author-binding]': 'author.active() ? badge() : null',
  },
})
export class Bindable {
  readonly appBindable = input.required<BindableId>();
  protected readonly author = inject(AuthorModeService);
  private readonly bindings = inject(UiBindingsService);
  private readonly links = inject(ChoreoLinksService);

  protected readonly bound = computed(() => this.bindings.choreo(this.appBindable()));
  protected readonly badge = computed(() => {
    const guid = this.bound();
    return `🎬 ${guid ? this.links.title(guid) : 'Choreo verknüpfen'}`;
  });

  constructor() {
    interceptInAuthorMode(() => this.author.pick({ kind: 'choreo', id: this.appBindable() }));
  }
}

/**
 * A slot (`appSlotKey="interview-guide"`): it answers the question for one facet key. In Author
 * mode it is outlined with that key, and a click chooses another.
 */
@Directive({
  selector: '[appSlotKey]',
  host: {
    '[class.author-bindable]': 'author.active()',
    '[class.author-slot]': 'author.active()',
    '[attr.data-author-binding]': 'author.active() ? badge() : null',
  },
})
export class SlotKeyBindable {
  readonly appSlotKey = input.required<PlaceId>();
  protected readonly author = inject(AuthorModeService);
  protected readonly badge = computed(() => `🔑 ${slotKeyOf(this.appSlotKey()) || 'Facet-Key verknüpfen'}`);

  constructor() {
    interceptInAuthorMode(() => this.author.pick({ kind: 'slot', place: this.appSlotKey() }));
  }
}

/** Every field key the steps asked for (their form schema), in order of first appearance. */
export function askedKeys(steps: readonly Step[]): string[] {
  const keys: string[] = [];
  for (const step of steps) {
    if (!step.questions?.includes('tool_input_schema')) continue;
    try {
      const envelope = JSON.parse(step.questions) as { schema?: { properties?: Record<string, unknown> } };
      for (const key of Object.keys(envelope.schema?.properties ?? {})) if (!keys.includes(key)) keys.push(key);
    } catch {
      // Not a form envelope.
    }
  }
  return keys;
}

/**
 * The choice for what is being bound: a choreo (those linked to the entry through needs first,
 * then every other choreo of the repository) or a facet key (those the app knows, those the
 * running choreos asked for, or one typed in).
 */
@Component({
  selector: 'app-binding-picker',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [DsButton],
  template: `
    <dialog #dialog aria-labelledby="binding-title" (close)="author.pick(null)" (cancel)="author.pick(null)">
      @if (author.picking(); as target) {
        <form method="dialog" class="body">
          <h2 id="binding-title">{{ title(target) }}</h2>
          @if (target.kind === 'choreo') {
            <p class="hint">Welche Choreo öffnet dieser Bereich? Gilt für dieses Repository, in diesem Browser.</p>
            <div class="list" role="radiogroup" aria-labelledby="binding-title">
              @for (group of choreoGroups(); track group.title) {
                @if (group.choreos.length) {
                  <span class="group">{{ group.title }}</span>
                  @for (choreo of group.choreos; track choreo.guid) {
                    <button
                      type="button"
                      role="radio"
                      class="option"
                      [attr.aria-checked]="choreo.guid === currentChoreo()"
                      [class.chosen]="choreo.guid === currentChoreo()"
                      (click)="chooseChoreo(target.id, choreo.guid)"
                    >
                      {{ choreo.title }}
                    </button>
                  }
                }
              } @empty {
                <p class="hint">Keine Choreos gefunden.</p>
              }
            </div>
            <div class="actions">
              @if (currentChoreo()) {
                <button type="button" class="unbind" (click)="chooseChoreo(target.id, '')">Verknüpfung lösen</button>
              }
              <button ds-button type="submit">Schließen</button>
            </div>
          } @else {
            <p class="hint">
              Auf welchen Facet-Key antwortet dieser Slot? Stellt eine Choreo eine Frage mit genau diesem Key, wird
              sie hier beantwortet. Gilt für dieses Repository, in diesem Browser.
            </p>
            <div class="list" role="radiogroup" aria-labelledby="binding-title">
              @for (key of keyChoices(); track key.key) {
                <button
                  type="button"
                  role="radio"
                  class="option key"
                  [attr.aria-checked]="key.key === currentKey()"
                  [class.chosen]="key.key === currentKey()"
                  (click)="chooseKey(target.place, key.key)"
                >
                  <code>{{ key.key }}</code>
                  <span class="note">{{ key.note }}</span>
                </button>
              }
            </div>
            <label class="custom">
              <span>Anderer Key</span>
              <input
                #custom
                type="text"
                spellcheck="false"
                autocomplete="off"
                (keydown.enter)="$event.preventDefault(); chooseKey(target.place, custom.value)"
              />
            </label>
            <div class="actions">
              <button type="button" class="unbind" (click)="chooseKey(target.place, '')">Standard</button>
              <button type="button" class="secondary" (click)="chooseKey(target.place, custom.value)">Übernehmen</button>
              <button ds-button type="submit">Schließen</button>
            </div>
          }
        </form>
      }
    </dialog>
  `,
  styles: `
    dialog {
      width: min(32rem, calc(100vw - 2rem));
      padding: 0;
      border: 0;
      border-radius: var(--radius-md);
      background: var(--color-surface);
      color: var(--color-text);
      box-shadow: var(--elevation-2);
    }
    dialog::backdrop {
      background: color-mix(in srgb, var(--color-text) 35%, transparent);
    }
    .body {
      display: grid;
      gap: var(--space-2);
      padding: var(--space-5);
    }
    h2 {
      margin: 0;
      font-size: var(--text-lg);
    }
    .hint {
      margin: 0;
      color: var(--color-muted);
      font-size: var(--text-sm);
    }
    .list {
      display: grid;
      gap: var(--space-1);
      max-height: 50vh;
      overflow: auto;
    }
    .group {
      margin-top: var(--space-2);
      color: var(--color-muted);
      font-size: var(--text-sm);
      font-weight: 600;
    }
    .option {
      display: flex;
      gap: var(--space-2);
      justify-content: space-between;
      padding: var(--space-2) var(--space-3);
      border: 1px solid var(--color-border);
      border-radius: var(--radius-sm);
      background: none;
      color: inherit;
      font: inherit;
      text-align: left;
      cursor: pointer;
    }
    .option:hover,
    .option.chosen {
      border-color: var(--color-text);
    }
    .note {
      color: var(--color-muted);
      font-size: var(--text-sm);
    }
    .custom {
      display: grid;
      gap: var(--space-1);
      font-size: var(--text-sm);
      font-weight: 600;
    }
    .custom input {
      box-sizing: border-box;
      width: 100%;
      min-height: 2.25rem;
      padding: 0 var(--space-3);
      border: 1px solid var(--color-border);
      border-radius: var(--radius-sm);
      background: var(--color-surface);
      color: var(--color-text);
      font: inherit;
      font-weight: 400;
    }
    .actions {
      display: flex;
      justify-content: flex-end;
      gap: var(--space-2);
      margin-top: var(--space-2);
    }
    .unbind {
      margin-right: auto;
      border: 0;
      background: none;
      color: var(--color-danger);
      font: inherit;
      cursor: pointer;
    }
    .secondary {
      padding: 0 var(--space-3);
      border: 1px solid var(--color-border);
      border-radius: var(--radius-sm);
      background: none;
      color: var(--color-text);
      font: inherit;
      cursor: pointer;
    }
  `,
})
export class BindingPicker {
  protected readonly author = inject(AuthorModeService);
  private readonly bindings = inject(UiBindingsService);
  private readonly links = inject(ChoreoLinksService);
  private readonly guide = inject(GuideService);
  private readonly dialog = viewChild.required<ElementRef<HTMLDialogElement>>('dialog');

  protected readonly currentChoreo = computed(() => {
    const target = this.author.picking();
    return target?.kind === 'choreo' ? this.bindings.choreo(target.id) : '';
  });
  protected readonly currentKey = computed(() => {
    const target = this.author.picking();
    return target?.kind === 'slot' ? slotKeyOf(target.place) : '';
  });
  protected readonly choreoGroups = computed(() => {
    const all = this.links.choreos();
    const reachable = this.links.reachable();
    const byGuid = new Map(all.map((c) => [c.guid, c]));
    return [
      {
        title: 'Über Bedürfnisse mit der Einstiegs-Choreo verbunden',
        choreos: reachable.map((guid) => byGuid.get(guid)).filter((c) => !!c),
      },
      { title: 'Weitere Choreos', choreos: all.filter((c) => !reachable.includes(c.guid)) },
    ];
  });
  /** The keys to offer: what the running choreos asked for, then the app's defaults. */
  protected readonly keyChoices = computed(() => {
    const asked = new Set([
      ...askedKeys(this.guide.session.steps()),
      ...(this.guide.session.pendingQuestion()?.fieldKeys ?? []),
      ...Object.keys(this.guide.answers()),
    ]);
    const defaults = new Map(Object.entries(DEFAULT_SLOT_KEYS).map(([place, key]) => [key, place]));
    const keys = [...new Set([...asked, ...defaults.keys(), this.currentKey()].filter(Boolean))];
    return keys.map((key) => {
      const place = defaults.get(key) as PlaceId | undefined;
      const notes = [
        asked.has(key) ? 'von der Choreo gefragt' : '',
        place ? `Standard für ${SLOT_LABELS[place] ?? place}` : '',
      ].filter(Boolean);
      return { key, note: notes.join(' · ') };
    });
  });

  constructor() {
    afterNextRender(() => void this.links.load());
    effect(() => {
      const dialog = this.dialog().nativeElement;
      if (this.author.picking()) {
        void this.links.load();
        if (!dialog.open) dialog.showModal();
      } else if (dialog.open) {
        dialog.close();
      }
    });
  }

  protected title(target: BindingTarget): string {
    return target.kind === 'choreo'
      ? BINDABLE_ELEMENTS[target.id]
      : `Slot „${SLOT_LABELS[target.place] ?? target.place}“`;
  }

  protected chooseChoreo(id: BindableId, guid: string): void {
    this.bindings.bind(id, guid);
    this.author.pick(null);
  }

  protected chooseKey(place: PlaceId, key: string): void {
    // The app's default is no binding at all: a later change of the default then applies.
    const trimmed = key.trim();
    this.bindings.bindSlot(place, trimmed === DEFAULT_SLOT_KEYS[place] ? '' : trimmed);
    this.author.pick(null);
  }
}
