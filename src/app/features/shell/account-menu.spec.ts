import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { LeanScopeAuthService } from '../../leanscope/leanscope-auth.service';
import { LeanScopeConnectionService } from '../../leanscope/leanscope-connection.service';
import { AccountMenu } from './account-menu';

async function render() {
  const auth = { signedIn: () => true, email: () => 'a@b.de', signOut: vi.fn() };
  const connection = {
    connection: () => ({ repositoryId: '2449', repositoryName: 'Stadtwerke', choreoScenarioGuid: 'c', choreoTitle: '🎒 Daten' }),
    connected: () => true,
    disconnect: vi.fn(),
  };
  TestBed.configureTestingModule({
    imports: [AccountMenu],
    providers: [
      provideRouter([]),
      { provide: LeanScopeAuthService, useValue: auth },
      { provide: LeanScopeConnectionService, useValue: connection },
    ],
  });
  const fixture = TestBed.createComponent(AccountMenu);
  document.body.append(fixture.nativeElement);
  await fixture.whenStable();
  const el = fixture.nativeElement as HTMLElement;
  const trigger = el.querySelector<HTMLButtonElement>('.trigger')!;
  const items = () => [...el.querySelectorAll<HTMLButtonElement>('[role^="menuitem"]')];
  const key = async (target: HTMLElement, k: string) => {
    target.dispatchEvent(new KeyboardEvent('keydown', { key: k, bubbles: true }));
    await fixture.whenStable();
  };
  return { fixture, el, trigger, items, key, auth, connection };
}

describe('AccountMenu', () => {
  it('names the repository and opens a menu with the connection and three actions', async () => {
    const { el, trigger, items, fixture } = await render();
    expect(trigger.textContent).toContain('Stadtwerke');
    expect(trigger.textContent).toContain('#2449');
    trigger.click();
    await fixture.whenStable();
    expect(trigger.getAttribute('aria-expanded')).toBe('true');
    expect(el.querySelector('[role=menu]')?.textContent).toContain('🎒 Daten');
    expect(items().map((i) => i.textContent?.trim())).toEqual(['Author-Modus', 'Repository wechseln …', 'Abmelden']);
  });

  it('moves with the arrow keys and closes on Esc, back on the button', async () => {
    const { trigger, items, key } = await render();
    trigger.focus();
    await key(trigger, 'ArrowDown');
    await vi.waitFor(() => expect(document.activeElement).toBe(items()[0]));
    await key(items()[0], 'ArrowUp');
    expect(document.activeElement).toBe(items()[2]);
    await key(items()[2], 'Escape');
    expect(items()).toEqual([]);
    expect(document.activeElement).toBe(trigger);
  });

  it('switches the repository without signing out', async () => {
    const { trigger, items, fixture, auth } = await render();
    const navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
    trigger.click();
    await fixture.whenStable();
    items()[1].click();
    expect(navigate).toHaveBeenCalledWith(['/login'], { queryParams: { returnUrl: '/' } });
    expect(auth.signOut).not.toHaveBeenCalled();
  });

  it('signs out for real', async () => {
    const { trigger, items, fixture, auth, connection } = await render();
    vi.spyOn(TestBed.inject(Router), 'navigateByUrl').mockResolvedValue(true);
    trigger.click();
    await fixture.whenStable();
    items()[2].click();
    expect(auth.signOut).toHaveBeenCalled();
    expect(connection.disconnect).toHaveBeenCalled();
  });
});
