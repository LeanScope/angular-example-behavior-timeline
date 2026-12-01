import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  afterNextRender,
  computed,
  effect,
  inject,
  input,
  signal,
  untracked,
  viewChild,
} from '@angular/core';
import { NgTemplateOutlet } from '@angular/common';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { DsButton } from '../../design-system';
import { BrandService } from '../../design-system/brand.service';
import { LeanScopeAuthService } from '../../leanscope/leanscope-auth.service';
import {
  LeanScopeConnectionService,
  connectionIdsOf,
  withConnection,
  type ChoreoChoice,
  type ConnectionIds,
  type RepositoryChoice,
} from '../../leanscope/leanscope-connection.service';
import { RepositoryCombobox } from './repository-combobox';

/**
 * Sign-in with the user's LeanScope account, then the choice of where to work: one of the
 * repositories the login reaches (found by name or id) and a root choreo in it (one no need
 * follows up on). It then goes on to `returnUrl` (set by `authGuard`), else to the start page,
 * with the choice in the URL (`?repo=…&choreo=…`): a link or bookmark opens the same place.
 *
 * A `returnUrl` that already names a repository and choreo (a shared link) goes straight there
 * after signing in. Opened from the shell's "Wechseln", the current choice is preselected;
 * choosing another one reloads the app, so nothing of the old repository stays in memory.
 */
@Component({
  selector: 'app-login-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [ReactiveFormsModule, RouterLink, DsButton, NgTemplateOutlet, RepositoryCombobox],
  template: `
    @if (!auth.signedIn()) {
      <form class="card" [formGroup]="form" (ngSubmit)="signIn()">
        <ng-container *ngTemplateOutlet="logos" />
        <h1>Anmelden</h1>
        <p class="hint">Mit Ihrem LeanScope-Konto.</p>

        @if (!auth.configured) {
          <p class="error" role="alert">
            Die Anmeldung ist noch nicht eingerichtet. <a routerLink="/setup">Was fehlt?</a>
          </p>
        }

        <label for="login-email">E-Mail</label>
        <input #email id="login-email" type="email" formControlName="email" autocomplete="username" />

        <label for="login-password">Passwort</label>
        <input id="login-password" type="password" formControlName="password" autocomplete="current-password" />

        @if (error(); as message) {
          <p class="error" role="alert">{{ message }}</p>
        }

        <button ds-button type="submit" [disabled]="form.invalid || busy() || !auth.configured">
          {{ busy() ? 'Anmelden …' : 'Anmelden' }}
        </button>
      </form>
    } @else {
      <!-- A plain form: (submit) with preventDefault, since only Angular's form directives emit ngSubmit. -->
      <form class="card" (submit)="$event.preventDefault(); connect()">
        <ng-container *ngTemplateOutlet="logos" />
        <h1>Verbinden</h1>
        <p class="hint">
          Angemeldet als <span class="email">{{ auth.email() }}</span>.
          <button type="button" class="link" (click)="switchAccount()">Anderes Konto</button>
        </p>

        @if (repositories(); as repos) {
          @if (repos.length === 0) {
            <p class="error" role="alert">Ihr Konto erreicht kein Repository.</p>
          } @else {
            <app-repository-combobox
              [repositories]="repos"
              [value]="repositoryId()"
              (chosen)="chooseRepository($event)"
            />
          }
        } @else {
          <p class="hint" role="status">Repositories werden geladen …</p>
        }

        @if (repositoryId()) {
          <fieldset class="choreos">
            <legend>Choreo zum Einstieg</legend>
            @if (choreos(); as list) {
              @if (list.length === 0) {
                <p class="error" role="alert">In diesem Repository gibt es keine Choreo zum Einstieg.</p>
              }
              @for (choreo of list; track choreo.guid) {
                <label class="choreo" [class.chosen]="choreo.guid === choreoGuid()">
                  <input
                    type="radio"
                    name="choreo"
                    [value]="choreo.guid"
                    [checked]="choreo.guid === choreoGuid()"
                    (change)="choreoGuid.set(choreo.guid)"
                  />
                  @if (choreo.imageUrl) {
                    <img [src]="choreo.imageUrl" alt="" />
                  }
                  <span class="title">{{ choreo.title }}</span>
                </label>
              }
            } @else {
              <p class="hint" role="status">Choreos werden geladen …</p>
            }
          </fieldset>
        }

        @if (error(); as message) {
          <p class="error" role="alert">{{ message }}</p>
        }

        <button ds-button type="submit" [disabled]="!canConnect() || busy()">Verbinden</button>
      </form>
    }
    <p class="demo">
      Ohne Konto? <a routerLink="/" [queryParams]="{ demo: 'wahlplakate' }">Demo Wahlplakate ansehen</a>
    </p>

    <ng-template #logos>
      <div class="logos">
        @if (brand().wordmark; as wordmark) {
          <img class="logo" [src]="wordmark" [alt]="brand().name" />
        } @else {
          <img class="logo" [src]="brand().logo" [alt]="brand().name" />
        }
        <img class="leanscope" src="leanscope-logo.svg" alt="LeanScope" title="Built on LeanScope" />
      </div>
    </ng-template>
  `,
  styles: `
    :host {
      display: grid;
      grid-template-columns: min(100%, 30rem);
      place-content: center;
      gap: var(--space-4);
      min-height: 100dvh;
      padding: var(--space-4);
      box-sizing: border-box;
      background: linear-gradient(180deg, var(--color-bg) 0%, var(--color-surface-sunken) 100%);
    }
    .card {
      display: grid;
      grid-template-columns: minmax(0, 1fr);
      gap: var(--space-2);
      min-width: 0;
      padding: var(--space-6);
      border-radius: var(--radius-md);
      background: var(--color-surface);
      box-shadow: var(--elevation-2);
    }
    // Nothing inside may push the card wider than its column.
    .card > * {
      min-width: 0;
    }
    .logos {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: var(--space-3);
      margin-bottom: var(--space-3);
    }
    .logo {
      min-width: 0;
      width: auto;
      height: 2rem;
    }
    .leanscope {
      flex: none;
      width: auto;
      height: 2rem;
      opacity: 0.7;
    }
    h1 {
      margin: 0;
      font-size: var(--text-lg);
    }
    .hint {
      margin: 0 0 var(--space-3);
      color: var(--color-muted);
      font-size: var(--text-sm);
    }
    .email {
      overflow-wrap: anywhere;
    }
    label,
    legend {
      font-size: var(--text-sm);
      font-weight: 600;
    }
    input:not([type='radio']) {
      box-sizing: border-box;
      width: 100%;
      min-height: 2.5rem;
      margin-bottom: var(--space-2);
      padding: 0 var(--space-3);
      border: 1px solid var(--color-border);
      border-radius: var(--radius-sm);
      background: var(--color-surface);
      color: var(--color-text);
      font: inherit;
    }
    app-repository-combobox {
      margin-bottom: var(--space-3);
    }
    .choreos {
      display: grid;
      gap: var(--space-2);
      margin: 0 0 var(--space-2);
      padding: 0;
      border: 0;
    }
    legend {
      margin-bottom: var(--space-1);
      padding: 0;
    }
    .choreo {
      display: flex;
      align-items: center;
      gap: var(--space-2);
      padding: var(--space-2) var(--space-3);
      border: 1px solid var(--color-border);
      border-radius: var(--radius-sm);
      font-weight: 400;
      cursor: pointer;
    }
    .choreo:has(input:focus-visible) {
      outline: 2px solid var(--color-text);
      outline-offset: 1px;
    }
    .choreo.chosen {
      border-color: var(--color-text);
    }
    .choreo input {
      flex: none;
      margin: 0;
    }
    .choreo img {
      flex: none;
      width: 2rem;
      height: 2rem;
      border-radius: var(--radius-sm);
      object-fit: cover;
    }
    .choreo .title {
      min-width: 0;
      overflow-wrap: anywhere;
    }
    .link {
      padding: 0;
      border: 0;
      background: none;
      color: var(--color-text);
      font: inherit;
      text-decoration: underline;
      cursor: pointer;
    }
    .error {
      margin: 0 0 var(--space-2);
      color: var(--color-danger);
      font-size: var(--text-sm);
    }
    button[type='submit'] {
      margin-top: var(--space-2);
    }
    .demo {
      margin: 0;
      color: var(--color-muted);
      font-size: var(--text-sm);
      text-align: center;
    }
    .demo a {
      color: var(--color-text);
    }
  `,
})
export class LoginPage {
  protected readonly auth = inject(LeanScopeAuthService);
  private readonly connection = inject(LeanScopeConnectionService);
  protected readonly brand = inject(BrandService).brand;
  private readonly router = inject(Router);

  /** Where to go after signing in (`?returnUrl=`, from `authGuard`). */
  readonly returnUrl = input<string | undefined>();

  protected readonly form = inject(FormBuilder).nonNullable.group({
    email: ['', [Validators.required, Validators.email]],
    password: ['', Validators.required],
  });
  protected readonly busy = signal(false);
  protected readonly error = signal<string | null>(null);
  private readonly email = viewChild<ElementRef<HTMLInputElement>>('email');

  /** The repositories the login reaches; null while loading. */
  protected readonly repositories = signal<RepositoryChoice[] | null>(null);
  protected readonly repositoryId = signal('');
  /** The root choreos of the chosen repository; null while loading. */
  protected readonly choreos = signal<ChoreoChoice[] | null>(null);
  protected readonly choreoGuid = signal('');
  protected readonly canConnect = computed(
    () => !!this.repositoryId() && !!this.choreos()?.some((c) => c.guid === this.choreoGuid()),
  );
  /** Bumped per repository choice, so a late answer for an earlier one is dropped. */
  private loading = 0;

  constructor() {
    // The e-mail field has the focus from the start: the user can type right away.
    afterNextRender(() => this.email()?.nativeElement.focus());
    // Signed in (now or already): load what the login reaches.
    effect(() => {
      if (this.auth.signedIn()) untracked(() => void this.loadRepositories());
    });
  }

  protected async signIn(): Promise<void> {
    if (this.form.invalid || this.busy()) return;
    this.busy.set(true);
    this.error.set(null);
    const { email, password } = this.form.getRawValue();
    try {
      await this.auth.signIn(email, password);
      // A link that names the repository and choreo: straight there.
      if (this.named()) await this.router.navigateByUrl(this.target());
    } catch (err) {
      this.error.set(err instanceof Error ? err.message : String(err));
    } finally {
      this.busy.set(false);
    }
  }

  protected switchAccount(): void {
    this.connection.disconnect();
    this.auth.signOut();
    this.repositories.set(null);
    this.repositoryId.set('');
    this.choreos.set(null);
    this.choreoGuid.set('');
    this.error.set(null);
  }

  protected chooseRepository(id: string): void {
    if (id === this.repositoryId() && this.choreos()) return;
    this.repositoryId.set(id);
    this.choreoGuid.set('');
    void this.loadChoreos(id);
  }

  protected async connect(): Promise<void> {
    if (!this.canConnect() || this.busy()) return;
    const repo = this.repositories()?.find((r) => r.id === this.repositoryId());
    const choreo = this.choreos()?.find((c) => c.guid === this.choreoGuid());
    if (!repo || !choreo) return;
    const ids: ConnectionIds = { repositoryId: repo.id, choreoScenarioGuid: choreo.guid };
    const before = this.connection.connection();
    const target = this.router.serializeUrl(withConnection(this.router.parseUrl(this.target()), ids));
    // Another repository or choreo than the app already runs: start it afresh.
    if (before && (before.repositoryId !== ids.repositoryId || before.choreoScenarioGuid !== ids.choreoScenarioGuid)) {
      window.location.assign(target);
      return;
    }
    this.connection.adopt(ids, { repositoryName: repo.name, choreoTitle: choreo.title });
    await this.router.navigateByUrl(target);
  }

  /** Only a path of this app: never follow a `returnUrl` that leads elsewhere. */
  private target(): string {
    const target = this.returnUrl()?.trim();
    return target?.startsWith('/') && !target.startsWith('//') ? target : '/';
  }

  /** The repository and choreo the `returnUrl` names (a shared link), or null. */
  private named(): ConnectionIds | null {
    return connectionIdsOf(this.router.parseUrl(this.target()));
  }

  private async loadRepositories(): Promise<void> {
    this.error.set(null);
    try {
      const repos = await this.connection.repositories();
      this.repositories.set(repos);
      const preferred = [
        this.named()?.repositoryId,
        this.connection.connection()?.repositoryId,
        this.connection.defaults.repositoryId,
      ].find((id) => id && repos.some((r) => r.id === id));
      const id = preferred ?? (repos.length === 1 ? repos[0].id : '');
      if (id) this.chooseRepository(id);
    } catch (err) {
      this.repositories.set([]);
      this.error.set(err instanceof Error ? err.message : String(err));
    }
  }

  private async loadChoreos(repositoryId: string): Promise<void> {
    const loading = ++this.loading;
    this.choreos.set(null);
    this.error.set(null);
    try {
      const list = await this.connection.rootChoreos(repositoryId);
      if (loading !== this.loading) return;
      this.choreos.set(list);
      const sameRepo = (ids: ConnectionIds | null | undefined) =>
        ids?.repositoryId === repositoryId ? ids.choreoScenarioGuid : '';
      const preferred = [
        sameRepo(this.named()),
        sameRepo(this.connection.connection()),
        this.connection.defaults.choreoScenarioGuid,
      ].find((guid) => guid && list.some((c) => c.guid === guid));
      this.choreoGuid.set(preferred ?? (list.length === 1 ? list[0].guid : ''));
    } catch (err) {
      if (loading !== this.loading) return;
      this.choreos.set([]);
      this.error.set(err instanceof Error ? err.message : String(err));
    }
  }
}
