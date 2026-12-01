import { GuideService } from '../guide/guide.service';
import { ChoreoLinksService } from '../choreo-links/choreo-links.service';
import { LeanScopeConnectionService } from '../../leanscope/leanscope-connection.service';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { AppShell } from './app-shell';
import { LeanScopeAuthService } from '../../leanscope/leanscope-auth.service';
import { ShellContext } from './shell-context';

async function render(embedded: boolean) {
  TestBed.configureTestingModule({
    imports: [AppShell],
    providers: [
      provideRouter([]),
      { provide: LeanScopeAuthService, useValue: { signedIn: () => true, email: () => 'a@b.de', signOut: () => undefined } },
      {
        provide: LeanScopeConnectionService,
        useValue: {
          connection: () => ({ repositoryId: '7', repositoryName: 'Stadtwerke', choreoScenarioGuid: 'c', choreoTitle: '🎒 Datengrundlage' }),
          connected: () => true,
          repositoryId: () => '7',
          choreoScenarioGuid: () => 'c',
        },
      },
      {
        provide: GuideService,
        useValue: { session: { steps: () => [], pendingQuestion: () => null }, answers: () => ({}) },
      },
      {
        provide: ChoreoLinksService,
        useValue: { choreos: () => [], reachable: () => [], load: async () => undefined, title: (guid: string) => guid },
      },
    ],
  });
  const context = TestBed.inject(ShellContext);
  Object.defineProperty(context, 'embedded', { value: embedded });
  context.crumbs.set([{ label: 'Gruppendiskussion', link: '/' }, { label: 'Leitfaden Flusskreuzfahrt' }]);
  const fixture = TestBed.createComponent(AppShell);
  await fixture.whenStable();
  return fixture.nativeElement as HTMLElement;
}

describe('AppShell', () => {
  it('shows the header with logo and breadcrumb around the page', async () => {
    const el = await render(false);
    expect(el.querySelector('.header .logo')).not.toBeNull();
    const crumbs = [...el.querySelectorAll('.breadcrumb a, .breadcrumb .current')].map((c) => c.textContent?.trim());
    expect(crumbs).toEqual(['Home', 'Gruppendiskussion', 'Leitfaden Flusskreuzfahrt']);
    expect(el.querySelector('[aria-current=page]')?.textContent).toContain('Leitfaden');
    // The account menu names the connected repository; its items show once it is opened.
    const trigger = el.querySelector<HTMLButtonElement>('app-account-menu .trigger')!;
    expect(trigger.textContent).toContain('Stadtwerke');
    expect(trigger.textContent).toContain('#7');
    expect(trigger.getAttribute('aria-expanded')).toBe('false');
    expect(el.querySelector('router-outlet')).not.toBeNull();
  });

  it('steps aside when embedded: only the page', async () => {
    const el = await render(true);
    expect(el.querySelector('.header')).toBeNull();
    expect(el.querySelector('router-outlet')).not.toBeNull();
  });
});

describe('ShellContext', () => {
  it('is not embedded in a top-level window without ?embedded', () => {
    expect(TestBed.inject(ShellContext).embedded).toBe(false);
  });
});
