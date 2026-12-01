import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  input,
  output,
  signal,
  untracked,
} from '@angular/core';
import type { RepositoryChoice } from '../../leanscope/leanscope-connection.service';

/** How a repository reads in the field and the list. */
export function repositoryLabel(repo: RepositoryChoice): string {
  return `${repo.name} · #${repo.id}`;
}

/**
 * The repositories that match what was typed: an id (with or without `#`) or part of a name.
 * An exact id comes first, then ids that start with the digits, then names that start with the
 * text, then names that contain it; ties by name.
 */
export function filterRepositories(repos: readonly RepositoryChoice[], query: string): RepositoryChoice[] {
  const q = query.trim().toLowerCase().replace(/^#/, '');
  const byName = (a: RepositoryChoice, b: RepositoryChoice) => a.name.localeCompare(b.name);
  if (!q) return [...repos].sort(byName);
  const rank = (repo: RepositoryChoice): number => {
    const name = repo.name.toLowerCase();
    if (repo.id === q) return 0;
    if (repo.id.startsWith(q)) return 1;
    if (name.startsWith(q)) return 2;
    if (name.includes(q) || repositoryLabel(repo).toLowerCase().includes(q)) return 3;
    return -1;
  };
  return repos
    .map((repo) => ({ repo, rank: rank(repo) }))
    .filter((r) => r.rank >= 0)
    .sort((a, b) => a.rank - b.rank || byName(a.repo, b.repo))
    .map((r) => r.repo);
}

let nextId = 0;

/**
 * A text field that finds a repository by name or by id, with a list of matches below it
 * (the WAI-ARIA combobox pattern: ↓/↑ move through the list, Enter takes the highlighted
 * repository, Esc closes the list and restores the chosen one). Leaving the field with text that
 * names exactly one repository (e.g. its id) takes that one.
 */
@Component({
  selector: 'app-repository-combobox',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <label [for]="inputId">Repository</label>
    <div class="field">
      <input
        [id]="inputId"
        type="text"
        role="combobox"
        autocomplete="off"
        spellcheck="false"
        aria-autocomplete="list"
        [attr.aria-expanded]="open()"
        [attr.aria-controls]="listId"
        [attr.aria-activedescendant]="open() && active() >= 0 ? optionId(active()) : null"
        [attr.aria-describedby]="hintId"
        placeholder="Name oder ID"
        [value]="text()"
        (input)="type($any($event.target).value)"
        (keydown)="key($event)"
        (focus)="$any($event.target).select()"
        (click)="open.set(true)"
        (blur)="leave()"
      />
      <span class="chevron" aria-hidden="true">▾</span>
      @if (open() && matches().length) {
        <ul class="list" role="listbox" [id]="listId" aria-label="Repositories">
          @for (repo of matches(); track repo.id; let i = $index) {
            <li
              role="option"
              [id]="optionId(i)"
              [attr.aria-selected]="repo.id === value()"
              [class.active]="i === active()"
              (mousedown)="$event.preventDefault(); choose(repo)"
              (mousemove)="active.set(i)"
            >
              <span class="name">{{ repo.name }}</span>
              <span class="id">#{{ repo.id }}</span>
            </li>
          }
        </ul>
      }
    </div>
    <span class="hint" [id]="hintId" aria-live="polite">
      @if (open()) {
        {{ matches().length === 1 ? '1 Repository passt' : matches().length + ' Repositories passen' }}
      } @else {
        {{ repositories().length }} Repositories erreichbar. Name oder ID eingeben.
      }
    </span>
  `,
  styles: `
    :host {
      display: grid;
      gap: var(--space-1);
      min-width: 0;
    }
    label {
      font-size: var(--text-sm);
      font-weight: 600;
    }
    .field {
      position: relative;
      min-width: 0;
    }
    input {
      box-sizing: border-box;
      width: 100%;
      min-height: 2.5rem;
      padding: 0 2rem 0 var(--space-3);
      border: 1px solid var(--color-border);
      border-radius: var(--radius-sm);
      background: var(--color-surface);
      color: var(--color-text);
      font: inherit;
      text-overflow: ellipsis;
    }
    input:focus-visible {
      outline: 2px solid var(--color-text);
      outline-offset: 1px;
    }
    .chevron {
      position: absolute;
      top: 50%;
      right: var(--space-3);
      transform: translateY(-50%);
      color: var(--color-muted);
      pointer-events: none;
    }
    .list {
      position: absolute;
      top: calc(100% + var(--space-1));
      right: 0;
      left: 0;
      z-index: 10;
      max-height: 16rem;
      margin: 0;
      padding: var(--space-1);
      overflow: auto;
      border: 1px solid var(--color-border);
      border-radius: var(--radius-sm);
      background: var(--color-surface);
      box-shadow: var(--elevation-2);
      list-style: none;
    }
    li {
      display: flex;
      gap: var(--space-2);
      justify-content: space-between;
      padding: var(--space-2);
      border-radius: var(--radius-sm);
      cursor: pointer;
    }
    li.active {
      background: var(--color-surface-sunken);
    }
    li[aria-selected='true'] .name {
      font-weight: 600;
    }
    .name {
      min-width: 0;
      overflow-wrap: anywhere;
    }
    .id {
      flex: none;
      color: var(--color-muted);
      font-variant-numeric: tabular-nums;
    }
    .hint {
      color: var(--color-muted);
      font-size: var(--text-sm);
    }
  `,
})
export class RepositoryCombobox {
  readonly repositories = input.required<readonly RepositoryChoice[]>();
  /** The chosen repository's id, or ''. */
  readonly value = input('');
  readonly chosen = output<string>();

  protected readonly inputId = `repository-${++nextId}`;
  protected readonly listId = `${this.inputId}-list`;
  protected readonly hintId = `${this.inputId}-hint`;

  protected readonly text = signal('');
  protected readonly open = signal(false);
  protected readonly active = signal(-1);
  /** The typed text filters; untouched, the list shows every repository. */
  private readonly filter = signal('');
  protected readonly matches = computed(() => filterRepositories(this.repositories(), this.filter()));

  constructor() {
    // The chosen repository shows in the field (also when it is chosen from outside).
    effect(() => {
      const repo = this.repositories().find((r) => r.id === this.value());
      untracked(() => this.text.set(repo ? repositoryLabel(repo) : ''));
    });
  }

  protected optionId(index: number): string {
    return `${this.inputId}-option-${index}`;
  }

  protected type(value: string): void {
    this.text.set(value);
    this.filter.set(value);
    this.open.set(true);
    this.active.set(this.matches().length ? 0 : -1);
  }

  protected key(event: KeyboardEvent): void {
    const count = this.matches().length;
    switch (event.key) {
      case 'ArrowDown':
        event.preventDefault();
        if (!this.open()) return this.show();
        this.active.set(count ? (this.active() + 1) % count : -1);
        break;
      case 'ArrowUp':
        event.preventDefault();
        if (!this.open()) return this.show();
        this.active.set(count ? (this.active() - 1 + count) % count : -1);
        break;
      case 'Enter': {
        const repo = this.open() ? this.matches()[this.active()] : undefined;
        if (repo) {
          event.preventDefault();
          this.choose(repo);
        }
        break;
      }
      case 'Escape':
        if (this.open()) {
          event.preventDefault();
          this.restore();
        }
        break;
    }
  }

  /** Leaving the field: text that names exactly one repository takes it, else the chosen one stays. */
  protected leave(): void {
    if (this.filter().trim()) {
      const matches = this.matches();
      const exact = matches.find((r) => r.id === this.filter().trim().replace(/^#/, ''));
      const repo = exact ?? (matches.length === 1 ? matches[0] : undefined);
      if (repo) return this.choose(repo);
    }
    this.restore();
  }

  protected choose(repo: RepositoryChoice): void {
    this.text.set(repositoryLabel(repo));
    this.filter.set('');
    this.open.set(false);
    this.active.set(-1);
    if (repo.id !== this.value()) this.chosen.emit(repo.id);
  }

  private show(): void {
    this.filter.set('');
    this.open.set(true);
    const index = this.matches().findIndex((r) => r.id === this.value());
    this.active.set(index >= 0 ? index : 0);
  }

  private restore(): void {
    const repo = this.repositories().find((r) => r.id === this.value());
    this.text.set(repo ? repositoryLabel(repo) : '');
    this.filter.set('');
    this.open.set(false);
    this.active.set(-1);
  }
}
