import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  inject,
  signal,
  viewChild,
  viewChildren,
} from '@angular/core';
import { Router } from '@angular/router';
import { DsIcon } from '../../design-system';
import { LeanScopeAuthService } from '../../leanscope/leanscope-auth.service';
import { LeanScopeConnectionService } from '../../leanscope/leanscope-connection.service';
import { AuthorModeService } from '../author/author-mode';

/**
 * The header's account menu: the connected repository (name and id), its entry choreo and the
 * signed-in user, with
 *
 *   - Author-Modus: binds areas to choreos and slots to facet keys
 *   - Repository wechseln: a soft logout, back to the choice of repository and entry choreo
 *   - Abmelden: the real sign-out
 *
 * The WAI-ARIA menu button pattern: Enter, Space or ↓ open the menu on its first item, ↑ on its
 * last; ↑/↓, Home and End move; Esc closes and returns the focus to the button; Tab or a click
 * elsewhere closes.
 */
@Component({
  selector: 'app-account-menu',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [DsIcon],
  host: { '(document:pointerdown)': 'outside($event)' },
  template: `
    <button
      #trigger
      type="button"
      class="trigger"
      aria-haspopup="menu"
      [attr.aria-expanded]="open()"
      aria-controls="account-menu"
      [title]="auth.email()"
      (click)="toggle()"
      (keydown)="triggerKey($event)"
    >
      @if (connection.connection(); as connected) {
        <span class="repo">{{ connected.repositoryName }}</span>
        <span class="id">#{{ connected.repositoryId }}</span>
      } @else {
        <span class="repo">{{ auth.email() }}</span>
      }
      @if (author.active()) {
        <span class="badge">Author</span>
      }
      <ds-icon name="chevron-down" class="chevron" />
    </button>

    @if (open()) {
      <div class="menu" id="account-menu" role="menu" aria-label="Konto" (keydown)="menuKey($event)">
        <div class="info" role="none">
          @if (connection.connection(); as connected) {
            <span class="label">Repository</span>
            <span class="value">{{ connected.repositoryName }} <span class="id">#{{ connected.repositoryId }}</span></span>
            <span class="label">Choreo zum Einstieg</span>
            <span class="value">{{ connected.choreoTitle }}</span>
          }
          <span class="label">Angemeldet als</span>
          <span class="value email">{{ auth.email() }}</span>
        </div>
        <div class="separator" role="separator"></div>
        @if (connection.connected()) {
          <button
            #item
            type="button"
            role="menuitemcheckbox"
            [attr.aria-checked]="author.active()"
            (click)="author.toggle(); close()"
          >
            <span class="check" aria-hidden="true">{{ author.active() ? '✓' : '' }}</span>
            Author-Modus
          </button>
          <button #item type="button" role="menuitem" (click)="switchConnection()">
            <span class="check" aria-hidden="true"></span>
            Repository wechseln …
          </button>
        }
        <button #item type="button" role="menuitem" (click)="signOut()">
          <span class="check" aria-hidden="true"></span>
          Abmelden
        </button>
      </div>
    }
  `,
  styles: `
    :host {
      position: relative;
      flex: 0 1 auto;
      min-width: 0;
    }
    .trigger {
      display: inline-flex;
      gap: var(--space-2);
      align-items: center;
      max-width: 20rem;
      padding: var(--space-1) var(--space-2);
      border: 1px solid var(--color-border);
      border-radius: var(--radius-sm);
      background: none;
      color: var(--color-text);
      font: inherit;
      font-size: var(--text-sm);
      white-space: nowrap;
      cursor: pointer;
    }
    .trigger:hover,
    .trigger[aria-expanded='true'] {
      background: var(--color-surface-sunken);
    }
    .repo {
      min-width: 0;
      overflow: hidden;
      font-weight: 600;
      text-overflow: ellipsis;
    }
    .id {
      flex: none;
      color: var(--color-muted);
      font-weight: 400;
      font-variant-numeric: tabular-nums;
    }
    .badge {
      flex: none;
      padding: 0 var(--space-1);
      border-radius: var(--radius-sm);
      background: var(--color-text);
      color: var(--color-surface);
      font-size: var(--text-xs);
      font-weight: 600;
    }
    .chevron {
      flex: none;
    }
    .menu {
      position: absolute;
      top: calc(100% + var(--space-1));
      right: 0;
      z-index: 60;
      display: grid;
      width: max-content;
      min-width: 16rem;
      max-width: min(24rem, calc(100vw - 2rem));
      padding: var(--space-1);
      border: 1px solid var(--color-border);
      border-radius: var(--radius-sm);
      background: var(--color-surface);
      box-shadow: var(--elevation-2);
    }
    .info {
      display: grid;
      gap: 0.1rem;
      padding: var(--space-2);
    }
    .label {
      margin-top: var(--space-1);
      color: var(--color-muted);
      font-size: var(--text-xs);
    }
    .value {
      font-size: var(--text-sm);
      font-weight: 600;
      overflow-wrap: anywhere;
    }
    .email {
      font-weight: 400;
    }
    .separator {
      height: 1px;
      margin: var(--space-1) 0;
      background: var(--color-border);
    }
    [role^='menuitem'] {
      display: flex;
      gap: var(--space-2);
      align-items: center;
      padding: var(--space-2);
      border: 0;
      border-radius: var(--radius-sm);
      background: none;
      color: var(--color-text);
      font: inherit;
      font-size: var(--text-sm);
      text-align: left;
      cursor: pointer;
    }
    [role^='menuitem']:hover,
    [role^='menuitem']:focus-visible {
      background: var(--color-surface-sunken);
      outline: none;
    }
    .check {
      width: 1em;
    }
  `,
})
export class AccountMenu {
  protected readonly auth = inject(LeanScopeAuthService);
  protected readonly connection = inject(LeanScopeConnectionService);
  protected readonly author = inject(AuthorModeService);
  private readonly router = inject(Router);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  private readonly trigger = viewChild.required<ElementRef<HTMLButtonElement>>('trigger');
  private readonly items = viewChildren<ElementRef<HTMLButtonElement>>('item');

  protected readonly open = signal(false);
  /** Which item gets the focus once the menu has rendered. */
  private focusOnOpen: 'first' | 'last' = 'first';

  protected toggle(): void {
    if (this.open()) this.close();
    else this.show('first');
  }

  protected triggerKey(event: KeyboardEvent): void {
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault();
      this.show(event.key === 'ArrowDown' ? 'first' : 'last');
    }
  }

  protected menuKey(event: KeyboardEvent): void {
    const items = this.items().map((i) => i.nativeElement);
    const index = items.indexOf(document.activeElement as HTMLButtonElement);
    const focus = (i: number) => items[(i + items.length) % items.length]?.focus();
    switch (event.key) {
      case 'ArrowDown':
        event.preventDefault();
        focus(index + 1);
        break;
      case 'ArrowUp':
        event.preventDefault();
        focus(index - 1);
        break;
      case 'Home':
        event.preventDefault();
        focus(0);
        break;
      case 'End':
        event.preventDefault();
        focus(items.length - 1);
        break;
      case 'Escape':
        event.preventDefault();
        this.close(true);
        break;
      case 'Tab':
        this.close();
        break;
    }
  }

  protected outside(event: PointerEvent): void {
    if (this.open() && !this.host.contains(event.target as Node)) this.close();
  }

  protected close(refocus = false): void {
    this.open.set(false);
    if (refocus) this.trigger().nativeElement.focus();
  }

  /** Soft logout: stays signed in, back to the choice of repository and entry choreo. */
  protected switchConnection(): void {
    this.close();
    void this.router.navigate(['/login'], { queryParams: { returnUrl: this.router.url } });
  }

  protected signOut(): void {
    this.close();
    this.connection.disconnect();
    this.auth.signOut();
    void this.router.navigateByUrl('/login');
  }

  private show(focus: 'first' | 'last'): void {
    this.focusOnOpen = focus;
    this.open.set(true);
    // The items render with the next change detection; focus then.
    queueMicrotask(() =>
      requestAnimationFrame(() => {
        const items = this.items();
        items[this.focusOnOpen === 'first' ? 0 : items.length - 1]?.nativeElement.focus();
      }),
    );
  }
}
